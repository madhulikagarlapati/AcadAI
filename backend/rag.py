"""
RAG pipeline combining local FAISS semantic retrieval with Google Gemini generation.

- Retrieval: SentenceTransformer embeddings + FAISS IndexFlatIP (cosine similarity)
- Out-of-scope detection: Similarity threshold gate + strict LLM grounding check
- Generation: Google Gemini API via the official `google-genai` SDK
"""

from __future__ import annotations

import json
import os
import threading
import time
from pathlib import Path
from typing import Any

import faiss
import numpy as np
from dotenv import load_dotenv
from google import genai
from google.genai import errors as genai_errors
from google.genai import types as genai_types
from sentence_transformers import SentenceTransformer

from ingest import (
    CHUNKS_PATH,
    DEFAULT_EMBEDDING_MODEL,
    INDEX_PATH,
    METADATA_PATH,
    PDF_PATH,
    build_vector_store,
)

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")


class RagServiceError(Exception):
    """Structured error raised by the RAG pipeline without leaking secrets."""

    def __init__(
        self,
        message: str,
        status_code: int = 500,
        error_code: str = "RAG_ERROR",
        sources: list[dict[str, Any]] | None = None,
    ) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.error_code = error_code
        self.sources = sources


UNAVAILABLE_PREFIX = "OUT_OF_SCOPE::"
SYSTEM_INSTRUCTION = """You are the KLH Academic Rules Assistant for Koneru Lakshmaiah Education Foundation (Y25 B.Tech. - Artificial Intelligence and Data Science).

STRICT GROUNDING RULES:
1. Answer ONLY using the facts explicitly present in the provided PDF context excerpts below. Do NOT use outside knowledge, assumptions, or extrapolate rules that are not stated in the context.
2. Whenever you state a rule, number, threshold, penalty, or condition, cite its source inline using `[PDF Page X]` (using the exact `pdf_page` number provided in the excerpt header).
3. If the provided context does NOT contain enough information to answer the student's question accurately, start your response with the exact marker `OUT_OF_SCOPE::` followed by a polite, clear explanation stating that this information is not available in the provided KLH Academic Rules & Regulations document.
4. For partially covered topics (for example, a student asks about a specific scenario like "78% attendance due to a medical emergency"), apply the exact rules found in the context (e.g., 85% minimum, up to 10% condonation with documentation, condonation fee, zero attendance marks below 85%) clearly and concisely. Do NOT invent extra numbers or deadlines not present in the context.
5. Format answers cleanly in Markdown: lead with a direct answer, then use concise bullet points or tables where helpful. Keep the tone helpful, scholarly, and accurate.
6. If a rule or Clause ends at the bottom of one PDF page and its Penalty or continuation starts at the top of the very next PDF page (e.g., Clause 3 across PDF Pages 20 and 21), carefully combine those adjacent excerpts and cite both pages.
"""


def _read_env_config() -> dict[str, Any]:
    """Read current runtime config from environment (after loading .env)."""
    load_dotenv(BASE_DIR / ".env", override=False)
    api_key = (os.getenv("GEMINI_API_KEY") or "").strip()
    if api_key == "your_gemini_api_key_here":
        api_key = ""
    return {
        "gemini_api_key": api_key,
        "gemini_model": (os.getenv("GEMINI_MODEL") or "gemini-3.1-flash-lite").strip(),
        "gemini_fallback_model": (os.getenv("GEMINI_FALLBACK_MODEL") or "gemini-3.5-flash-lite").strip(),
        "embedding_model": (os.getenv("EMBEDDING_MODEL") or DEFAULT_EMBEDDING_MODEL).strip(),
        "top_k": max(1, min(12, int(os.getenv("TOP_K", "6")))),
        "similarity_threshold": float(os.getenv("SIMILARITY_THRESHOLD", "0.28")),
    }


def _normalize_excerpt(text: str) -> str:
    """Make chunk excerpts clean and readable for display on Source Cards."""
    return "\n".join(line.strip() for line in text.splitlines()).strip()


