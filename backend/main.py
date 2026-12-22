"""
FastAPI backend for AcadAI — KLH AI Academic Rules Assistant.

Preserves all core RAG endpoints:
- GET  /                    Backend health info
- GET  /api/status          Backend, vector store, and AI system status
- POST /api/ask             Run full RAG pipeline for a student question
- POST /api/ingest          Safely re-index KLH_Document.pdf
- GET  /api/document        PDF metadata and indexing statistics
- GET  /api/pdf             Stream original KLH_Document.pdf
- GET  /api/pdf/page/{num}  Render a specific PDF page as PNG (supports ?highlight=)
- GET  /api/pdf/search      Full-text search across KLH_Document.pdf

Secure authentication, profile, conversations & saved answers endpoints:
- POST /api/auth/register
- POST /api/auth/login
- POST /api/auth/logout
- GET  /api/auth/me
- PUT  /api/auth/profile
- POST /api/auth/change-password
- POST /api/auth/forgot-password
- GET/DELETE /api/conversations, PUT/DELETE /api/conversations/{id}
- GET/POST /api/saved, DELETE /api/saved/{id}
"""

from __future__ import annotations

import hmac
import logging
import os
import re
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, Literal

import pymupdf
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response
from pydantic import BaseModel, Field, field_validator

import auth
from ingest import PDF_PATH
from rag import AcademicRAG, RagServiceError

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger("acadai_api")

rag_service = AcademicRAG()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    auth.init_db()
    loaded = rag_service.load()
    if loaded:
        logger.info("FAISS vector store loaded successfully on startup.")
    else:
        auto_ingest = (os.getenv("AUTO_INGEST_ON_STARTUP", "true").strip().lower() != "false")
        if auto_ingest and PDF_PATH.exists():
            logger.warning("Vector store missing on startup. Running automatic PDF ingestion...")
            try:
                meta = rag_service.reindex()
                logger.info(
                    "Auto-ingestion complete: %s pages, %s chunks.",
                    meta["pdf"]["total_pages"],
                    meta["total_chunks"],
                )
            except Exception as exc:
                logger.exception("Auto-ingestion failed on startup: %s", type(exc).__name__)
        else:
            logger.warning(
                "Vector store not loaded on startup. Run `python ingest.py` in backend/."
            )
    yield


app = FastAPI(
    title="AcadAI — KLH Academic Rules Assistant API",
    description="RAG-powered academic assistant grounded in KLH_Document.pdf with FAISS retrieval, Gemini generation, and secure user authentication.",
    version="2.0.0",
    lifespan=lifespan,
)

# Configure CORS from environment variable (never use wildcard '*' with credentials)
cors_env = os.getenv(
    "CORS_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173",
)
allowed_origins = [origin.strip().rstrip("/") for origin in cors_env.split(",") if origin.strip()]
cors_origin_regex = (os.getenv("CORS_ORIGIN_REGEX") or "").strip() or None

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_origin_regex=cors_origin_regex,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "X-API-Key", "Authorization"],
)

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


# ---------------------------------------------------------------------------
# Auth Helper Dependency
# ---------------------------------------------------------------------------


def _extract_bearer_token(authorization: str | None) -> str | None:
    if not authorization:
        return None
    parts = authorization.strip().split(" ", 1)
    if len(parts) == 2 and parts[0].lower() == "bearer":
        return parts[1].strip()
    return None


def get_current_user(
    authorization: str | None = Header(default=None, alias="Authorization"),
) -> dict[str, Any]:
    token = _extract_bearer_token(authorization)
    user = auth.get_user_by_token(token)
    if not user:
        raise HTTPException(
            status_code=401,
            detail="Authentication required. Please sign in again.",
        )
    return user


# ---------------------------------------------------------------------------
# Request / Response Models
# ---------------------------------------------------------------------------


class HistoryTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(..., max_length=2000)


class AskRequest(BaseModel):
    question: str = Field(..., min_length=3, max_length=600)
    history: list[HistoryTurn] | None = Field(default=None, max_length=10)

    @field_validator("question")
    @classmethod
    def clean_question(cls, value: str) -> str:
        cleaned = " ".join(value.split()).strip()
        if len(cleaned) < 3:
            raise ValueError("Please enter a question of at least 3 characters.")
        return cleaned


class SourceItem(BaseModel):
    chunk_id: int
    section: str
    pdf_page: int
    document_page: int | None = None
    passage: str
    similarity_score: float
    similarity_percent: float
    confidence: str
    char_count: int


