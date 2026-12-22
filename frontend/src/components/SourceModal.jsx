import { useEffect, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  X,
} from "lucide-react";
import { getPdfDocumentUrl, getPdfPageImageUrl } from "../api";

export default function SourceModal({ source, totalPages = 28, onClose, onCopy }) {
  const [tab, setTab] = useState("passage");
  const [previewPage, setPreviewPage] = useState(source?.pdf_page || 1);
  const [imgError, setImgError] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setPreviewPage(source?.pdf_page || 1);
    setTab(source?.passage ? "passage" : "pdf");
    setImgError(false);
  }, [source]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (!source) return null;

  const handleCopy = async () => {
    if (!source.passage) return;
    await onCopy(source.passage, "Extracted source passage copied.");
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const maxPages = totalPages || 28;
  const pageUrl = getPdfPageImageUrl(previewPage);
  const openFullPdfUrl = getPdfDocumentUrl(previewPage);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Source preview"
      onClick={onClose}
    >
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ minWidth: 0 }}>
            <h4>{source.section || "PDF Source Preview"}</h4>
            <div className="modal-subtitle">
              <span className="pill mono">KLH_Document.pdf</span>
              <span className="pill info">PDF Page {source.pdf_page}</span>
              {source.document_page != null && (
                <span className="pill mono">Printed Page {source.document_page}</span>
              )}
              {typeof source.similarity_score === "number" && (
                <span className="pill verified">
                  Similarity {source.similarity_score.toFixed(4)} (
                  {Math.round(source.similarity_score * 100)}%)
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close source preview"
          >
            <X size={17} />
          </button>
        </div>

        <div className="modal-tabs" role="tablist">
          {source.passage && (
            <button
              type="button"
              role="tab"
              aria-selected={tab === "passage"}
              className={`tab-btn ${tab === "passage" ? "active" : ""}`}
              onClick={() => setTab("passage")}
            >
              <FileText size={14} /> Extracted Passage
            </button>
          )}
          <button
            type="button"
            role="tab"
            aria-selected={tab === "pdf"}
            className={`tab-btn ${tab === "pdf" ? "active" : ""}`}
            onClick={() => {
              setImgError(false);
              setTab("pdf");
            }}
          >
            <ImageIcon size={14} /> Original PDF Page ({previewPage})
          </button>
        </div>

        <div className="modal-body">
          {tab === "passage" && source.passage ? (
            <div className="passage-box">{source.passage}</div>
          ) : (
            <div className="pdf-image-wrap">
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={previewPage <= 1}
                  onClick={() => {
                    setImgError(false);
                    setPreviewPage((p) => Math.max(1, p - 1));
                  }}
                >
                  <ChevronLeft size={14} /> Prev
                </button>
                <span style={{ fontSize: "0.82rem", fontWeight: 600 }}>
                  Page {previewPage} of {maxPages}
                </span>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={previewPage >= maxPages}
                  onClick={() => {
                    setImgError(false);
                    setPreviewPage((p) => Math.min(maxPages, p + 1));
                  }}
                >
                  Next <ChevronRight size={14} />
                </button>
              </div>
              {imgError ? (
                <div className="empty-inline" style={{ width: "100%" }}>
                  Unable to render PDF page preview. Ensure the FastAPI backend is running.
                </div>
              ) : (
                <img
                  key={pageUrl}
                  src={pageUrl}
                  alt={`KLH_Document.pdf page ${previewPage}`}
                  onError={() => setImgError(true)}
                />
              )}
            </div>
          )}
        </div>

        <div className="modal-footer">
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {source.passage && (
              <button type="button" className="btn-secondary" onClick={handleCopy}>
                {copied ? <Check size={14} /> : <Copy size={14} />}
                {copied ? "Copied" : "Copy Passage"}
              </button>
            )}
            <a
              className="btn-secondary"
              href={openFullPdfUrl}
              target="_blank"
              rel="noreferrer"
              style={{ textDecoration: "none" }}
            >
              Open Full PDF (p.{previewPage}) <ExternalLink size={14} />
            </a>
          </div>
          <button type="button" className="btn-primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
