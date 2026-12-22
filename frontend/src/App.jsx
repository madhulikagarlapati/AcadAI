import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Menu, Moon, Search, Sun } from "lucide-react";
import {
  askAcademicQuestion,
  changePassword,
  clearAllRemoteConversations,
  clearStoredToken,
  deleteRemoteConversation,
  deleteSavedAnswerBookmark,
  fetchConversations,
  fetchCurrentUser,
  fetchDocumentInfo,
  fetchSavedAnswers,
  fetchStatus,
  getStoredToken,
  logoutAccount,
  persistConversation,
  saveAnswerBookmark,
  triggerReindex,
  updateProfile,
} from "./api";
import Sidebar from "./components/Sidebar";
import SourceModal from "./components/SourceModal";
import CommandPalette from "./components/CommandPalette";
import ToastContainer from "./components/ToastContainer";
import AuthPage from "./pages/AuthPage";
import DashboardPage from "./pages/DashboardPage";
import AssistantPage from "./pages/AssistantPage";
import DocumentPage from "./pages/DocumentPage";
import HistoryPage from "./pages/HistoryPage";
import SavedAnswersPage from "./pages/SavedAnswersPage";
import ProfilePage from "./pages/ProfilePage";
import SettingsPage from "./pages/SettingsPage";
import useVoiceAssistant from "./hooks/useVoiceAssistant";

const THEME_KEY = "acadai_theme";

