"""
Secure SQLite-backed authentication, user profiles, conversations, and saved answers
for AcadAI. Uses Python standard library only (no extra dependencies).

Security practices:
- Passwords hashed with PBKDF2-HMAC-SHA256 (210,000 iterations) + unique 16-byte random salt.
- Constant-time hash comparison via hmac.compare_digest.
- Session tokens are cryptographically random (32 bytes, URL-safe) and stored ONLY as SHA-256 hashes.
- Server-side session revocation on logout and automatic expiry enforcement.
- Zero plain-text passwords or secrets ever returned to the client.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import os
import secrets
import sqlite3
import threading
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

_DEFAULT_DB_PATH = Path(__file__).resolve().parent / "data" / "acadai.db"
DB_PATH = Path(os.getenv("AUTH_DB_PATH") or str(_DEFAULT_DB_PATH))
PBKDF2_ITERATIONS = 210_000

_db_lock = threading.Lock()


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _utc_iso(dt: datetime | None = None) -> str:
    return (dt or _utc_now()).isoformat()


def _connect() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db() -> None:
    """Create database tables if they do not already exist."""
    with _db_lock:
        conn = _connect()
        try:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS users (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    full_name TEXT NOT NULL,
                    email TEXT NOT NULL UNIQUE,
                    password_hash TEXT NOT NULL,
                    salt TEXT NOT NULL,
                    department TEXT DEFAULT 'Artificial Intelligence & Data Science',
                    program TEXT DEFAULT 'B.Tech. (Y25)',
                    student_id TEXT DEFAULT '',
                    theme_preference TEXT DEFAULT 'dark',
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS sessions (
                    token_hash TEXT PRIMARY KEY,
                    user_id INTEGER NOT NULL,
                    remember_me INTEGER NOT NULL DEFAULT 0,
                    expires_at TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS conversations (
                    id TEXT PRIMARY KEY,
                    user_id INTEGER NOT NULL,
                    title TEXT NOT NULL,
                    messages_json TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS saved_answers (
                    id TEXT PRIMARY KEY,
                    user_id INTEGER NOT NULL,
                    question TEXT NOT NULL,
                    answer TEXT NOT NULL,
                    sources_json TEXT NOT NULL,
                    page_numbers_json TEXT NOT NULL,
                    model_used TEXT DEFAULT '',
                    created_at TEXT NOT NULL,
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS password_reset_requests (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    email TEXT NOT NULL,
                    requested_at TEXT NOT NULL
                );
                """
            )
            conn.commit()
        finally:
            conn.close()


def hash_password(password: str, salt_hex: str | None = None) -> tuple[str, str]:
    salt = bytes.fromhex(salt_hex) if salt_hex else secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt,
        PBKDF2_ITERATIONS,
    )
    return digest.hex(), salt.hex()


def verify_password(password: str, stored_hash: str, salt_hex: str) -> bool:
    computed, _ = hash_password(password, salt_hex=salt_hex)
    return hmac.compare_digest(computed, stored_hash)