class AskResponse(BaseModel):
    question: str
    answer: str
    sources: list[SourceItem]
    page_numbers: list[int]
    source_available: bool
    is_out_of_scope: bool
    top_similarity_score: float
    similarity_threshold: float
    model_used: str | None = None
    latency_ms: float
    retrieval_ms: float
    generation_ms: float


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=100)
    email: str = Field(..., min_length=5, max_length=160)
    password: str = Field(..., min_length=8, max_length=128)

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if not EMAIL_RE.match(cleaned):
            raise ValueError("Please enter a valid email address.")
        return cleaned

    @field_validator("full_name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        cleaned = " ".join(value.split()).strip()
        if len(cleaned) < 2:
            raise ValueError("Please enter your full name.")
        return cleaned


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=160)
    password: str = Field(..., min_length=1, max_length=128)
    remember_me: bool = False


class ProfileUpdateRequest(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=100)
    department: str | None = Field(default=None, max_length=120)
    program: str | None = Field(default=None, max_length=80)
    student_id: str | None = Field(default=None, max_length=40)
    theme_preference: Literal["dark", "light"] | None = None


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(..., min_length=1, max_length=128)
    new_password: str = Field(..., min_length=8, max_length=128)


class ForgotPasswordRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=160)

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if not EMAIL_RE.match(cleaned):
            raise ValueError("Please enter a valid email address.")
        return cleaned


class ConversationUpsertRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=120)
    messages: list[dict[str, Any]] = Field(..., max_length=200)


class SaveAnswerRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=600)
    answer: str = Field(..., min_length=1, max_length=20000)
    sources: list[dict[str, Any]] = Field(default_factory=list)
    page_numbers: list[int] = Field(default_factory=list)
    model_used: str = ""


# ---------------------------------------------------------------------------
# Global Exception Handlers (never expose raw stack traces or secrets)
# ---------------------------------------------------------------------------


@app.exception_handler(RagServiceError)
async def rag_error_handler(_request: Request, exc: RagServiceError) -> JSONResponse:
    payload: dict[str, Any] = {
        "error": exc.error_code,
        "detail": exc.message,
    }
    if exc.sources is not None:
        payload["sources"] = exc.sources
    return JSONResponse(status_code=exc.status_code, content=payload)


@app.exception_handler(Exception)
async def unhandled_exception_handler(_request: Request, exc: Exception) -> JSONResponse:
    logger.exception("Unhandled server error: %s", type(exc).__name__)
    return JSONResponse(
        status_code=500,
        content={
            "error": "INTERNAL_SERVER_ERROR",
            "detail": "An unexpected error occurred while processing your request.",
        },
    )


# ---------------------------------------------------------------------------
# Health, Status & Core RAG Endpoints
# ---------------------------------------------------------------------------


@app.get("/", tags=["Health"])
def health_root() -> dict[str, Any]:
    """Basic backend health check."""
    return {
        "service": "AcadAI — KLH Academic Rules Assistant API",
        "status": "healthy",
        "version": "2.0.0",
        "indexed": rag_service.is_indexed,
    }


@app.get("/health", tags=["Health"])
def health_check() -> dict[str, Any]:
    """Dedicated health-check endpoint for Render."""
    return {
        "status": "ok",
        "indexed": rag_service.is_indexed,
        "pdf_available": PDF_PATH.exists(),
    }


@app.get("/api/status", tags=["Status"])
def get_status() -> dict[str, Any]:
    """Detailed backend, FAISS vector store, embedding model, and Gemini status."""
    return rag_service.get_status()


@app.get("/api/document", tags=["Document"])
def get_document() -> dict[str, Any]:
    """Return PDF metadata, sections, page count, and indexing statistics."""
    return rag_service.get_document_info()


@app.post("/api/ask", response_model=AskResponse, tags=["RAG"])
def ask_question(payload: AskRequest) -> dict[str, Any]:
    """Execute the full RAG pipeline: retrieve -> similarity gate -> Gemini -> citations."""
    history_dicts = (
        [{"role": t.role, "content": t.content} for t in payload.history]
        if payload.history
        else None
    )
    return rag_service.ask(question=payload.question, history=history_dicts)


