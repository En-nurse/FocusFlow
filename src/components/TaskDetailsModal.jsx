import TaskImage from "./TaskImage";
import "../styles/task-modal.css";

function TaskDetailsModal({ task, assigneeName = "", onClose, tr, formatDate }) {
  if (!task) return null;
  const statusText = {
    "Not Started": tr("รอดำเนินการ", "Not started"),
    "In Progress": tr("กำลังทำ", "In progress"),
    Completed: tr("เสร็จสิ้น", "Completed"),
  }[task.status] || task.status;
  const hasAssignee = Boolean(assigneeName) || !task.assignedTo;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section className="modal-content workspace-task-details-modal" role="dialog" aria-modal="true" aria-labelledby="workspace-task-details-title" onClick={(event) => event.stopPropagation()}>
        <header className="modal-header">
          <h2>{tr("รายละเอียดงาน", "Task details")}</h2>
          <button type="button" className="modal-close-btn" onClick={onClose} aria-label={tr("ปิด", "Close")}>×</button>
        </header>
        <div className="workspace-task-details-content">
          <div className="workspace-task-details-heading">
            <span className="workspace-task-details-color" style={{ background: task.color || "var(--accent-color)" }} />
            <h3 id="workspace-task-details-title">{task.title}</h3>
          </div>
          {task.description && <section className="workspace-task-details-section">
            <h4>{tr("รายละเอียด", "Description")}</h4>
            <p>{task.description}</p>
          </section>}
          {task.imageUrl && <TaskImage src={task.imageUrl} alt={task.title} className="workspace-task-details-image" />}
          <dl className="workspace-task-details-grid">
            <div><dt>{tr("สถานะ", "Status")}</dt><dd>{statusText}</dd></div>
            {hasAssignee && <div><dt>{tr("ผู้รับผิดชอบ", "Assignee")}</dt><dd>{assigneeName || tr("ยังไม่มอบหมาย", "Unassigned")}</dd></div>}
            <div><dt>{tr("วันเริ่ม", "Start date")}</dt><dd>{formatDate?.(task.startDate) || tr("ไม่ระบุ", "Not set")}</dd></div>
            <div><dt>{tr("วันครบกำหนด", "Due date")}</dt><dd>{formatDate?.(task.dueDate) || tr("ไม่ระบุ", "Not set")}</dd></div>
            {task.category && <div><dt>{tr("หมวดหมู่", "Category")}</dt><dd>{task.category}</dd></div>}
          </dl>
          {task.tags?.length > 0 && <section className="workspace-task-details-section">
            <h4>{tr("แท็ก", "Tags")}</h4>
            <div className="workspace-task-details-tags">{task.tags.map((tag) => <span key={tag}>{tag}</span>)}</div>
          </section>}
          {task.checklist?.length > 0 && <section className="workspace-task-details-section">
            <h4>{tr("รายการตรวจสอบ", "Checklist")} ({task.checklist.filter((item) => item.done).length}/{task.checklist.length})</h4>
            <ul className="workspace-task-details-checklist">
              {task.checklist.map((item, index) => <li className={item.done ? "is-done" : ""} key={`${index}-${item.text}`}>
                <span aria-hidden="true">{item.done ? "✓" : "○"}</span>{item.text}
              </li>)}
            </ul>
          </section>}
        </div>
        <footer className="workspace-task-details-footer">
          <button type="button" className="btn-cancel" onClick={onClose}>{tr("ปิด", "Close")}</button>
        </footer>
      </section>
    </div>
  );
}

export default TaskDetailsModal;