function makeId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function App() {
  const [theme, setTheme] = useState(() => localStorage.getItem(THEME_KEY) || "dark");
  const [authChecking, setAuthChecking] = useState(true);
  const [user, setUser] = useState(null);

  const [activeView, setActiveView] = useState("dashboard");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [sessions, setSessions] = useState([]);
  const [savedItems, setSavedItems] = useState([]);
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [loadingStage, setLoadingStage] = useState("retrieving");

  const [status, setStatus] = useState(null);
  const [docInfo, setDocInfo] = useState(null);
  const [backendError, setBackendError] = useState(null);
  const [isReindexing, setIsReindexing] = useState(false);

  const [selectedSource, setSelectedSource] = useState(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [toasts, setToasts] = useState([]);

  const addToast = useCallback((message, type = "info") => {
    const id = makeId();
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const voice = useVoiceAssistant({ onNotify: addToast });

  const copyToClipboard = useCallback(
    async (text, msg = "Copied to clipboard.") => {
      try {
        await navigator.clipboard.writeText(text);
        addToast(msg, "success");
      } catch {
        addToast("Could not access clipboard.", "error");
      }
    },
    [addToast]
  );

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && user) {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [user]);

  const loadBackendData = useCallback(async () => {
    try {
      const [statusData, docData] = await Promise.all([
        fetchStatus(),
        fetchDocumentInfo(),
      ]);
      setStatus(statusData);
      setDocInfo(docData);
      setBackendError(null);
    } catch (err) {
      setBackendError(err?.message || "Unable to connect to the AcadAI backend.");
    }
  }, []);

  const loadUserWorkspace = useCallback(async () => {
    try {
      const [convRes, savedRes] = await Promise.all([
        fetchConversations(),
        fetchSavedAnswers(),
      ]);
      setSessions(convRes.conversations || []);
      setSavedItems(savedRes.items || []);
    } catch {
      // Keep empty workspace if fetch fails
    }
  }, []);

  // Validate stored token on initial boot
  useEffect(() => {
    let active = true;
    (async () => {
      await loadBackendData();
      const token = getStoredToken();
      if (!token) {
        if (active) setAuthChecking(false);
        return;
      }
      try {
        const res = await fetchCurrentUser();
        if (!active) return;
        setUser(res.user);
        if (res.user?.theme_preference) {
          setTheme(res.user.theme_preference);
        }
        await loadUserWorkspace();
      } catch {
        clearStoredToken();
        if (active) setUser(null);
      } finally {
        if (active) setAuthChecking(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [loadBackendData, loadUserWorkspace]);

  const handleAuthSuccess = async (authenticatedUser) => {
    setUser(authenticatedUser);
    if (authenticatedUser?.theme_preference) {
      setTheme(authenticatedUser.theme_preference);
    }
    setActiveView("dashboard");
    await Promise.all([loadBackendData(), loadUserWorkspace()]);
    addToast(`Welcome back, ${authenticatedUser.full_name.split(" ")[0]}!`, "success");
  };

  const handleLogout = async () => {
    voice.stopSpeaking();
    voice.cancelListening();
    try {
      await logoutAccount();
    } catch {
      // Always clear local token even if server unreachable
    }
    clearStoredToken();
    setUser(null);
    setSessions([]);
    setSavedItems([]);
    setActiveSessionId(null);
    setInput("");
    addToast("Signed out securely.", "info");
  };

  const handleSetTheme = async (nextTheme) => {
    setTheme(nextTheme);
    if (user) {
      try {
        const res = await updateProfile({ theme_preference: nextTheme });
        setUser(res.user);
      } catch {
        // Local theme still applied
      }
    }
  };

  const handleUpdateProfile = async (payload) => {
    const res = await updateProfile(payload);
    setUser(res.user);
    addToast("Profile updated successfully.", "success");
  };

  const handleChangePassword = async (currentPassword, newPassword) => {
    await changePassword(currentPassword, newPassword);
    addToast("Password changed successfully.", "success");
  };

  const activeSession = sessions.find((s) => s.id === activeSessionId) || null;
  const activeMessages = activeSession?.messages || [];

  const savedKeys = useMemo(() => {
    const set = new Set();
    savedItems.forEach((item) => {
      set.add(`${item.question}::${(item.answer || "").slice(0, 80)}`);
    });
    return set;
  }, [savedItems]);

  const recentQueries = useMemo(() => {
    const list = [];
    sessions.forEach((s) => {
      s.messages.forEach((m, idx) => {
        if (m.role === "user") {
          const nextMsg = s.messages[idx + 1];
          list.push({
            question: m.content,
            timestamp: m.timestamp || s.updatedAt,
            status: nextMsg?.isError
              ? "error"
              : nextMsg?.is_out_of_scope
                ? "oos"
                : "grounded",
            pages: nextMsg?.page_numbers || [],
          });
        }
      });
    });
    return list.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  }, [sessions]);

  const handleNewChat = () => {
    setActiveSessionId(null);
    setActiveView("assistant");
    setInput("");
  };

  const handleSelectSession = (id) => {
    setActiveSessionId(id);
    setActiveView("assistant");
  };

  const handleDeleteSession = async (id) => {
    setSessions((prev) => prev.filter((s) => s.id !== id));
    if (activeSessionId === id) setActiveSessionId(null);
    try {
      await deleteRemoteConversation(id);
      addToast("Conversation deleted.", "info");
    } catch {
      // ignore
    }
  };

  const handleClearAllConversations = async () => {
    setSessions([]);
    setActiveSessionId(null);
    try {
      await clearAllRemoteConversations();
      addToast("All conversations cleared.", "info");
    } catch {
      addToast("Could not clear remote history.", "error");
    }
  };

  const handleClearCurrentChat = () => {
    if (activeSessionId) {
      handleDeleteSession(activeSessionId);
    } else {
      setInput("");
    }
  };

  const syncConversation = (convId, title, messages) => {
    persistConversation(convId, title, messages).catch(() => {
      // Keep working smoothly even if background sync fails
    });
  };

  const handleAsk = async (rawQuestion, { replaceLast = false, viaVoice = false } = {}) => {
    const question = (rawQuestion || "").trim();
    if (question.length < 3 || isLoading) return;

    setActiveView("assistant");
    setInput("");

    const now = new Date().toISOString();
    let targetSessionId = activeSessionId;
    let targetTitle = activeSession?.title || (question.length > 52 ? `${question.slice(0, 52)}…` : question);
    let baseMessages = activeMessages;

    if (replaceLast && baseMessages.length >= 2) {
      baseMessages = baseMessages.slice(0, -1);
    }

    let nextMessages;
    let historyForApi = baseMessages;

    if (replaceLast) {
      nextMessages = [...baseMessages];
      historyForApi = baseMessages.slice(0, -1);
    } else {
      const userMsg = {
        id: makeId(),
        role: "user",
        content: question,
        timestamp: now,
      };
      if (!targetSessionId) {
        targetSessionId = makeId();
        targetTitle = question.length > 52 ? `${question.slice(0, 52)}…` : question;
        historyForApi = [];
        nextMessages = [userMsg];
        setActiveSessionId(targetSessionId);
        setSessions((prev) => [
          { id: targetSessionId, title: targetTitle, messages: nextMessages, createdAt: now, updatedAt: now },
          ...prev,
        ]);
      } else {
        nextMessages = [...baseMessages, userMsg];
        setSessions((prev) =>
          prev.map((s) =>
            s.id === targetSessionId ? { ...s, updatedAt: now, messages: nextMessages } : s
          )
        );
      }
    }

    setIsLoading(true);
    setLoadingStage("retrieving");
    const stageTimer = setTimeout(() => setLoadingStage("generating"), 320);

    try {
      const data = await askAcademicQuestion(question, historyForApi);
      const aiMsg = {
        id: makeId(),
        role: "assistant",
        content: data.answer,
        sources: data.sources || [],
        page_numbers: data.page_numbers || [],
        source_available: data.source_available,
        is_out_of_scope: data.is_out_of_scope,
        top_similarity_score: data.top_similarity_score,
        model_used: data.model_used,
        latency_ms: data.latency_ms,
        timestamp: new Date().toISOString(),
      };
      const finalMessages = [...nextMessages, aiMsg];
      setSessions((prev) =>
        prev.map((s) =>
          s.id === targetSessionId
            ? { ...s, title: targetTitle, updatedAt: aiMsg.timestamp, messages: finalMessages }
            : s
        )
      );
      syncConversation(targetSessionId, targetTitle, finalMessages);
      setBackendError(null);
      if (viaVoice && voice.autoSpeak && data.answer) {
        voice.speakText(aiMsg.id, data.answer);
      }
    } catch (err) {
      const errorMessage = err?.message || "Failed to retrieve an answer from AcadAI.";
      const errMsg = {
        id: makeId(),
        role: "assistant",
        content: errorMessage,
        sources: err?.sources || [],
        page_numbers: [],
        isError: true,
        timestamp: new Date().toISOString(),
      };
      const finalMessages = [...nextMessages, errMsg];
      setSessions((prev) =>
        prev.map((s) =>
          s.id === targetSessionId ? { ...s, updatedAt: errMsg.timestamp, messages: finalMessages } : s
        )
      );
      addToast(errorMessage, "error");
      if (err?.code === "BACKEND_UNREACHABLE") setBackendError(errorMessage);
    } finally {
      clearTimeout(stageTimer);
      setIsLoading(false);
    }
  };

  const handleSaveAnswer = async (question, msg) => {
    try {
      const res = await saveAnswerBookmark({
        question: question || "KLH Academic Question",
        answer: msg.content,
        sources: msg.sources || [],
        page_numbers: msg.page_numbers || [],
        model_used: msg.model_used || "",
      });
      setSavedItems((prev) => [res.item, ...prev]);
      addToast("Answer bookmarked to Saved Answers.", "success");
    } catch (err) {
      addToast(err?.message || "Could not save answer.", "error");
    }
  };

  const handleDeleteSaved = async (id) => {
    try {
      await deleteSavedAnswerBookmark(id);
      setSavedItems((prev) => prev.filter((item) => item.id !== id));
      addToast("Removed from Saved Answers.", "info");
    } catch (err) {
      addToast(err?.message || "Could not remove saved answer.", "error");
    }
  };

  const handleReindex = async (apiKey) => {
    setIsReindexing(true);
    try {
      const result = await triggerReindex(apiKey);
      addToast(
        `Re-indexed ${result.total_chunks} chunks across ${result.total_pages} pages.`,
        "success"
      );
      await loadBackendData();
    } catch (err) {
      addToast(err?.message || "Re-indexing failed.", "error");
    } finally {
      setIsReindexing(false);
    }
  };

  const viewMeta = {
    dashboard: { title: "Dashboard", sub: "AI Academic Command Center" },
    assistant: { title: "Ask AcadAI", sub: "Grounded RAG chat with verified PDF citations" },
    document: { title: "Academic Regulations", sub: "Official KLH handbook & live PDF viewer" },
    history: { title: "Chat History", sub: "Synced conversations across your sessions" },
    saved: { title: "Saved Answers", sub: "Bookmarked academic rules & citations" },
    profile: { title: "Profile", sub: "Student identity & academic information" },
    settings: { title: "Settings", sub: "Theme, security & RAG system diagnostics" },
  };

  if (authChecking) {
    return (
      <>
        <div className="ambient-bg" aria-hidden="true">
          <div className="orb orb-1" />
          <div className="orb orb-2" />
          <div className="orb orb-3" />
        </div>
        <main
          style={{
            position: "relative",
            zIndex: 1,
            height: "100vh",
            display: "grid",
            placeItems: "center",
          }}
        >
          <div style={{ textAlign: "center" }}>
            <div className="typing-dots" style={{ marginBottom: 12 }}>
              <span />
              <span />
              <span />
            </div>
            <div style={{ color: "var(--text-muted)", fontSize: "0.86rem" }}>
              Initializing AcadAI...
            </div>
          </div>
        </main>
      </>
    );
  }

  return (
    <>
      <div className="ambient-bg" aria-hidden="true">
        <div className="orb orb-1" />
        <div className="orb orb-2" />
        <div className="orb orb-3" />
      </div>

      {!user ? (
        <AuthPage onAuthSuccess={handleAuthSuccess} />
      ) : (
        <div className="app-shell">
          <Sidebar
            activeView={activeView}
            onSelectView={setActiveView}
            user={user}
            onLogout={handleLogout}
            collapsed={sidebarCollapsed}
            onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
            isOpen={sidebarOpen}
            onClose={() => setSidebarOpen(false)}
            status={status}
            savedCount={savedItems.length}
            historyCount={sessions.length}
          />

          <main className="main-column">
            <header className="topbar">
              <div className="topbar-left">
                <button
                  type="button"
                  className="menu-btn"
                  onClick={() => setSidebarOpen(true)}
                  aria-label="Open navigation menu"
                >
                  <Menu size={18} />
                </button>
                <div className="topbar-title">
                  <h2>{viewMeta[activeView].title}</h2>
                  <p>{viewMeta[activeView].sub}</p>
                </div>
              </div>

              <div className="topbar-right">
                <span className="live-pill">
                  <span
                    className={`status-dot ${
                      backendError
                        ? "offline"
                        : status?.ai_system_status === "operational"
                          ? "online"
                          : "warn"
                    }`}
                  />
                  {backendError
                    ? "Backend Offline"
                    : status?.ai_system_status === "operational"
                      ? "RAG Online"
                      : "Check Config"}
                </span>

                <button
                  type="button"
                  className="cmd-trigger"
                  onClick={() => setPaletteOpen(true)}
                  aria-label="Open command search"
                >
                  <Search size={14} />
                  <span className="cmd-label">Search</span>
                  <span className="kbd">Ctrl+K</span>
                </button>

                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => handleSetTheme(theme === "dark" ? "light" : "dark")}
                  title={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
                  aria-label="Toggle color theme"
                >
                  {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
                </button>
              </div>
            </header>

            {backendError ? (
              <div className="notice-banner error" role="alert">
                <AlertTriangle size={15} />
                <span>{backendError}</span>
              </div>
            ) : (
              status?.notice && (
                <div className="notice-banner" role="status">
                  <AlertTriangle size={15} />
                  <span>{status.notice}</span>
                </div>
              )
            )}

            {activeView === "dashboard" && (
              <DashboardPage
                user={user}
                status={status}
                sessions={sessions}
                savedCount={savedItems.length}
                recentQueries={recentQueries}
                onAskQuestion={(q, opts) => handleAsk(q, opts)}
                onSelectSession={handleSelectSession}
                onSelectView={setActiveView}
                voice={voice}
              />
            )}

            {activeView === "assistant" && (
              <AssistantPage
                messages={activeMessages}
                input={input}
                onInputChange={setInput}
                onSubmit={(q, opts) => handleAsk(q, opts)}
                isLoading={isLoading}
                loadingStage={loadingStage}
                onViewSource={setSelectedSource}
                onCopy={copyToClipboard}
                onSaveAnswer={handleSaveAnswer}
                savedKeys={savedKeys}
                onRegenerate={(q) => handleAsk(q, { replaceLast: true })}
                onNewChat={handleNewChat}
                onClearCurrentChat={handleClearCurrentChat}
                onOpenCommandPalette={() => setPaletteOpen(true)}
                totalPages={status?.total_pages || 0}
                voice={voice}
              />
            )}

            {activeView === "document" && (
              <DocumentPage
                docInfo={docInfo}
                status={status}
                onReindex={handleReindex}
                isReindexing={isReindexing}
                onRefresh={async () => {
                  await loadBackendData();
                  addToast("Document metadata refreshed.", "info");
                }}
              />
            )}

            {activeView === "history" && (
              <HistoryPage
                sessions={sessions}
                onSelectSession={handleSelectSession}
                onDeleteSession={handleDeleteSession}
                onClearAll={handleClearAllConversations}
                onNewChat={handleNewChat}
              />
            )}

            {activeView === "saved" && (
              <SavedAnswersPage
                items={savedItems}
                onDelete={handleDeleteSaved}
                onCopy={copyToClipboard}
                onViewSource={setSelectedSource}
                onAskAgain={(q) => handleAsk(q)}
                voice={voice}
              />
            )}

            {activeView === "profile" && (
              <ProfilePage
                user={user}
                onUpdateProfile={handleUpdateProfile}
                onLogout={handleLogout}
              />
            )}

            {activeView === "settings" && (
              <SettingsPage
                theme={theme}
                onSetTheme={handleSetTheme}
                onChangePassword={handleChangePassword}
                status={status}
                voice={voice}
              />
            )}
          </main>

          <SourceModal
            source={selectedSource}
            totalPages={status?.total_pages || docInfo?.pdf?.total_pages || 28}
            onClose={() => setSelectedSource(null)}
            onCopy={copyToClipboard}
          />

          <CommandPalette
            isOpen={paletteOpen}
            onClose={() => setPaletteOpen(false)}
            onAskQuestion={(q) => handleAsk(q)}
            onSelectView={setActiveView}
            onNewConversation={handleNewChat}
            recentQueries={recentQueries}
          />
        </div>
      )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}
