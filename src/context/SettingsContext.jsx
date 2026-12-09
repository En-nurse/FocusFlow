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
  const userIdRef = useRef(null);

  useEffect(() => {
    activeRef.current = true;
    const loadForUser = async (authUser) => {
      if (!activeRef.current) return;
      const userId = authUser?.id || null;
      userIdRef.current = userId;
      const local = readSettingsPreference();
      const remote = authUser?.user_metadata?.focusflow_settings;
      let hasLocal = false;
      let localBelongsToAnotherUser = false;
      try {
        const stored = localStorage.getItem(SETTINGS_STORAGE_KEY);
        hasLocal = Boolean(stored);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (parsed._userId && userId && parsed._userId !== userId) {
            hasLocal = false;
            localBelongsToAnotherUser = true;
          }
        }
      } catch {
        hasLocal = false;
      }
      const localUpdated = Date.parse(local._updatedAt || "") || 0;
      const remoteUpdated = Date.parse(remote?._updatedAt || "") || 0;
      // Keep a recent on-device choice when auth metadata is stale, while still
      // allowing a newer preference from another device to take precedence.
      const localForUser = localBelongsToAnotherUser ? DEFAULT_SETTINGS : local;
      const preferred = hasLocal && (!remote || localUpdated >= remoteUpdated)
        ? localForUser
        : (remote || localForUser);
      const merged = normalizeSettings({ ...localForUser, ...(preferred || {}), _userId: userId });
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
      if (event === "SIGNED_OUT") {
        userIdRef.current = null;
        setSettingsReady(true);
      }
    });

    return () => { activeRef.current = false; subscription?.unsubscribe(); };
  }, []);

  useEffect(() => {
    document.documentElement.lang = settings.language === "th" ? "th" : "en";
    document.documentElement.dataset.theme = settings.theme;
    document.documentElement.dataset.themePreference = settings.theme;
    document.documentElement.style.setProperty("--accent-color", settings.accentColor);
  }, [settings.theme, settings.accentColor, settings.language]);

  const updateSettings = useCallback(async (patch, { sync = true } = {}) => {
    const effectivePatch = { ...patch };
    if (Object.prototype.hasOwnProperty.call(patch, "language") && !Object.prototype.hasOwnProperty.call(patch, "dateFormat")) {
      effectivePatch.dateFormat = patch.language === "th" ? "th" : "mdy";
    }
    const next = normalizeSettings({
      ...settingsRef.current,
      ...effectivePatch,
      _updatedAt: new Date().toISOString(),
      ...(userIdRef.current ? { _userId: userIdRef.current } : {}),
    });
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
      if (effectivePatch.tasksView) localStorage.setItem("app_tasks_view", next.tasksView);
      if (effectivePatch.weekStart) localStorage.setItem("app_calendar_week_start", next.weekStart);
    } catch (error) {
      throw new Error(`บันทึกการตั้งค่าในอุปกรณ์ไม่สำเร็จ: ${error.message}`);
    }
    settingsRef.current = next;
    setSettings(next);

    if (!sync) return { synced: true };
    try {
      const { data, error: authError } = await supabase.auth.getUser();
      if (authError || !data.user) return { synced: false };
      userIdRef.current = data.user.id;
      const syncedSettings = { ...next, _userId: data.user.id };
      settingsRef.current = syncedSettings;
      setSettings(syncedSettings);
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(syncedSettings));
      const { error } = await supabase.auth.updateUser({
        data: {
          ...data.user.user_metadata,
          focusflow_settings: syncedSettings,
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
