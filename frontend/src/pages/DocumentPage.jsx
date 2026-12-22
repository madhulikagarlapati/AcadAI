import { useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Database,
  ExternalLink,
  FileText,
  Layers,
  Loader2,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import {
  getPdfDocumentUrl,
  getPdfPageImageUrl,
  searchPdfDocument,
} from "../api";

function formatBytes(bytes) {
  if (!bytes) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function DocumentPage({
  docInfo,
  status,
  onReindex,
  isReindexing,
  onRefresh,
}) {
  const pdf = docInfo?.pdf || {};
  const totalPages = pdf.total_pages || status?.total_pages || 28;
  const sections = Array.isArray(pdf.sections) ? pdf.sections : [];

  const [currentPage, setCurrentPage] = useState(1);
  const [pageJump, setPageJump] = useState("1");
  const [searchTerm, setSearchTerm] = useState("");
  const [activeHighlight, setActiveHighlight] = useState("");
  const [searchResults, setSearchResults] = useState(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [imgError, setImgError] = useState(false);
  const [adminKey, setAdminKey] = useState("");

  const goToPage = (p) => {
    const clamped = Math.max(1, Math.min(totalPages, Number(p) || 1));
    setCurrentPage(clamped);
    setPageJump(String(clamped));
    setImgError(false);
  };

  const handleSearch = async (e) => {
    e.preventDefault();
    const q = searchTerm.trim();
    if (q.length < 2) {
      setSearchError("Enter at least 2 characters to search.");
      return;
    }
    setSearching(true);
    setSearchError("");
    try {
      const data = await searchPdfDocument(q);
      setSearchResults(data);
      setActiveHighlight(q);
      if (data.results?.length > 0) {
        goToPage(data.results[0].pdf_page);
      }
    } catch (err) {
      setSearchError(err?.message || "Search failed.");
    } finally {
      setSearching(false);
    }
  };

  const clearSearch = () => {
    setSearchTerm("");
    setSearchResults(null);
    setActiveHighlight("");
    setSearchError("");
  };

  const pageImgUrl = getPdfPageImageUrl(currentPage, activeHighlight);

  return (
    <div className="page-scroll">
      <div className="page-container">
        <div className="page-header-row">
          <div>
            <h3>Academic Regulations &amp; PDF Viewer</h3>
            <p>
              Inspect, search, and highlight the official{" "}
              <strong>{pdf.filename || "KLH_Document.pdf"}</strong> ({totalPages} pages ·{" "}
              {docInfo?.total_chunks ?? status?.total_chunks ?? 0} indexed chunks ·{" "}
              {sections.length} sections).
            </p>
          </div>
          <div style={{ display: "flex", gap: 9, flexWrap: "wrap" }}>
            <button type="button" className="btn-secondary" onClick={onRefresh}>
              <RefreshCw size={14} /> Refresh
            </button>
            <a
              className="btn-primary"
              href={getPdfDocumentUrl(currentPage)}
              target="_blank"
              rel="noreferrer"
              style={{ textDecoration: "none" }}
            >
              Open Full PDF (p.{currentPage}) <ExternalLink size={14} />
            </a>
          </div>
        </div>

        {/* Interactive Search + PDF Viewer */}
        <section className="doc-viewer-layout">
          <div className="panel-card">
            <div className="panel-title">
              <h4>
                <Search size={16} /> Search Handbook
              </h4>
              {activeHighlight && (
                <span className="pill info">Highlighting</span>
              )}
            </div>

            <form
              onSubmit={handleSearch}
              style={{ display: "flex", gap: 7, alignItems: "center" }}
            >
              <input
                type="text"
                className="text-input"
                style={{ flex: 1, minWidth: 0 }}
                placeholder="Search e.g. condonation, 7.75, clause 6..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
              {searchTerm && (
                <button
                  type="button"
                  className="icon-btn"
                  onClick={clearSearch}
                  aria-label="Clear search"
                >
                  <X size={14} />
                </button>
              )}
              <button
                type="submit"
                className="btn-primary"
                disabled={searching}
                style={{ padding: "9px 12px" }}
              >
                {searching ? <Loader2 size={14} className="spin" /> : <Search size={14} />}
              </button>
            </form>

            {searchError && (
              <div className="form-alert error" style={{ marginTop: 10, marginBottom: 0 }}>
                <span>{searchError}</span>
              </div>
            )}

            {searchResults && (
              <>
                <div
                  style={{
                    marginTop: 10,
                    fontSize: "0.75rem",
                    color: "var(--text-muted)",
                  }}
                >
                  Found <strong>{searchResults.total_matches}</strong> matches across{" "}
                  <strong>{searchResults.pages_matched}</strong> pages.
                </div>
                {searchResults.results.length === 0 ? (
                  <div className="empty-inline" style={{ marginTop: 10 }}>
                    No matches for &quot;{searchResults.query}&quot;.
                  </div>
                ) : (
                  <div className="search-results-list">
                    {searchResults.results.map((hit) => (
                      <button
                        key={hit.pdf_page}
                        type="button"
                        className={`search-hit ${
                          hit.pdf_page === currentPage ? "active" : ""
                        }`}
                        onClick={() => goToPage(hit.pdf_page)}
                      >
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                          }}
                        >
                          <strong style={{ fontSize: "0.78rem" }}>
                            PDF Page {hit.pdf_page}
                          </strong>
                          <span className="pill mono">{hit.matches} hits</span>
                        </div>
                        <div className="search-hit-snippet">{hit.snippet}</div>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}

            <div style={{ marginTop: 18 }}>
              <div className="panel-title" style={{ marginBottom: 10 }}>
                <h4>
                  <FileText size={15} /> Document Facts
                </h4>
              </div>
              <div className="health-list">
                <div className="health-row">
                  <span className="label">File Size</span>
                  <span className="val">{formatBytes(pdf.file_size_bytes)}</span>
                </div>
                <div className="health-row">
                  <span className="label">Pages</span>
                  <span className="val">{totalPages}</span>
                </div>
                <div className="health-row">
                  <span className="label">Indexed Chunks</span>
                  <span className="val">{docInfo?.total_chunks ?? 0}</span>
                </div>
                <div className="health-row">
                  <span className="label">Sections</span>
                  <span className="val">{sections.length}</span>
                </div>
                <div className="health-row">
                  <span className="label">Vector DB</span>
                  <span className="val">{docInfo?.vector_db_status || "unknown"}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="pdf-viewer-frame">
            <div className="pdf-toolbar">
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={currentPage <= 1}
                  onClick={() => goToPage(currentPage - 1)}
                  style={{ padding: "6px 10px" }}
                >
                  <ChevronLeft size={15} /> Prev
                </button>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    goToPage(pageJump);
                  }}
                  style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
                >
                  <span style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                    Page
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={totalPages}
                    className="text-input"
                    style={{ width: 64, padding: "5px 8px", textAlign: "center" }}
                    value={pageJump}
                    onChange={(e) => setPageJump(e.target.value)}
                    aria-label="Go to PDF page"
                  />
                  <span style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                    of {totalPages}
                  </span>
                </form>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={currentPage >= totalPages}
                  onClick={() => goToPage(currentPage + 1)}
                  style={{ padding: "6px 10px" }}
                >
                  Next <ChevronRight size={15} />
                </button>
              </div>
              {activeHighlight && (
                <button
                  type="button"
                  className="action-chip-btn"
                  onClick={clearSearch}
                >
                  Clear highlight &quot;{activeHighlight}&quot; <X size={12} />
                </button>
              )}
            </div>

            <div className="pdf-canvas-wrap">
              {imgError ? (
                <div className="empty-inline">
                  Could not load page {currentPage}. Ensure the FastAPI backend is running.
                </div>
              ) : (
                <img
                  key={pageImgUrl}
                  src={pageImgUrl}
                  alt={`KLH_Document.pdf page ${currentPage}`}
                  onError={() => setImgError(true)}
                />
              )}
            </div>
          </div>
        </section>

        {/* Sections & Metadata */}
        <section className="panel-grid-2">
          <div className="panel-card">
            <div className="panel-title">
              <h4>
                <Layers size={16} /> Detected Sections ({sections.length})
              </h4>
            </div>
            <div className="sections-cloud">
              {sections.map((sec) => (
                <span key={sec} className="section-tag">
                  {sec}
                </span>
              ))}
            </div>
          </div>

          <div className="panel-card">
            <div className="panel-title">
              <h4>
                <Database size={16} /> Index &amp; Re-indexing
              </h4>
              <span className="pill mono">POST /api/ingest</span>
            </div>
            <div className="health-list" style={{ marginBottom: 14 }}>
              <div className="health-row">
                <span className="label">Embedding Model</span>
                <span className="val">
                  {(docInfo?.embedding_model || "—").replace("sentence-transformers/", "")}
                </span>
              </div>
              <div className="health-row">
                <span className="label">Chunk Size / Overlap</span>
                <span className="val">
                  {docInfo?.chunk_size ?? "—"} / {docInfo?.chunk_overlap ?? "—"} chars
                </span>
              </div>
              <div className="health-row">
                <span className="label">Last Indexed</span>
                <span className="val">
                  {docInfo?.indexed_at
                    ? new Date(docInfo.indexed_at).toLocaleString()
                    : "Never"}
                </span>
              </div>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onReindex(adminKey);
              }}
              style={{ display: "flex", gap: 8, flexWrap: "wrap" }}
            >
              <input
                type="password"
                className="text-input"
                style={{ flex: 1, minWidth: 180 }}
                placeholder="Optional X-API-Key"
                value={adminKey}
                onChange={(e) => setAdminKey(e.target.value)}
              />
              <button type="submit" className="btn-primary" disabled={isReindexing}>
                {isReindexing ? (
                  <>
                    <Loader2 size={14} className="spin" /> Indexing...
                  </>
                ) : (
                  <>
                    <RefreshCw size={14} /> Re-index
                  </>
                )}
              </button>
            </form>
          </div>
        </section>
      </div>
    </div>
  );
}
