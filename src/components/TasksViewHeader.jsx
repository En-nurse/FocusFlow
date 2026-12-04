import { Link } from "react-router-dom";
import "./TasksViewHeader.css";

// ส่วนหัวที่ใช้ร่วมกันระหว่างมุมมอง List และ Board ของหน้า My Tasks
export default function TasksViewHeader({ view, onAdd }) {
  return (
    <div className="tv-header">
      <div>
        <div className="tv-tag">TASK MANAGEMENT</div>
        <h1 className="tv-title">My Tasks</h1>
        <p className="tv-desc">จัดการรายการงานและกำหนดส่งอย่างมืออาชีพ</p>
      </div>

      <div className="tv-actions">
        <div className="tv-switch-group">
          <Link
            to="/tasks?view=list"
            className={`tv-switch-btn ${view === "list" ? "active" : ""}`}
            title="มุมมองรายการ"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="8" x2="21" y1="6" y2="6" />
              <line x1="8" x2="21" y1="12" y2="12" />
              <line x1="8" x2="21" y1="18" y2="18" />
              <line x1="3" x2="3.01" y1="6" y2="6" />
              <line x1="3" x2="3.01" y1="12" y2="12" />
              <line x1="3" x2="3.01" y1="18" y2="18" />
            </svg>
            <span>List</span>
          </Link>
          <Link
            to="/tasks?view=board"
            className={`tv-switch-btn ${view === "board" ? "active" : ""}`}
            title="มุมมองบอร์ดคัมบัง"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect width="6" height="18" x="3" y="3" rx="1.5" />
              <rect width="6" height="12" x="11" y="3" rx="1.5" />
              <rect width="6" height="8" x="19" y="3" rx="1.5" />
            </svg>
            <span>Board</span>
          </Link>
        </div>

        <button type="button" className="tv-add-btn" onClick={onAdd}>
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12h14" />
            <path d="M12 5v14" />
          </svg>
          <span>เพิ่มงานใหม่</span>
        </button>
      </div>
    </div>
  );
}

// แถบค้นหาที่ใช้ร่วมกัน (children = ตัวกรองเพิ่มเติมทางขวา)
export function TasksSearchBar({ value, onChange, children }) {
  return (
    <div className="tv-toolbar">
      <div className="tv-search">
        <svg className="tv-search-icon" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.3-4.3" />
        </svg>
        <input
          type="text"
          placeholder="ค้นหางานตามชื่อหรือรายละเอียด..."
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        {value && (
          <button
            type="button"
            className="tv-clear-search"
            onClick={() => onChange("")}
            title="ล้างการค้นหา"
          >
            ✕
          </button>
        )}
      </div>
      {children && <div className="tv-filters">{children}</div>}
    </div>
  );
}
