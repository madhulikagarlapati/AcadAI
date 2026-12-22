import { Sparkles } from "lucide-react";

export default function LoadingSkeleton({ stage = "retrieving" }) {
  return (
    <div className="msg-row assistant" aria-live="polite" aria-busy="true">
      <div className="msg-avatar" aria-hidden="true">
        <Sparkles size={16} />
      </div>
      <div className="msg-card-ai">
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            marginBottom: 14,
            fontSize: "0.82rem",
            color: "var(--text-secondary)",
          }}
        >
          <span className="typing-dots" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          <strong>
            {stage === "retrieving"
              ? "Searching FAISS vector index across KLH_Document.pdf..."
              : "Synthesizing grounded answer with Gemini & verifying citations..."}
          </strong>
        </div>

        <div className="skel-line" style={{ width: "86%" }} />
        <div className="skel-line" style={{ width: "94%" }} />
        <div className="skel-line" style={{ width: "68%" }} />

        <div className="skel-sources">
          <div className="skel-box" />
          <div className="skel-box" />
          <div className="skel-box" />
        </div>
      </div>
    </div>
  );
}
