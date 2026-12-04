import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useTasks } from "../context/useTasks";
import { useToast } from "../context/useToast";
import { useSettings } from "../context/useSettings";
import UserAvatar from "../components/UserAvatar";
import { supabase } from "../lib/supabase";
import {
  ALLOWED_IMAGE_TYPES,
  MAX_IMAGE_SIZE,
  TASK_IMAGES_BUCKET,
  uploadTaskImage,
  removeStorageFile,
  isUserStoragePath,
  validateImageFile,
} from "../lib/taskStorage";
import { formatDisplayDate, getLocalDateString } from "../lib/date";
import "./Settings.css";

const CATEGORIES = [
  { id: "profile", label: "My Profile", thai: "โปรไฟล์", icon: "♙" },
  { id: "appearance", label: "Appearance", thai: "รูปลักษณ์", icon: "◐" },
  { id: "preferences", label: "Preferences", thai: "การตั้งค่า", icon: "☷" },
  { id: "notifications", label: "Notifications", thai: "การแจ้งเตือน", icon: "♧" },
  { id: "security", label: "Security", thai: "ความปลอดภัย", icon: "◇" },
  { id: "data", label: "Data & Account", thai: "ข้อมูลและบัญชี", icon: "▤" },
];

const CATEGORY_IDS = new Set(CATEGORIES.map((category) => category.id));

const ACCENT_COLORS = [
  { value: "#3b82f6", label: "Ocean blue" },
  { value: "#8b5cf6", label: "Violet" },
  { value: "#10b981", label: "Emerald" },
  { value: "#f43f5e", label: "Rose" },
];

const getInitialProfile = (user) => ({ name: user.name || "", bio: user.bio || "" });

