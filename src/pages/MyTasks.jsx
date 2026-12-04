import { useState } from 'react';
import { useTasks } from '../context/useTasks';
import { useToast } from '../context/useToast';
import { TASK_COLORS, DEFAULT_TASK_COLOR } from '../constants/taskColors';
import TaskImage from '../components/TaskImage';
import TasksViewHeader, { TasksSearchBar } from '../components/TasksViewHeader';
import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_SIZE } from '../lib/taskStorage';
import { formatDisplayDate, useLocalDateString } from '../lib/date';
import './MyTasks.css';
import '../styles/task-modal.css';

function MyTasks() {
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
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [tagFilter, setTagFilter] = useState("All");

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
      status: task.status || "Not Started",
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
      showToast("รองรับเฉพาะไฟล์รูปภาพ JPG, PNG และ WebP เท่านั้น", "error");
      return;
    }

    if (file.size > MAX_IMAGE_SIZE) {
      showToast("ขนาดไฟล์รูปภาพต้องไม่เกิน 2MB", "error");
      return;
    }

    if (formData.imageUrl && formData.imageUrl.startsWith("blob:")) {
      URL.revokeObjectURL(formData.imageUrl);
    }

    setImageFile(file);
    const localUrl = URL.createObjectURL(file);
    setFormData((prev) => ({ ...prev, imageUrl: localUrl }));
    showToast("เลือกรูปภาพเรียบร้อย", "info");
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
      showToast("วันที่เริ่มต้องไม่เกินวันที่สิ้นสุด", "error");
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
        showToast(`บันทึกการแก้ไข "${formData.title}" เรียบร้อย`, "info");
      } else {
        await addTask(payload);
        showToast(`สร้างงานใหม่ "${formData.title}" สำเร็จ`, "success");
      }
      handleCloseModal();
    } catch (error) {
      showToast(error.message || "เกิดข้อผิดพลาดในการบันทึกงาน", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = (id, title) => {
    showConfirm({
      title: "ยืนยันการลบงาน",
      message: `คุณแน่ใจหรือไม่ว่าต้องการลบงาน "${title}"? ข้อมูลจะถูกลบออกจากระบบอย่างถาวร`,
      confirmText: "ยืนยันการลบ",
      cancelText: "ยกเลิก",
      type: "danger",
      onConfirm: async () => {
        try {
          await deleteTask(id);
          showToast(`ลบงาน "${title}" เรียบร้อยแล้ว`, "info");
        } catch (error) {
          showToast(error.message || "เกิดข้อผิดพลาดในการลบงาน", "error");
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
          `ยินดีด้วย! คุณทำงาน "${task.title}" เสร็จสิ้นแล้ว!`,
          "celebrate",
        );
      } else {
        showToast(`สลับสถานะงาน "${task.title}" กลับเป็นกำลังทำ`, "info");
      }
    } catch (error) {
      showToast(error.message || "เกิดข้อผิดพลาดในการเปลี่ยนสถานะงาน", "error");
    }
  };

  // Status counts
  const totalCount = tasks.length;
  const notStartedCount = tasks.filter(
    (t) => (t.status || "Not Started") === "Not Started",
  ).length;
  const inProgressCount = tasks.filter(
    (t) => t.status === "In Progress",
  ).length;
  const completedCount = tasks.filter((t) => t.status === "Completed").length;
  const categories = [...new Set(tasks.map((task) => task.category).filter(Boolean))].sort();
  const allTags = [...new Set(tasks.flatMap((task) => task.tags || []))].sort();

  // Filter & Search logic for List View
  const filteredTasks = tasks.filter((task) => {
    const matchesSearch =
      task.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (task.description &&
        task.description.toLowerCase().includes(searchTerm.toLowerCase()));

    const currentStatus = task.status || "Not Started";
    const matchesStatus =
      filterStatus === "All" || currentStatus === filterStatus;

    const matchesCategory = categoryFilter === "All" || task.category === categoryFilter;
    const matchesTag = tagFilter === "All" || (task.tags || []).includes(tagFilter);

    return matchesSearch && matchesStatus && matchesCategory && matchesTag;
  });

  const getDueBadge = (dueDate, status) => {
    if (!dueDate) return null;
    if (status === "Completed") return null;

    if (dueDate < todayStr) {
      return <span className="urgency-badge overdue">เลยกำหนด</span>;
    }
    if (dueDate === todayStr) {
      return <span className="urgency-badge today">วันนี้</span>;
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
          <span>ทั้งหมด</span>
          <span className="tab-count">{totalCount}</span>
        </button>

        <button
          className={`status-tab-btn ${filterStatus === "Not Started" ? "active" : ""}`}
          onClick={() => setFilterStatus("Not Started")}
        >
          <span>รอดำเนินการ</span>
          <span className="tab-count">{notStartedCount}</span>
        </button>

        <button
          className={`status-tab-btn ${filterStatus === "In Progress" ? "active" : ""}`}
          onClick={() => setFilterStatus("In Progress")}
        >
          <span>กำลังทำ</span>
          <span className="tab-count">{inProgressCount}</span>
        </button>

        <button
          className={`status-tab-btn ${filterStatus === "Completed" ? "active" : ""}`}
          onClick={() => setFilterStatus("Completed")}
        >
          <span>เสร็จสิ้น</span>
          <span className="tab-count">{completedCount}</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <TasksSearchBar value={searchTerm} onChange={setSearchTerm} />
      <div className="task-taxonomy-filters">
        <select aria-label="Filter by category" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
          <option value="All">All categories</option>
          {categories.map((category) => <option key={category} value={category}>{category}</option>)}
        </select>
        <select aria-label="Filter by tag" value={tagFilter} onChange={(e) => setTagFilter(e.target.value)}>
          <option value="All">All tags</option>
          {allTags.map((tag) => <option key={tag} value={tag}>{tag}</option>)}
        </select>
      </div>

      {/* Task Count Info */}
      <div className="tasks-count-bar">
        <span>
          แสดง <strong>{filteredTasks.length}</strong> จากทั้งหมด {tasks.length}{" "}
          รายการ
        </span>
      </div>

      {/* Task Cards List */}
      <div className="tasks-grid">
        {loadingTasks && tasks.length === 0 ? (
          <div className="empty-state-card">
            <h3>กำลังโหลดรายการงาน...</h3>
            <p>กรุณารอสักครู่ ระบบกำลังดึงข้อมูลจาก Supabase</p>
          </div>
        ) : tasksError && tasks.length === 0 ? (
          <div className="empty-state-card">
            <h3>โหลดรายการงานไม่สำเร็จ</h3>
            <p>ตรวจสอบการเชื่อมต่อแล้วลองอีกครั้ง</p>
            <button className="empty-add-btn" onClick={() => fetchTasks().catch(() => {})}>
              ลองโหลดอีกครั้ง
            </button>
          </div>
        ) : filteredTasks.length === 0 ? (
          <div className="empty-state-card">
            <h3>ไม่พบงานที่ตรงกับเงื่อนไข</h3>
            <p>ลองปรับคำค้นหา หรือกดปุ่ม "+ สร้างงานใหม่" เพื่อสร้างรายการ</p>
            <button className="empty-add-btn" onClick={handleOpenAddModal}>
              + สร้างงานใหม่
            </button>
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
                    title="สีของงาน"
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
                    {formatDisplayDate(task.dueDate) || "ไม่ระบุ"}
                  </span>
                  {getDueBadge(task.dueDate, task.status)}
                </div>

                <div className="task-actions">
                  <button
                    type="button"
                    className="action-btn edit-btn"
                    onClick={() => handleOpenEditModal(task)}
                    title="แก้ไขงาน"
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
                    <span>แก้ไข</span>
                  </button>
                  <button
                    type="button"
                    className="action-btn delete-btn"
                    onClick={() => handleDelete(task.id, task.title)}
                    title="ลบงาน"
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
                    <span>ลบ</span>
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
                      ? "ทำเครื่องหมายว่ายังไม่เสร็จ"
                      : "คลิกเพื่อจบงานทันที"
                  }
                  aria-label={
                    (task.status || "Not Started") === "Completed"
                      ? "ทำเครื่องหมายว่ายังไม่เสร็จ"
                      : "คลิกเพื่อจบงานทันที"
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
                  <div className="task-checklist-progress">Checklist {task.checklist.filter((item) => item.done).length}/{task.checklist.length}</div>
                  {task.checklist.map((item, index) => (
                    <label className="task-checklist-item" key={`${index}-${item.text}`}>
                      <input type="checkbox" checked={Boolean(item.done)} onChange={async () => {
                        const checklist = task.checklist.map((entry, entryIndex) => entryIndex === index ? { ...entry, done: !entry.done } : entry);
                        try { await updateTask(task.id, { checklist }); } catch (error) { showToast(error.message || "Could not update checklist", "error"); }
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
                    title="คลิกเพื่อดูรูปภาพขนาดเต็ม"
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
              <h2>{editingTask ? "แก้ไขงาน" : "เพิ่มงานใหม่"}</h2>
              <button
                className="modal-close-btn"
                onClick={handleCloseModal}
                title="ปิด"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmit} className="task-form">
              <div className="form-group">
                <label>
                  ชื่องาน <span className="req">*</span>
                </label>
                <input
                  type="text"
                  placeholder="เช่น ตรวจเช็คข้อมูลประจำวัน"
                  value={formData.title}
                  onChange={(e) =>
                    setFormData({ ...formData, title: e.target.value })
                  }
                  required
                  autoFocus
                />
              </div>

              <details className="task-extra-options" open={Boolean(editingTask)}>
                <summary>More options · category, tags & checklist</summary>
                <div className="form-row">
                  <div className="form-group">
                    <label>Category</label>
                    <input value={formData.category} onChange={(e) => setFormData({ ...formData, category: e.target.value })} placeholder="เช่น งาน, เรียน, ส่วนตัว" />
                  </div>
                  <div className="form-group">
                    <label>Tags</label>
                    <input value={formData.tagsText} onChange={(e) => setFormData({ ...formData, tagsText: e.target.value })} placeholder="คั่นแต่ละ tag ด้วย comma" />
                  </div>
                </div>

                <div className="form-group">
                  <label>Checklist</label>
                  {formData.checklist.map((item, index) => (
                    <div className="checklist-editor-row" key={`check-${index}`}>
                      <input type="checkbox" checked={Boolean(item.done)} onChange={(e) => setFormData({ ...formData, checklist: formData.checklist.map((entry, i) => i === index ? { ...entry, done: e.target.checked } : entry) })} />
                      <input value={item.text} onChange={(e) => setFormData({ ...formData, checklist: formData.checklist.map((entry, i) => i === index ? { ...entry, text: e.target.value } : entry) })} placeholder="Checklist item" />
                      <button type="button" onClick={() => setFormData({ ...formData, checklist: formData.checklist.filter((_, i) => i !== index) })} aria-label="Remove checklist item">×</button>
                    </div>
                  ))}
                  <button type="button" className="add-checklist-item" onClick={() => setFormData({ ...formData, checklist: [...formData.checklist, { text: "", done: false }] })}>+ Add checklist item</button>
                </div>
              </details>

              <div className="form-group">
                <label>รายละเอียด</label>
                <textarea
                  rows="3"
                  placeholder="รายละเอียดเพิ่มเติมของงานนี้..."
                  value={formData.description}
                  onChange={(e) =>
                    setFormData({ ...formData, description: e.target.value })
                  }
                />
              </div>

              <div className="form-group">
                <label>แนบรูปภาพประกอบ</label>
                {formData.imageUrl ? (
                  <div className="task-image-preview-box">
                    <TaskImage
                      src={formData.imageUrl}
                      alt="Preview"
                      className="preview-image"
                    />
                    <button
                      type="button"
                      className="remove-image-btn"
                      onClick={handleRemoveImage}
                      title="ลบรูปภาพ"
                    >
                      ✕ ลบรูปภาพ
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
                    <span>คลิกเพื่อแนบรูปภาพ (PNG, JPG, WebP ไม่เกิน 2MB)</span>
                  </label>
                )}
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>วันที่เริ่ม (Start Date)</label>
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
                  <label>วันที่สิ้นสุด (Due Date)</label>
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
                <label>สถานะ</label>
                <select
                  value={formData.status}
                  onChange={(e) =>
                    setFormData({ ...formData, status: e.target.value })
                  }
                >
                  <option value="Not Started">
                    Not Started (รอดำเนินการ)
                  </option>
                  <option value="In Progress">In Progress (กำลังทำ)</option>
                  <option value="Completed">Completed (เสร็จสิ้น)</option>
                </select>
              </div>

              <div className="form-group">
                <label>เลือกสีงาน</label>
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
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="btn-submit"
                  disabled={isSubmitting}
                >
                  {isSubmitting
                    ? "กำลังบันทึก..."
                    : editingTask
                      ? "บันทึกการแก้ไข"
                      : "สร้างงานใหม่"}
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
              title="ปิด"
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
