import TaskImage from "./TaskImage";
import { TASK_COLORS } from "../constants/taskColors";
import "../styles/task-modal.css";

/** Shared add/edit task dialog used by Dashboard, My Tasks, Kanban and Calendar. */
function TaskModal({
  open,
  mode = "create",
  values,
  onChange,
  onSubmit,
  onClose,
  onImageChange,
  onRemoveImage,
  isSubmitting = false,
  tr = (_th, en) => en,
  requireDates = false,
  descriptionLabel,
  descriptionPlaceholder,
  imageAlt,
}) {
  if (!open) return null;

  const editing = mode === "edit";
  const update = (field) => (event) => onChange(field, event.target.value);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-content" onClick={(event) => event.stopPropagation()}>
        <div className="modal-header">
          <h2>{editing ? tr("แก้ไขงาน", "Edit task") : tr("เพิ่มงานใหม่", "Add new task")}</h2>
          <button type="button" className="modal-close-btn" onClick={onClose} title={tr("ปิด", "Close")}>
            ✕
          </button>
        </div>

        <form onSubmit={onSubmit} className="task-form">
          <div className="form-group">
            <label>{tr("ชื่องาน", "Task title")} <span className="req">*</span></label>
            <input
              type="text"
              placeholder={tr("เช่น ตรวจเช็คข้อมูลประจำวัน", "e.g. Review daily data")}
              value={values.title || ""}
              onChange={update("title")}
              required
              autoFocus
            />
          </div>

          <div className="form-group">
            <label>{descriptionLabel || tr("รายละเอียด", "Description")}</label>
            <textarea
              rows="3"
              placeholder={descriptionPlaceholder || tr("รายละเอียดเพิ่มเติมของงานนี้...", "Add details about this task...")}
              value={values.description || ""}
              onChange={update("description")}
            />
          </div>

          <div className="form-group">
            <label>{tr("แนบรูปภาพประกอบ", "Attach an image")}</label>
            {values.imageUrl ? (
              <div className="task-image-preview-box">
                <TaskImage src={values.imageUrl} alt={imageAlt || tr("ตัวอย่างรูปภาพ", "Image preview")} className="preview-image" />
                <button type="button" className="remove-image-btn" onClick={onRemoveImage} title={tr("ลบรูปภาพ", "Remove image")}>
                  ✕ {tr("ลบรูปภาพ", "Remove image")}
                </button>
              </div>
            ) : (
              <label className="image-upload-dropzone">
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={onImageChange} style={{ display: "none" }} />
                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
                  <circle cx="9" cy="9" r="2" />
                  <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
                </svg>
                <span>{tr("คลิกเพื่อแนบรูปภาพ (PNG, JPG, WebP ไม่เกิน 2MB)", "Click to attach an image (PNG, JPG, or WebP, up to 2 MB)")}</span>
              </label>
            )}
          </div>

          <div className="form-row">
            <div className="form-group">
              <label>{tr("วันที่เริ่ม", "Start date")}</label>
              <input type="date" value={values.startDate || ""} max={values.dueDate || undefined} onChange={update("startDate")} required={requireDates} />
            </div>
            <div className="form-group">
              <label>{tr("วันที่สิ้นสุด", "Due date")}</label>
              <input type="date" value={values.dueDate || ""} min={values.startDate || undefined} onChange={update("dueDate")} required={requireDates} />
            </div>
          </div>

          <div className="form-group">
            <label>{tr("สถานะ", "Status")}</label>
            <select value={values.status || "Not Started"} onChange={update("status")}>
              <option value="Not Started">{tr("รอดำเนินการ", "Not Started")}</option>
              <option value="In Progress">{tr("กำลังทำ", "In Progress")}</option>
              <option value="Completed">{tr("เสร็จสิ้น", "Completed")}</option>
            </select>
          </div>

          <div className="form-group">
            <label>{tr("เลือกสีงาน", "Task color")}</label>
            <div className="color-swatches">
              {TASK_COLORS.map((color) => (
                <button
                  key={color.value}
                  type="button"
                  className={`color-swatch-btn ${values.color === color.value ? "selected" : ""}`}
                  style={{ backgroundColor: color.value }}
                  onClick={() => onChange("color", color.value)}
                  title={color.label}
                  aria-label={color.label}
                />
              ))}
            </div>
          </div>

          <div className="modal-actions">
            <button type="button" className="btn-cancel" onClick={onClose}>{tr("ยกเลิก", "Cancel")}</button>
            <button type="submit" className="btn-submit" disabled={isSubmitting}>
              {isSubmitting
                ? tr("กำลังบันทึก...", "Saving...")
                : editing
                  ? tr("บันทึกการแก้ไข", "Save changes")
                  : tr("สร้างงานใหม่", "Create task")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default TaskModal;
