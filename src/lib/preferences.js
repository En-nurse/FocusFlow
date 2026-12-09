export const TASKS_VIEW_STORAGE_KEY = "app_tasks_view";
export const CALENDAR_WEEK_START_STORAGE_KEY = "app_calendar_week_start";
export const SETTINGS_STORAGE_KEY = "focusflow_settings";

export const DEFAULT_SETTINGS = {
  theme: "dark",
  accentColor: "#3b82f6",
  language: "en",
  dateFormat: "mdy",
  timeFormat: "24h",
  weekStart: "sunday",
  defaultLanding: "dashboard",
  tasksView: "list",
  calendarView: "classic",
  notifications: {
    dueSoon: true,
    overdue: true,
    calendarActivity: false,
    sound: false,
  },
};

const validOptions = {
  theme: ["light", "dark"],
  accentColor: ["#3b82f6", "#8b5cf6", "#10b981", "#f43f5e"],
  language: ["th", "en"],
  dateFormat: ["th", "dmy", "mdy"],
  timeFormat: ["12h", "24h"],
  weekStart: ["sunday", "monday"],
  defaultLanding: ["dashboard", "tasks", "calendar"],
  tasksView: ["list", "board"],
  calendarView: ["classic", "timeline"],
};

export const normalizeSettings = (value = {}) => {
  const normalized = { ...DEFAULT_SETTINGS, ...value };
  const language = String(normalized.language || "").toLowerCase();
  if (language === "thai" || language.startsWith("th")) normalized.language = "th";
  else if (language === "english" || language.startsWith("en")) normalized.language = "en";
  else normalized.language = DEFAULT_SETTINGS.language;
  for (const [key, allowed] of Object.entries(validOptions)) {
    if (!allowed.includes(normalized[key])) normalized[key] = DEFAULT_SETTINGS[key];
  }
  delete normalized.sidebarCollapsed;
  normalized.notifications = {
    ...DEFAULT_SETTINGS.notifications,
    ...(value.notifications || {}),
  };
  for (const key of Object.keys(DEFAULT_SETTINGS.notifications)) {
    normalized.notifications[key] = Boolean(normalized.notifications[key]);
  }
  return normalized;
};

export const readSettingsPreference = () => {
  try {
    const rawSettings = localStorage.getItem(SETTINGS_STORAGE_KEY);
    const previousView = localStorage.getItem(TASKS_VIEW_STORAGE_KEY);
    const previousWeekStart = localStorage.getItem(CALENDAR_WEEK_START_STORAGE_KEY);
    const parsed = rawSettings ? JSON.parse(rawSettings) : {};
    if (!rawSettings && ["list", "board"].includes(previousView)) parsed.tasksView = previousView;
    if (!rawSettings && ["sunday", "monday"].includes(previousWeekStart)) parsed.weekStart = previousWeekStart;
    return normalizeSettings(parsed);
  } catch {
    return { ...DEFAULT_SETTINGS, notifications: { ...DEFAULT_SETTINGS.notifications } };
  }
};

export const getTasksViewPreference = () => {
  try {
    const settings = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (settings) {
      const parsed = JSON.parse(settings);
      if (parsed.tasksView === "board" || parsed.tasksView === "list") return parsed.tasksView;
    }
    const value = localStorage.getItem(TASKS_VIEW_STORAGE_KEY);
    return value === "board" ? "board" : "list";
  } catch {
    return "list";
  }
};

export const getDefaultLandingPreference = () => {
  try {
    const settings = JSON.parse(localStorage.getItem(SETTINGS_STORAGE_KEY) || "{}");
    return ["dashboard", "tasks", "calendar"].includes(settings.defaultLanding)
      ? settings.defaultLanding
      : "dashboard";
  } catch {
    return "dashboard";
  }
};

export const getCalendarWeekStartPreference = () => {
  try {
    const settings = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (settings) {
      const parsed = JSON.parse(settings);
      if (parsed.weekStart === "monday" || parsed.weekStart === "sunday") {
        return parsed.weekStart;
      }
    }
    return localStorage.getItem(CALENDAR_WEEK_START_STORAGE_KEY) === "monday" ? "monday" : "sunday";
  } catch {
    return "sunday";
  }
};
