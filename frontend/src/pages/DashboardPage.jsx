import { useState } from "react";
import {
  ArrowRight,
  ArrowUp,
  Bookmark,
  BookOpen,
  Database,
  History,
  Layers,
  MessageSquare,
  Sparkles,
} from "lucide-react";
import { ACADEMIC_QUESTIONS } from "../constants";
import { VoiceListeningBar, VoiceMicButton } from "../components/VoiceMicButton";

export default function DashboardPage({
  user,
  status,
  sessions,
  savedCount,
  recentQueries,
  onAskQuestion,
  onSelectSession,
  onSelectView,
  voice,
}) {
  const [heroPrompt, setHeroPrompt] = useState("");
  const firstName = (user?.full_name || "Student").trim().split(/\s+/)[0];

  const handleSubmitHero = (e) => {
    e.preventDefault();
    if (heroPrompt.trim().length < 3) return;
    onAskQuestion(heroPrompt.trim());
    setHeroPrompt("");
  };

  return (
    <div className="page-scroll">
      <div className="page-container">
        <section className="hero-glass">
          <div className="hero-top-meta">
            <span className="hero-pill">
              <Sparkles size={13} />
              AcadAI Command Center · {status?.gemini_model || "Gemini RAG"}
            </span>
            <button
              type="button"
              className="btn-secondary"
              style={{ padding: "6px 12px", fontSize: "0.78rem" }}
              onClick={() => onSelectView("document")}
            >
              <BookOpen size={14} /> Open Regulations PDF
            </button>
          </div>

          <h3>
            Welcome back, <span className="gradient-text">{firstName}</span>
          </h3>
          <p>
            Ask anything about KLH University academic rules, attendance condonation,
            grading, credits, betterment exams, or branch transfers — grounded in{" "}
            <strong>{status?.pdf_filename || "KLH_Document.pdf"}</strong>.
          </p>

          <form onSubmit={handleSubmitHero}>
            {voice?.isListening && (
              <VoiceListeningBar
                interimText={voice.interimText}
                onStop={voice.stopListening}
                onCancel={voice.cancelListening}
              />
            )}
            <div className="glow-composer">
              <div className="glow-composer-inner">
                <textarea
                  rows={1}
                  className="composer-input"
                  placeholder="Ask AcadAI or tap the mic to speak your question..."
                  value={heroPrompt}
                  onChange={(e) => setHeroPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSubmitHero(e);
                    }
                  }}
                />
                {voice && (
                  <VoiceMicButton
                    supported={voice.sttSupported}
                    isListening={voice.isListening}
                    onClick={() => {
                      if (voice.isListening) {
                        voice.stopListening();
                      } else {
                        voice.startListening({
                          onUpdateText: (text) => setHeroPrompt(text),
                          onAutoSend: (text) => {
                            setHeroPrompt("");
                            onAskQuestion(text, { viaVoice: true });
                          },
                        });
                      }
                    }}
                  />
                )}
                <button
                  type="submit"
                  className="send-btn"
                  disabled={heroPrompt.trim().length < 3}
                  aria-label="Ask AcadAI"
                >
                  <ArrowUp size={18} />
                </button>
              </div>
            </div>
          </form>

          <div className="chip-scroll-row">
            {ACADEMIC_QUESTIONS.slice(0, 6).map((q) => (
              <button
                key={q.id}
                type="button"
                className="quick-chip"
                onClick={() => onAskQuestion(q.text)}
              >
                {q.text}
              </button>
            ))}
          </div>
        </section>

        <section className="stat-grid" aria-label="Document & Activity Metrics">
          <div className="stat-card">
            <div className="stat-top">
              <span>PDF Pages Indexed</span>
              <div className="stat-icon indigo">
                <BookOpen size={17} />
              </div>
            </div>
            <div className="stat-value">{status?.total_pages ?? 0}</div>
            <div className="stat-sub">{status?.pdf_filename || "KLH_Document.pdf"}</div>
          </div>

          <div className="stat-card">
            <div className="stat-top">
              <span>Indexed Vector Chunks</span>
              <div className="stat-icon cyan">
                <Database size={17} />
              </div>
            </div>
            <div className="stat-value">{status?.total_chunks ?? 0}</div>
            <div className="stat-sub">FAISS IndexFlatIP · Exact cosine</div>
          </div>

          <div className="stat-card">
            <div className="stat-top">
              <span>Regulation Sections</span>
              <div className="stat-icon purple">
                <Layers size={17} />
              </div>
            </div>
            <div className="stat-value">{status?.sections_count ?? 0}</div>
            <div className="stat-sub">
              Status: {status?.knowledge_base_status === "ready" ? "Indexed & Ready" : "Pending"}
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-top">
              <span>Saved Answers</span>
              <div className="stat-icon emerald">
                <Bookmark size={17} />
              </div>
            </div>
            <div className="stat-value">{savedCount}</div>
            <div className="stat-sub">{sessions.length} synced conversations</div>
          </div>
        </section>

        <section className="panel-grid-2">
          <div className="panel-card">
            <div className="panel-title">
              <h4>
                <History size={16} /> Recently Asked Questions
              </h4>
              <button
                type="button"
                className="text-link-btn"
                onClick={() => onSelectView("assistant")}
              >
                Open chat <ArrowRight size={12} style={{ verticalAlign: "-2px" }} />
              </button>
            </div>
            {recentQueries.length === 0 ? (
              <div className="empty-inline">
                No questions asked yet. Click any suggested chip above to run your first
                grounded RAG query!
              </div>
            ) : (
              <div className="recent-list">
                {recentQueries.slice(0, 6).map((item, i) => (
                  <button
                    key={`${item.timestamp}-${i}`}
                    type="button"
                    className="recent-row"
                    onClick={() => onAskQuestion(item.question)}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="recent-q">{item.question}</div>
                      <div className="recent-meta">
                        {new Date(item.timestamp).toLocaleString([], {
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                        {item.pages?.length > 0 && ` · PDF p.${item.pages.join(", ")}`}
                      </div>
                    </div>
                    <span
                      className={`pill ${
                        item.status === "error"
                          ? "error"
                          : item.status === "oos"
                            ? "oos"
                            : "verified"
                      }`}
                    >
                      {item.status === "error"
                        ? "Notice"
                        : item.status === "oos"
                          ? "Out of scope"
                          : "Verified"}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="panel-card">
            <div className="panel-title">
              <h4>
                <MessageSquare size={16} /> Recent Conversations
              </h4>
              <button
                type="button"
                className="text-link-btn"
                onClick={() => onSelectView("history")}
              >
                View all
              </button>
            </div>
            {sessions.length === 0 ? (
              <div className="empty-inline">
                Your conversations sync securely to your account once you start chatting.
              </div>
            ) : (
              <div className="recent-list">
                {sessions.slice(0, 5).map((conv) => (
                  <button
                    key={conv.id}
                    type="button"
                    className="recent-row"
                    onClick={() => onSelectSession(conv.id)}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="recent-q">{conv.title}</div>
                      <div className="recent-meta">
                        {conv.messages.filter((m) => m.role === "user").length} questions ·{" "}
                        {new Date(conv.updatedAt).toLocaleDateString()}
                      </div>
                    </div>
                    <ArrowRight size={14} style={{ color: "var(--text-muted)", flexShrink: 0 }} />
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="panel-card">
          <div className="panel-title">
            <h4>
              <BookOpen size={16} /> Document & AI System Overview
            </h4>
            <span
              className={`pill ${
                status?.ai_system_status === "operational" ? "verified" : "oos"
              }`}
            >
              {status?.ai_system_status === "operational" ? "AI Operational" : "Check Config"}
            </span>
          </div>
          <div className="meta-grid">
            <div className="meta-cell">
              <div className="k">Official Handbook</div>
              <div className="v">{status?.pdf_filename || "KLH_Document.pdf"}</div>
            </div>
            <div className="meta-cell">
              <div className="k">Embedding Model</div>
              <div className="v mono">
                {(status?.embedding_model || "all-MiniLM-L6-v2").replace(
                  "sentence-transformers/",
                  ""
                )}
              </div>
            </div>
            <div className="meta-cell">
              <div className="k">LLM Generation Engine</div>
              <div className="v mono">{status?.gemini_model || "—"}</div>
            </div>
            <div className="meta-cell">
              <div className="k">Last Indexed</div>
              <div className="v">
                {status?.indexed_at
                  ? new Date(status.indexed_at).toLocaleString()
                  : "Not indexed"}
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
