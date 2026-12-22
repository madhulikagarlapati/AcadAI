import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  BookOpen,
  History,
  LayoutDashboard,
  Plus,
  Search,
  Settings,
  Sparkles,
  User,
} from "lucide-react";
import { ACADEMIC_QUESTIONS } from "../constants";

export default function CommandPalette({
  isOpen,
  onClose,
  onAskQuestion,
  onSelectView,
  onNewConversation,
  recentQueries,
}) {
  const [query, setQuery] = useState("");
  const inputRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      setQuery("");
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  const trimmed = query.trim().toLowerCase();

  const filteredQuestions = useMemo(
    () =>
      ACADEMIC_QUESTIONS.filter(
        (q) =>
          !trimmed ||
          q.text.toLowerCase().includes(trimmed) ||
          q.category.toLowerCase().includes(trimmed)
      ),
    [trimmed]
  );

  const filteredRecent = useMemo(
    () =>
      recentQueries
        .filter((r) => !trimmed || r.question.toLowerCase().includes(trimmed))
        .slice(0, 4),
    [recentQueries, trimmed]
  );

  if (!isOpen) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Command search"
      onClick={onClose}
    >
      <div className="cmd-panel" onClick={(e) => e.stopPropagation()}>
        <div className="cmd-input-row">
          <Search size={17} style={{ color: "var(--text-muted)" }} />
          <input
            ref={inputRef}
            type="text"
            placeholder="Search rules, ask a question, or jump to any section..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && query.trim().length >= 3) {
                onAskQuestion(query.trim());
                onClose();
              }
            }}
          />
          <span className="kbd">ESC</span>
        </div>

        <div className="cmd-results">
          {query.trim().length >= 3 && (
            <button
              type="button"
              className="cmd-item"
              onClick={() => {
                onAskQuestion(query.trim());
                onClose();
              }}
            >
              <Sparkles size={15} style={{ color: "var(--accent-cyan)" }} />
              <span>
                Ask AcadAI: <strong>"{query.trim()}"</strong>
              </span>
            </button>
          )}

          <div className="cmd-group-label">Quick Navigation</div>
          {[
            { label: "New Chat Conversation", icon: Plus, action: onNewConversation },
            { label: "Dashboard", icon: LayoutDashboard, action: () => onSelectView("dashboard") },
            { label: "Ask AcadAI", icon: Sparkles, action: () => onSelectView("assistant") },
            { label: "Academic Regulations (PDF)", icon: BookOpen, action: () => onSelectView("document") },
            { label: "Chat History", icon: History, action: () => onSelectView("history") },
            { label: "Saved Answers", icon: Bookmark, action: () => onSelectView("saved") },
            { label: "Profile", icon: User, action: () => onSelectView("profile") },
            { label: "Settings", icon: Settings, action: () => onSelectView("settings") },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                type="button"
                className="cmd-item"
                onClick={() => {
                  item.action();
                  onClose();
                }}
              >
                <Icon size={15} style={{ color: "var(--text-muted)" }} />
                <span>{item.label}</span>
              </button>
            );
          })}

          {filteredRecent.length > 0 && (
            <>
              <div className="cmd-group-label">Recent Queries</div>
              {filteredRecent.map((item, i) => (
                <button
                  key={`${item.question}-${i}`}
                  type="button"
                  className="cmd-item"
                  onClick={() => {
                    onAskQuestion(item.question);
                    onClose();
                  }}
                >
                  <History size={14} style={{ color: "var(--text-muted)" }} />
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {item.question}
                  </span>
                </button>
              ))}
            </>
          )}

          {filteredQuestions.length > 0 && (
            <>
              <div className="cmd-group-label">Academic Questions</div>
              {filteredQuestions.map((q) => (
                <button
                  key={q.id}
                  type="button"
                  className="cmd-item"
                  onClick={() => {
                    onAskQuestion(q.text);
                    onClose();
                  }}
                >
                  <Sparkles size={14} style={{ color: "var(--accent-bright)", flexShrink: 0 }} />
                  <span style={{ flex: 1 }}>{q.text}</span>
                  <span className="q-cat" style={{ marginBottom: 0 }}>
                    {q.category}
                  </span>
                </button>
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
