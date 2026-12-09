import { useState } from 'react';
import { useTasks } from '../context/useTasks';
import { useToast } from '../context/useToast';
import { TASK_COLORS, DEFAULT_TASK_COLOR } from '../constants/taskColors';
import TaskImage from '../components/TaskImage';
import TasksViewHeader, { TasksSearchBar } from '../components/TasksViewHeader';
import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_SIZE } from '../lib/taskStorage';
import { formatDisplayDate, useLocalDateString } from '../lib/date';
import { useSettings } from '../context/useSettings';
import './MyTasks.css';
import '../styles/task-modal.css';

function MyTasks() {
  const { settings } = useSettings();
  const isEnglish = settings.language === "en";
  const tr = (thai, english) => (isEnglish ? english : thai);
  const {
    tasks,
    addTask,
    updateTask,
    deleteTask,
    updateTaskStatus,
    loadingTasks,
    tasksError,
    fetchTasks,
  } = useTasks();
  const { showToast, showConfirm } = useToast();

  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState(() => {
    const status = new URLSearchParams(window.location.search).get("status");
    return ["All", "Not Started", "In Progress", "Completed"].includes(status) ? status : "All";
  });

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [selectedPreviewImage, setSelectedPreviewImage] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [imageFile, setImageFile] = useState(null);

  // Form State
  const [formData, setFormData] = useState({
    title: "",
    description: "",
    startDate: "",
    dueDate: "",
    priority: "Normal",
    color: DEFAULT_TASK_COLOR,
    status: "Not Started",
    imageUrl: "",
    category: "",
    tagsText: "",
    checklist: [],
  });

  const todayStr = useLocalDateString();
  const getEffectiveTaskStatus = (task) => {
    if (task.status === "Completed") return "Completed";
    if (task.startDate && task.startDate > todayStr) return "Not Started";
    if (task.startDate && task.startDate === todayStr) return "In Progress";
    return task.status || "Not Started";
  };

  const handleOpenAddModal = () => {
    setImageFile(null);
    setEditingTask(null);
    setFormData({
      title: "",
      description: "",
      startDate: todayStr,
      dueDate: todayStr,
      priority: "Normal",
      color: DEFAULT_TASK_COLOR,
      status: "Not Started",
      imageUrl: "",
      category: "",
      tagsText: "",
      checklist: [],
    });
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (task) => {
    setImageFile(null);
    setEditingTask(task);
    setFormData({
      title: task.title,
      description: task.description || "",
      startDate: task.startDate || "",
      dueDate: task.dueDate || "",
      priority: task.priority || "Normal",
      color: task.color || DEFAULT_TASK_COLOR,
      status: getEffectiveTaskStatus(task),
      imageUrl: task.imageUrl || "",
      category: task.category || "",
      tagsText: (task.tags || []).join(", "),
      checklist: task.checklist || [],
    });
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    if (formData.imageUrl && formData.imageUrl.startsWith("blob:")) {
      URL.revokeObjectURL(formData.imageUrl);
    }
    setImageFile(null);
    setIsModalOpen(false);
    setEditingTask(null);
  };

  const handleImageChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      showToast(tr("รองรับเฉพาะไฟล์รูปภาพ JPG, PNG และ WebP เท่านั้น", "Only JPG, PNG, and WebP images are supported."), "error");
      return;
    }

    if (file.size > MAX_IMAGE_SIZE) {
      showToast(tr("ขนาดไฟล์รูปภาพต้องไม่เกิน 2MB", "Image size must not exceed 2 MB."), "error");
      return;
    }

    if (formData.imageUrl && formData.imageUrl.startsWith("blob:")) {
      URL.revokeObjectURL(formData.imageUrl);
    }

    setImageFile(file);
    const localUrl = URL.createObjectURL(file);
    setFormData((prev) => ({ ...prev, imageUrl: localUrl }));
    showToast(tr("เลือกรูปภาพเรียบร้อย", "Image selected."), "info");
  };

  const handleRemoveImage = () => {
    if (formData.imageUrl && formData.imageUrl.startsWith("blob:")) {
      URL.revokeObjectURL(formData.imageUrl);
    }
    setImageFile(null);
    setFormData((prev) => ({ ...prev, imageUrl: "" }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.title.trim() || isSubmitting) return;

    if (formData.startDate && formData.dueDate && formData.startDate > formData.dueDate) {
      showToast(tr("วันที่เริ่มต้องไม่เกินวันที่สิ้นสุด", "Start date must be on or before the due date."), "error");
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        ...formData,
        checklist: formData.checklist.map((item) => ({ ...item, text: item.text.trim() })).filter((item) => item.text),
        tags: [...new Set(formData.tagsText.split(",").map((tag) => tag.trim()).filter(Boolean))],
        imageFile,
      };
      delete payload.tagsText;

      // หากเป็น blob url ชั่วคราว ให้ตัดออกเพื่อส่ง storage path
      if (payload.imageUrl && payload.imageUrl.startsWith("blob:")) {
        delete payload.imageUrl;
      }

      if (editingTask) {
        await updateTask(editingTask.id, payload);
        showToast(tr(`บันทึกการแก้ไข "${formData.title}" เรียบร้อย`, `Changes to "${formData.title}" saved.`), "info");
      } else {
        await addTask(payload);
        showToast(tr(`สร้างงานใหม่ "${formData.title}" สำเร็จ`, `Task "${formData.title}" created.`), "success");
      }
      handleCloseModal();
    } catch (error) {
      showToast(error.message || tr("เกิดข้อผิดพลาดในการบันทึกงาน", "Could not save the task."), "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = (id, title) => {
    showConfirm({
      title: tr("ยืนยันการลบงาน", "Delete task?"),
      message: tr(`คุณแน่ใจหรือไม่ว่าต้องการลบงาน "${title}"? ข้อมูลจะถูกลบออกจากระบบอย่างถาวร`, `Are you sure you want to delete "${title}"? This cannot be undone.`),
      confirmText: tr("ยืนยันการลบ", "Delete task"),
      cancelText: tr("ยกเลิก", "Cancel"),
      type: "danger",
      onConfirm: async () => {
        try {
          await deleteTask(id);
          showToast(tr(`ลบงาน "${title}" เรียบร้อยแล้ว`, `Task "${title}" deleted.`), "info");
        } catch (error) {
          showToast(error.message || tr("เกิดข้อผิดพลาดในการลบงาน", "Could not delete the task."), "error");
        }
      },
    });
  };

  const handleToggleStatus = async (task) => {
    const isCompleted = (task.status || "Not Started") === "Completed";
    const nextStatus = isCompleted ? "In Progress" : "Completed";
    try {
      await updateTaskStatus(task.id, nextStatus);
      if (!isCompleted) {
        showToast(
          tr(`ยินดีด้วย! คุณทำงาน "${task.title}" เสร็จสิ้นแล้ว!`, `Congratulations! You completed "${task.title}"!`),
          "celebrate",
        );
      } else {
        showToast(tr(`สลับสถานะงาน "${task.title}" กลับเป็นกำลังทำ`, `"${task.title}" is back in progress.`), "info");
      }
    } catch (error) {
      showToast(error.message || tr("เกิดข้อผิดพลาดในการเปลี่ยนสถานะงาน", "Could not update the task status."), "error");
    }
  };

  // Status counts
  const totalCount = tasks.length;
  const notStartedCount = tasks.filter(
    (task) => getEffectiveTaskStatus(task) === "Not Started",
  ).length;
  const inProgressCount = tasks.filter(
    (task) => getEffectiveTaskStatus(task) === "In Progress",
  ).length;
  const completedCount = tasks.filter((task) => getEffectiveTaskStatus(task) === "Completed").length;
  // Filter & Search logic for List View
  const filteredTasks = tasks.filter((task) => {
    const matchesSearch =
      task.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (task.description &&
        task.description.toLowerCase().includes(searchTerm.toLowerCase()));

    const currentStatus = getEffectiveTaskStatus(task);
    const matchesStatus =
      filterStatus === "All" || currentStatus === filterStatus;

    return matchesSearch && matchesStatus;
  }).sort((a, b) => {
    const aCompleted = a.status === "Completed";
    const bCompleted = b.status === "Completed";
    if (aCompleted !== bCompleted) return aCompleted ? 1 : -1;
    if (!aCompleted) return 0;

    const aDate = a.dueDate || "9999-12-31";
    const bDate = b.dueDate || "9999-12-31";
    return aDate.localeCompare(bDate);
  });

  const getDueBadge = (dueDate, status) => {
    if (!dueDate) return null;
    if (status === "Completed") return null;

    if (dueDate < todayStr) {
      return <span className="urgency-badge overdue">{tr("เลยกำหนด", "Overdue")}</span>;
    }
    if (dueDate === todayStr) {
      return <span className="urgency-badge today">{tr("วันนี้", "Today")}</span>;
    }
    return null;
  };

  return (
    <div className="tasks-page">
      <TasksViewHeader view="list" onAdd={handleOpenAddModal} />

      {/* Segmented Status Tabs */}
      <div className="status-tabs-row">
        <button
          className={`status-tab-btn ${filterStatus === "All" ? "active" : ""}`}
          onClick={() => setFilterStatus("All")}
        >
          <span>{tr("ทั้งหมด", "All")}</span>
          <span className="tab-count">{totalCount}</span>
        </button>

        <button
          className={`status-tab-btn ${filterStatus === "Not Started" ? "active" : ""}`}
          onClick={() => setFilterStatus("Not Started")}
        >
          <span>{tr("รอดำเนินการ", "Not started")}</span>
          <span className="tab-count">{notStartedCount}</span>
        </button>

        <button
          className={`status-tab-btn ${filterStatus === "In Progress" ? "active" : ""}`}
          onClick={() => setFilterStatus("In Progress")}
        >
          <span>{tr("กำลังทำ", "In progress")}</span>
          <span className="tab-count">{inProgressCount}</span>
        </button>

        <button
          className={`status-tab-btn ${filterStatus === "Completed" ? "active" : ""}`}
          onClick={() => setFilterStatus("Completed")}
        >
          <span>{tr("เสร็จสิ้น", "Completed")}</span>
          <span className="tab-count">{completedCount}</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <TasksSearchBar value={searchTerm} onChange={setSearchTerm} />
      {/* Task Count Info */}
      <div className="tasks-count-bar">
        <span>
          {tr("แสดง", "Showing")} <strong>{filteredTasks.length}</strong> {tr("จากทั้งหมด", "of")} {tasks.length} {tr("รายการ", "tasks")}
        </span>
      </div>

      {/* Task Cards List */}
      <div className="tasks-grid">
        {loadingTasks && tasks.length === 0 ? (
          <div className="empty-state-card">
            <h3>{isEnglish ? "Loading tasks..." : "กำลังโหลดรายการงาน..."}</h3>
            <p>{isEnglish ? "Please wait while your tasks load." : "กรุณารอสักครู่ ระบบกำลังดึงข้อมูลจาก Supabase"}</p>
          </div>
        ) : tasksError && tasks.length === 0 ? (
          <div className="empty-state-card">
            <h3>{isEnglish ? "Could not load tasks" : "โหลดรายการงานไม่สำเร็จ"}</h3>
            <p>{isEnglish ? "Check your connection and try again." : "ตรวจสอบการเชื่อมต่อแล้วลองอีกครั้ง"}</p>
            <button className="empty-add-btn" onClick={() => fetchTasks().catch(() => {})}>
              {isEnglish ? "Try again" : "ลองโหลดอีกครั้ง"}
            </button>
          </div>
        ) : filteredTasks.length === 0 ? (
          <div className="empty-state-card">
            <h3>{isEnglish ? "No matching tasks" : "ไม่พบงานที่ตรงกับเงื่อนไข"}</h3>
            <p>{isEnglish ? 'Try adjusting your search, or use the "+ Add task" button above to create an item.' : 'ลองปรับคำค้นหา หรือกดปุ่ม "+ สร้างงานใหม่" เพื่อสร้างรายการ'}</p>
          </div>
        ) : (
          filteredTasks.map((task) => (
            <div
              key={task.id}
              className={`task-card ${(task.status || "Not Started") === "Completed" ? "is-completed" : ""}`}
              style={{
                borderLeftColor:
                  (task.status || "Not Started") === "Completed"
                    ? "#10b981"
                    : task.color || DEFAULT_TASK_COLOR,
              }}
            >
              <div className="task-card-header">
                <div className="task-badges">
                  <span
                    className="task-color-indicator"
                    style={{
                      backgroundColor: task.color || DEFAULT_TASK_COLOR,
                    }}
                    title={tr("สีของงาน", "Task color")}
                  />
                  <span className="due-date-tag">
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="12"
                      height="12"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <rect width="18" height="18" x="3" y="4" rx="2" />
                      <path d="M3 10h18" />
                    </svg>
                    {formatDisplayDate(task.dueDate) || tr("ไม่ระบุ", "No due date")}
                  </span>
                  {getDueBadge(task.dueDate, task.status)}
                </div>

                <div className="task-actions">
                  <button
                    type="button"
                    className="action-btn edit-btn"
                    onClick={() => handleOpenEditModal(task)}
                    title={tr("แก้ไขงาน", "Edit task")}
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="13"
                      height="13"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
                      <path d="m15 5 4 4" />
                    </svg>
                    <span>{tr("แก้ไข", "Edit")}</span>
                  </button>
                  <button
                    type="button"
                    className="action-btn delete-btn"
                    onClick={() => handleDelete(task.id, task.title)}
                    title={tr("ลบงาน", "Delete task")}
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="13"
                      height="13"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M3 6h18" />
                      <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                      <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
                      <line x1="10" x2="10" y1="11" y2="17" />
                      <line x1="14" x2="14" y1="11" y2="17" />
                    </svg>
                    <span>{tr("ลบ", "Delete")}</span>
                  </button>
                </div>
              </div>

              <div className="task-card-title-line">
                <button
                  type="button"
                  className={`task-quick-check-btn ${(task.status || "Not Started") === "Completed" ? "checked" : ""}`}
                  onClick={() => handleToggleStatus(task)}
                  title={
                    (task.status || "Not Started") === "Completed"
                      ? tr("ทำเครื่องหมายว่ายังไม่เสร็จ", "Mark as incomplete")
                      : tr("คลิกเพื่อจบงานทันที", "Mark task as complete")
                  }
                  aria-label={
                    (task.status || "Not Started") === "Completed"
                      ? tr("ทำเครื่องหมายว่ายังไม่เสร็จ", "Mark as incomplete")
                      : tr("คลิกเพื่อจบงานทันที", "Mark task as complete")
                  }
                >
                  {(task.status || "Not Started") === "Completed" && (
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="12"
                      height="12"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  )}
                </button>
                <h3
                  className={`task-card-title ${(task.status || "Not Started") === "Completed" ? "done" : ""}`}
                >
                  {task.title}
                </h3>
              </div>
              {task.description && (
                <p className="task-card-desc">{task.description}</p>
              )}
              {(task.category || task.tags?.length > 0) && (
                <div className="task-taxonomy-chips">
                  {task.category && <span className="task-category-chip">{task.category}</span>}
                  {(task.tags || []).map((tag) => <span className="task-tag-chip" key={tag}>#{tag}</span>)}
                </div>
              )}
              {task.checklist?.length > 0 && (
                <div className="task-checklist-preview">
                  <div className="task-checklist-progress">{tr("รายการตรวจสอบ", "Checklist")} {task.checklist.filter((item) => item.done).length}/{task.checklist.length}</div>
                  {task.checklist.map((item, index) => (
                    <label className="task-checklist-item" key={`${index}-${item.text}`}>
                      <input type="checkbox" checked={Boolean(item.done)} onChange={async () => {
                        const checklist = task.checklist.map((entry, entryIndex) => entryIndex === index ? { ...entry, done: !entry.done } : entry);
                        try { await updateTask(task.id, { checklist }); } catch (error) { showToast(error.message || tr("อัปเดตรายการตรวจสอบไม่สำเร็จ", "Could not update checklist"), "error"); }
                      }} />
                      <span className={item.done ? "is-done" : ""}>{item.text}</span>
                    </label>
                  ))}
                </div>
              )}

              {task.imageUrl && (
                <div className="task-card-image-wrap">
                  <TaskImage
                    src={task.imageUrl}
                    alt={task.title}
                    className="task-card-thumbnail"
                    onClick={(_e, url) =>
                      setSelectedPreviewImage(url || task.imageUrl)
                    }
                    title={tr("คลิกเพื่อดูรูปภาพขนาดเต็ม", "Click to view full-size image")}
                  />
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Add / Edit Task Modal */}
      {isModalOpen && (
        <div className="modal-backdrop" onClick={handleCloseModal}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{editingTask ? tr("แก้ไขงาน", "Edit task") : tr("เพิ่มงานใหม่", "Add new task")}</h2>
              <button
                className="modal-close-btn"
                onClick={handleCloseModal}
                title={tr("ปิด", "Close")}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmit} className="task-form">
              <div className="form-group">
                <label>
                  {tr("ชื่องาน", "Task title")} <span className="req">*</span>
                </label>
                <input
                  type="text"
                  placeholder={tr("เช่น ตรวจเช็คข้อมูลประจำวัน", "e.g. Review daily data")}
                  value={formData.title}
                  onChange={(e) =>
                    setFormData({ ...formData, title: e.target.value })
                  }
                  required
                  autoFocus
                />
              </div>


              <div className="form-group">
                <label>{tr("รายละเอียด", "Description")}</label>
                <textarea
                  rows="3"
                  placeholder={tr("รายละเอียดเพิ่มเติมของงานนี้...", "Add details about this task...")}
                  value={formData.description}
                  onChange={(e) =>
                    setFormData({ ...formData, description: e.target.value })
                  }
                />
              </div>

              <div className="form-group">
                <label>{tr("แนบรูปภาพประกอบ", "Attach an image")}</label>
                {formData.imageUrl ? (
                  <div className="task-image-preview-box">
                    <TaskImage
                      src={formData.imageUrl}
                      alt={tr("ตัวอย่างรูปภาพ", "Image preview")}
                      className="preview-image"
                    />
                    <button
                      type="button"
                      className="remove-image-btn"
                      onClick={handleRemoveImage}
                      title={tr("ลบรูปภาพ", "Remove image")}
                    >
                      ✕ {tr("ลบรูปภาพ", "Remove image")}
                    </button>
                  </div>
                ) : (
                  <label className="image-upload-dropzone">
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleImageChange}
                      style={{ display: "none" }}
                    />
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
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
                  <input
                    type="date"
                    value={formData.startDate}
                    max={formData.dueDate || undefined}
                    onChange={(e) =>
                      setFormData({ ...formData, startDate: e.target.value })
                    }
                  />
                </div>

                <div className="form-group">
                  <label>{tr("วันที่สิ้นสุด", "Due date")}</label>
                  <input
                    type="date"
                    value={formData.dueDate}
                    min={formData.startDate || undefined}
                    onChange={(e) =>
                      setFormData({ ...formData, dueDate: e.target.value })
                    }
                  />
                </div>
              </div>

              <div className="form-group">
                <label>{tr("สถานะ", "Status")}</label>
                <select
                  value={formData.status}
                  onChange={(e) =>
                    setFormData({ ...formData, status: e.target.value })
                  }
                >
                  <option value="Not Started">{tr("รอดำเนินการ", "Not Started")}</option>
                  <option value="In Progress">{tr("กำลังทำ", "In Progress")}</option>
                  <option value="Completed">{tr("เสร็จสิ้น", "Completed")}</option>
                </select>
              </div>

              <div className="form-group">
                <label>{tr("เลือกสีงาน", "Choose a task color")}</label>
                <div className="color-swatches">
                  {TASK_COLORS.map((c) => (
                    <button
                      key={c.value}
                      type="button"
                      className={`color-swatch-btn ${formData.color === c.value ? "selected" : ""}`}
                      style={{ backgroundColor: c.value }}
                      onClick={() =>
                        setFormData({ ...formData, color: c.value })
                      }
                      title={c.label}
                      aria-label={c.label}
                    />
                  ))}
                </div>
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="btn-cancel"
                  onClick={handleCloseModal}
                >
                  {tr("ยกเลิก", "Cancel")}
                </button>
                <button
                  type="submit"
                  className="btn-submit"
                  disabled={isSubmitting}
                >
                  {isSubmitting
                    ? tr("กำลังบันทึก...", "Saving...")
                    : editingTask
                      ? tr("บันทึกการแก้ไข", "Save changes")
                      : tr("สร้างงานใหม่", "Create task")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Fullscreen Lightbox Modal */}
      {selectedPreviewImage && (
        <div
          className="image-lightbox-backdrop"
          onClick={() => setSelectedPreviewImage(null)}
        >
          <div
            className="image-lightbox-content"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="lightbox-close-btn"
              onClick={() => setSelectedPreviewImage(null)}
              title={tr("ปิด", "Close")}
            >
              ✕
            </button>
            <TaskImage
              src={selectedPreviewImage}
              alt="Full Preview"
              className="lightbox-image"
            />
          </div>
        </div>
      )}
    </div>
  );
}

export default MyTasks;
