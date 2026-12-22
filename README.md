# AcadAI — KLH AI Academic Rules Assistant

A premium dark-glassmorphism Retrieval-Augmented Generation (RAG) SaaS platform that helps students query **Koneru Lakshmaiah Education Foundation's** official academic handbook (`KLH_Document.pdf`) in natural language, returning strictly grounded answers powered by **FAISS semantic retrieval** and **Google Gemini**, complete with **secure user authentication**, **synced chat history & saved answers**, **Smart Source Cards**, **live highlighted PDF page viewing**, and **two-layer out-of-scope detection**.

---

## Key Features

- **Secure Authentication & Account Sync (`backend/auth.py`):** Real SQLite-backed registration, login, remember-me sessions (`30d` / `24h`), show/hide password, password strength meter, profile editing, password change, forgot-password request logging, and server-side session revocation on logout. Passwords are hashed with **PBKDF2-HMAC-SHA256 (210,000 iterations + per-user random salt)**; session tokens are stored only as SHA-256 hashes.
- **Premium Dark Glassmorphism UI + Official KLH Logo:** Midnight navy canvas with fluid ambient orbs, translucent frosted cards, indigo/purple/cyan accents, Light Studio theme toggle, reduced-motion accessibility, and responsive mobile drawer.
- **Collapsible Navigation Sidebar:** Dashboard, Ask AcadAI, Academic Regulations, Chat History, Saved Answers, Profile, Settings, and Logout — with smooth collapse and tooltips when collapsed.
- **AI Academic Command Center (Dashboard):** Personalized welcome, large glowing question input, suggested academic questions, recently asked questions, recent conversations, and live PDF/chunk/section stats from the backend.
- **Advanced AI Chat Interface:** Typing indicator, RAG pipeline skeletons, Copy, **Save Answer** bookmarking, **Regenerate Answer**, **Clear Conversation**, **New Chat**, **Suggested Follow-ups**, `Enter` / `Shift+Enter`, and `Ctrl+K` command search.
- **Smart Source Cards & Highlighted PDF Viewer:** Every AI response displays real source cards with document name, section title, PDF page number, extracted snippet, cosine similarity bar, **View source** modal, and **Open PDF**. The Academic Regulations page adds a full interactive **PDF viewer**, page jump controls, and **real full-text PDF search with live page highlighting** (`GET /api/pdf/search` + `GET /api/pdf/page/{n}?highlight=...`).
- **Out-of-Scope Detection:** Two-layer guardrail (FAISS similarity threshold gate + strict Gemini `OUT_OF_SCOPE::` grounding prompt).

---

## Architecture

```text
React + Vite Frontend (port 5173)
        │  REST / JSON (Vite proxy -> /api)
        ▼
FastAPI Backend (port 8000)
   ├── GET  /                  Health check
   ├── GET  /api/status        Backend, FAISS, and Gemini status
   ├── GET  /api/document      PDF metadata & indexing statistics
   ├── POST /api/ask           Full RAG pipeline (retrieve -> gate -> Gemini -> cite)
   ├── POST /api/ingest        Safe document re-indexing (X-API-Key or localhost)
   ├── GET  /api/pdf           Original KLH_Document.pdf stream
   └── GET  /api/pdf/page/{n}  Live PNG render of PDF page n
        │
        ├── Local Embeddings: sentence-transformers/all-MiniLM-L6-v2 (384-dim, L2-normalized)
        ├── Vector Store:     FAISS IndexFlatIP (exact cosine similarity)
        └── LLM Generation:   Google Gemini API (google-genai SDK, gemini-3.1-flash-lite)
```

---

## Project Structure

```text
HACK/
├── frontend/
│   ├── src/
│   │   ├── components/       # Sidebar, SourceCard, SourceModal, CommandPalette, MessageBubble, etc.
│   │   ├── pages/            # AssistantPage, DashboardPage, DocumentPage
│   │   ├── assets/
│   │   ├── api.js            # FastAPI client wrapper
│   │   ├── constants.js      # 10 sample academic questions & out-of-scope demos
│   │   ├── App.jsx
│   │   ├── App.css
│   │   ├── index.css
│   │   └── main.jsx
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
├── backend/
│   ├── data/
│   │   └── KLH_Document.pdf  # Original 28-page university handbook
│   ├── vector_store/         # Generated FAISS index, chunks.json, metadata.json
│   ├── main.py               # FastAPI server & API routes
│   ├── rag.py                # Retrieval, out-of-scope gating, and Gemini generation
│   ├── ingest.py             # PDF extraction, section-aware chunking, embedding, FAISS build
│   ├── requirements.txt
│   └── .env.example          # Environment variable template (no real secrets)
├── TECHNICAL_EXPLANATION.md  # Concise 1-page RAG technical brief
├── README.md
└── .gitignore
```

