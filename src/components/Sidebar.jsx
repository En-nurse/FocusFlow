import { useState, useEffect, useRef } from "react";
import { NavLink, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useTasks } from "../context/useTasks";
import { useToast } from "../context/useToast";
import "./Sidebar.css";
import appLogo from "../assets/logo.png";
import { supabase } from "../lib/supabase";
import UserAvatar from "./UserAvatar";
import { useSettings } from "../context/useSettings";

function Sidebar() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { user, tasks, updateUser } = useTasks();
  const { settings } = useSettings();
  const isEnglish = settings.language === "en";
  const { showToast, showConfirm } = useToast();
  const [loggingOut, setLoggingOut] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef(null);
  const [settingsOpen, setSettingsOpen] = useState(location.pathname === "/settings");
  const settingsSection = searchParams.get("section") || "profile";
  const settingsCategories = [
    ["profile", "My Profile", "โปรไฟล์"],
    ["appearance", "Appearance", "รูปลักษณ์"],
    ["preferences", "Preferences", "การตั้งค่า"],
    ["notifications", "Notifications", "การแจ้งเตือน"],
    ["security", "Security", "ความปลอดภัย"],
    ["data", "Data & Account", "ข้อมูลและบัญชี"],
  ];

  useEffect(() => {
    if (location.pathname === "/settings") setSettingsOpen(true);
    else setSettingsOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!accountMenuOpen) return undefined;
    const closeOnOutside = (event) => {
      if (!accountMenuRef.current?.contains(event.target)) setAccountMenuOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setAccountMenuOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [accountMenuOpen]);

  // ซิงค์อีเมลของผู้ใช้จาก Supabase Auth session เข้าสู่ TaskContext
  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user: authUser } }) => {
      if (authUser?.email && user.email !== authUser.email) {
        updateUser({ email: authUser.email });
      }
    });
  }, [user.email, updateUser]);

  const handleLogout = () => {
    if (loggingOut) return;
    showConfirm({
      title: isEnglish ? "Sign out" : "ออกจากระบบ",
      message: isEnglish ? "Are you sure you want to sign out of FocusFlow?" : "คุณแน่ใจหรือไม่ว่าต้องการออกจากระบบ FocusFlow?",
      confirmText: isEnglish ? "Sign out" : "ออกจากระบบ",
      cancelText: isEnglish ? "Cancel" : "ยกเลิก",
      type: "danger",
      onConfirm: async () => {
        setLoggingOut(true);
        try {
          const { error } = await supabase.auth.signOut();
          if (error) {
            showToast(
              "เกิดข้อผิดพลาดในการออกจากระบบ: " + error.message,
              "error",
            );
            return;
          }
          showToast(isEnglish ? "Signed out" : "ออกจากระบบสำเร็จ", "info");
          navigate("/login", { replace: true });
        } catch {
          showToast(
            "เกิดข้อผิดพลาดในการเชื่อมต่อ กรุณาลองใหม่อีกครั้ง",
            "error",
          );
        } finally {
          setLoggingOut(false);
        }
      },
    });
  };

  const pendingTasksCount = tasks.filter(
    (t) => t.status !== "Completed",
  ).length;

  const navItems = [
    {
      to: "/dashboard",
      label: "Dashboard",
      icon: (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="19"
          height="19"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect width="7" height="9" x="3" y="3" rx="1.5" />
          <rect width="7" height="5" x="14" y="3" rx="1.5" />
          <rect width="7" height="9" x="14" y="12" rx="1.5" />
          <rect width="7" height="5" x="3" y="16" rx="1.5" />
        </svg>
      ),
    },
    {
      to: "/tasks",
      label: "My Tasks",
      badge: pendingTasksCount > 0 ? pendingTasksCount : null,
      icon: (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="19"
          height="19"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="m9 11 3 3L22 4" />
          <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
        </svg>
      ),
    },
    {
      to: "/calendar",
      label: "Calendar",
      icon: (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="19"
          height="19"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M8 2v4" />
          <path d="M16 2v4" />
          <rect width="18" height="18" x="3" y="4" rx="2" />
          <path d="M3 10h18" />
        </svg>
      ),
    },
    {
      to: "/settings",
      label: "Settings",
      icon: (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="19"
          height="19"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-1.7 2.94-.08-.02a1.7 1.7 0 0 0-1.78.6l-.05.07h-3.4l-.04-.08a1.7 1.7 0 0 0-1.55-1.02 1.7 1.7 0 0 0-.72.16l-.08.04-2.94-1.7.02-.08a1.7 1.7 0 0 0-.6-1.78l-.07-.05v-3.4l.08-.04a1.7 1.7 0 0 0 1.02-1.55 1.7 1.7 0 0 0-.16-.72l-.04-.08 1.7-2.94.08.02a1.7 1.7 0 0 0 1.78-.6l.05-.07h3.4l.04.08a1.7 1.7 0 0 0 1.55 1.02 1.7 1.7 0 0 0 .72-.16l.08-.04 2.94 1.7-.02.08a1.7 1.7 0 0 0 .6 1.78l.07.05v3.4l-.08.04a1.7 1.7 0 0 0-.95 1.22Z" />
        </svg>
      ),
    },
    {
      to: "/workspace",
      label: "Workspace",
      icon: (
        <svg xmlns="http://www.w3.org/2000/svg" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
          <circle cx="10" cy="7" r="4" />
          <path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      ),
    },
  ];
  const orderedNavItems = [...navItems].sort((a, b) => {
    if (a.to === "/settings") return 1;
    if (b.to === "/settings") return -1;
    return 0;
  });

  return (
    <aside className="app-sidebar">
      {/* Brand Header */}
      <div className="sidebar-brand">
        <div className="brand-logo-glow">
          <div className="brand-logo-icon">
            <img
              src={appLogo}
              alt="FocusFlow Logo"
              className="brand-logo-img"
            />
          </div>
        </div>
        <div className="brand-text">
          <div className="brand-title-row">
            <h2>FocusFlow</h2>
          </div>
          <span>{isEnglish ? "Task & Flow Manager" : "จัดการงานและโฟกัส"}</span>
        </div>
      </div>

      {/* Navigation */}
      <nav className="sidebar-nav">
        <div className="nav-section-title">{isEnglish ? "MENU" : "เมนู"}</div>
        <ul>
          {orderedNavItems.map((item) => item.to === "/settings" ? (
            <li key={item.to} className="sidebar-settings-item">
              <button
                type="button"
                className={`sidebar-link sidebar-settings-trigger ${location.pathname === "/settings" ? "active" : ""}`}
                aria-expanded={settingsOpen}
                aria-controls="sidebar-settings-submenu"
                onClick={() => setSettingsOpen((open) => !open)}
              >
                <span className="link-icon">{item.icon}</span>
                <span className="link-label">{isEnglish ? item.label : "การตั้งค่า"}</span>
                <svg className={`settings-chevron ${settingsOpen ? "is-open" : ""}`} width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m6 9 6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </button>
              {settingsOpen && <ul id="sidebar-settings-submenu" className="sidebar-settings-submenu">
                {settingsCategories.map(([id, english, thai]) => (
                  <li key={id}><button type="button" className={`sidebar-settings-subitem ${location.pathname === "/settings" && settingsSection === id ? "active" : ""}`} onClick={() => navigate(`/settings?section=${id}`)}>{isEnglish ? english : thai}</button></li>
                ))}
              </ul>}
            </li>
          ) : (
            <li key={item.to}>
              <NavLink
                to={item.to}
                className={({ isActive }) =>
                  `sidebar-link ${isActive ? "active" : ""}`
                }
              >
                <span className="link-icon">{item.icon}</span>
                <span className="link-label">{isEnglish ? item.label : ({ Dashboard: "แดชบอร์ด", "My Tasks": "งานของฉัน", Calendar: "ปฏิทิน", Settings: "การตั้งค่า", Workspace: "ทีม" }[item.label] || item.label)}</span>
                {item.badge !== undefined && item.badge !== null && (
                  <span className="nav-badge-pill">{item.badge}</span>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      {/* User Profile Footer */}
      <div className="sidebar-footer" ref={accountMenuRef}>
        <button
          type="button"
          className="user-profile-preview"
          onClick={() => setAccountMenuOpen((open) => !open)}
          title={isEnglish ? "Open your profile" : "เปิดโปรไฟล์"}
          aria-haspopup="menu"
          aria-expanded={accountMenuOpen}
        >
          <div className="user-avatar-frame">
            <UserAvatar
              src={user.avatarUrl}
              name={user.name}
              email={user.email}
              alt="Avatar"
              className="sidebar-avatar-img"
            />
            <span className="avatar-online-dot" />
          </div>
          <div className="user-info">
            <span className="user-name">{user.name || "ผู้ใช้งาน"}</span>
            <span className="user-email">{user.email || ""}</span>
          </div>
        </button>

        {accountMenuOpen && <div className="account-menu-popover" role="menu" aria-label={isEnglish ? "Account menu" : "เมนูบัญชี"}>
          <div className="account-menu-heading">
            <div className="account-menu-avatar"><UserAvatar src={user.avatarUrl} name={user.name} email={user.email} alt="" /></div>
            <div className="account-menu-identity"><strong>{user.name || (isEnglish ? "Your account" : "บัญชีของคุณ")}</strong><span>{user.email || ""}</span></div>
          </div>
          <div className="account-menu-divider" />
          <button type="button" role="menuitem" onClick={() => { setAccountMenuOpen(false); navigate("/settings?section=profile"); }}><span aria-hidden="true">♙</span>{isEnglish ? "Profile" : "โปรไฟล์"}</button>
          <button type="button" role="menuitem" onClick={() => { setAccountMenuOpen(false); navigate(`/settings?section=${settingsSection}`); }}><span aria-hidden="true">⚙</span>{isEnglish ? "Settings" : "การตั้งค่า"}</button>
          <div className="account-menu-divider" />
          <button type="button" role="menuitem" className="account-menu-signout" disabled={loggingOut} onClick={handleLogout}><span aria-hidden="true">⇥</span>{loggingOut ? (isEnglish ? "Signing out..." : "กำลังออกจากระบบ...") : (isEnglish ? "Sign out" : "ออกจากระบบ")}</button>
        </div>}
      </div>
    </aside>
  );
}

export default Sidebar;