@app.post("/api/ingest", tags=["Admin"])
def ingest_document(
    request: Request,
    x_api_key: str | None = Header(default=None, alias="X-API-Key"),
) -> dict[str, Any]:
    """
    Safely rebuild the FAISS index from backend/data/KLH_Document.pdf.

    - If INGEST_API_KEY is configured in backend/.env, requires a matching X-API-Key header.
    - If INGEST_API_KEY is unset, restricts access to localhost loopback clients only.
    """
    configured_key = (os.getenv("INGEST_API_KEY") or "").strip()
    if configured_key == "change_me_optional_admin_token":
        configured_key = ""

    if configured_key:
        if not x_api_key or not hmac.compare_digest(x_api_key.strip(), configured_key):
            raise HTTPException(
                status_code=401,
                detail="Unauthorized. Provide a valid X-API-Key header to trigger re-indexing.",
            )
    else:
        client_host = request.client.host if request.client else ""
        if client_host not in {"127.0.0.1", "::1", "localhost", "testclient"}:
            raise HTTPException(
                status_code=403,
                detail="Re-indexing without INGEST_API_KEY is only allowed from localhost.",
            )

    if not PDF_PATH.exists():
        raise HTTPException(
            status_code=404,
            detail="KLH_Document.pdf was not found in backend/data/.",
        )

    try:
        metadata = rag_service.reindex()
    except Exception as exc:
        logger.exception("Ingestion failed: %s", type(exc).__name__)
        raise HTTPException(
            status_code=500,
            detail="Document re-indexing failed. Check server logs for details.",
        ) from exc

    return {
        "status": "success",
        "message": "KLH_Document.pdf re-indexed successfully.",
        "total_pages": metadata["pdf"]["total_pages"],
        "total_chunks": metadata["total_chunks"],
        "embedding_model": metadata["embedding_model"],
        "indexed_at": metadata["indexed_at"],
    }


@app.get("/api/pdf", tags=["Document"])
def serve_pdf() -> FileResponse:
    """Serve the original KLH_Document.pdf inline for browser viewing."""
    if not PDF_PATH.exists():
        raise HTTPException(status_code=404, detail="KLH_Document.pdf not found.")
    return FileResponse(
        path=str(PDF_PATH),
        media_type="application/pdf",
        headers={"Content-Disposition": 'inline; filename="KLH_Document.pdf"'},
    )


@app.get("/api/pdf/page/{page_number}", tags=["Document"])
def render_pdf_page(
    page_number: int,
    highlight: str | None = Query(default=None, max_length=120),
) -> Response:
    """Render a 1-indexed PDF page as PNG, optionally highlighting search text."""
    if not PDF_PATH.exists():
        raise HTTPException(status_code=404, detail="KLH_Document.pdf not found.")

    try:
        doc = pymupdf.open(str(PDF_PATH))
        total_pages = len(doc)
        if page_number < 1 or page_number > total_pages:
            doc.close()
            raise HTTPException(
                status_code=404,
                detail=f"Invalid page number. Must be between 1 and {total_pages}.",
            )
        page = doc[page_number - 1]
        if highlight and len(highlight.strip()) >= 2:
            term = highlight.strip()
            rects = page.search_for(term)
            for rect in rects[:40]:
                annot = page.add_highlight_annot(rect)
                annot.set_colors(stroke=(0.38, 0.85, 0.98))
                annot.update()
        pix = page.get_pixmap(matrix=pymupdf.Matrix(1.65, 1.65), alpha=False)
        png_bytes = pix.tobytes("png")
        doc.close()
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("Failed rendering PDF page %s: %s", page_number, type(exc).__name__)
        raise HTTPException(status_code=500, detail="Could not render PDF page preview.") from exc

    cache_header = "no-cache" if highlight else "public, max-age=3600"
    return Response(
        content=png_bytes,
        media_type="image/png",
        headers={"Cache-Control": cache_header},
    )


@app.get("/api/pdf/search", tags=["Document"])
def search_pdf(
    q: str = Query(..., min_length=2, max_length=100),
    limit: int = Query(default=25, ge=1, le=50),
) -> dict[str, Any]:
    """Full-text case-insensitive search across all pages of KLH_Document.pdf."""
    if not PDF_PATH.exists():
        raise HTTPException(status_code=404, detail="KLH_Document.pdf not found.")

    needle = q.strip()
    needle_low = needle.lower()
    results: list[dict[str, Any]] = []
    total_matches = 0

    try:
        doc = pymupdf.open(str(PDF_PATH))
        for idx in range(len(doc)):
            page_text = doc[idx].get_text("text")
            low_text = page_text.lower()
            count = low_text.count(needle_low)
            if count == 0:
                continue
            total_matches += count
            pos = low_text.find(needle_low)
            start = max(0, pos - 90)
            end = min(len(page_text), pos + len(needle) + 130)
            snippet = " ".join(page_text[start:end].split())
            if start > 0:
                snippet = "…" + snippet
            if end < len(page_text):
                snippet = snippet + "…"
            results.append(
                {
                    "pdf_page": idx + 1,
                    "matches": count,
                    "snippet": snippet,
                }
            )
            if len(results) >= limit:
                break
        doc.close()
    except Exception as exc:
        logger.exception("PDF search failed: %s", type(exc).__name__)
        raise HTTPException(status_code=500, detail="PDF search failed.") from exc

    return {
        "query": needle,
        "total_matches": total_matches,
        "pages_matched": len(results),
        "results": results,
    }


