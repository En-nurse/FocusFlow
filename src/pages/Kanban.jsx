import { useState, useMemo } from 'react';
import { useTasks } from '../context/useTasks';
import { useToast } from '../context/useToast';
import { TASK_COLORS, DEFAULT_TASK_COLOR } from '../constants/taskColors';
import TaskImage from '../components/TaskImage';
import TasksViewHeader, { TasksSearchBar } from '../components/TasksViewHeader';
import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_SIZE } from '../lib/taskStorage';
import { formatDisplayDate, useLocalDateString } from '../lib/date';
import { useSettings } from '../context/useSettings';
import './Kanban.css';
import '../styles/task-modal.css';

const COLUMNS = [
  { id: 'Not Started', label: 'รอดำเนินการ', key: 'col-not-started' },
  { id: 'In Progress', label: 'กำลังทำ', key: 'col-in-progress' },
  { id: 'Completed', label: 'เสร็จสิ้น', key: 'col-completed' },
];

function Kanban() {
  const { settings } = useSettings();
  const isEnglish = settings.language === "en";
  const tr = (thai, english) => (isEnglish ? english : thai);
  const { tasks, addTask, updateTask, deleteTask, updateTaskStatus, loadingTasks, tasksError, fetchTasks } = useTasks();
  const { showToast, showConfirm } = useToast();

  const [searchTerm, setSearchTerm] = useState('');

  // Drag and drop states
  const [draggedTaskId, setDraggedTaskId] = useState(null);
  const [dragOverColumn, setDragOverColumn] = useState(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [selectedPreviewImage, setSelectedPreviewImage] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [imageFile, setImageFile] = useState(null);

  const todayStr = useLocalDateString();

  // Form State
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    startDate: todayStr,
    dueDate: todayStr,
    priority: 'Normal',
    color: DEFAULT_TASK_COLOR,
    status: 'Not Started',
    imageUrl: '',
  });

  const handleOpenAddModal = (initialStatus = 'Not Started') => {
    setImageFile(null);
    setEditingTask(null);
    setFormData({
      title: '',
      description: '',
      startDate: todayStr,
      dueDate: todayStr,
      priority: 'Normal',
      color: DEFAULT_TASK_COLOR,
      status: initialStatus,
      imageUrl: '',
    });
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (task) => {
    setImageFile(null);
    setEditingTask(task);
    setFormData({
      title: task.title,
      description: task.description || '',
      startDate: task.startDate || '',
      dueDate: task.dueDate || '',
      priority: task.priority || 'Normal',
      color: task.color || DEFAULT_TASK_COLOR,
      status: task.status || 'Not Started',
      imageUrl: task.imageUrl || '',
    });
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    if (formData.imageUrl && formData.imageUrl.startsWith('blob:')) {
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
      showToast('รองรับเฉพาะไฟล์รูปภาพ JPG, PNG และ WebP เท่านั้น', 'error');
      return;
    }

    if (file.size > MAX_IMAGE_SIZE) {
      showToast('ขนาดไฟล์รูปภาพต้องไม่เกิน 2MB', 'error');
      return;
    }

    if (formData.imageUrl && formData.imageUrl.startsWith('blob:')) {
      URL.revokeObjectURL(formData.imageUrl);
    }

    setImageFile(file);
    const localUrl = URL.createObjectURL(file);
    setFormData((prev) => ({ ...prev, imageUrl: localUrl }));
    showToast('เลือกรูปภาพเรียบร้อย', 'info');
  };

  const handleRemoveImage = () => {
    if (formData.imageUrl && formData.imageUrl.startsWith('blob:')) {
      URL.revokeObjectURL(formData.imageUrl);
    }
    setImageFile(null);
    setFormData((prev) => ({ ...prev, imageUrl: '' }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.title.trim() || isSubmitting) return;

    if (formData.startDate && formData.dueDate && formData.startDate > formData.dueDate) {
      showToast('วันที่เริ่มต้องไม่เกินวันที่สิ้นสุด', 'error');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        ...formData,
        imageFile,
      };

      if (payload.imageUrl && payload.imageUrl.startsWith('blob:')) {
        delete payload.imageUrl;
      }

      if (editingTask) {
        await updateTask(editingTask.id, payload);
        showToast(`บันทึกการแก้ไข "${formData.title}" เรียบร้อย`, 'info');
      } else {
        await addTask(payload);
        showToast(`สร้างงานใหม่ "${formData.title}" สำเร็จ`, 'success');
      }
      handleCloseModal();
    } catch (error) {
      showToast(error.message || 'เกิดข้อผิดพลาดในการบันทึกงาน', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = (id, title) => {
    showConfirm({
      title: 'ยืนยันการลบงาน',
      message: `คุณแน่ใจหรือไม่ว่าต้องการลบงาน "${title}"? ข้อมูลจะถูกลบออกจากระบบอย่างถาวร`,
      confirmText: 'ยืนยันการลบ',
      cancelText: 'ยกเลิก',
      type: 'danger',
      onConfirm: async () => {
        try {
          await deleteTask(id);
          showToast(`ลบงาน "${title}" เรียบร้อยแล้ว`, 'info');
        } catch (error) {
          showToast(error.message || 'เกิดข้อผิดพลาดในการลบงาน', 'error');
        }
      },
    });
  };

  const handleToggleStatus = async (task) => {
    const isCompleted = (task.status || 'Not Started') === 'Completed';
    const nextStatus = isCompleted ? 'In Progress' : 'Completed';
    try {
      await updateTaskStatus(task.id, nextStatus);
      if (!isCompleted) {
        showToast(`ยินดีด้วย! คุณทำงาน "${task.title}" เสร็จสิ้นแล้ว!`, 'celebrate');
      } else {
        showToast(`สลับสถานะงาน "${task.title}" กลับเป็นกำลังทำ`, 'info');
      }
    } catch (error) {
      showToast(error.message || 'เกิดข้อผิดพลาดในการเปลี่ยนสถานะงาน', 'error');
    }
  };

  // Drag and Drop Handlers
  const handleDragStart = (e, task) => {
    e.dataTransfer.setData('text/plain', String(task.id));
    e.dataTransfer.effectAllowed = 'move';
    // หน่วงการอัปเดต state เล็กน้อย เพื่อไม่ให้เบราว์เซอร์ยกเลิกการลากเมื่อ DOM เปลี่ยนระหว่าง dragstart
    setTimeout(() => setDraggedTaskId(task.id), 0);
  };

  const handleDragEnd = () => {
    setDraggedTaskId(null);
    setDragOverColumn(null);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDragEnter = (status) => {
    setDragOverColumn(status);
  };

  const handleDragLeave = (e, status) => {
    if (e.currentTarget.contains(e.relatedTarget)) return;
    if (dragOverColumn === status) {
      setDragOverColumn(null);
    }
  };

  const handleDrop = async (e, targetStatus) => {
    e.preventDefault();
    setDragOverColumn(null);

    const taskId = e.dataTransfer.getData('text/plain') || draggedTaskId;
    if (taskId === null || taskId === undefined || taskId === '') return;

    // dataTransfer คืนค่าเป็น string เสมอ จึงต้องเทียบแบบ string (id จากฐานข้อมูลอาจเป็นตัวเลข)
    const task = tasks.find((t) => String(t.id) === String(taskId));
    if (!task) {
      setDraggedTaskId(null);
      return;
    }

    const currentStatus = task.status || 'Not Started';
    if (currentStatus === targetStatus) {
      setDraggedTaskId(null);
      return;
    }

    try {
      await updateTaskStatus(task.id, targetStatus);
      if (targetStatus === 'Completed') {
        showToast(`ยินดีด้วย! งาน "${task.title}" เสร็จสิ้นแล้ว!`, 'celebrate');
      } else {
        showToast(`ย้ายงาน "${task.title}" ไปที่ "${targetStatus}"`, 'info');
      }
    } catch (error) {
      showToast(error.message || 'เกิดข้อผิดพลาดในการเปลี่ยนสถานะงาน', 'error');
    } finally {
      setDraggedTaskId(null);
    }
  };

  // Filter tasks by their title and description.
  const filteredTasks = useMemo(() => {
    return tasks.filter((task) => {
      const matchSearch =
        task.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (task.description && task.description.toLowerCase().includes(searchTerm.toLowerCase()));

      return matchSearch;
    });
  }, [tasks, searchTerm]);

  // Group tasks by status
  const tasksByStatus = useMemo(() => {
    const groups = {
      'Not Started': [],
      'In Progress': [],
      'Completed': [],
    };

    filteredTasks.forEach((task) => {
      const status = task.status === 'Completed'
        ? 'Completed'
        : task.startDate && task.startDate > todayStr
          ? 'Not Started'
          : task.startDate && task.startDate === todayStr
            ? 'In Progress'
          : task.status || 'Not Started';
      if (groups[status]) {
        groups[status].push(task);
      } else {
        groups['Not Started'].push(task);
      }
    });

    return groups;
  }, [filteredTasks, todayStr]);

  const getTaskDateLabels = (dueDate, status) => {
    const dueStatus = status !== 'Completed' && dueDate
      ? dueDate < todayStr ? 'overdue' : dueDate === todayStr ? 'today' : ''
      : '';

    return (
      <>
        <span className="due-date-tag">
          <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect width="18" height="18" x="3" y="4" rx="2" />
            <path d="M3 10h18" />
          </svg>
          {formatDisplayDate(dueDate) || tr("ไม่ระบุ", "Unspecified")}
        </span>
        {dueStatus === 'overdue' && <span className="urgency-badge overdue">{tr("เลยกำหนด", "Overdue")}</span>}
        {dueStatus === 'today' && <span className="urgency-badge today">{tr("วันนี้", "Today")}</span>}
      </>
    );
  };

  return (
    <div className="kanban-page">
      <TasksViewHeader view="board" onAdd={() => handleOpenAddModal('Not Started')} />

      {/* Board search */}
      <TasksSearchBar value={searchTerm} onChange={setSearchTerm} />

      {/* Kanban Board Grid */}
      {loadingTasks && tasks.length === 0 ? (
        <div className="kanban-loading-screen">
          <div className="kanban-loading-spinner" />
          <span>กำลังโหลดกระดานงาน...</span>
        </div>
      ) : tasksError && tasks.length === 0 ? (
        <div className="kanban-loading-screen" role="alert">
          <span>โหลดกระดานงานไม่สำเร็จ</span>
          <button type="button" className="column-empty-add-btn" onClick={() => fetchTasks().catch(() => {})}>
            ลองโหลดอีกครั้ง
          </button>
        </div>
      ) : (
        <div className="kanban-board-grid">
          {COLUMNS.map((col) => {
            const columnTasks = tasksByStatus[col.id] || [];
            const columnLabel = isEnglish ? ({ 'Not Started': 'Not Started', 'In Progress': 'In Progress', Completed: 'Completed' })[col.id] : col.label;
            const isDragOver = dragOverColumn === col.id;

            return (
              <div
                key={col.id}
                className={`kanban-column ${col.key} ${isDragOver ? 'drag-over' : ''}`}
                onDragOver={handleDragOver}
                onDragEnter={() => handleDragEnter(col.id)}
                onDragLeave={(e) => handleDragLeave(e, col.id)}
                onDrop={(e) => handleDrop(e, col.id)}
              >
                {/* Column Header */}
                <div className="column-header">
                  <div className="column-title-wrap">
                    <span className="column-dot" />
                    <h3 className="column-title">{columnLabel}</h3>
                    <span className="column-badge">{columnTasks.length}</span>
                  </div>

                  <button
                    type="button"
                    className="column-quick-add-btn"
                    onClick={() => handleOpenAddModal(col.id)}
                    title={tr(`เพิ่มงานใน ${columnLabel}`, `Add a task to ${columnLabel}`)}
                    aria-label={tr(`เพิ่มงานใน ${columnLabel}`, `Add a task to ${columnLabel}`)}
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 12h14" />
                      <path d="M12 5v14" />
                    </svg>
                  </button>
                </div>

                {/* Column Tasks Scroll List */}
                <div className="column-tasks-scroll">
                  <div className="column-drop-zone-hint">
                    {tr(`+ วางที่นี่เพื่อย้ายไปยัง ${columnLabel}`, `+ Drop here to move to ${columnLabel}`)}
                  </div>

                  {columnTasks.length === 0 ? (
                    <div className="column-empty-state">
                      <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                        <rect width="18" height="18" x="3" y="3" rx="2" />
                        <path d="M9 12h6" />
                      </svg>
                      <p>{tr("ไม่มีงานในสถานะนี้", "No tasks in this status")}</p>
                    </div>
                  ) : (
                    columnTasks.map((task) => {
                      const isCompleted = (task.status || 'Not Started') === 'Completed';
                      const isBeingDragged = draggedTaskId === task.id;

                      return (
                        <div
                          key={task.id}
                          className={`kanban-card ${isCompleted ? 'is-completed' : ''} ${isBeingDragged ? 'is-dragging' : ''}`}
                          style={{
                            borderLeftColor: isCompleted ? '#10b981' : (task.color || DEFAULT_TASK_COLOR),
                          }}
                          draggable="true"
                          onDragStart={(e) => handleDragStart(e, task)}
                          onDragEnd={handleDragEnd}
                        >
                          {/* Card Top: Badges & Action Buttons */}
                          <div className="kanban-card-top">
                            <div className="kanban-badges-row">
                              <span
                                className="kanban-color-dot"
                                style={{ backgroundColor: task.color || DEFAULT_TASK_COLOR }}
                                title={tr("สีงาน", "Task color")}
                              />
                              <div className="kanban-due-wrap">
                                {getTaskDateLabels(task.dueDate, task.status)}
                              </div>
                            </div>

                            <div className="kanban-card-actions">
                              <button
                                type="button"
                                className="kanban-icon-btn edit"
                                onClick={() => handleOpenEditModal(task)}
                                title="แก้ไขงาน"
                              >
                                <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
                                  <path d="m15 5 4 4" />
                                </svg>
                              </button>
                              <button
                                type="button"
                                className="kanban-icon-btn delete"
                                onClick={() => handleDelete(task.id, task.title)}
                                title="ลบงาน"
                              >
                                <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M3 6h18" />
                                  <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                                  <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
                                </svg>
                              </button>
                            </div>
                          </div>

                          {/* Title Line with Quick Check */}
                          <div className="kanban-title-line">
                            <button
                              type="button"
                              className={`kanban-check-btn ${isCompleted ? 'checked' : ''}`}
                              onClick={() => handleToggleStatus(task)}
                              title={isCompleted ? 'คลิกเพื่อเปลี่ยนเป็นกำลังทำ' : 'คลิกเพื่อจบงาน'}
                              aria-label={isCompleted ? 'คลิกเพื่อเปลี่ยนเป็นกำลังทำ' : 'คลิกเพื่อจบงาน'}
                            >
                              {isCompleted && (
                                <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                                  <polyline points="20 6 9 17 4 12" />
                                </svg>
                              )}
                            </button>
                            <h4 className={`kanban-card-title ${isCompleted ? 'done' : ''}`}>
                              {task.title}
                            </h4>
                          </div>

                          {/* Description */}
                          {task.description && (
                            <p className="kanban-card-desc">{task.description}</p>
                          )}

                          {/* Image Attachment */}
                          {task.imageUrl && (
                            <div className="kanban-image-wrap">
                              <TaskImage
                                src={task.imageUrl}
                                alt={task.title}
                                className="kanban-thumbnail"
                                draggable={false}
                                onClick={(_e, url) => setSelectedPreviewImage(url || task.imageUrl)}
                                title="คลิกเพื่อดูรูปภาพขนาดเต็ม"
                              />
                            </div>
                          )}

                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Task Modal */}
      {isModalOpen && (
        <div className="modal-backdrop" onClick={handleCloseModal}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{editingTask ? tr("แก้ไขงาน", "Edit task") : tr("เพิ่มงานใหม่", "Add new task")}</h2>
              <button className="modal-close-btn" onClick={handleCloseModal} title={tr("ปิด", "Close")}>✕</button>
            </div>

            <form onSubmit={handleSubmit} className="task-form">
              <div className="form-group">
                <label>{tr("ชื่องาน", "Task title")} <span className="req">*</span></label>
                <input
                  type="text"
                  placeholder={tr("เช่น ตรวจเช็คข้อมูลประจำวัน", "e.g. Review daily data")}
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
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
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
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
                      style={{ display: 'none' }}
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
                  <label>{tr("วันที่เริ่ม", "Start Date")}</label>
                  <input
                    type="date"
                    value={formData.startDate}
                    max={formData.dueDate || undefined}
                    onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>{tr("วันที่สิ้นสุด", "Due Date")}</label>
                  <input
                    type="date"
                    value={formData.dueDate}
                    min={formData.startDate || undefined}
                    onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-group">
                <label>{tr("สถานะ", "Status")}</label>
                <select
                  value={formData.status}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value })}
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
                      className={`color-swatch-btn ${formData.color === c.value ? 'selected' : ''}`}
                      style={{ backgroundColor: c.value }}
                      onClick={() => setFormData({ ...formData, color: c.value })}
                      title={c.label}
                      aria-label={c.label}
                    />
                  ))}
                </div>
              </div>

              <div className="modal-actions">
                <button type="button" className="btn-cancel" onClick={handleCloseModal}>
                  {tr("ยกเลิก", "Cancel")}
                </button>
                <button type="submit" className="btn-submit" disabled={isSubmitting}>
                  {isSubmitting ? tr("กำลังบันทึก...", "Saving...") : (editingTask ? tr("บันทึกการแก้ไข", "Save changes") : tr("สร้างงานใหม่", "Create task"))}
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

export default Kanban;

