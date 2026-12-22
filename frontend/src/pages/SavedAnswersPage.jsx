import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Bookmark, BookOpen, Copy, Trash2, Volume2, VolumeX } from "lucide-react";
import SourceCard from "../components/SourceCard";

export default function SavedAnswersPage({
  items,
  onDelete,
  onCopy,
  onViewSource,
  onAskAgain,
  voice,
}) {
  return (
    <div className="page-scroll">
      <div className="page-container">
        <div className="page-header-row">
          <div>
            <h3>Saved Answers</h3>
            <p>Your bookmarked KLH academic regulation answers with verified source cards.</p>
          </div>
          <span className="pill info">{items.length} bookmarked</span>
        </div>

        {items.length === 0 ? (
          <div className="panel-card">
            <div className="empty-inline">
              <Bookmark size={24} style={{ opacity: 0.5, marginBottom: 8 }} />
              <div>
                No saved answers yet. Click the <strong>Save</strong> button on any AI answer
                inside <strong>Ask AcadAI</strong> to bookmark it here.
              </div>
            </div>
          </div>
        ) : (
          items.map((item) => (
            <article key={item.id} className="panel-card">
              <div className="msg-ai-header">
                <div style={{ minWidth: 0 }}>
                  <h4
                    style={{
                      margin: 0,
                      fontFamily: "var(--font-display)",
                      fontSize: "1rem",
                    }}
                  >
                    {item.question}
                  </h4>
                  <div
                    style={{
                      display: "flex",
                      gap: 7,
                      flexWrap: "wrap",
                      marginTop: 6,
                    }}
                  >
                    <span className="pill mono">
                      Saved {new Date(item.created_at).toLocaleDateString()}
                    </span>
                    {item.model_used && <span className="pill mono">{item.model_used}</span>}
                    {item.page_numbers?.length > 0 && (
                      <span className="pill info">
                        <BookOpen size={11} /> Pages {item.page_numbers.join(", ")}
                      </span>
                    )}
                  </div>
                </div>
                <div className="msg-actions">
                  {voice && (
                    <button
                      type="button"
                      className={`action-chip-btn ${voice.speakingId === `saved-${item.id}` ? "speaking" : ""}`}
                      onClick={() => voice.speakText(`saved-${item.id}`, item.answer)}
                    >
                      {voice.speakingId === `saved-${item.id}` ? (
                        <VolumeX size={12} />
                      ) : (
                        <Volume2 size={12} />
                      )}
                      {voice.speakingId === `saved-${item.id}` ? "Stop" : "Listen"}
                    </button>
                  )}
                  <button
                    type="button"
                    className="action-chip-btn"
                    onClick={() => onCopy(item.answer, "Saved answer copied.")}
                  >
                    <Copy size={12} /> Copy
                  </button>
                  <button
                    type="button"
                    className="action-chip-btn"
                    onClick={() => onAskAgain(item.question)}
                  >
                    Re-ask
                  </button>
                  <button
                    type="button"
                    className="btn-danger-ghost"
                    style={{ padding: "5px 9px", fontSize: "0.72rem" }}
                    onClick={() => onDelete(item.id)}
                  >
                    <Trash2 size={12} /> Remove
                  </button>
                </div>
              </div>

              <div className="markdown-body">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{item.answer}</ReactMarkdown>
              </div>

              {Array.isArray(item.sources) && item.sources.length > 0 && (
                <div className="sources-section">
                  <div className="sources-heading">
                    <span>Verified Sources ({item.sources.length})</span>
                  </div>
                  <div className="sources-grid">
                    {item.sources.slice(0, 3).map((src) => (
                      <SourceCard
                        key={`${item.id}-${src.chunk_id}-${src.pdf_page}`}
                        source={src}
                        onView={onViewSource}
                      />
                    ))}
                  </div>
                </div>
              )}
            </article>
          ))
        )}
      </div>
    </div>
  );
}
