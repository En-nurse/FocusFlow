import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useSettings } from "../context/useSettings";
import {
  getNotificationStorageKey,
  NOTIFICATIONS_CHANGED_EVENT,
  readNotificationItems,
  writeNotificationItems,
} from "../lib/notificationStore";
import "./NotificationCenter.css";

const relativeTime = (value, isEnglish) => {
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return "";
  const seconds = Math.floor((timestamp - Date.now()) / 1000);
  const formatter = new Intl.RelativeTimeFormat(isEnglish ? "en" : "th", { numeric: "auto", style: "short" });
  if (seconds > -60) return isEnglish ? "Just now" : "เมื่อสักครู่";
  if (seconds > -3600) return formatter.format(Math.round(seconds / 60), "minute");
  if (seconds > -86400) return formatter.format(Math.round(seconds / 3600), "hour");
  if (seconds > -604800) return formatter.format(Math.round(seconds / 86400), "day");
  return new Intl.DateTimeFormat(isEnglish ? "en-US" : "th-TH", { dateStyle: "medium" }).format(new Date(timestamp));
};

function NotificationCenter({ userEmail = "" }) {
  const { settings } = useSettings();
  const isEnglish = settings.language === "en";
  const text = (thai, english) => isEnglish ? english : thai;
  const rootRef = useRef(null);
  const popoverRef = useRef(null);
  const bellRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [popoverStyle, setPopoverStyle] = useState({});
  const [filter, setFilter] = useState("all");
  const [storageKey, setStorageKey] = useState(getNotificationStorageKey);
  const [items, setItems] = useState(() => readNotificationItems());
  const unreadCount = useMemo(() => items.filter((item) => !item.read).length, [items]);
  const visibleItems = useMemo(
    () => filter === "unread" ? items.filter((item) => !item.read) : items,
    [filter, items],
  );
  const newItems = filter === "unread" ? visibleItems : visibleItems.filter((item) => !item.read);
  const earlierItems = filter === "unread" ? [] : visibleItems.filter((item) => item.read);

  useEffect(() => {
    const key = getNotificationStorageKey();
    setStorageKey(key);
    setItems(readNotificationItems(key));
  }, [userEmail]);

  useEffect(() => {
    const syncItems = (event) => {
      if (event.type === NOTIFICATIONS_CHANGED_EVENT && event.detail?.key && event.detail.key !== storageKey) return;
      setItems(readNotificationItems(storageKey));
    };
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, syncItems);
    window.addEventListener("storage", syncItems);
    return () => {
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, syncItems);
      window.removeEventListener("storage", syncItems);
    };
  }, [storageKey]);

  useEffect(() => {
    if (!open) return undefined;
    const placePopover = () => {
      const bell = bellRef.current?.getBoundingClientRect();
      if (!bell) return;
      const narrow = window.innerWidth <= 420;
      if (narrow) {
        setPopoverStyle({ left: 8, right: 8, bottom: Math.max(12, window.innerHeight - bell.top + 10), top: "auto", width: "auto" });
        return;
      }
      const width = Math.min(390, window.innerWidth - 24);
      const left = Math.min(bell.right + 12, window.innerWidth - width - 12);
      setPopoverStyle({ left: Math.max(12, left), right: "auto", bottom: Math.max(12, window.innerHeight - bell.bottom), top: "auto", width });
    };
    placePopover();
    window.addEventListener("resize", placePopover);
    window.addEventListener("scroll", placePopover, true);
    const closeOutside = (event) => {
      if (!rootRef.current?.contains(event.target) && !popoverRef.current?.contains(event.target)) setOpen(false);
    };
    const closeOnEscape = (event) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
      window.removeEventListener("resize", placePopover);
      window.removeEventListener("scroll", placePopover, true);
    };
  }, [open]);

  const markAllRead = () => {
    const next = items.map((item) => ({ ...item, read: true }));
    setItems(next);
    writeNotificationItems(next, storageKey);
  };
  const markRead = (id) => {
    const next = items.map((item) => item.id === id ? { ...item, read: true } : item);
    setItems(next);
    writeNotificationItems(next, storageKey);
  };
  const renderItems = (list) => list.map((item) => (
    <button
      type="button"
      className={`notification-item ${item.read ? "is-read" : "is-unread"}`}
      key={item.id}
      onClick={() => markRead(item.id)}
    >
      <span className={`notification-item-icon type-${item.type || "info"}`} aria-hidden="true">
        {item.type === "error" ? "!" : item.type === "success" || item.type === "celebrate" ? "✓" : "•"}
      </span>
      <span className="notification-item-copy">
        <span className="notification-item-message">{item.message}</span>
        <span className="notification-item-time">{relativeTime(item.createdAt, isEnglish)}</span>
      </span>
      {!item.read && <span className="notification-unread-dot" aria-label={text("ยังไม่อ่าน", "Unread")} />}
    </button>
  ));

  return (
    <div className="notification-center" ref={rootRef}>
      <button
        ref={bellRef}
        type="button"
        className={`notification-bell-button ${open ? "is-open" : ""}`}
        onClick={() => setOpen((value) => !value)}
        aria-label={text(`การแจ้งเตือน${unreadCount ? ` ยังไม่อ่าน ${unreadCount} รายการ` : ""}`, `Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`)}
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
          <path d="M10 21h4" />
        </svg>
        {unreadCount > 0 && <span className="notification-bell-badge">{unreadCount > 99 ? "99+" : unreadCount}</span>}
      </button>

      {open && createPortal(<section ref={popoverRef} style={popoverStyle} className="notification-popover" role="dialog" aria-label={text("การแจ้งเตือน", "Notifications")}>
        <header className="notification-popover-header">
          <h2>{text("การแจ้งเตือน", "Notifications")}</h2>
          <button type="button" className="notification-mark-all" onClick={markAllRead} disabled={unreadCount === 0}>
            {text("อ่านทั้งหมด", "Mark all read")}
          </button>
        </header>
        <div className="notification-tabs" role="tablist" aria-label={text("ตัวกรองการแจ้งเตือน", "Notification filters")}>
          <button type="button" role="tab" aria-selected={filter === "all"} className={filter === "all" ? "active" : ""} onClick={() => setFilter("all")}>
            {text("ทั้งหมด", "All")} <span>{items.length}</span>
          </button>
          <button type="button" role="tab" aria-selected={filter === "unread"} className={filter === "unread" ? "active" : ""} onClick={() => setFilter("unread")}>
            {text("ยังไม่ได้อ่าน", "Unread")} {unreadCount > 0 && <span>{unreadCount}</span>}
          </button>
        </div>
        <div className="notification-list">
          {newItems.length > 0 && <><h3>{text("ใหม่", "New")}</h3>{renderItems(newItems)}</>}
          {earlierItems.length > 0 && <><h3>{text("ก่อนหน้านี้", "Earlier")}</h3>{renderItems(earlierItems)}</>}
          {visibleItems.length === 0 && <div className="notification-empty">
            <span aria-hidden="true">♧</span>
            <strong>{text("ไม่มีการแจ้งเตือน", "No notifications")}</strong>
            <p>{text("การแจ้งเตือนใหม่จะแสดงที่นี่", "New notifications will appear here")}</p>
          </div>}
        </div>
      </section>, document.body)}
    </div>
  );
}

export default NotificationCenter;
