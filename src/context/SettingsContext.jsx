import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";
import {
  DEFAULT_SETTINGS,
  normalizeSettings,
  readSettingsPreference,
  SETTINGS_STORAGE_KEY,
} from "../lib/preferences";
import { SettingsContext } from "./settingsContextDef";

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(readSettingsPreference);
  const [settingsReady, setSettingsReady] = useState(false);
  const settingsRef = useRef(settings);
  const activeRef = useRef(true);

  useEffect(() => {
    activeRef.current = true;
    const loadForUser = async (authUser) => {
      if (!activeRef.current) return;
      const local = readSettingsPreference();
      const remote = authUser?.user_metadata?.focusflow_settings;
      const merged = normalizeSettings({ ...local, ...(remote || {}) });
      settingsRef.current = merged;
      setSettings(merged);
      try {
        localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(merged));
      } catch {
        // App can still use the in-memory settings when browser storage is unavailable.
      }
      setSettingsReady(true);
    };

    supabase.auth.getUser()
      .then(({ data, error }) => loadForUser(error ? null : data.user))
      .catch(() => { if (activeRef.current) setSettingsReady(true); });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session?.user) {
        setSettingsReady(false);
        loadForUser(session.user);
      }
      if (event === "SIGNED_OUT") setSettingsReady(true);
    });

    return () => { activeRef.current = false; subscription?.unsubscribe(); };
  }, []);

  useEffect(() => {
    const applyTheme = () => {
      const selected = settings.theme;
      const systemDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches;
      const activeTheme = selected === "system" ? (systemDark ? "dark" : "light") : selected;
      document.documentElement.dataset.theme = activeTheme;
      document.documentElement.dataset.themePreference = selected;
      document.documentElement.style.setProperty("--accent-color", settings.accentColor);
    };

    applyTheme();
    const media = window.matchMedia?.("(prefers-color-scheme: dark)");
    if (settings.theme !== "system" || !media) return undefined;
    media.addEventListener?.("change", applyTheme);
    return () => media.removeEventListener?.("change", applyTheme);
  }, [settings.theme, settings.accentColor]);

  const updateSettings = useCallback(async (patch, { sync = true } = {}) => {
    const next = normalizeSettings({ ...settingsRef.current, ...patch });
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
      if (patch.tasksView) localStorage.setItem("app_tasks_view", next.tasksView);
      if (patch.weekStart) localStorage.setItem("app_calendar_week_start", next.weekStart);
    } catch (error) {
      throw new Error(`บันทึกการตั้งค่าในอุปกรณ์ไม่สำเร็จ: ${error.message}`);
    }
    settingsRef.current = next;
    setSettings(next);

    if (!sync) return { synced: true };
    try {
      const { data, error: authError } = await supabase.auth.getUser();
      if (authError || !data.user) return { synced: false };
      const { error } = await supabase.auth.updateUser({
        data: {
          ...data.user.user_metadata,
          focusflow_settings: next,
        },
      });
      return { synced: !error };
    } catch {
      return { synced: false };
    }
  }, []);

  const resetSettings = useCallback(async () => {
    return updateSettings({ ...DEFAULT_SETTINGS, notifications: { ...DEFAULT_SETTINGS.notifications } });
  }, [updateSettings]);

  return (
    <SettingsContext.Provider value={{ settings, settingsReady, updateSettings, resetSettings }}>
      {children}
    </SettingsContext.Provider>
  );
}
