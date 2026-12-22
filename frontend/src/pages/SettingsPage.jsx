import { useState } from "react";
import {
  Activity,
  Keyboard,
  Loader2,
  Lock,
  Mic,
  Moon,
  Palette,
  Sun,
  Volume2,
} from "lucide-react";

export default function SettingsPage({
  theme,
  onSetTheme,
  onChangePassword,
  status,
  voice,
}) {
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [pwLoading, setPwLoading] = useState(false);
  const [pwMessage, setPwMessage] = useState({ type: "", text: "" });

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setPwMessage({ type: "", text: "" });
    if (newPw.length < 8) {
      setPwMessage({ type: "error", text: "New password must be at least 8 characters." });
      return;
    }
    if (newPw !== confirmPw) {
      setPwMessage({ type: "error", text: "New passwords do not match." });
      return;
    }
    setPwLoading(true);
    try {
      await onChangePassword(currentPw, newPw);
      setPwMessage({ type: "success", text: "Password updated securely." });
      setCurrentPw("");
      setNewPw("");
      setConfirmPw("");
    } catch (err) {
      setPwMessage({ type: "error", text: err?.message || "Could not update password." });
    } finally {
      setPwLoading(false);
    }
  };

  return (
    <div className="page-scroll">
      <div className="page-container">
        <div className="page-header-row">
          <div>
            <h3>Settings &amp; Preferences</h3>
            <p>Customize appearance, security, and inspect live RAG diagnostics.</p>
          </div>
        </div>

        <section className="panel-grid-2">
          <div className="panel-card">
            <div className="panel-title">
              <h4>
                <Palette size={16} /> Theme Preference
              </h4>
            </div>
            <div className="theme-choice-grid">
              <button
                type="button"
                className={`theme-choice-btn ${theme === "dark" ? "active" : ""}`}
                onClick={() => onSetTheme("dark")}
              >
                <Moon size={18} style={{ color: "var(--accent-cyan)" }} />
                <div>
                  <strong style={{ display: "block", fontSize: "0.86rem" }}>Dark Glass</strong>
                  <span style={{ fontSize: "0.73rem", color: "var(--text-muted)" }}>
                    Midnight navy &amp; translucent cards
                  </span>
                </div>
              </button>
              <button
                type="button"
                className={`theme-choice-btn ${theme === "light" ? "active" : ""}`}
                onClick={() => onSetTheme("light")}
              >
                <Sun size={18} style={{ color: "var(--amber)" }} />
                <div>
                  <strong style={{ display: "block", fontSize: "0.86rem" }}>Light Studio</strong>
                  <span style={{ fontSize: "0.73rem", color: "var(--text-muted)" }}>
                    Bright editorial workspace
                  </span>
                </div>
              </button>
            </div>

            <div className="panel-title" style={{ marginTop: 22 }}>
              <h4>
                <Keyboard size={16} /> Keyboard Shortcuts
              </h4>
            </div>
            <div className="health-list">
              <div className="health-row">
                <span className="label">Command Search Palette</span>
                <span className="kbd">Ctrl + K</span>
              </div>
              <div className="health-row">
                <span className="label">Submit Question</span>
                <span className="kbd">Enter</span>
              </div>
              <div className="health-row">
                <span className="label">Insert New Line</span>
                <span className="kbd">Shift + Enter</span>
              </div>
              <div className="health-row">
                <span className="label">Close Modal / Palette</span>
                <span className="kbd">Esc</span>
              </div>
            </div>
          </div>

          <div className="panel-card">
            <div className="panel-title">
              <h4>
                <Lock size={16} /> Change Password
              </h4>
            </div>
            {pwMessage.text && (
              <div className={`form-alert ${pwMessage.type}`} role="status">
                <span>{pwMessage.text}</span>
              </div>
            )}
            <form onSubmit={handlePasswordSubmit}>
              <div className="form-group">
                <label className="form-label" htmlFor="cur-pw">
                  Current Password
                </label>
                <input
                  id="cur-pw"
                  type="password"
                  className="auth-input no-icon"
                  value={currentPw}
                  onChange={(e) => setCurrentPw(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="new-pw">
                  New Password (min 8 chars)
                </label>
                <input
                  id="new-pw"
                  type="password"
                  className="auth-input no-icon"
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="conf-pw">
                  Confirm New Password
                </label>
                <input
                  id="conf-pw"
                  type="password"
                  className="auth-input no-icon"
                  value={confirmPw}
                  onChange={(e) => setConfirmPw(e.target.value)}
                  required
                />
              </div>
              <button type="submit" className="btn-primary" disabled={pwLoading}>
                {pwLoading ? (
                  <>
                    <Loader2 size={14} className="spin" /> Updating...
                  </>
                ) : (
                  "Update Password"
                )}
              </button>
            </form>
          </div>
        </section>

        <section className="panel-card">
          <div className="panel-title">
            <h4>
              <Mic size={16} /> Voice Assistant Preferences
            </h4>
            <span className={`pill ${voice?.sttSupported ? "verified" : "oos"}`}>
              {voice?.sttSupported ? "Speech Supported" : "Browser Limited"}
            </span>
          </div>
          <div className="health-list">
            <div className="health-row">
              <span className="label">Speech Recognition Language</span>
              <select
                className="text-input"
                style={{ padding: "6px 10px", minWidth: 180 }}
                value={voice?.voiceLang || "en-IN"}
                onChange={(e) => voice?.setVoiceLang(e.target.value)}
                aria-label="Speech language"
              >
                <option value="en-IN">English (India · en-IN)</option>
                <option value="en-US">English (US · en-US)</option>
                <option value="en-GB">English (UK · en-GB)</option>
              </select>
            </div>
            <div className="health-row">
              <span className="label">Auto-submit question after speaking</span>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={Boolean(voice?.autoSubmit)}
                  onChange={(e) => voice?.setAutoSubmit(e.target.checked)}
                />
                {voice?.autoSubmit ? "Enabled" : "Disabled"}
              </label>
            </div>
            <div className="health-row">
              <span className="label">Auto-read answer aloud when asked by voice</span>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={Boolean(voice?.autoSpeak)}
                  onChange={(e) => voice?.setAutoSpeak(e.target.checked)}
                />
                {voice?.autoSpeak ? "Enabled" : "Disabled"}
              </label>
            </div>
            <div className="health-row">
              <span className="label">Preview Voice Playback</span>
              <button
                type="button"
                className="btn-secondary"
                style={{ padding: "6px 12px", fontSize: "0.78rem" }}
                onClick={() =>
                  voice?.speakText(
                    "voice-test",
                    "Hello! I am AcadAI, your KLH University academic rules voice assistant. Minimum attendance required for course promotion is 85 percent."
                  )
                }
              >
                <Volume2 size={14} />{" "}
                {voice?.speakingId === "voice-test" ? "Stop Preview" : "Test Voice"}
              </button>
            </div>
          </div>
        </section>

        <section className="panel-card">
          <div className="panel-title">
            <h4>
              <Activity size={16} /> Live AI &amp; RAG System Diagnostics
            </h4>
            <span
              className={`pill ${
                status?.ai_system_status === "operational" ? "verified" : "oos"
              }`}
            >
              {status?.ai_system_status || "unknown"}
            </span>
          </div>
          <div className="meta-grid">
            <div className="meta-cell">
              <div className="k">Vector Database</div>
              <div className="v">{status?.vector_db || "FAISS IndexFlatIP"}</div>
            </div>
            <div className="meta-cell">
              <div className="k">Embedding Model</div>
              <div className="v mono">{status?.embedding_model || "—"}</div>
            </div>
            <div className="meta-cell">
              <div className="k">Gemini Model</div>
              <div className="v mono">
                {status?.gemini_configured ? status?.gemini_model : "Not configured"}
              </div>
            </div>
            <div className="meta-cell">
              <div className="k">Similarity Gate / Top-K</div>
              <div className="v mono">
                ≥ {status?.similarity_threshold ?? "—"} · Top-{status?.top_k ?? "—"}
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