---

## Setup Instructions (Beginner-Friendly)

### 1. Prerequisites
- **Python 3.10+** (tested on Python 3.14)
- **Node.js 18+** and **npm**
- A **Google Gemini API Key** (free tier available from [Google AI Studio](https://aistudio.google.com/apikey))

### 2. Backend Installation
```powershell
cd HACK\backend
pip install -r requirements.txt
```
*(Optional: install CPU-only PyTorch first on Windows to keep downloads smaller:)*
```powershell
pip install --extra-index-url https://download.pytorch.org/whl/cpu torch
pip install -r requirements.txt
```

### 3. Environment Variables
Copy `.env.example` to `.env` inside `backend/`:
```powershell
Copy-Item .env.example .env
```
Open `backend\.env` and set your real Gemini API key:
```env
GEMINI_API_KEY=AIza...your_real_key_here
GEMINI_MODEL=gemini-3.1-flash-lite
INGEST_API_KEY=optional_secret_for_reindex
EMBEDDING_MODEL=sentence-transformers/all-MiniLM-L6-v2
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
TOP_K=6
SIMILARITY_THRESHOLD=0.28
CHUNK_SIZE=900
CHUNK_OVERLAP=180
```
> **Security Note:** `.env` is listed in `.gitignore`. Never commit real API keys to Git.

### 4. Ingest the PDF into FAISS
```powershell
cd HACK\backend
python ingest.py
```
This parses `backend/data/KLH_Document.pdf`, chunks it with section awareness, computes 384-dim embeddings locally, and writes:
- `backend/vector_store/klh.faiss`
- `backend/vector_store/chunks.json`
- `backend/vector_store/metadata.json`

### 5. Start the Backend Server
```powershell
cd HACK\backend
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```
Verify at `http://127.0.0.1:8000/` or interactive Swagger docs at `http://127.0.0.1:8000/docs`.

### 6. Start the Frontend Server
Open a second terminal:
```powershell
cd HACK\frontend
npm install
npm run dev
```
Open `http://localhost:5173` in your browser!

---

## API Documentation

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/` | Backend health check (`service`, `status`, `version`, `indexed`). |
| `GET` | `/health` | Dedicated Render health-check endpoint (`status`, `indexed`, `pdf_available`). |
| `GET` | `/api/status` | Live status of backend, FAISS vector store, embedding model, Gemini configuration, pages, chunks, and thresholds. |
| `GET` | `/api/document` | PDF metadata, page count, detected sections, chunk settings, embedding dimension, and last indexing status. |
| `POST` | `/api/ask` | Accepts `{ "question": "...", "history": [...] }`. Runs FAISS retrieval, similarity gating, and Gemini generation. Returns `answer`, `sources`, `page_numbers`, `source_available`, `is_out_of_scope`, `top_similarity_score`, and timing metrics. |
| `POST` | `/api/ingest` | Safely rebuilds the FAISS index from `KLH_Document.pdf`. Requires `X-API-Key` header if `INGEST_API_KEY` is configured; otherwise restricted to `localhost`. |
| `GET` | `/api/pdf` | Streams the original `KLH_Document.pdf` inline. |
| `GET` | `/api/pdf/page/{n}` | Renders PDF page `n` (1-indexed) as a crisp PNG image. Supports `?highlight=term` to highlight matching text live on the page. |
| `GET` | `/api/pdf/search?q=...` | Full-text case-insensitive search across all pages of `KLH_Document.pdf`, returning matched page numbers, hit counts, and snippets. |
| `POST` | `/api/auth/register` | Creates a student account (PBKDF2-HMAC-SHA256 + random salt) and issues a session token. |
| `POST` | `/api/auth/login` | Authenticates user credentials (`remember_me`: 30d vs. 24h session). |
| `POST` | `/api/auth/logout` | Revokes the active session token server-side in SQLite. |
| `GET` | `/api/auth/me` | Returns the authenticated student's profile. |
| `PUT` | `/api/auth/profile` | Updates full name, student ID, department, program, or theme preference. |
| `POST` | `/api/auth/change-password` | Verifies current password and updates hash securely. |
| `POST` | `/api/auth/forgot-password` | Logs a password reset request without leaking whether an email exists. |
| `GET/PUT/DELETE` | `/api/conversations` | Per-user synced chat history CRUD. |
| `GET/POST/DELETE` | `/api/saved` | Per-user bookmarked Saved Answers CRUD. |

---

## Known Limitations

- **Gemini API Key Required for Generation:** Local FAISS retrieval, source cards, and PDF previews work offline once indexed, but live natural-language synthesis requires a valid `GEMINI_API_KEY` in `backend/.env`.
- **Single Handbook Scope:** Currently indexes `KLH_Document.pdf` (28 pages, Y25 B.Tech. AI & Data Science). Questions outside this document (e.g., hostel mess menus, fee schedules, exam dates, or general trivia) intentionally return an *unavailable* response.
- **Session-Only Chat History:** Conversations are stored in browser `sessionStorage` so they stay clean per session and clear when the tab is closed.
- **Embedded Image Tables:** Tables rendered as images inside PDF pages 4 and 15 are supplemented with verified transcriptions in `ingest.py`. If the PDF is replaced with a different handbook containing image-only tables, OCR (e.g., Tesseract or Vision LLM) should be added.
- **Printed vs. PDF Page Offset:** In `KLH_Document.pdf`, PDF Page 1 corresponds to printed header page 2 (`printed = pdf_page + 1`). Both numbers are tracked and displayed clearly.

---

## Production Deployment (GitHub + Render + Vercel)

### 1. Push Code to GitHub
```powershell
cd C:\MB\HACK
git push -u origin main
```
Verify on GitHub that `.env`, `backend/data/acadai.db`, `node_modules/`, and `frontend/dist/` are **not** present, while `backend/data/KLH_Document.pdf`, `backend/vector_store/`, `render.yaml`, and `frontend/vercel.json` **are** present.

### 2. Deploy Backend on Render
1. Go to [dashboard.render.com](https://dashboard.render.com) → **New +** → **Web Service** (or **Blueprint** to auto-read `render.yaml`).
2. Connect `https://github.com/madhulikagarlapati/AcadAI`.
3. Configure:
   - **Root Directory:** `backend`
   - **Runtime:** `Python 3` (`PYTHON_VERSION=3.11.9` via `.python-version`)
   - **Build Command:** `pip install --upgrade pip && pip install -r requirements.txt`
   - **Start Command:** `uvicorn main:app --host 0.0.0.0 --port $PORT`
   - **Health Check Path:** `/health`
   - **Instance Plan:** **Starter (512+ MB RAM recommended; PyTorch + `all-MiniLM-L6-v2` may exceed Free Tier memory on cold starts)**
4. Add Environment Variables (never commit values):
   - `GEMINI_API_KEY` *(your secret key)*
   - `GEMINI_MODEL` = `gemini-3.1-flash-lite`
   - `GEMINI_FALLBACK_MODEL` = `gemini-3.5-flash-lite`
   - `EMBEDDING_MODEL` = `sentence-transformers/all-MiniLM-L6-v2`
   - `SIMILARITY_THRESHOLD` = `0.28`
   - `TOP_K` = `6`
   - `AUTO_INGEST_ON_STARTUP` = `true`
   - `INGEST_API_KEY` = *(strong random secret)*
   - `CORS_ORIGINS` = `https://<your-app>.vercel.app` *(update once Vercel URL is issued)*
   - `CORS_ORIGIN_REGEX` = `https://.*\.vercel\.app`
   - `AUTH_DB_PATH` = `/tmp/acadai.db` *(or `/var/data/acadai.db` if attaching a Render Persistent Disk)*
   - `HF_HOME` = `/tmp/huggingface`
5. Click **Deploy Web Service** and copy your live URL (e.g. `https://acadai-backend.onrender.com`).

> **Note on Persistence:** `backend/vector_store/` (`klh.faiss`, `chunks.json`, `metadata.json` ≈ 371 KB) is tracked in Git so Render boots immediately with a ready index. If missing, `AUTO_INGEST_ON_STARTUP=true` rebuilds it automatically from `KLH_Document.pdf`. For persistent user accounts/history across redeploys, attach a Render Persistent Disk at `/var/data` and set `AUTH_DB_PATH=/var/data/acadai.db`.

### 3. Deploy Frontend on Vercel
1. Go to [vercel.com/new](https://vercel.com/new) and import `https://github.com/madhulikagarlapati/AcadAI`.
2. Configure:
   - **Root Directory:** `frontend`
   - **Framework Preset:** `Vite`
   - **Install Command:** `npm install`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Add Environment Variable:
   - `VITE_API_BASE_URL` = `https://<your-render-service>.onrender.com` *(no trailing slash; **never** add `GEMINI_API_KEY` to Vercel!)*
4. Click **Deploy**.
5. Copy the live Vercel URL and add it to Render's `CORS_ORIGINS`, then redeploy/restart Render.
