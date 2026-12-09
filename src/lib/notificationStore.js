export const NOTIFICATIONS_CHANGED_EVENT = "focusflow:notifications-changed";
const MAX_NOTIFICATION_ITEMS = 100;

export const getNotificationStorageKey = () => {
  let identity = "guest";
  try {
    const settings = JSON.parse(localStorage.getItem("focusflow_settings") || "{}");
    const profile = JSON.parse(localStorage.getItem("app_my_profile") || "{}");
    identity = settings._userId ? `id:${settings._userId}` : (profile.email || "guest").toLowerCase();
  } catch {
    // Keep notifications available under the guest key if profile storage is unreadable.
  }
  return `focusflow_notifications_${encodeURIComponent(identity)}`;
};

export const readNotificationItems = (key = getNotificationStorageKey()) => {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "[]");
    // Older builds stored every toast here. Keep only actionable reminder records.
    return Array.isArray(value) ? value.filter((item) => item?.source === "task-reminder") : [];
  } catch {
    return [];
  }
};

export const writeNotificationItems = (items, key = getNotificationStorageKey()) => {
  const retained = items.slice(0, MAX_NOTIFICATION_ITEMS);
  try {
    localStorage.setItem(key, JSON.stringify(retained));
    window.dispatchEvent(new CustomEvent(NOTIFICATIONS_CHANGED_EVENT, { detail: { key } }));
  } catch {
    // The current session can continue if browser storage is unavailable.
  }
  return retained;
};

export const appendNotification = (message, type = "info") => {
  const key = getNotificationStorageKey();
  const items = readNotificationItems(key);
  const item = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    message: String(message || ""),
    type,
    source: "task-reminder",
    createdAt: new Date().toISOString(),
    read: false,
  };
  writeNotificationItems([item, ...items], key);
};
