import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  AlertTriangle,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import SourceCard from "./SourceCard";

export default function MessageBubble({
  message,
  questionText,
  onViewSource,
  onCopy,
  onSaveAnswer,
  isSaved,
  onRegenerate,
  canRegenerate,
  onSpeak,
  isSpeaking,
}) {
  const [copied, setCopied] = useState(false);

  if (message.role === "user") {
    return (
      <div className="msg-row user">
        <div className="msg-bubble-user">{message.content}</div>
      </div>
    );
  }

  const handleCopy = async () => {
    await onCopy(message.content, "Answer copied to clipboard.");
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const sources = Array.isArray(message.sources) ? message.sources : [];
  const pageNumbers = Array.isArray(message.page_numbers) ? message.page_numbers : [];
  const isError = Boolean(message.isError);
  const isOOS = Boolean(message.is_out_of_scope) && !isError;

  const openPageFromChip = (pageNum) => {
    const matched = sources.find((s) => Number(s.pdf_page) === Number(pageNum));
    onViewSource(
      matched || {
        section: "KLH_Document.pdf",
        pdf_page: pageNum,
        passage: "",
      }
    );
  };

  return (
    <div className="msg-row assistant">
      <div className="msg-avatar" aria-hidden="true">
        <Sparkles size={16} />
      </div>

      <article
        className={`msg-card-ai ${isOOS ? "out-of-scope" : ""} ${
          isError ? "error-card" : ""
        }`}
      >
        <div className="msg-ai-header">
          <div className="msg-ai-meta-left">
            <strong style={{ fontFamily: "var(--font-display)", fontSize: "0.87rem" }}>
              AcadAI
            </strong>
            {isError ? (
              <span className="pill error">
                <AlertTriangle size={12} /> Service Notice
              </span>
            ) : isOOS ? (
              <span className="pill oos">
                <ShieldAlert size={12} /> Not Found in Handbook
              </span>
            ) : (
              <span className="pill verified">
                <CheckCircle2 size={12} /> Verified Grounding
              </span>
            )}
            {typeof message.latency_ms === "number" && message.latency_ms > 0 && (
              <span className="pill mono">{(message.latency_ms / 1000).toFixed(2)}s</span>
            )}
            {message.model_used && <span className="pill mono">{message.model_used}</span>}
          </div>

          <div className="msg-actions">
            {onSpeak && (
              <button
                type="button"
                className={`action-chip-btn ${isSpeaking ? "speaking" : ""}`}
                onClick={() => onSpeak(message.id, message.content)}
                title={isSpeaking ? "Stop reading aloud" : "Read answer aloud"}
                aria-pressed={isSpeaking}
              >
                {isSpeaking ? <VolumeX size={12} /> : <Volume2 size={12} />}
                {isSpeaking ? "Stop" : "Listen"}
              </button>
            )}
            {canRegenerate && onRegenerate && (
              <button
                type="button"
                className="action-chip-btn"
                onClick={() => onRegenerate(questionText)}
                title="Regenerate answer"
              >
                <RefreshCw size={12} /> Regenerate
              </button>
            )}
            {!isError && onSaveAnswer && (
              <button
                type="button"
                className={`action-chip-btn ${isSaved ? "saved" : ""}`}
                disabled={isSaved}
                onClick={() => onSaveAnswer(questionText, message)}
                title={isSaved ? "Already saved" : "Save answer"}
              >
                {isSaved ? <BookmarkCheck size={12} /> : <Bookmark size={12} />}
                {isSaved ? "Saved" : "Save"}
              </button>
            )}
            <button type="button" className="action-chip-btn" onClick={handleCopy}>
              {copied ? <Check size={12} /> : <Copy size={12} />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        </div>

        <div className="markdown-body">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content}</ReactMarkdown>
        </div>

        {!isError && !isOOS && pageNumbers.length > 0 && (
          <div className="citation-pages-row">
            <BookOpen size={13} />
            <span>Cited PDF Pages:</span>
            {pageNumbers.map((pg) => (
              <button
                key={pg}
                type="button"
                className="page-jump-pill"
                onClick={() => openPageFromChip(pg)}
              >
                PDF Page {pg}
              </button>
            ))}
          </div>
        )}

        {sources.length > 0 && (
          <div className="sources-section">
            <div className="sources-heading">
              <span>
                {isOOS
                  ? "Nearest Checked Passages (Below Relevance Cutoff)"
                  : isError
                    ? `Retrieved FAISS Passages (${sources.length})`
                    : `Smart Source Cards (${sources.length})`}
              </span>
              {typeof message.top_similarity_score === "number" && (
                <span className="pill mono">
                  Top score: {message.top_similarity_score.toFixed(3)}
                </span>
              )}
            </div>
            <div className="sources-grid">
              {sources.map((src) => (
                <SourceCard
                  key={`${src.chunk_id}-${src.pdf_page}`}
                  source={src}
                  onView={onViewSource}
                />
              ))}
            </div>
          </div>
        )}
      </article>
    </div>
  );
}