# ---------------------------------------------------------------------------
# Secure Authentication & Profile Endpoints
# ---------------------------------------------------------------------------


@app.post("/api/auth/register", status_code=201, tags=["Auth"])
def register(payload: RegisterRequest) -> dict[str, Any]:
    try:
        return auth.register_user(
            full_name=payload.full_name,
            email=payload.email,
            password=payload.password,
        )
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@app.post("/api/auth/login", tags=["Auth"])
def login(payload: LoginRequest) -> dict[str, Any]:
    result = auth.authenticate_user(
        email=payload.email,
        password=payload.password,
        remember_me=payload.remember_me,
    )
    if not result:
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password. Please try again.",
        )
    return result


@app.post("/api/auth/logout", tags=["Auth"])
def logout(
    authorization: str | None = Header(default=None, alias="Authorization"),
) -> dict[str, Any]:
    token = _extract_bearer_token(authorization)
    auth.revoke_token(token)
    return {"status": "ok", "message": "Signed out securely."}


@app.get("/api/auth/me", tags=["Auth"])
def get_me(user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    return {"user": user}


@app.put("/api/auth/profile", tags=["Auth"])
def update_profile(
    payload: ProfileUpdateRequest,
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    updated = auth.update_user_profile(
        user_id=user["id"],
        full_name=payload.full_name,
        department=payload.department,
        program=payload.program,
        student_id=payload.student_id,
        theme_preference=payload.theme_preference,
    )
    if not updated:
        raise HTTPException(status_code=404, detail="User account not found.")
    return {"user": updated}


@app.post("/api/auth/change-password", tags=["Auth"])
def change_password(
    payload: ChangePasswordRequest,
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    if not auth.change_user_password(
        user_id=user["id"],
        current_password=payload.current_password,
        new_password=payload.new_password,
    ):
        raise HTTPException(status_code=400, detail="Current password is incorrect.")
    return {"status": "ok", "message": "Password updated successfully."}


@app.post("/api/auth/forgot-password", tags=["Auth"])
def forgot_password(payload: ForgotPasswordRequest) -> dict[str, Any]:
    # Record request securely without revealing whether the email is registered
    auth.record_password_reset_request(payload.email)
    return {
        "status": "ok",
        "message": (
            "If an account exists for that email, a reset request has been logged. "
            "Since local SMTP email delivery is not configured in this demo environment, "
            "please contact the administrator to reset your password."
        ),
    }


# ---------------------------------------------------------------------------
# Per-User Conversations & Saved Answers Endpoints
# ---------------------------------------------------------------------------


@app.get("/api/conversations", tags=["Conversations"])
def get_conversations(user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    return {"conversations": auth.list_conversations(user["id"])}


@app.put("/api/conversations/{conv_id}", tags=["Conversations"])
def save_conversation(
    conv_id: str,
    payload: ConversationUpsertRequest,
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    saved = auth.upsert_conversation(
        user_id=user["id"],
        conv_id=conv_id[:80],
        title=payload.title,
        messages=payload.messages,
    )
    return {"conversation": saved}


@app.delete("/api/conversations/{conv_id}", tags=["Conversations"])
def remove_conversation(
    conv_id: str,
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    deleted = auth.delete_conversation(user["id"], conv_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    return {"status": "ok"}


@app.delete("/api/conversations", tags=["Conversations"])
def remove_all_conversations(user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    auth.clear_conversations(user["id"])
    return {"status": "ok"}


@app.get("/api/saved", tags=["Saved Answers"])
def get_saved_answers(user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    return {"items": auth.list_saved_answers(user["id"])}


@app.post("/api/saved", status_code=201, tags=["Saved Answers"])
def create_saved_answer(
    payload: SaveAnswerRequest,
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    item = auth.save_answer(
        user_id=user["id"],
        question=payload.question,
        answer=payload.answer,
        sources=payload.sources,
        page_numbers=payload.page_numbers,
        model_used=payload.model_used,
    )
    return {"item": item}


@app.delete("/api/saved/{item_id}", tags=["Saved Answers"])
def remove_saved_answer(
    item_id: str,
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    deleted = auth.delete_saved_answer(user["id"], item_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Saved answer not found.")
    return {"status": "ok"}
