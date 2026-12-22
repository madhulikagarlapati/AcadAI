import { Mic, MicOff, Square, X } from "lucide-react";

export function VoiceMicButton({
  supported = true,
  isListening = false,
  disabled = false,
  onClick,
}) {
  return (
    <button
      type="button"
      className={`voice-mic-btn ${isListening ? "listening" : ""}`}
      disabled={disabled}
      onClick={onClick}
      aria-label={isListening ? "Stop voice input" : "Ask with voice"}
      aria-pressed={isListening}
      title={
        !supported
          ? "Voice input not supported in this browser (use Chrome or Edge)"
          : isListening
            ? "Stop listening"
            : "Ask a question using your voice"
      }
    >
      {!supported ? <MicOff size={17} /> : isListening ? <Square size={14} /> : <Mic size={17} />}
    </button>
  );
}

export function VoiceListeningBar({ interimText, onStop, onCancel }) {
  return (
    <div className="voice-listening-bar" role="status" aria-live="polite">
      <div className="voice-eq" aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
        <span />
      </div>
      <div className="voice-transcript">
        <strong>Listening…</strong>
        <span>{interimText || "Speak your academic rule question clearly"}</span>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
        <button
          type="button"
          className="btn-primary"
          style={{ padding: "5px 10px", fontSize: "0.73rem" }}
          onClick={onStop}
        >
          Done
        </button>
        <button
          type="button"
          className="icon-btn"
          style={{ width: 28, height: 28 }}
          onClick={onCancel}
          aria-label="Cancel voice input"
          title="Cancel"
        >
          <X size={13} />
        </button>
      </div>
    </div>
  );
}
