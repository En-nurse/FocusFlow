import { useEffect, useRef } from "react";
import { useTasks } from "../context/useTasks";
import { useToast } from "../context/useToast";
import { useSettings } from "../context/useSettings";
import { getLocalDateString, useLocalDateString } from "../lib/date";
import { appendNotification } from "../lib/notificationStore";

const addDays = (dateString, days) => {
  const [year, month, day] = dateString.split("-").map(Number);
  return getLocalDateString(new Date(year, month - 1, day + days));
};

function TaskNotifications() {
  const { tasks, loadingTasks, tasksError, user } = useTasks();
  const { settings } = useSettings();
  const { showToast } = useToast();
  const today = useLocalDateString();
  const sessionSeen = useRef(new Set());

  useEffect(() => {
    if (loadingTasks || tasksError) return;

    const userKey = user.email || "user";
    const storageKey = `focusflow_notification_history_${userKey}`;
    let history = {};
    try {
      history = JSON.parse(localStorage.getItem(storageKey) || "{}");
    } catch {
      history = {};
    }

    const unfinished = tasks.filter((task) => task.status !== "Completed" && task.dueDate);
    const tomorrow = addDays(today, 1);
    const isEnglish = settings.language === "en";
    const notices = [
      {
        key: "dueSoon",
        enabled: settings.notifications.dueSoon,
        count: unfinished.filter((task) => task.dueDate === tomorrow).length,
        thai: (count) => `พรุ่งนี้มีงานครบกำหนด ${count} รายการ`,
        english: (count) => `${count} task${count === 1 ? "" : "s"} due tomorrow`,
      },
      {
        key: "overdue",
        enabled: settings.notifications.overdue,
        count: unfinished.filter((task) => task.dueDate < today).length,
        thai: (count) => `มีงานเลยกำหนดที่ยังไม่เสร็จ ${count} รายการ`,
        english: (count) => `${count} unfinished task${count === 1 ? "" : "s"} overdue`,
      },
      {
        key: "calendarActivity",
        enabled: settings.notifications.calendarActivity,
        count: unfinished.filter((task) => task.dueDate === today).length,
        thai: (count) => `วันนี้มีงานครบกำหนด ${count} รายการ`,
        english: (count) => `${count} task${count === 1 ? "" : "s"} due today`,
      },
    ];

    const newLines = [];
    for (const notice of notices) {
      const noticeKey = `${today}:${notice.key}`;
      if (!notice.enabled || notice.count === 0 || history[noticeKey] || sessionSeen.current.has(noticeKey)) continue;
      history[noticeKey] = true;
      sessionSeen.current.add(noticeKey);
      newLines.push(isEnglish ? notice.english(notice.count) : notice.thai(notice.count));
    }

    if (!newLines.length) return;

    try {
      const retained = Object.fromEntries(Object.keys(history).slice(-30).map((key) => [key, history[key]]));
      localStorage.setItem(storageKey, JSON.stringify(retained));
    } catch {
      // Keep the in-memory session guard if browser storage is unavailable.
    }

    const message = newLines.join(" · ");
    appendNotification(message, "info");
    showToast(message, "info", 6000);
  }, [today, tasks, loadingTasks, tasksError, settings.language, settings.notifications, showToast, user.email]);

  return null;
}

export default TaskNotifications;