def _hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def _serialize_user(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": int(row["id"]),
        "full_name": row["full_name"],
        "email": row["email"],
        "department": row["department"] or "Artificial Intelligence & Data Science",
        "program": row["program"] or "B.Tech. (Y25)",
        "student_id": row["student_id"] or "",
        "theme_preference": row["theme_preference"] or "dark",
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


def _issue_session(conn: sqlite3.Connection, user_id: int, remember_me: bool) -> tuple[str, str]:
    raw_token = secrets.token_urlsafe(32)
    token_hash = _hash_token(raw_token)
    now = _utc_now()
    ttl = timedelta(days=30) if remember_me else timedelta(hours=24)
    expires_at = _utc_iso(now + ttl)
    conn.execute(
        """
        INSERT INTO sessions (token_hash, user_id, remember_me, expires_at, created_at)
        VALUES (?, ?, ?, ?, ?)
        """,
        (token_hash, user_id, 1 if remember_me else 0, expires_at, _utc_iso(now)),
    )
    return raw_token, expires_at


def register_user(full_name: str, email: str, password: str) -> dict[str, Any]:
    normalized_email = email.strip().lower()
    pw_hash, salt_hex = hash_password(password)
    now = _utc_iso()

    with _db_lock:
        conn = _connect()
        try:
            existing = conn.execute(
                "SELECT id FROM users WHERE email = ?", (normalized_email,)
            ).fetchone()
            if existing:
                raise ValueError("An account with this email already exists.")

            cur = conn.execute(
                """
                INSERT INTO users (full_name, email, password_hash, salt, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (full_name.strip(), normalized_email, pw_hash, salt_hex, now, now),
            )
            user_id = int(cur.lastrowid)
            token, expires_at = _issue_session(conn, user_id, remember_me=True)
            row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
            conn.commit()
            return {
                "token": token,
                "expires_at": expires_at,
                "user": _serialize_user(row),
            }
        finally:
            conn.close()


def authenticate_user(email: str, password: str, remember_me: bool = False) -> dict[str, Any] | None:
    normalized_email = email.strip().lower()
    with _db_lock:
        conn = _connect()
        try:
            row = conn.execute(
                "SELECT * FROM users WHERE email = ?", (normalized_email,)
            ).fetchone()
            if not row:
                return None
            if not verify_password(password, row["password_hash"], row["salt"]):
                return None

            # Clean up expired sessions for this user opportunistically
            conn.execute(
                "DELETE FROM sessions WHERE user_id = ? AND expires_at < ?",
                (int(row["id"]), _utc_iso()),
            )
            token, expires_at = _issue_session(conn, int(row["id"]), remember_me=remember_me)
            conn.commit()
            return {
                "token": token,
                "expires_at": expires_at,
                "user": _serialize_user(row),
            }
        finally:
            conn.close()


def get_user_by_token(raw_token: str | None) -> dict[str, Any] | None:
    if not raw_token:
        return None
    token_hash = _hash_token(raw_token.strip())
    with _db_lock:
        conn = _connect()
        try:
            row = conn.execute(
                """
                SELECT u.*, s.expires_at AS session_expires_at
                FROM sessions s
                JOIN users u ON u.id = s.user_id
                WHERE s.token_hash = ?
                """,
                (token_hash,),
            ).fetchone()
            if not row:
                return None
            if row["session_expires_at"] < _utc_iso():
                conn.execute("DELETE FROM sessions WHERE token_hash = ?", (token_hash,))
                conn.commit()
                return None
            return _serialize_user(row)
        finally:
            conn.close()


def revoke_token(raw_token: str | None) -> None:
    if not raw_token:
        return
    token_hash = _hash_token(raw_token.strip())
    with _db_lock:
        conn = _connect()
        try:
            conn.execute("DELETE FROM sessions WHERE token_hash = ?", (token_hash,))
            conn.commit()
        finally:
            conn.close()


def update_user_profile(
    user_id: int,
    full_name: str | None = None,
    department: str | None = None,
    program: str | None = None,
    student_id: str | None = None,
    theme_preference: str | None = None,
) -> dict[str, Any] | None:
    now = _utc_iso()
    with _db_lock:
        conn = _connect()
        try:
            row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
            if not row:
                return None
            conn.execute(
                """
                UPDATE users
                SET full_name = ?, department = ?, program = ?, student_id = ?, theme_preference = ?, updated_at = ?
                WHERE id = ?
                """,
                (
                    (full_name.strip() if full_name is not None else row["full_name"]),
                    (department.strip() if department is not None else row["department"]),
                    (program.strip() if program is not None else row["program"]),
                    (student_id.strip() if student_id is not None else row["student_id"]),
                    (theme_preference if theme_preference in ("dark", "light") else row["theme_preference"]),
                    now,
                    user_id,
                ),
            )
            updated = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
            conn.commit()
            return _serialize_user(updated)
        finally:
            conn.close()


def change_user_password(user_id: int, current_password: str, new_password: str) -> bool:
    with _db_lock:
        conn = _connect()
        try:
            row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
            if not row:
                return False
            if not verify_password(current_password, row["password_hash"], row["salt"]):
                return False
            new_hash, new_salt = hash_password(new_password)
            conn.execute(
                "UPDATE users SET password_hash = ?, salt = ?, updated_at = ? WHERE id = ?",
                (new_hash, new_salt, _utc_iso(), user_id),
            )
            conn.commit()
            return True
        finally:
            conn.close()


def record_password_reset_request(email: str) -> None:
    with _db_lock:
        conn = _connect()
        try:
            conn.execute(
                "INSERT INTO password_reset_requests (email, requested_at) VALUES (?, ?)",
                (email.strip().lower(), _utc_iso()),
            )
            conn.commit()
        finally:
            conn.close()


# ---------------------------------------------------------------------------
# Per-User Conversations
# ---------------------------------------------------------------------------


def list_conversations(user_id: int) -> list[dict[str, Any]]:
    with _db_lock:
        conn = _connect()
        try:
            rows = conn.execute(
                """
                SELECT id, title, messages_json, created_at, updated_at
                FROM conversations
                WHERE user_id = ?
                ORDER BY updated_at DESC
                LIMIT 50
                """,
                (user_id,),
            ).fetchall()
            return [
                {
                    "id": r["id"],
                    "title": r["title"],
                    "messages": json.loads(r["messages_json"]),
                    "createdAt": r["created_at"],
                    "updatedAt": r["updated_at"],
                }
                for r in rows
            ]
        finally:
            conn.close()


def upsert_conversation(
    user_id: int,
    conv_id: str,
    title: str,
    messages: list[dict[str, Any]],
) -> dict[str, Any]:
    now = _utc_iso()
    messages_json = json.dumps(messages, ensure_ascii=False)
    with _db_lock:
        conn = _connect()
        try:
            existing = conn.execute(
                "SELECT id, created_at FROM conversations WHERE id = ? AND user_id = ?",
                (conv_id, user_id),
            ).fetchone()
            created_at = existing["created_at"] if existing else now
            if existing:
                conn.execute(
                    """
                    UPDATE conversations
                    SET title = ?, messages_json = ?, updated_at = ?
                    WHERE id = ? AND user_id = ?
                    """,
                    (title[:120], messages_json, now, conv_id, user_id),
                )
            else:
                conn.execute(
                    """
                    INSERT INTO conversations (id, user_id, title, messages_json, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (conv_id, user_id, title[:120], messages_json, created_at, now),
                )
            conn.commit()
            return {
                "id": conv_id,
                "title": title[:120],
                "messages": messages,
                "createdAt": created_at,
                "updatedAt": now,
            }
        finally:
            conn.close()


def delete_conversation(user_id: int, conv_id: str) -> bool:
    with _db_lock:
        conn = _connect()
        try:
            cur = conn.execute(
                "DELETE FROM conversations WHERE id = ? AND user_id = ?",
                (conv_id, user_id),
            )
            conn.commit()
            return cur.rowcount > 0
        finally:
            conn.close()


def clear_conversations(user_id: int) -> None:
    with _db_lock:
        conn = _connect()
        try:
            conn.execute("DELETE FROM conversations WHERE user_id = ?", (user_id,))
            conn.commit()
        finally:
            conn.close()


# ---------------------------------------------------------------------------
# Per-User Saved Answers
# ---------------------------------------------------------------------------


def list_saved_answers(user_id: int) -> list[dict[str, Any]]:
    with _db_lock:
        conn = _connect()
        try:
            rows = conn.execute(
                """
                SELECT id, question, answer, sources_json, page_numbers_json, model_used, created_at
                FROM saved_answers
                WHERE user_id = ?
                ORDER BY created_at DESC
                LIMIT 100
                """,
                (user_id,),
            ).fetchall()
            return [
                {
                    "id": r["id"],
                    "question": r["question"],
                    "answer": r["answer"],
                    "sources": json.loads(r["sources_json"]),
                    "page_numbers": json.loads(r["page_numbers_json"]),
                    "model_used": r["model_used"] or "",
                    "created_at": r["created_at"],
                }
                for r in rows
            ]
        finally:
            conn.close()


def save_answer(
    user_id: int,
    question: str,
    answer: str,
    sources: list[dict[str, Any]],
    page_numbers: list[int],
    model_used: str = "",
) -> dict[str, Any]:
    item_id = secrets.token_hex(8)
    now = _utc_iso()
    with _db_lock:
        conn = _connect()
        try:
            conn.execute(
                """
                INSERT INTO saved_answers (id, user_id, question, answer, sources_json, page_numbers_json, model_used, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    item_id,
                    user_id,
                    question[:600],
                    answer,
                    json.dumps(sources, ensure_ascii=False),
                    json.dumps(page_numbers),
                    model_used[:80],
                    now,
                ),
            )
            conn.commit()
            return {
                "id": item_id,
                "question": question[:600],
                "answer": answer,
                "sources": sources,
                "page_numbers": page_numbers,
                "model_used": model_used[:80],
                "created_at": now,
            }
        finally:
            conn.close()


def delete_saved_answer(user_id: int, item_id: str) -> bool:
    with _db_lock:
        conn = _connect()
        try:
            cur = conn.execute(
                "DELETE FROM saved_answers WHERE id = ? AND user_id = ?",
                (item_id, user_id),
            )
            conn.commit()
            return cur.rowcount > 0
        finally:
            conn.close()
