import { ExternalLink, Eye } from "lucide-react";
import { getPdfDocumentUrl } from "../api";

export default function SourceCard({ source, onView }) {
  const score = Number(source.similarity_score || 0);
  const pct = Math.max(0, Math.min(100, Math.round(score * 100)));
  const tone = score >= 0.62 ? "high" : score >= 0.45 ? "medium" : "low";

  return (
    <div className="source-card">
      <div className="source-doc-line">KLH_Document.pdf</div>
      <div className="source-card-top">
        <div className="source-section-title">{source.section}</div>
        <span className="source-page-badge">p.{source.pdf_page}</span>
      </div>

      <p className="source-excerpt">{source.passage}</p>

      <div>
        <div className="source-score-row">
          <span>Similarity · {source.confidence || "Match"}</span>
          <strong style={{ fontFamily: "var(--font-mono)", color: "var(--text-primary)" }}>
            {score.toFixed(3)} ({pct}%)
          </strong>
        </div>
        <div className="score-bar" aria-hidden="true">
          <div className={`score-bar-fill ${tone}`} style={{ width: `${pct}%` }} />
        </div>
      </div>

      <div className="source-card-footer">
        <button
          type="button"
          className="text-link-btn"
          style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: "0.72rem" }}
          onClick={() => onView(source)}
        >
          <Eye size={13} /> View source
        </button>
        <a
          href={getPdfDocumentUrl(source.pdf_page)}
          target="_blank"
          rel="noreferrer"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 4,
            fontSize: "0.71rem",
            color: "var(--text-muted)",
            textDecoration: "none",
          }}
        >
          Open PDF <ExternalLink size={11} />
        </a>
      </div>
    </div>
  );
}
