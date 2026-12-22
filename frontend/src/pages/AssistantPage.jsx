import { useEffect, useRef } from "react";
import { ArrowUp, Plus, Search, Sparkles, Trash2 } from "lucide-react";
import {
  ACADEMIC_QUESTIONS,
  OUT_OF_SCOPE_EXAMPLES,
  getFollowUpsForQuery,
} from "../constants";
import MessageBubble from "../components/MessageBubble";
import LoadingSkeleton from "../components/LoadingSkeleton";
import { VoiceListeningBar, VoiceMicButton } from "../components/VoiceMicButton";

export default function AssistantPage({
  messages,
  input,
  onInputChange,
  onSubmit,
  isLoading,
  loadingStage,
  onViewSource,
  onCopy,
  onSaveAnswer,
  savedKeys,
  onRegenerate,
  onNewChat,
  onClearCurrentChat,
  onOpenCommandPalette,
  totalPages,
  voice,
}) {
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, isLoading]);

  const lastUserMsg = [...messages].reverse().find((m) => m.role === "user");
  const lastMsg = messages[messages.length - 1];
  const followUps =
    !isLoading && lastMsg?.role === "assistant" && !lastMsg?.isError
      ? getFollowUpsForQuery(lastUserMsg?.content || "")
      : [];

  return (
    <div className="assistant-layout">
      <div className="chat-toolbar">
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button
            type="button"
            className="btn-primary"
            style={{ padding: "7px 12px", fontSize: "0.78rem" }}
            onClick={onNewChat}
          >
            <Plus size={14} /> New Chat
          </button>
          <button
            type="button"
            className="btn-secondary"
            style={{ padding: "7px 12px", fontSize: "0.78rem" }}
            onClick={onOpenCommandPalette}
          >
            <Search size={13} /> Quick Search
          </button>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            className="btn-danger-ghost"
            style={{ padding: "6px 11px", fontSize: "0.76rem" }}
            onClick={onClearCurrentChat}
          >
            <Trash2 size={13} /> Clear Conversation
          </button>
        )}
      </div>

      <div className="chat-scroll">
        <div className="chat-inner">
          {messages.length === 0 ? (
            <section className="empty-hero" aria-label="Ask AcadAI">
              <span className="hero-pill">
                <Sparkles size={13} />
                Grounded RAG · {totalPages > 0 ? `${totalPages} Indexed PDF Pages` : "KLH_Document.pdf"}
              </span>
              <h3>
                Ask <span className="gradient-text">AcadAI</span> anything
              </h3>
              <p>
                Every response is retrieved directly from the official KLH Academic Rules
                &amp; Regulations handbook using FAISS semantic search and verified with real
                PDF page citations.
              </p>

              <div className="question-grid">
                {ACADEMIC_QUESTIONS.map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    className="question-chip"
                    onClick={() => onSubmit(q.text)}
                  >
                    <span className="q-cat">{q.category}</span>
                    <span className="q-text">{q.text}</span>
                  </button>
                ))}
              </div>

              <div
                style={{
                  marginTop: 18,
                  display: "flex",
                  justifyContent: "center",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 8,
                  fontSize: "0.77rem",
                  color: "var(--text-muted)",
                }}
              >
                <span>Test out-of-scope detection:</span>
                {OUT_OF_SCOPE_EXAMPLES.map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    className="quick-chip"
                    style={{ borderStyle: "dashed" }}
                    onClick={() => onSubmit(ex)}
                  >
                    &quot;{ex}&quot;
                  </button>
                ))}
              </div>
            </section>
          ) : (
            messages.map((msg, idx) => {
              const prevUser =
                msg.role === "assistant" && idx > 0 && messages[idx - 1].role === "user"
                  ? messages[idx - 1].content
                  : "";
              const saveKey = `${prevUser}::${(msg.content || "").slice(0, 80)}`;
              const isLastAssistant = idx === messages.length - 1 && msg.role === "assistant";
              return (
                <MessageBubble
                  key={msg.id}
                  message={msg}
                  questionText={prevUser}
                  onViewSource={onViewSource}
                  onCopy={onCopy}
                  onSaveAnswer={onSaveAnswer}
                  isSaved={savedKeys.has(saveKey)}
                  onRegenerate={onRegenerate}
                  canRegenerate={isLastAssistant && Boolean(prevUser) && !isLoading}
                  onSpeak={voice?.speakText}
                  isSpeaking={voice?.speakingId === msg.id}
                />
              );
            })
          )}

          {followUps.length > 0 && (
            <div className="followups-bar" aria-label="Suggested follow-up questions">
              {followUps
                .filter((f) => f !== lastUserMsg?.content)
                .slice(0, 3)
                .map((fq) => (
                  <button
                    key={fq}
                    type="button"
                    className="quick-chip"
                    onClick={() => onSubmit(fq)}
                  >
                    ↳ {fq}
                  </button>
                ))}
            </div>
          )}

          {isLoading && <LoadingSkeleton stage={loadingStage} />}
          <div ref={endRef} />
        </div>
      </div>

      <div className="composer-dock">
        <form
          className="composer-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (input.trim().length >= 3 && !isLoading) {
              onSubmit(input.trim());
            }
          }}
        >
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
                className="composer-input"
                rows={1}
                placeholder="Ask or click the mic to speak about attendance, grading, credits, or exams..."
                value={input}
                onChange={(e) => {
                  onInputChange(e.target.value);
                  e.target.style.height = "auto";
                  e.target.style.height = `${Math.min(e.target.scrollHeight, 140)}px`;
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    if (input.trim().length >= 3 && !isLoading) {
                      onSubmit(input.trim());
                    }
                  }
                }}
                disabled={isLoading}
                aria-label="Ask AcadAI"
              />
              {voice && (
                <VoiceMicButton
                  supported={voice.sttSupported}
                  isListening={voice.isListening}
                  disabled={isLoading}
                  onClick={() => {
                    if (voice.isListening) {
                      voice.stopListening();
                    } else {
                      voice.startListening({
                        onUpdateText: (text) => onInputChange(text),
                        onAutoSend: (text) => onSubmit(text, { viaVoice: true }),
                      });
                    }
                  }}
                />
              )}
              <button
                type="submit"
                className="send-btn"
                disabled={isLoading || input.trim().length < 3}
                aria-label="Send message"
              >
                <ArrowUp size={18} />
              </button>
            </div>
          </div>
          <div className="composer-hint">
            <span>
              <span className="kbd">Enter</span> send ·{" "}
              <span className="kbd">Shift + Enter</span> newline ·{" "}
              <span className="kbd">Ctrl + K</span> search ·{" "}
              Mic for voice
            </span>
            <span>All answers grounded in KLH_Document.pdf via FAISS + Gemini</span>
          </div>
        </form>
      </div>
    </div>
  );
}
