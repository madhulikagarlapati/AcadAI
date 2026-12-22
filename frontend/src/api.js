const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").trim().replace(/\/+$/, "");
const TOKEN_KEY = "acadai_auth_token";

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY) || "";
}

export function setStoredToken(token, rememberMe = true) {
  localStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(TOKEN_KEY);
  if (!token) return;
  if (rememberMe) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    sessionStorage.setItem(TOKEN_KEY, token);
  }
}

export function clearStoredToken() {
  localStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(TOKEN_KEY);
}

async function parseJsonSafe(response) {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { detail: text };
  }
}

export class ApiError extends Error {
  constructor(message, { status = 0, code = "NETWORK_ERROR", sources = null } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.sources = sources;
  }
}

async function request(path, options = {}) {
  const token = getStoredToken();
  const authHeaders = token ? { Authorization: `Bearer ${token}` } : {};
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...authHeaders,
        ...(options.headers || {}),
      },
    });
  } catch {
    throw new ApiError(
      "Cannot reach the AcadAI backend server. Ensure FastAPI is running on http://127.0.0.1:8000.",
      { status: 0, code: "BACKEND_UNREACHABLE" }
    );
  }

  const data = await parseJsonSafe(response);
  if (!response.ok) {
    const message =
      (data && (data.detail || data.message)) ||
      `Request failed with status ${response.status}.`;
    throw new ApiError(message, {
      status: response.status,
      code: (data && data.error) || "HTTP_ERROR",
      sources: (data && data.sources) || null,
    });
  }
  return data;
}

// System & RAG
export function fetchHealth() {
  return request("/");
}

export function fetchStatus() {
  return request("/api/status");
}

export function fetchDocumentInfo() {
  return request("/api/document");
}

export function askAcademicQuestion(question, history = []) {
  return request("/api/ask", {
    method: "POST",
    body: JSON.stringify({
      question,
      history: history.slice(-6).map((m) => ({
        role: m.role,
        content: (m.content || "").slice(0, 1800),
      })),
    }),
  });
}

export function triggerReindex(apiKey = "") {
  const headers = {};
  if (apiKey.trim()) headers["X-API-Key"] = apiKey.trim();
  return request("/api/ingest", { method: "POST", headers });
}

// PDF Viewer & Search
export function searchPdfDocument(query) {
  return request(`/api/pdf/search?q=${encodeURIComponent(query)}`);
}

export function getPdfPageImageUrl(pdfPage, highlight = "") {
  const base = `${API_BASE}/api/pdf/page/${pdfPage}`;
  return highlight && highlight.trim().length >= 2
    ? `${base}?highlight=${encodeURIComponent(highlight.trim())}`
    : base;
}

export function getPdfDocumentUrl(pdfPage = 1) {
  return `${API_BASE}/api/pdf#page=${pdfPage}`;
}

// Auth
export function registerAccount(fullName, email, password) {
  return request("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ full_name: fullName, email, password }),
  });
}

export function loginAccount(email, password, rememberMe = false) {
  return request("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password, remember_me: rememberMe }),
  });
}

export function logoutAccount() {
  return request("/api/auth/logout", { method: "POST" });
}

export function fetchCurrentUser() {
  return request("/api/auth/me");
}

export function updateProfile(payload) {
  return request("/api/auth/profile", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function changePassword(currentPassword, newPassword) {
  return request("/api/auth/change-password", {
    method: "POST",
    body: JSON.stringify({
      current_password: currentPassword,
      new_password: newPassword,
    }),
  });
}

export function requestPasswordReset(email) {
  return request("/api/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

// Persisted Conversations
export function fetchConversations() {
  return request("/api/conversations");
}

export function persistConversation(id, title, messages) {
  return request(`/api/conversations/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify({ title, messages }),
  });
}

export function deleteRemoteConversation(id) {
  return request(`/api/conversations/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function clearAllRemoteConversations() {
  return request("/api/conversations", { method: "DELETE" });
}

// Saved Answers
export function fetchSavedAnswers() {
  return request("/api/saved");
}

export function saveAnswerBookmark(item) {
  return request("/api/saved", {
    method: "POST",
    body: JSON.stringify(item),
  });
}

export function deleteSavedAnswerBookmark(id) {
  return request(`/api/saved/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}
