import { useSearchParams, Navigate } from "react-router-dom";
import MyTasks from "./MyTasks";
import Kanban from "./Kanban";
import { useSettings } from "../context/useSettings";

const VALID_VIEWS = ["list", "board"];

// หน้า My Tasks รวมมุมมองรายการ (List) และบอร์ดคัมบัง (Board) ไว้ในเมนูเดียว
function Tasks() {
  const [searchParams] = useSearchParams();
  const view = searchParams.get("view");
  const { settings, settingsReady } = useSettings();

  if (!settingsReady) {
    return <div className="tasks-preference-loading" role="status">กำลังโหลดการตั้งค่า...</div>;
  }

  if (!VALID_VIEWS.includes(view)) {
    const params = new URLSearchParams(searchParams);
    params.set("view", settings.tasksView);
    return <Navigate to={`/tasks?${params.toString()}`} replace />;
  }

  if (view !== settings.tasksView) {
    const params = new URLSearchParams(searchParams);
    params.set("view", settings.tasksView);
    return <Navigate to={`/tasks?${params.toString()}`} replace />;
  }

  return view === "board" ? <Kanban /> : <MyTasks />;
}

export default Tasks;
