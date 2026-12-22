import {
  Bookmark,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  History,
  LayoutDashboard,
  LogOut,
  Settings,
  Sparkles,
  User,
} from "lucide-react";
import KlhLogo from "./KlhLogo";

function getInitials(name = "Student") {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("") || "S";
}

export default function Sidebar({
  activeView,
  onSelectView,
  user,
  onLogout,
  collapsed,
  onToggleCollapse,
  isOpen,
  onClose,
  status,
  savedCount,
  historyCount,
}) {
  const navItems = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "assistant", label: "Ask AcadAI", icon: Sparkles },
    {
      id: "document",
      label: "Academic Regulations",
      icon: BookOpen,
      badge: status?.total_pages > 0 ? `${status.total_pages}p` : null,
    },
    {
      id: "history",
      label: "Chat History",
      icon: History,
      badge: historyCount > 0 ? String(historyCount) : null,
    },
    {
      id: "saved",
      label: "Saved Answers",
      icon: Bookmark,
      badge: savedCount > 0 ? String(savedCount) : null,
    },
  ];

  const accountItems = [
    { id: "profile", label: "Profile", icon: User },
    { id: "settings", label: "Settings", icon: Settings },
  ];

  const handleNav = (id) => {
    onSelectView(id);
    onClose();
  };

  return (
    <>
      <div
        className={`sidebar-overlay ${isOpen ? "open" : ""}`}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className={`sidebar ${collapsed ? "collapsed" : ""} ${isOpen ? "open" : ""}`}
        aria-label="Primary navigation"
      >
        <div className="sidebar-brand-row">
          <div className="brand-combo">
            <div className="acadai-mark" aria-hidden="true">
              <Sparkles size={18} />
            </div>
            {!collapsed && (
              <div className="brand-text">
                <h1>
                  Acad<span className="gradient-text">AI</span>
                </h1>
                <span>Academic Rules Platform</span>
              </div>
            )}
          </div>
          <button
            type="button"
            className="collapse-btn"
            onClick={onToggleCollapse}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
          </button>
        </div>

        <div className="sidebar-klh-strip">
          <KlhLogo size={collapsed ? "sm" : "md"} />
        </div>

        <nav className="nav-list" aria-label="Main workspace">
          {!collapsed && <div className="sidebar-section-label">Workspace</div>}
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-item ${activeView === item.id ? "active" : ""}`}
                data-tooltip={item.label}
                aria-current={activeView === item.id ? "page" : undefined}
                onClick={() => handleNav(item.id)}
              >
                <Icon size={17} style={{ flexShrink: 0 }} />
                {!collapsed && (
                  <>
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {item.label}
                    </span>
                    {item.badge && <span className="nav-badge">{item.badge}</span>}
                  </>
                )}
              </button>
            );
          })}

          {!collapsed && <div className="sidebar-section-label">Account</div>}
          {accountItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-item ${activeView === item.id ? "active" : ""}`}
                data-tooltip={item.label}
                aria-current={activeView === item.id ? "page" : undefined}
                onClick={() => handleNav(item.id)}
              >
                <Icon size={17} style={{ flexShrink: 0 }} />
                {!collapsed && <span>{item.label}</span>}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className="nav-item danger"
            data-tooltip="Logout"
            onClick={() => {
              onClose();
              onLogout();
            }}
          >
            <LogOut size={17} style={{ flexShrink: 0 }} />
            {!collapsed && <span>Logout</span>}
          </button>

          <button
            type="button"
            className="sidebar-user-chip"
            style={{ width: "100%", textAlign: "left", cursor: "pointer" }}
            onClick={() => handleNav("profile")}
            title={user?.full_name || "Profile"}
          >
            <div className="user-avatar">{getInitials(user?.full_name)}</div>
            {!collapsed && (
              <div className="sidebar-user-info">
                <strong>{user?.full_name || "Student"}</strong>
                <span>{user?.email || ""}</span>
              </div>
            )}
          </button>
        </div>
      </aside>
    </>
  );
}