def _confidence_label(score: float) -> str:
    if score >= 0.62:
        return "High"
    if score >= 0.45:
        return "Medium"
    if score >= 0.28:
        return "Low"
    return "Weak"


class AcademicRAG:
    """Thread-safe holder for the FAISS index, chunks, metadata, and embedding model."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._index: faiss.Index | None = None
        self._chunks: list[dict[str, Any]] = []
        self._metadata: dict[str, Any] | None = None
        self._embedder: SentenceTransformer | None = None
        self._embedder_name: str | None = None
        self._last_load_error: str | None = None

    def load(self, force_embedder: bool = False) -> bool:
        """Load persisted FAISS index, chunks, and metadata from disk."""
        with self._lock:
            self._last_load_error = None
            if not (INDEX_PATH.exists() and CHUNKS_PATH.exists() and METADATA_PATH.exists()):
                self._index = None
                self._chunks = []
                self._metadata = None
                self._last_load_error = (
                    "Vector store not found. Run `python ingest.py` inside backend/ to index KLH_Document.pdf."
                )
                return False

            try:
                index = faiss.read_index(str(INDEX_PATH))
                chunks = json.loads(CHUNKS_PATH.read_text(encoding="utf-8"))
                metadata = json.loads(METADATA_PATH.read_text(encoding="utf-8"))
                if index.ntotal != len(chunks):
                    self._last_load_error = (
                        "Vector index and chunk metadata are out of sync. Please re-index the PDF."
                    )
                    self._index = None
                    self._chunks = []
                    self._metadata = metadata
                    return False

                model_name = metadata.get("embedding_model") or _read_env_config()["embedding_model"]
                if force_embedder or self._embedder is None or self._embedder_name != model_name:
                    self._embedder = SentenceTransformer(model_name)
                    self._embedder_name = model_name

                self._index = index
                self._chunks = chunks
                self._metadata = metadata
                return True
            except Exception as exc:
                self._index = None
                self._chunks = []
                self._metadata = None
                self._last_load_error = f"Failed to load vector store: {type(exc).__name__}"
                return False

    def reindex(self) -> dict[str, Any]:
        """Rebuild the FAISS vector store from KLH_Document.pdf and reload into memory."""
        cfg = _read_env_config()
        model_name = cfg["embedding_model"]
        with self._lock:
            if self._embedder is None or self._embedder_name != model_name:
                self._embedder = SentenceTransformer(model_name)
                self._embedder_name = model_name
            metadata = build_vector_store(
                pdf_path=PDF_PATH,
                embedding_model_name=model_name,
                embedder=self._embedder,
            )
            self._index = faiss.read_index(str(INDEX_PATH))
            self._chunks = json.loads(CHUNKS_PATH.read_text(encoding="utf-8"))
            self._metadata = metadata
            self._last_load_error = None
            return metadata

    @property
    def is_indexed(self) -> bool:
        return self._index is not None and len(self._chunks) > 0 and self._embedder is not None

    def get_status(self) -> dict[str, Any]:
        cfg = _read_env_config()
        pdf_exists = PDF_PATH.exists()
        indexed = self.is_indexed
        meta = self._metadata or {}
        pdf_meta = meta.get("pdf") or {}
        gemini_ready = bool(cfg["gemini_api_key"])

        return {
            "backend_status": "online",
            "knowledge_base_status": "ready" if indexed else "not_indexed",
            "vector_db_status": "connected" if indexed else "missing",
            "vector_db": meta.get("vector_db", "FAISS (IndexFlatIP - Cosine Similarity)"),
            "embedding_model": meta.get("embedding_model") or cfg["embedding_model"],
            "embedding_dimension": meta.get("embedding_dimension"),
            "gemini_configured": gemini_ready,
            "gemini_model": cfg["gemini_model"],
            "ai_system_status": (
                "operational"
                if (indexed and gemini_ready)
                else ("retrieval_only" if indexed else "needs_indexing")
            ),
            "pdf_available": pdf_exists,
            "pdf_filename": PDF_PATH.name if pdf_exists else None,
            "total_pages": pdf_meta.get("total_pages", 0),
            "total_chunks": meta.get("total_chunks", 0),
            "sections_count": pdf_meta.get("sections_count", 0),
            "last_indexing_status": meta.get("last_indexing_status", "never"),
            "indexed_at": meta.get("indexed_at"),
            "similarity_threshold": cfg["similarity_threshold"],
            "top_k": cfg["top_k"],
            "notice": (
                None
                if (indexed and gemini_ready)
                else (
                    self._last_load_error
                    if not indexed
                    else "GEMINI_API_KEY is not configured in backend/.env. Local PDF retrieval is ready, but live AI answer generation requires a valid Gemini API key."
                )
            ),
        }

    def get_document_info(self) -> dict[str, Any]:
        if not self._metadata:
            if not PDF_PATH.exists():
                raise RagServiceError(
                    "KLH_Document.pdf was not found in backend/data/.",
                    status_code=404,
                    error_code="PDF_NOT_FOUND",
                )
            return {
                "status": "not_indexed",
                "last_indexing_status": "never",
                "indexed_at": None,
                "embedding_model": _read_env_config()["embedding_model"],
                "vector_db": "FAISS (IndexFlatIP - Cosine Similarity)",
                "vector_db_status": "missing",
                "total_chunks": 0,
                "chunk_size": None,
                "chunk_overlap": None,
                "pdf": {
                    "filename": PDF_PATH.name,
                    "file_size_bytes": PDF_PATH.stat().st_size,
                    "total_pages": 0,
                    "sections_count": 0,
                    "sections": [],
                },
            }

        return {
            **self._metadata,
            "vector_db_status": "connected" if self.is_indexed else "missing",
        }

    def retrieve(self, query: str, top_k: int | None = None) -> list[dict[str, Any]]:
        """Encode the query and retrieve top-K most similar chunks from FAISS."""
        if not self.is_indexed:
            # Attempt a lazy load in case `ingest.py` was run after the server started
            if not self.load():
                raise RagServiceError(
                    self._last_load_error
                    or "Knowledge base index is not available. Please run ingestion first.",
                    status_code=503,
                    error_code="VECTOR_STORE_MISSING",
                )

        cfg = _read_env_config()
        k = top_k or cfg["top_k"]

        with self._lock:
            assert self._embedder is not None and self._index is not None
            query_vec = self._embedder.encode(
                [query],
                normalize_embeddings=True,
                convert_to_numpy=True,
            ).astype(np.float32)
            # Search slightly wider than k to allow clean deduplication if identical passages appear
            fetch_k = min(max(k * 2, k), int(self._index.ntotal))
            scores, indices = self._index.search(query_vec, fetch_k)

            results: list[dict[str, Any]] = []
            seen_keys: set[tuple[int, str]] = set()
            for raw_score, idx in zip(scores[0], indices[0]):
                if idx < 0 or idx >= len(self._chunks):
                    continue
                chunk = self._chunks[int(idx)]
                score = float(raw_score)
                dedupe_key = (int(chunk["pdf_page"]), chunk["text"][:140])
                if dedupe_key in seen_keys:
                    continue
                seen_keys.add(dedupe_key)

                results.append(
                    {
                        "chunk_id": int(chunk["chunk_id"]),
                        "section": chunk.get("section") or "General Regulations",
                        "pdf_page": int(chunk["pdf_page"]),
                        "document_page": chunk.get("document_page"),
                        "passage": _normalize_excerpt(chunk["text"]),
                        "similarity_score": round(score, 4),
                        "similarity_percent": round(max(0.0, min(1.0, score)) * 100, 1),
                        "confidence": _confidence_label(score),
                        "char_count": int(chunk.get("char_count", len(chunk["text"]))),
                    }
                )
                if len(results) >= k:
                    break

        return results

    def _build_context_block(self, sources: list[dict[str, Any]]) -> str:
        blocks: list[str] = []
        for idx, src in enumerate(sources, start=1):
            doc_page_label = (
                f", Printed Page: {src['document_page']}"
                if src.get("document_page") is not None
                else ""
            )
            blocks.append(
                f"--- EXCERPT {idx} [PDF Page {src['pdf_page']}{doc_page_label} | "
                f"Section: {src['section']} | Similarity: {src['similarity_score']:.4f}] ---\n"
                f"{src['passage']}"
            )
        return "\n\n".join(blocks)

    def _call_gemini(
        self,
        question: str,
        sources: list[dict[str, Any]],
        history: list[dict[str, str]] | None = None,
    ) -> tuple[str, str]:
        cfg = _read_env_config()
        api_key = cfg["gemini_api_key"]
        model_name = cfg["gemini_model"]

        if not api_key:
            raise RagServiceError(
                "Gemini API key is not configured. Add your GEMINI_API_KEY to backend/.env and restart the backend to enable AI answer generation.",
                status_code=503,
                error_code="GEMINI_NOT_CONFIGURED",
                sources=sources,
            )

        context_block = self._build_context_block(sources)

        history_text = ""
        if history:
            recent = history[-4:]
            formatted = []
            for turn in recent:
                role = "Student" if turn.get("role") == "user" else "Assistant"
                content = (turn.get("content") or "").strip()[:450]
                if content:
                    formatted.append(f"{role}: {content}")
            if formatted:
                history_text = (
                    "Recent Conversation Context (use only to resolve references like 'it' or 'that'):\n"
                    + "\n".join(formatted)
                    + "\n\n"
                )

        user_prompt = (
            f"{history_text}"
            f"PDF CONTEXT EXCERPTS:\n{context_block}\n\n"
            f"STUDENT QUESTION:\n{question}\n\n"
            "Answer strictly using the PDF context excerpts above. Remember to cite [PDF Page X] "
            "or start with OUT_OF_SCOPE:: if the document does not support answering this question."
        )

        models_to_try = [model_name]
        fallback_model = cfg.get("gemini_fallback_model")
        if fallback_model and fallback_model != model_name:
            models_to_try.append(fallback_model)

        last_exc: genai_errors.APIError | None = None
        client = genai.Client(api_key=api_key)

        for candidate_idx, candidate_model in enumerate(models_to_try):
            for attempt in range(2 if candidate_idx == 0 else 1):
                try:
                    response = client.models.generate_content(
                        model=candidate_model,
                        contents=user_prompt,
                        config=genai_types.GenerateContentConfig(
                            system_instruction=SYSTEM_INSTRUCTION,
                            temperature=0.1,
                            max_output_tokens=1024,
                        ),
                    )
                    answer_text = (response.text or "").strip()
                    if not answer_text:
                        raise RagServiceError(
                            "Gemini returned an empty response. Please try rephrasing your question.",
                            status_code=502,
                            error_code="GEMINI_EMPTY_RESPONSE",
                        )
                    return answer_text, candidate_model
                except RagServiceError:
                    raise
                except genai_errors.APIError as exc:
                    code = getattr(exc, "code", None)
                    last_exc = exc
                    if code == 503:
                        time.sleep(0.8)
                        continue
                    if code in (401, 403):
                        raise RagServiceError(
                            "Gemini API authentication failed. Please check that GEMINI_API_KEY in backend/.env is valid and active.",
                            status_code=502,
                            error_code="GEMINI_AUTH_ERROR",
                        ) from exc
                    if code == 429:
                        raise RagServiceError(
                            "Gemini API rate limit or quota exceeded. Please wait a moment and try again.",
                            status_code=429,
                            error_code="GEMINI_RATE_LIMIT",
                        ) from exc
                    if code == 404:
                        raise RagServiceError(
                            f"Configured Gemini model '{candidate_model}' was not found. Check GEMINI_MODEL in backend/.env.",
                            status_code=502,
                            error_code="GEMINI_MODEL_NOT_FOUND",
                        ) from exc
                    raise RagServiceError(
                        "Gemini API request failed. Please verify your network connection and API key configuration.",
                        status_code=502,
                        error_code="GEMINI_API_ERROR",
                    ) from exc
                except Exception as exc:
                    raise RagServiceError(
                        "Unable to reach the Gemini AI service right now. Please try again shortly.",
                        status_code=502,
                        error_code="GEMINI_NETWORK_ERROR",
                    ) from exc

        raise RagServiceError(
            f"Gemini model '{model_name}' is temporarily experiencing high demand. Please retry in a few seconds.",
            status_code=503,
            error_code="GEMINI_OVERLOADED",
            sources=sources,
        ) from last_exc

    def ask(
        self,
        question: str,
        history: list[dict[str, str]] | None = None,
    ) -> dict[str, Any]:
        """Run the complete RAG pipeline: retrieve -> threshold check -> generate -> cite."""
        t0 = time.perf_counter()
        cfg = _read_env_config()
        threshold = cfg["similarity_threshold"]

        sources = self.retrieve(question, top_k=cfg["top_k"])
        retrieval_ms = round((time.perf_counter() - t0) * 1000, 1)

        top_score = sources[0]["similarity_score"] if sources else 0.0

        # Layer 1 out-of-scope detection: similarity threshold gate
        if not sources or top_score < threshold:
            total_ms = round((time.perf_counter() - t0) * 1000, 1)
            return {
                "question": question,
                "answer": (
                    "I could not find relevant information in the provided **KLH Academic Rules & Regulations** "
                    "document (`KLH_Document.pdf`) to answer this question.\n\n"
                    "This assistant only answers questions grounded in the indexed university handbook "
                    "(covering admission eligibility, program structure, credits, attendance, grading, "
                    "betterment/supplementary exams, branch change, malpractice penalties, and FAQs). "
                    "Please try rephrasing your question around those academic regulations."
                ),
                "sources": sources[:3],  # Show nearest checked passages honestly with low scores
                "page_numbers": [],
                "source_available": False,
                "is_out_of_scope": True,
                "top_similarity_score": round(top_score, 4),
                "similarity_threshold": threshold,
                "model_used": None,
                "latency_ms": total_ms,
                "retrieval_ms": retrieval_ms,
                "generation_ms": 0.0,
            }

        # Filter out clearly irrelevant tail chunks below threshold for cleaner citations
        relevant_sources = [s for s in sources if s["similarity_score"] >= max(0.20, threshold - 0.05)]
        if not relevant_sources:
            relevant_sources = sources[:3]

        t1 = time.perf_counter()
        raw_answer, model_used = self._call_gemini(question, relevant_sources, history=history)
        generation_ms = round((time.perf_counter() - t1) * 1000, 1)
        total_ms = round((time.perf_counter() - t0) * 1000, 1)

        # Layer 2 out-of-scope detection: strict LLM refusal marker
        is_out_of_scope = raw_answer.startswith(UNAVAILABLE_PREFIX)
        clean_answer = (
            raw_answer[len(UNAVAILABLE_PREFIX) :].strip()
            if is_out_of_scope
            else raw_answer
        )

        # Sort unique cited page numbers cleanly
        page_numbers = (
            []
            if is_out_of_scope
            else sorted({int(s["pdf_page"]) for s in relevant_sources})
        )

        return {
            "question": question,
            "answer": clean_answer,
            "sources": relevant_sources,
            "page_numbers": page_numbers,
            "source_available": not is_out_of_scope,
            "is_out_of_scope": is_out_of_scope,
            "top_similarity_score": round(top_score, 4),
            "similarity_threshold": threshold,
            "model_used": model_used,
            "latency_ms": total_ms,
            "retrieval_ms": retrieval_ms,
            "generation_ms": generation_ms,
        }
