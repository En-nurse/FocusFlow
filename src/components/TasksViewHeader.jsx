import { useSettings } from "../context/useSettings";
import "./TasksViewHeader.css";

// ส่วนหัวที่ใช้ร่วมกันระหว่างมุมมอง List และ Board ของหน้า My Tasks
export default function TasksViewHeader({ onAdd }) {
  const { settings } = useSettings();
  const isEnglish = settings.language === "en";
  const tr = (thai, english) => (isEnglish ? english : thai);
  return (
    <div className="tv-header">
      <div>
        <h1 className="tv-title">{tr("งานของฉัน", "My Tasks")}</h1>
        <p className="tv-desc">{tr("จัดการรายการงานและกำหนดส่งอย่างมืออาชีพ", "Manage tasks and deadlines with ease")}</p>
      </div>

      <div className="tv-actions">
        <button type="button" className="tv-add-btn" onClick={onAdd}>
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12h14" />
            <path d="M12 5v14" />
          </svg>
          <span>{tr("เพิ่มงานใหม่", "Add new task")}</span>
        </button>
      </div>
    </div>
  );
}

// แถบค้นหาที่ใช้ร่วมกัน (children = ตัวกรองเพิ่มเติมทางขวา)
export function TasksSearchBar({ value, onChange, children }) {
  const { settings } = useSettings();
  const isEnglish = settings.language === "en";
  return (
    <div className="tv-toolbar">
      <div className="tv-search">
        <svg className="tv-search-icon" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.3-4.3" />
        </svg>
        <input
          type="text"
          placeholder={isEnglish ? "Search tasks by title or description..." : "ค้นหางานจากชื่อหรือรายละเอียด..."}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        {value && (
          <button
            type="button"
            className="tv-clear-search"
            onClick={() => onChange("")}
            title={isEnglish ? "Clear search" : "ล้างคำค้นหา"}
          >
            ✕
          </button>
        )}
      </div>
      {children && <div className="tv-filters">{children}</div>}
    </div>
  );
}
