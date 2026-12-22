import { useEffect, useState } from "react";
import { CheckCircle2, Loader2, LogOut, Save, ShieldCheck } from "lucide-react";

function getInitials(name = "Student") {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("") || "S";
}

export default function ProfilePage({ user, onUpdateProfile, onLogout }) {
  const [fullName, setFullName] = useState(user?.full_name || "");
  const [studentId, setStudentId] = useState(user?.student_id || "");
  const [department, setDepartment] = useState(user?.department || "");
  const [program, setProgram] = useState(user?.program || "");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setFullName(user?.full_name || "");
    setStudentId(user?.student_id || "");
    setDepartment(user?.department || "");
    setProgram(user?.program || "");
  }, [user]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onUpdateProfile({
        full_name: fullName,
        student_id: studentId,
        department,
        program,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page-scroll">
      <div className="page-container">
        <div className="page-header-row">
          <div>
            <h3>Student Profile</h3>
            <p>Manage your personal information and academic details.</p>
          </div>
          <button type="button" className="btn-danger-ghost" onClick={onLogout}>
            <LogOut size={14} /> Logout
          </button>
        </div>

        <section className="panel-card">
          <div className="profile-header-card">
            <div className="user-avatar lg">{getInitials(user?.full_name)}</div>
            <div style={{ flex: 1, minWidth: 200 }}>
              <h4
                style={{
                  margin: 0,
                  fontFamily: "var(--font-display)",
                  fontSize: "1.25rem",
                }}
              >
                {user?.full_name}
              </h4>
              <div style={{ color: "var(--text-muted)", fontSize: "0.86rem", marginTop: 3 }}>
                {user?.email}
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
                <span className="pill verified">
                  <ShieldCheck size={12} /> Authenticated Student
                </span>
                <span className="pill mono">{user?.program || "B.Tech. (Y25)"}</span>
                {user?.created_at && (
                  <span className="pill mono">
                    Joined {new Date(user.created_at).toLocaleDateString()}
                  </span>
                )}
              </div>
            </div>
          </div>
        </section>

        <section className="panel-card">
          <div className="panel-title">
            <h4>
              <CheckCircle2 size={16} /> Academic Information
            </h4>
          </div>
          <form onSubmit={handleSave}>
            <div className="meta-grid" style={{ marginBottom: 16 }}>
              <div>
                <label className="form-label" htmlFor="prof-name">
                  Full Name
                </label>
                <input
                  id="prof-name"
                  type="text"
                  className="auth-input no-icon"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="form-label" htmlFor="prof-email">
                  University Email (read-only)
                </label>
                <input
                  id="prof-email"
                  type="email"
                  className="auth-input no-icon"
                  value={user?.email || ""}
                  disabled
                  style={{ opacity: 0.65 }}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="prof-id">
                  Student / Roll ID
                </label>
                <input
                  id="prof-id"
                  type="text"
                  className="auth-input no-icon"
                  placeholder="e.g. 2510030xxx"
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" htmlFor="prof-program">
                  Program
                </label>
                <input
                  id="prof-program"
                  type="text"
                  className="auth-input no-icon"
                  placeholder="e.g. B.Tech. (Y25)"
                  value={program}
                  onChange={(e) => setProgram(e.target.value)}
                />
              </div>
              <div style={{ gridColumn: "1 / -1" }}>
                <label className="form-label" htmlFor="prof-dept">
                  Department
                </label>
                <input
                  id="prof-dept"
                  type="text"
                  className="auth-input no-icon"
                  placeholder="e.g. Artificial Intelligence & Data Science"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                />
              </div>
            </div>

            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? (
                <>
                  <Loader2 size={14} className="spin" /> Saving...
                </>
              ) : (
                <>
                  <Save size={14} /> Save Profile Changes
                </>
              )}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
