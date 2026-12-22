import { useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  User,
} from "lucide-react";
import {
  loginAccount,
  registerAccount,
  requestPasswordReset,
  setStoredToken,
} from "../api";
import KlhLogo from "../components/KlhLogo";

function evaluatePasswordStrength(pw) {
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/\d/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw)) score += 1;

  const map = {
    0: { label: "Too short (min 8 characters)", cls: "" },
    1: { label: "Weak — add uppercase, numbers, or symbols", cls: "weak" },
    2: { label: "Fair — add a number or symbol", cls: "fair" },
    3: { label: "Good password strength", cls: "good" },
    4: { label: "Strong password", cls: "strong" },
  };
  return { score, ...map[score] };
}

export default function AuthPage({ onAuthSuccess }) {
  const [mode, setMode] = useState("login"); // login | register | forgot
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [showPw, setShowPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const strength = useMemo(() => evaluatePasswordStrength(password), [password]);

  const switchMode = (next) => {
    setMode(next);
    setError("");
    setSuccessMsg("");
    setPassword("");
    setConfirmPassword("");
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");
    if (!email.trim() || !password) {
      setError("Please enter both your email and password.");
      return;
    }
    setLoading(true);
    try {
      const res = await loginAccount(email.trim(), password, rememberMe);
      setStoredToken(res.token, rememberMe);
      onAuthSuccess(res.user);
    } catch (err) {
      setError(err?.message || "Sign in failed. Please check your credentials.");
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setError("");
    if (fullName.trim().length < 2) {
      setError("Please enter your full name.");
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
      setError("Please enter a valid university email address.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setLoading(true);
    try {
      const res = await registerAccount(fullName.trim(), email.trim(), password);
      setStoredToken(res.token, true);
      onAuthSuccess(res.user);
    } catch (err) {
      setError(err?.message || "Could not create account. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleForgot = async (e) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
      setError("Please enter a valid email address.");
      return;
    }
    setLoading(true);
    try {
      const res = await requestPasswordReset(email.trim());
      setSuccessMsg(res.message);
    } catch (err) {
      setError(err?.message || "Could not process reset request.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="auth-screen">
      <section className="auth-showcase" aria-label="About AcadAI">
        <div className="auth-logos-row">
          <KlhLogo size="lg" />
          <span className="brand-divider" aria-hidden="true" />
          <div className="acadai-wordmark">
            <div className="acadai-mark">
              <Sparkles size={19} />
            </div>
            <div>
              <strong>
                Acad<span className="gradient-text">AI</span>
              </strong>
              <span>KLH Academic Intelligence</span>
            </div>
          </div>
        </div>

        <h1>
          Your university handbook,{" "}
          <span className="gradient-text">instantly understood.</span>
        </h1>
        <p>
          Ask questions about attendance, grading, betterment exams, distinction eligibility,
          credits, or malpractice rules in plain English — backed by real FAISS retrieval,
          Google Gemini, and verified PDF page citations.
        </p>

        <div className="auth-feature-list">
          <div className="auth-feature">
            <div className="auth-feature-icon">
              <ShieldCheck size={16} />
            </div>
            <div>
              <strong>Grounded Citations</strong>
              <span>Every rule links directly to its exact PDF page & passage.</span>
            </div>
          </div>
          <div className="auth-feature">
            <div className="auth-feature-icon">
              <BookOpen size={16} />
            </div>
            <div>
              <strong>Interactive PDF Viewer</strong>
              <span>Search and inspect highlighted official KLH handbook pages.</span>
            </div>
          </div>
          <div className="auth-feature">
            <div className="auth-feature-icon">
              <Sparkles size={16} />
            </div>
            <div>
              <strong>Out-of-Scope Guardrails</strong>
              <span>Clearly warns when a question isn&apos;t covered by the regulations.</span>
            </div>
          </div>
          <div className="auth-feature">
            <div className="auth-feature-icon">
              <Lock size={16} />
            </div>
            <div>
              <strong>Secure Account Sync</strong>
              <span>PBKDF2 hashed credentials with synced history & saved answers.</span>
            </div>
          </div>
        </div>
      </section>

      <section className="auth-card-wrap">
        <div className="auth-card">
          {mode === "login" && (
            <>
              <div className="auth-card-header">
                <h2>Welcome back</h2>
                <p>Sign in to access your AcadAI Command Center & chat history.</p>
              </div>

              {error && (
                <div className="form-alert error" role="alert">
                  <AlertCircle size={16} style={{ color: "var(--rose)", flexShrink: 0, marginTop: 1 }} />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleLogin} noValidate>
                <div className="form-group">
                  <label className="form-label" htmlFor="login-email">
                    University Email
                  </label>
                  <div className="input-wrap">
                    <Mail size={16} className="input-icon" />
                    <input
                      id="login-email"
                      type="email"
                      className="auth-input"
                      placeholder="you@klh.edu.in"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      autoComplete="email"
                      required
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="login-password">
                    Password
                  </label>
                  <div className="input-wrap">
                    <Lock size={16} className="input-icon" />
                    <input
                      id="login-password"
                      type={showPw ? "text" : "password"}
                      className="auth-input has-action"
                      placeholder="Enter your password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="current-password"
                      required
                    />
                    <button
                      type="button"
                      className="input-action-btn"
                      onClick={() => setShowPw((v) => !v)}
                      aria-label={showPw ? "Hide password" : "Show password"}
                    >
                      {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <div className="auth-row-between">
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                    />
                    Remember me
                  </label>
                  <button
                    type="button"
                    className="text-link-btn"
                    onClick={() => switchMode("forgot")}
                  >
                    Forgot password?
                  </button>
                </div>

                <button type="submit" className="btn-primary btn-full" disabled={loading}>
                  {loading ? (
                    <>
                      <Loader2 size={16} className="spin" /> Signing in...
                    </>
                  ) : (
                    <>
                      Sign in <ArrowRight size={16} />
                    </>
                  )}
                </button>
              </form>

              <div className="auth-switch">
                New to AcadAI?{" "}
                <button
                  type="button"
                  className="text-link-btn"
                  onClick={() => switchMode("register")}
                >
                  Create account
                </button>
              </div>
            </>
          )}

          {mode === "register" && (
            <>
              <div className="auth-card-header">
                <h2>Create your account</h2>
                <p>Save answers, sync chat history, and explore KLH regulations.</p>
              </div>

              {error && (
                <div className="form-alert error" role="alert">
                  <AlertCircle size={16} style={{ color: "var(--rose)", flexShrink: 0, marginTop: 1 }} />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleRegister} noValidate>
                <div className="form-group">
                  <label className="form-label" htmlFor="reg-name">
                    Full Name
                  </label>
                  <div className="input-wrap">
                    <User size={16} className="input-icon" />
                    <input
                      id="reg-name"
                      type="text"
                      className="auth-input"
                      placeholder="e.g. Aarav Sharma"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      autoComplete="name"
                      required
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="reg-email">
                    University Email
                  </label>
                  <div className="input-wrap">
                    <Mail size={16} className="input-icon" />
                    <input
                      id="reg-email"
                      type="email"
                      className="auth-input"
                      placeholder="you@klh.edu.in"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      autoComplete="email"
                      required
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="reg-password">
                    Password
                  </label>
                  <div className="input-wrap">
                    <Lock size={16} className="input-icon" />
                    <input
                      id="reg-password"
                      type={showPw ? "text" : "password"}
                      className="auth-input has-action"
                      placeholder="At least 8 characters"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="new-password"
                      required
                    />
                    <button
                      type="button"
                      className="input-action-btn"
                      onClick={() => setShowPw((v) => !v)}
                      aria-label={showPw ? "Hide password" : "Show password"}
                    >
                      {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  {password && (
                    <div className="strength-meter" aria-live="polite">
                      <div className="strength-bars">
                        {[1, 2, 3, 4].map((lvl) => (
                          <div
                            key={lvl}
                            className={`strength-bar ${strength.score >= lvl ? strength.cls : ""}`}
                          />
                        ))}
                      </div>
                      <span className="strength-label">{strength.label}</span>
                    </div>
                  )}
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="reg-confirm">
                    Confirm Password
                  </label>
                  <div className="input-wrap">
                    <Lock size={16} className="input-icon" />
                    <input
                      id="reg-confirm"
                      type={showConfirmPw ? "text" : "password"}
                      className="auth-input has-action"
                      placeholder="Re-enter your password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      autoComplete="new-password"
                      required
                    />
                    <button
                      type="button"
                      className="input-action-btn"
                      onClick={() => setShowConfirmPw((v) => !v)}
                      aria-label={showConfirmPw ? "Hide confirm password" : "Show confirm password"}
                    >
                      {showConfirmPw ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  className="btn-primary btn-full"
                  disabled={loading}
                  style={{ marginTop: 6 }}
                >
                  {loading ? (
                    <>
                      <Loader2 size={16} className="spin" /> Creating account...
                    </>
                  ) : (
                    <>
                      Create account <ArrowRight size={16} />
                    </>
                  )}
                </button>
              </form>

              <div className="auth-switch">
                Already have an account?{" "}
                <button
                  type="button"
                  className="text-link-btn"
                  onClick={() => switchMode("login")}
                >
                  Sign in instead
                </button>
              </div>
            </>
          )}

          {mode === "forgot" && (
            <>
              <div className="auth-card-header">
                <h2>Reset password</h2>
                <p>Enter your registered email to submit a password reset request.</p>
              </div>

              {error && (
                <div className="form-alert error" role="alert">
                  <AlertCircle size={16} style={{ color: "var(--rose)", flexShrink: 0, marginTop: 1 }} />
                  <span>{error}</span>
                </div>
              )}

              {successMsg && (
                <div className="form-alert success" role="status">
                  <CheckCircle2 size={16} style={{ color: "var(--emerald)", flexShrink: 0, marginTop: 1 }} />
                  <span>{successMsg}</span>
                </div>
              )}

              <form onSubmit={handleForgot} noValidate>
                <div className="form-group">
                  <label className="form-label" htmlFor="forgot-email">
                    University Email
                  </label>
                  <div className="input-wrap">
                    <Mail size={16} className="input-icon" />
                    <input
                      id="forgot-email"
                      type="email"
                      className="auth-input"
                      placeholder="you@klh.edu.in"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      autoComplete="email"
                      required
                    />
                  </div>
                </div>

                <button type="submit" className="btn-primary btn-full" disabled={loading}>
                  {loading ? (
                    <>
                      <Loader2 size={16} className="spin" /> Submitting...
                    </>
                  ) : (
                    "Submit reset request"
                  )}
                </button>
              </form>

              <div className="auth-switch">
                <button
                  type="button"
                  className="text-link-btn"
                  style={{ display: "inline-flex", alignItems: "center", gap: 5 }}
                  onClick={() => switchMode("login")}
                >
                  <ArrowLeft size={14} /> Back to sign in
                </button>
              </div>
            </>
          )}
        </div>
      </section>
    </main>
  );
}
