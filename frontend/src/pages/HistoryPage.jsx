import { useMemo, useState } from "react";
import { ArrowRight, History, Plus, Search, Trash2 } from "lucide-react";

export default function HistoryPage({
  sessions,
  onSelectSession,
  onDeleteSession,
  onClearAll,
  onNewChat,
}) {
  const [filter, setFilter] = useState("");

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.messages.some((m) => (m.content || "").toLowerCase().includes(q))
    );
  }, [sessions, filter]);

  return (
    <div className="page-scroll">
      <div className="page-container">
        <div className="page-header-row">
          <div>
            <h3>Chat History</h3>
            <p>All conversations synced securely to your AcadAI account.</p>
          </div>
          <div style={{ display: "flex", gap: 9, flexWrap: "wrap" }}>
            {sessions.length > 0 && (
              <button type="button" className="btn-danger-ghost" onClick={onClearAll}>
                <Trash2 size={14} /> Clear All
              </button>
            )}
            <button type="button" className="btn-primary" onClick={onNewChat}>
              <Plus size={14} /> New Chat
            </button>
          </div>
        </div>

        <div className="panel-card">
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
            <div className="input-wrap" style={{ flex: 1 }}>
              <Search size={15} className="input-icon" />
              <input
                type="text"
                className="auth-input"
                placeholder="Search past conversations and answers..."
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
            </div>
            <span className="pill mono">{filtered.length} chats</span>
          </div>

          {filtered.length === 0 ? (
            <div className="empty-inline">
              <History size={22} style={{ opacity: 0.5, marginBottom: 6 }} />
              <div>
                {filter
                  ? `No conversations match "${filter}".`
                  : "No saved conversations yet. Start a chat in Ask AcadAI!"}
              </div>
            </div>
          ) : (
            <div className="recent-list">
              {filtered.map((conv) => {
                const qCount = conv.messages.filter((m) => m.role === "user").length;
                return (
                  <div
                    key={conv.id}
                    className="recent-row"
                    role="button"
                    tabIndex={0}
                    onClick={() => onSelectSession(conv.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelectSession(conv.id);
                      }
                    }}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="recent-q">{conv.title}</div>
                      <div className="recent-meta">
                        {qCount} {qCount === 1 ? "question" : "questions"} · Updated{" "}
                        {new Date(conv.updatedAt).toLocaleString()}
                      </div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ width: 32, height: 32 }}
                        title="Delete conversation"
                        aria-label={`Delete ${conv.title}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteSession(conv.id);
                        }}
                      >
                        <Trash2 size={14} style={{ color: "var(--rose)" }} />
                      </button>
                      <ArrowRight size={15} style={{ color: "var(--text-muted)" }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