const downloadFile = (filename, contents, type) => {
  const blob = new Blob([contents], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const csvCell = (value) => `"${String(value ?? "").replaceAll('"', '""')}"`;

function SettingRow({ title, description, children }) {
  return (
    <div className="setting-row">
      <div className="setting-row-copy">
        <strong>{title}</strong>
        {description && <p>{description}</p>}
      </div>
      <div className="setting-row-control">{children}</div>
    </div>
  );
}

function Toggle({ checked, onChange, label, disabled = false }) {
  return (
    <button
      type="button"
      className={`settings-toggle ${checked ? "is-on" : ""}`}
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
    >
      <span />
    </button>
  );
}

function Settings() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, tasks, updateUser, deleteTask } = useTasks();
  const { showToast, showConfirm } = useToast();
  const { settings, settingsReady, updateSettings, resetSettings } = useSettings();
  const [activeCategory, setActiveCategory] = useState(() => {
    const section = searchParams.get("section");
    return CATEGORY_IDS.has(section) ? section : "profile";
  });
  const isEnglish = settings.language === "en";
  const tr = (thai, english) => (isEnglish ? english : thai);

  const [profileForm, setProfileForm] = useState(() => getInitialProfile(user));
  const [avatarPath, setAvatarPath] = useState(user.avatarUrl || "");
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState("");
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const avatarInputRef = useRef(null);

  const [sendingPassword, setSendingPassword] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [deletingTasks, setDeletingTasks] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [storage, setStorage] = useState({ loading: false, count: 0, bytes: 0, error: "" });

  useEffect(() => {
    setProfileForm(getInitialProfile(user));
    setAvatarPath(user.avatarUrl || "");
    setRemoveAvatar(false);
    setAvatarFile(null);
    setAvatarPreview("");
  }, [user]);

  useEffect(() => {
    const section = searchParams.get("section");
    if (CATEGORY_IDS.has(section) && section !== activeCategory) setActiveCategory(section);
  }, [searchParams, activeCategory]);

  useEffect(() => () => {
    if (avatarPreview.startsWith("blob:")) URL.revokeObjectURL(avatarPreview);
  }, [avatarPreview]);

  useEffect(() => {
    if (activeCategory !== "data") return;
    let active = true;
    const loadStorageUsage = async () => {
      try {
        const { data: authData, error: authError } = await supabase.auth.getUser();
        if (authError) throw authError;
        if (!authData.user) throw new Error("กรุณาเข้าสู่ระบบใหม่อีกครั้ง");
        const { data, error } = await supabase.storage
          .from(TASK_IMAGES_BUCKET)
          .list(authData.user.id, { limit: 1000, sortBy: { column: "name", order: "asc" } });
        if (error) throw error;
        const files = (data || []).filter((item) => item.id && item.name);
        const bytes = files.reduce((total, file) => total + Number(file.metadata?.size || 0), 0);
        if (active) setStorage({ loading: false, count: files.length, bytes, error: "" });
      } catch {
        if (active) setStorage({ loading: false, count: 0, bytes: 0, error: "อ่านข้อมูลพื้นที่จัดเก็บไม่ได้ ตรวจสอบ Storage policy ของ task-images" });
      }
    };
    loadStorageUsage();
    return () => { active = false; };
  }, [activeCategory]);

  const profileDirty =
    profileForm.name.trim() !== (user.name || "") ||
    profileForm.bio.trim() !== (user.bio || "") ||
    Boolean(avatarFile) || removeAvatar;

  const exportRows = useMemo(() => tasks.map((task) => ({
    id: task.id,
    title: task.title,
    description: task.description || "",
    status: task.status || "Not Started",
    priority: task.priority || "Normal",
    startDate: task.startDate || "",
    dueDate: task.dueDate || "",
    category: task.category || "",
    tags: (task.tags || []).join(", "),
    checklist: JSON.stringify(task.checklist || []),
    createdAt: task.createdAt || "",
  })), [tasks]);

  const displayAvatar = avatarPreview || (removeAvatar ? "" : avatarPath || "");

  const saveSetting = async (patch) => {
    try {
      const result = await updateSettings(patch);
      showToast(
        result.synced ? tr("บันทึกและซิงก์การตั้งค่าแล้ว", "Settings saved and synced") : tr("บันทึกไว้ในอุปกรณ์แล้ว แต่ซิงก์บัญชีไม่สำเร็จ", "Saved on this device, but account sync failed"),
        result.synced ? "success" : "info",
      );
    } catch (error) {
      showToast(error.message || tr("บันทึกการตั้งค่าไม่สำเร็จ", "Could not save settings"), "error");
    }
  };

  const handleCategoryChange = (categoryId) => {
    if (!CATEGORY_IDS.has(categoryId)) return;
    if (categoryId !== activeCategory && categoryId === "data") {
      setStorage((current) => ({ ...current, loading: true, error: "" }));
    }
    setActiveCategory(categoryId);
    setSearchParams({ section: categoryId }, { replace: true });
  };

  const confirmResetSettings = () => {
    showConfirm({
      title: tr("คืนค่าการตั้งค่าเริ่มต้น", "Reset settings to defaults"),
      message: tr("การตั้งค่ารูปลักษณ์ การแจ้งเตือน และ Preferences จะกลับเป็นค่าเริ่มต้น โปรไฟล์และ Tasks จะไม่เปลี่ยนแปลง", "Appearance, notifications, and preferences will return to their defaults. Your profile and tasks will not be changed."),
      confirmText: tr("คืนค่าเริ่มต้น", "Reset settings"),
      cancelText: tr("ยกเลิก", "Cancel"),
      type: "info",
      onConfirm: async () => {
        try {
          const result = await resetSettings();
          showToast(result.synced ? tr("คืนค่าการตั้งค่าแล้ว", "Settings reset") : tr("คืนค่าในอุปกรณ์แล้ว แต่ซิงก์ไม่สำเร็จ", "Reset on this device, but sync failed"), result.synced ? "success" : "info");
        } catch (error) {
          showToast(error.message || tr("คืนค่าการตั้งค่าไม่สำเร็จ", "Could not reset settings"), "error");
        }
      },
    });
  };

  const handleAvatarSelect = (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      showToast("รองรับเฉพาะไฟล์รูปภาพ JPG, PNG และ WebP", "error");
      return;
    }
    if (file.size > MAX_IMAGE_SIZE) {
      showToast("รูปโปรไฟล์ต้องมีขนาดไม่เกิน 2MB", "error");
      return;
    }
    if (avatarPreview.startsWith("blob:")) URL.revokeObjectURL(avatarPreview);
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
    setRemoveAvatar(false);
  };

  const cancelProfileChanges = () => {
    setProfileForm(getInitialProfile(user));
    setAvatarPath(user.avatarUrl || "");
    setAvatarFile(null);
    if (avatarPreview.startsWith("blob:")) URL.revokeObjectURL(avatarPreview);
    setAvatarPreview("");
    setRemoveAvatar(false);
  };

  const saveProfile = async (event) => {
    event.preventDefault();
    const name = profileForm.name.trim();
    if (!name) {
      showToast("กรุณากรอกชื่อผู้ใช้งาน", "error");
      return;
    }
    if (savingProfile) return;

    setSavingProfile(true);
    let uploadedPath = "";
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) throw new Error("ไม่พบผู้ใช้งานปัจจุบัน กรุณาเข้าสู่ระบบใหม่");

      const oldAvatar = user.avatarUrl || "";
      if (avatarFile) {
        validateImageFile(avatarFile);
        uploadedPath = await uploadTaskImage(avatarFile, authData.user.id);
      }

      const metadata = {
        ...authData.user.user_metadata,
        full_name: name,
        bio: profileForm.bio.trim(),
      };
      if (uploadedPath) metadata.avatar_path = uploadedPath;
      if (removeAvatar) metadata.avatar_path = null;

      const { data, error } = await supabase.auth.updateUser({ data: metadata });
      if (error) throw error;

      const nextAvatar = removeAvatar ? "" : uploadedPath || oldAvatar;
      updateUser({
        name,
        bio: profileForm.bio.trim(),
        email: data.user?.email || user.email,
        avatarUrl: nextAvatar,
      });
      if (oldAvatar && oldAvatar !== nextAvatar && isUserStoragePath(oldAvatar, authData.user.id)) {
        await removeStorageFile(oldAvatar, authData.user.id);
      }
      setAvatarFile(null);
      setAvatarPreview("");
      setRemoveAvatar(false);
      showToast("บันทึกโปรไฟล์ไปยังบัญชี Supabase แล้ว", "success");
    } catch (error) {
      if (uploadedPath) {
        const { data } = await supabase.auth.getUser();
        if (data.user) await removeStorageFile(uploadedPath, data.user.id);
      }
      showToast(error.message || "บันทึกโปรไฟล์ไม่สำเร็จ", "error");
    } finally {
      setSavingProfile(false);
    }
  };

  const sendPasswordReset = async () => {
    if (!user.email || sendingPassword) return;
    setSendingPassword(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(user.email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      showToast(`ส่งลิงก์ตั้งรหัสผ่านใหม่ไปที่ ${user.email} แล้ว`, "success");
    } catch (error) {
      showToast(error.message || "ส่งลิงก์ตั้งรหัสผ่านไม่สำเร็จ", "error");
    } finally {
      setSendingPassword(false);
    }
  };

  const signOut = (scope) => {
    if (signingOut) return;
    showConfirm({
      title: scope === "global" ? "ออกจากระบบทุกอุปกรณ์" : "ออกจากระบบ",
      message: scope === "global"
        ? "ระบบจะยกเลิกเซสชันของบัญชีนี้ในทุกอุปกรณ์ คุณจะต้องเข้าสู่ระบบใหม่"
        : "คุณต้องการออกจากระบบบนอุปกรณ์นี้หรือไม่?",
      confirmText: "ยืนยันออกจากระบบ",
      cancelText: "ยกเลิก",
      type: "danger",
      onConfirm: async () => {
        setSigningOut(true);
        try {
          const { error } = await supabase.auth.signOut({ scope });
          if (error) throw error;
          showToast("ออกจากระบบแล้ว", "success");
          navigate("/login", { replace: true });
        } catch (error) {
          showToast(error.message || "ออกจากระบบไม่สำเร็จ", "error");
        } finally {
          setSigningOut(false);
        }
      },
    });
  };

  const confirmDeleteTasks = () => {
    if (deletingTasks || tasks.length === 0) return;
    showConfirm({
      title: "ลบ Tasks ทั้งหมด",
      message: `การดำเนินการนี้จะลบงาน ${tasks.length} รายการและไฟล์แนบของงานออกจากบัญชีนี้อย่างถาวร`,
      confirmText: "ลบงานทั้งหมด",
      cancelText: "เก็บข้อมูลไว้",
      type: "danger",
      onConfirm: async () => {
        setDeletingTasks(true);
        let deleted = 0;
        try {
          for (const task of [...tasks]) {
            await deleteTask(task.id);
            deleted += 1;
          }
          showToast("ลบ Tasks ทั้งหมดแล้ว", "success");
        } catch (error) {
          showToast(`ลบแล้ว ${deleted} รายการ แต่รายการที่เหลือลบไม่สำเร็จ: ${error.message}`, "error");
        } finally {
          setDeletingTasks(false);
        }
      },
    });
  };

  const confirmDeleteAccount = () => {
    if (deletingAccount) return;
    showConfirm({
      title: "ลบบัญชี FocusFlow",
      message: "บัญชี Tasks และไฟล์ของคุณจะถูกลบถาวร การกู้คืนทำไม่ได้ ต้องติดตั้ง Supabase Edge Function delete-account ก่อนใช้งาน",
      confirmText: "ลบบัญชีถาวร",
      cancelText: "ยกเลิก",
      type: "danger",
      onConfirm: async () => {
        setDeletingAccount(true);
        try {
          const { error } = await supabase.functions.invoke("delete-account", { body: {} });
          if (error) throw error;
          await supabase.auth.signOut({ scope: "local" });
          showToast("บัญชีถูกลบแล้ว", "success");
          navigate("/register", { replace: true });
        } catch (error) {
          showToast(error.message || "ลบบัญชีไม่สำเร็จ ตรวจสอบการ Deploy Edge Function", "error");
        } finally {
          setDeletingAccount(false);
        }
      },
    });
  };

  const exportJson = () => {
    const contents = JSON.stringify({ exportedAt: new Date().toISOString(), user: user.email, tasks: exportRows }, null, 2);
    downloadFile("focusflow-tasks.json", contents, "application/json;charset=utf-8");
    showToast("ส่งออก Tasks เป็น JSON แล้ว", "success");
  };

  const exportCsv = () => {
    const columns = Object.keys(exportRows[0] || {
      id: "", title: "", description: "", status: "", priority: "", startDate: "", dueDate: "", category: "", tags: "", checklist: "", createdAt: "",
    });
    const rows = [columns.map(csvCell).join(","), ...exportRows.map((row) => columns.map((column) => csvCell(row[column])).join(","))];
    downloadFile("focusflow-tasks.csv", `\uFEFF${rows.join("\r\n")}`, "text/csv;charset=utf-8");
    showToast("ส่งออก Tasks เป็น CSV แล้ว", "success");
  };

  const renderProfile = () => (
    <form className="settings-profile-form settings-panel settings-profile-panel" onSubmit={saveProfile}>
      <div className="settings-profile-heading">
        <h3>{tr("ข้อมูลโปรไฟล์", "Profile details")}</h3>
        <p>{tr("ข้อมูลนี้ใช้แสดงตัวตนของคุณในพื้นที่ทำงาน", "This information identifies you across your workspace")}</p>
      </div>
      <div className="settings-avatar-row">
        <div className="settings-avatar-frame">
          <UserAvatar src={displayAvatar} name={profileForm.name || user.name} email={user.email} alt={tr("รูปโปรไฟล์", "Profile photo")} />
        </div>
        <div className="settings-avatar-actions">
          <strong>{tr("รูปโปรไฟล์", "Profile photo")}</strong>
          <span>{tr("ไฟล์ JPG, PNG หรือ WebP ขนาดไม่เกิน 2MB", "JPG, PNG, or WebP up to 2 MB")}</span>
          <div>
            <button type="button" className="settings-secondary-btn" onClick={() => avatarInputRef.current?.click()}>{tr("เลือกรูป", "Choose photo")}</button>
            {(avatarPath || avatarFile) && <button type="button" className="settings-text-btn" onClick={() => { setAvatarFile(null); setAvatarPreview(""); setRemoveAvatar(true); }}>{tr("ใช้รูปเริ่มต้น", "Use default photo")}</button>}
          </div>
          <input ref={avatarInputRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={handleAvatarSelect} />
        </div>
      </div>

      <div className="settings-form-grid">
        <label className="settings-input-group">
          <span>{tr("ชื่อผู้ใช้งาน", "Display name")}</span>
          <input value={profileForm.name} maxLength={60} required onChange={(event) => setProfileForm((current) => ({ ...current, name: event.target.value }))} />
        </label>
        <label className="settings-input-group settings-email-field">
          <span>{tr("อีเมลบัญชี", "Account email")}</span>
          <input className="settings-email-input" type="email" value={user.email || ""} readOnly aria-readonly="true" title={user.email || ""} />
          <small>{tr("ใช้อีเมลนี้เข้าสู่ระบบ และแก้ไขจากหน้านี้ไม่ได้", "Used to sign in. It cannot be changed here.")}</small>
        </label>
        <label className="settings-input-group settings-bio-group">
          <span>{tr("ข้อความแนะนำตัว", "Bio")} <small>{profileForm.bio.length}/160</small></span>
          <textarea rows={4} maxLength={160} value={profileForm.bio} onChange={(event) => setProfileForm((current) => ({ ...current, bio: event.target.value }))} placeholder={tr("เล่าเกี่ยวกับตัวคุณสั้น ๆ", "A short introduction about you")} />
        </label>
      </div>

      <div className="settings-form-actions">
        <button type="button" className="settings-secondary-btn" disabled={!profileDirty || savingProfile} onClick={cancelProfileChanges}>{tr("ยกเลิก", "Cancel")}</button>
        <button type="submit" className="settings-primary-btn" disabled={!profileDirty || savingProfile}>
          {savingProfile ? tr("กำลังบันทึก...", "Saving...") : tr("บันทึกการเปลี่ยนแปลง", "Save changes")}
        </button>
      </div>
    </form>
  );

  const renderAppearance = () => (
    <div className="settings-sections">
      <section className="settings-panel">
        <h3>{tr("ธีม", "Theme")}</h3>
        <p className="settings-panel-desc">{tr("เลือกสว่าง มืด หรือใช้การตั้งค่าของระบบ", "Choose light, dark, or follow your system setting")}</p>
        <div className="theme-options">
          {[{ id: "light", label: tr("สว่าง", "Light") }, { id: "dark", label: tr("มืด", "Dark") }, { id: "system", label: tr("ตามระบบ", "System") }].map((theme) => (
            <button key={theme.id} type="button" className={`theme-option ${settings.theme === theme.id ? "selected" : ""}`} onClick={() => saveSetting({ theme: theme.id })} aria-pressed={settings.theme === theme.id}>
              <span className={`theme-preview theme-preview-${theme.id}`}><i /><i /><i /></span>
              <span>{theme.label}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="settings-panel">
        <h3>{tr("สีเน้น", "Accent color")}</h3>
        <p className="settings-panel-desc">{tr("สีหลักของเมนูและปุ่มสำคัญ", "Primary color used for navigation and key actions")}</p>
        <div className="accent-options" role="group" aria-label={tr("เลือกสีเน้น", "Choose accent color")}>
          {ACCENT_COLORS.map((color) => (
            <button key={color.value} type="button" className={`accent-swatch ${settings.accentColor === color.value ? "selected" : ""}`} style={{ "--swatch": color.value }} aria-label={color.label} aria-pressed={settings.accentColor === color.value} onClick={() => saveSetting({ accentColor: color.value })} />
          ))}
        </div>
      </section>
    </div>
  );

  const renderPreferences = () => (
    <div className="settings-sections">
      <section className="settings-panel">
        <SettingRow title={tr("ภาษา", "Language")} description={tr("ใช้กับเมนูหลักและหน้า Settings", "Applied to primary navigation and Settings")}>
          <select value={settings.language} aria-label={tr("ภาษา", "Language")} onChange={(event) => saveSetting({ language: event.target.value })}><option value="th">ไทย</option><option value="en">English</option></select>
        </SettingRow>
        <SettingRow title={tr("รูปแบบวันที่", "Date format")} description={`${tr("ตัวอย่างวันนี้", "Today's date")}: ${formatDisplayDate(getLocalDateString())}`}>
          <select value={settings.dateFormat} onChange={(event) => saveSetting({ dateFormat: event.target.value })} aria-label={tr("รูปแบบวันที่", "Date format")}>
            <option value="th">{tr("ไทย (พ.ศ.)", "Thai Buddhist calendar")}</option><option value="dmy">DD/MM/YYYY</option><option value="mdy">MM/DD/YYYY</option>
          </select>
        </SettingRow>
        <SettingRow title={tr("รูปแบบเวลา", "Time format")} description={tr("ยังไม่มีฟิลด์เวลาในงาน จึงยังไม่มีผลกับการแสดงผล", "Tasks do not currently have time fields, so this setting has no effect yet")}>
          <select value={settings.timeFormat} disabled aria-label={tr("รูปแบบเวลา", "Time format")}><option value="24h">{tr("24 ชั่วโมง", "24-hour")}</option><option value="12h">{tr("12 ชั่วโมง (ยังไม่รองรับ)", "12-hour (unavailable)")}</option></select>
        </SettingRow>
        <SettingRow title={tr("วันเริ่มต้นของสัปดาห์", "Week starts on")} description={tr("กำหนดวันแรกของตาราง Calendar", "Sets the first day in Calendar")}>
          <select value={settings.weekStart} onChange={(event) => saveSetting({ weekStart: event.target.value })} aria-label={tr("วันเริ่มต้นของสัปดาห์", "Week starts on")}>
            <option value="sunday">{tr("วันอาทิตย์", "Sunday")}</option><option value="monday">{tr("วันจันทร์", "Monday")}</option>
          </select>
        </SettingRow>
        <SettingRow title={tr("หน้าเริ่มต้นหลังเข้าสู่ระบบ", "Default landing page")} description={tr("เปิดหน้านี้หลังเข้าสู่ระบบ", "Open this page after signing in")}>
          <select value={settings.defaultLanding} onChange={(event) => saveSetting({ defaultLanding: event.target.value })} aria-label={tr("หน้าเริ่มต้น", "Landing page")}>
            <option value="dashboard">Dashboard</option><option value="tasks">My Tasks</option><option value="calendar">Calendar</option>
          </select>
        </SettingRow>
        <SettingRow title={tr("มุมมองเริ่มต้นของ My Tasks", "Default My Tasks view")} description={tr("เลือกรายการหรือบอร์ด Kanban", "Choose list or Kanban board")}>
          <select value={settings.tasksView} onChange={(event) => saveSetting({ tasksView: event.target.value })} aria-label={tr("มุมมองเริ่มต้นของ My Tasks", "Default My Tasks view")}>
            <option value="list">List View</option><option value="board">Kanban Board</option>
          </select>
        </SettingRow>
      </section>
      <div className="settings-reset-row">
        <div><strong>{tr("คืนค่าการตั้งค่า", "Reset preferences")}</strong><span>{tr("คืนค่ารูปลักษณ์และ Preferences เป็นค่าเริ่มต้น", "Restore appearance and preferences to their defaults")}</span></div>
        <button type="button" className="settings-secondary-btn" onClick={confirmResetSettings}>{tr("คืนค่าเริ่มต้น", "Reset to defaults")}</button>
      </div>
    </div>
  );

  const renderNotifications = () => (
    <section className="settings-panel">
      <p className="settings-panel-desc">{tr("แจ้งเตือนภายในแอปวันละครั้ง เมื่อเปิดแอปและโหลด Tasks สำเร็จ", "In-app reminders appear once a day after the app loads your tasks")}</p>
      {[
        ["dueSoon", tr("งานใกล้ครบกำหนด", "Upcoming deadlines"), tr("แจ้งเมื่องานครบกำหนดวันพรุ่งนี้", "Remind me about tasks due tomorrow")],
        ["overdue", tr("งานที่เลยกำหนด", "Overdue tasks"), tr("แจ้งจำนวนงานที่ยังไม่เสร็จและเลยกำหนด", "Show the count of unfinished overdue tasks")],
        ["calendarActivity", tr("กิจกรรมใน Calendar", "Calendar activity"), tr("แจ้งเมื่อมีงานที่กำหนดส่งวันนี้", "Remind me about tasks due today")],
        ["sound", tr("เสียงแจ้งเตือน", "Notification sound"), tr("เล่นเสียงสั้น ๆ เมื่อแสดง Toast ในแอป", "Play a short sound with in-app toasts")],
      ].map(([key, title, description]) => (
        <SettingRow key={key} title={title} description={description}>
          <Toggle checked={settings.notifications[key]} label={title} onChange={(value) => saveSetting({ notifications: { ...settings.notifications, [key]: value } })} />
        </SettingRow>
      ))}
      <p className="settings-inline-note">{tr("การแจ้งเตือนไม่ทำงานเมื่อปิดแอป และไม่มี Push Notification เบื้องหลัง", "Reminders do not run while the app is closed. Background push notifications are not available.")}</p>
    </section>
  );

  const renderSecurity = () => (
    <div className="settings-sections">
      <section className="settings-panel">
        <h3>{tr("รหัสผ่าน", "Password")}</h3>
        <SettingRow title={tr("ตั้งรหัสผ่านใหม่", "Reset password")} description={tr("ส่งลิงก์ยืนยันไปยังอีเมลบัญชีของคุณ", "Send a reset link to your account email")}>
          <button type="button" className="settings-secondary-btn" disabled={sendingPassword} onClick={sendPasswordReset}>{sendingPassword ? tr("กำลังส่ง...", "Sending...") : tr("ส่งลิงก์", "Send link")}</button>
        </SettingRow>
      </section>
      <section className="settings-panel">
        <h3>{tr("เซสชัน", "Sessions")}</h3>
        <SettingRow title={tr("ออกจากระบบอุปกรณ์นี้", "Sign out on this device")} description={tr("สิ้นสุดเซสชันปัจจุบัน", "End the current session")}>
          <button type="button" className="settings-secondary-btn" disabled={signingOut} onClick={() => signOut("local")}>{tr("ออกจากระบบ", "Sign out")}</button>
        </SettingRow>
        <SettingRow title={tr("ออกจากระบบทุกอุปกรณ์", "Sign out on all devices")} description={tr("Supabase Auth จะยกเลิกเซสชันอื่นของบัญชีนี้ด้วย", "Supabase Auth will revoke the other sessions on this account")}>
          <button type="button" className="settings-secondary-btn" disabled={signingOut} onClick={() => signOut("global")}>{tr("ออกจากทุกอุปกรณ์", "Sign out everywhere")}</button>
        </SettingRow>
      </section>
      <p className="settings-inline-note">{tr("การเปลี่ยนรหัสผ่านใช้ลิงก์ยืนยันทางอีเมล", "Password changes use a verification link sent by email")}</p>
    </div>
  );

  const renderData = () => (
    <div className="settings-sections">
      <section className="settings-panel">
        <div className="settings-export-layout"><div className="settings-export-copy">
          <h3>{tr("ส่งออก Tasks", "Export tasks")}</h3>
        <p className="settings-panel-desc">{tr("ดาวน์โหลดข้อมูล Tasks ของบัญชีที่เข้าสู่ระบบอยู่", "Download tasks from the signed-in account")}</p>
        </div>
        <div className="settings-button-row">
          <button type="button" className="settings-secondary-btn" onClick={exportCsv}>{tr("ส่งออก CSV", "Export CSV")}</button>
          <button type="button" className="settings-primary-btn" onClick={exportJson}>{tr("ส่งออก JSON", "Export JSON")}</button>
        </div>
      </div>
      </section>
      <section className="settings-panel">
        <h3>{tr("พื้นที่จัดเก็บไฟล์แนบ", "Attachment storage")}</h3>
        {storage.loading ? <p className="settings-panel-desc">{tr("กำลังอ่านข้อมูล Storage...", "Reading storage usage...")}</p> : storage.error ? <p className="settings-error-note">{tr(storage.error, "Storage usage is unavailable. Check the task-images Storage policy.")}</p> : <p className="settings-panel-desc">{tr("ไฟล์", "Files")} {storage.count} {tr("รายการ", "items")} · {(storage.bytes / (1024 * 1024)).toFixed(2)} MB</p>}
        <p className="settings-inline-note">{tr("คำนวณจากไฟล์ในโฟลเดอร์ผู้ใช้ของ Bucket task-images", "Calculated from the user's folder in the task-images bucket")}</p>
      </section>
      <section className="settings-panel danger-zone">
        <h3>{tr("พื้นที่ดำเนินการถาวร", "Danger zone")}</h3>
        <SettingRow title={tr("ลบ Tasks ทั้งหมด", "Delete all tasks")} description={tr(`ลบงานและไฟล์แนบทั้งหมดในบัญชี (${tasks.length} รายการ)`, `Delete all ${tasks.length} tasks and their attachments`)}>
          <button type="button" className="settings-danger-btn" disabled={deletingTasks || tasks.length === 0} onClick={confirmDeleteTasks}>{deletingTasks ? tr("กำลังลบ...", "Deleting...") : tr("ลบ Tasks", "Delete tasks")}</button>
        </SettingRow>
        <SettingRow title={tr("ลบบัญชีผู้ใช้งาน", "Delete account")} description={tr("ต้อง Deploy Edge Function delete-account ก่อนจึงจะใช้งานได้", "Deploy the delete-account Edge Function before using this action")}>
          <button type="button" className="settings-danger-btn" disabled={deletingAccount} onClick={confirmDeleteAccount}>{deletingAccount ? tr("กำลังลบ...", "Deleting...") : tr("ลบบัญชี", "Delete account")}</button>
        </SettingRow>
      </section>
    </div>
  );

  const contentByCategory = {
    profile: renderProfile,
    appearance: renderAppearance,
    preferences: renderPreferences,
    notifications: renderNotifications,
    security: renderSecurity,
    data: renderData,
  };
  const active = CATEGORIES.find((category) => category.id === activeCategory);

  return (
    <main className="settings-page">
      <header className="settings-header">
        <div className="settings-tag">{tr("บัญชีและพื้นที่ทำงาน", "ACCOUNT & WORKSPACE")}</div>
        <h1 className="settings-title">{tr("การตั้งค่า", "Settings")}</h1>
        <p className="settings-desc">{tr("จัดการโปรไฟล์ รูปลักษณ์ และการทำงานของ FocusFlow", "Manage your profile, appearance, and FocusFlow preferences")}</p>
      </header>

      <div className="settings-layout">
        <nav className="settings-category-nav" aria-label={tr("หมวดหมู่การตั้งค่า", "Settings categories")}>
          {CATEGORIES.map((category) => (
            <button key={category.id} type="button" className={`settings-category-btn ${activeCategory === category.id ? "active" : ""}`} onClick={() => handleCategoryChange(category.id)} aria-current={activeCategory === category.id ? "page" : undefined}>
              <span className="settings-category-icon" aria-hidden="true">{category.icon}</span>
              <span><strong>{isEnglish ? category.label : category.thai}</strong></span>
              <span className="settings-category-chevron" aria-hidden="true">›</span>
            </button>
          ))}
          <div className="settings-storage-note">{tr("การตั้งค่าซิงก์กับบัญชี ส่วน Sidebar เก็บไว้ในอุปกรณ์นี้", "Preferences sync with your account. Sidebar layout stays on this device.")}</div>
        </nav>

        <label className="settings-mobile-nav-label" htmlFor="settings-mobile-nav">{tr("หมวดหมู่", "Category")}</label>
        <select id="settings-mobile-nav" className="settings-mobile-nav" value={activeCategory} onChange={(event) => handleCategoryChange(event.target.value)}>
          {CATEGORIES.map((category) => <option key={category.id} value={category.id}>{isEnglish ? category.label : category.thai}</option>)}
        </select>

        <section className="settings-content" aria-labelledby="settings-content-title">
          <div className="settings-content-header">
            <div>
              <span className="settings-content-kicker">{active && (isEnglish ? active.label : active.thai)}</span>
              <h2 id="settings-content-title">{active && (isEnglish ? active.label : active.thai)}</h2>
            </div>
          </div>
          {settingsReady ? contentByCategory[activeCategory]() : <div className="settings-loading" role="status">กำลังโหลดการตั้งค่าบัญชี...</div>}
        </section>
      </div>
    </main>
  );
}

export default Settings;
