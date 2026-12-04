import { useEffect } from "react";
import { useSearchParams, Navigate } from "react-router-dom";
import MyTasks from "./MyTasks";
import Kanban from "./Kanban";
import { getTasksViewPreference, TASKS_VIEW_STORAGE_KEY } from "../lib/preferences";
import { useSettings } from "../context/useSettings";

const VALID_VIEWS = ["list", "board"];

// หน้า My Tasks รวมมุมมองรายการ (List) และบอร์ดคัมบัง (Board) ไว้ในเมนูเดียว
function Tasks() {
  const [searchParams] = useSearchParams();
  const view = searchParams.get("view");
  const { settings, settingsReady, updateSettings } = useSettings();

  useEffect(() => {
    if (VALID_VIEWS.includes(view)) {
      try {
        localStorage.setItem(TASKS_VIEW_STORAGE_KEY, view);
        if (settings.tasksView !== view) {
          updateSettings({ tasksView: view }, { sync: false }).catch(() => {});
        }
      } catch {
        // ignore storage error
      }
    }
  }, [view, settings.tasksView, updateSettings]);

  if (!settingsReady) {
    return <div className="tasks-preference-loading" role="status">กำลังโหลดการตั้งค่า...</div>;
  }

  if (!VALID_VIEWS.includes(view)) {
    const savedView = getTasksViewPreference();
    return <Navigate to={`/tasks?view=${savedView}`} replace />;
  }

  return view === "board" ? <Kanban /> : <MyTasks />;
}

export default Tasks;
