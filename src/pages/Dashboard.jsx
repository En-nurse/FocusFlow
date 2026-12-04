import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTasks } from "../context/useTasks";
import { useToast } from "../context/useToast";
import { TASK_COLORS, DEFAULT_TASK_COLOR } from "../constants/taskColors";
import TaskImage from "../components/TaskImage";
import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_SIZE } from "../lib/taskStorage";
import { formatDisplayDate, useLocalDateString } from "../lib/date";
import "./Dashboard.css";
import "../styles/task-modal.css";

function Dashboard() {
  const { tasks, user, addTask, updateTask, updateTaskStatus } = useTasks();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [selectedPreviewImage, setSelectedPreviewImage] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [imageFile, setImageFile] = useState(null);
  const [formData, setFormData] = useState({
    title: "",
    description: "",
    startDate: "",
    dueDate: "",
    priority: "Normal",
    color: DEFAULT_TASK_COLOR,
    status: "Not Started",
    imageUrl: "",
  });

  const handleOpenAddModal = () => {
    setImageFile(null);
    setEditingTask(null);
    setFormData({
      title: "",
      description: "",
      startDate: "",
      dueDate: "",
      priority: "Normal",
      color: DEFAULT_TASK_COLOR,
      status: "Not Started",
      imageUrl: "",
    });
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (task) => {
    setImageFile(null);
    setEditingTask(task);
    setFormData({
      title: task.title || "",
      description: task.description || "",
      startDate: task.startDate || "",
      dueDate: task.dueDate || "",
      priority: task.priority || "Normal",
      color: task.color || DEFAULT_TASK_COLOR,
      status: task.status || "Not Started",
      imageUrl: task.imageUrl || "",
    });
    setIsModalOpen(true);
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

  const handleCloseModal = () => {
    if (formData.imageUrl && formData.imageUrl.startsWith("blob:")) {
      URL.revokeObjectURL(formData.imageUrl);
    }
    setImageFile(null);
    setIsModalOpen(false);
    setEditingTask(null);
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
        imageFile,
      };

      if (payload.imageUrl && payload.imageUrl.startsWith("blob:")) {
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

  const handleToggleTaskStatus = async (task) => {
    const isCompleted = (task.status || "Not Started") === "Completed";
    const nextStatus = isCompleted ? "In Progress" : "Completed";
    try {
      await updateTaskStatus(task.id, nextStatus);
      if (!isCompleted) {
        showToast(`ทำงาน "${task.title}" เสร็จสิ้นแล้ว`, "celebrate");
      } else {
        showToast(`สลับสถานะ "${task.title}" กลับเป็นกำลังทำ`, "info");
      }
    } catch (error) {
      showToast(error.message || 'เกิดข้อผิดพลาดในการเปลี่ยนสถานะ', "error");
    }
  };

  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.status === "Completed").length;
  const inProgressTasks = tasks.filter(
    (t) => t.status === "In Progress",
  ).length;
  const notStartedTasks = tasks.filter(
    (t) => t.status === "Not Started",
  ).length;

  const completionRate =
    totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  // Time-based greeting (pure state init)
  const [greeting] = useState(() => {
    const hour = new Date().getHours();
    return hour < 12
      ? "สวัสดีตอนเช้า"
      : hour < 17
        ? "สวัสดีตอนบ่าย"
        : "สวัสดีตอนเย็น";
  });

  // ===== Date helpers (ใช้เวลาท้องถิ่น) =====
  const toLocalDateStr = (d) => {
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };
  const formatShortDate = (dateStr) => {
    return formatDisplayDate(dateStr, { compact: true });
  };
  const formatDateRange = (start, end) => {
    if (!start && !end) return "ไม่ระบุกำหนดส่ง";
    if (!start || start === end) return formatShortDate(end || start);
    if (!end) return formatShortDate(start);
    return `${formatShortDate(start)} – ${formatShortDate(end)}`;
  };

  const todayStr = useLocalDateString();
  const today = new Date(`${todayStr}T00:00:00`);

  // Weekly Activity: งานที่ครบกำหนดในสัปดาห์ปัจจุบัน (จันทร์ - อาทิตย์)
  const mondayOffset = (today.getDay() + 6) % 7;
  const weekStart = new Date(today.getFullYear(), today.getMonth(), today.getDate() - mondayOffset);
  const dayNames = [
    { day: "จ.", label: "จันทร์" },
    { day: "อ.", label: "อังคาร" },
    { day: "พ.", label: "พุธ" },
    { day: "พฤ.", label: "พฤหัสฯ" },
    { day: "ศ.", label: "ศุกร์" },
    { day: "ส.", label: "เสาร์" },
    { day: "อา.", label: "อาทิตย์" },
  ];
  const weekDays = dayNames.map((item, i) => {
    const d = new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + i);
    return { ...item, dateStr: toLocalDateStr(d) };
  });
  const weekStartStr = weekDays[0].dateStr;
  const weekEndStr = weekDays[6].dateStr;

  const weekCounts = weekDays.map(
    (wd) => tasks.filter((t) => t.dueDate === wd.dateStr).length,
  );
  const maxCount = Math.max(...weekCounts, 1);

  const weeklyData = weekDays.map((item, i) => {
    const count = weekCounts[i];
    return {
      ...item,
      count,
      isToday: item.dateStr === todayStr,
      height: count > 0 ? `${Math.round((count / maxCount) * 100)}%` : "10%",
    };
  });
  const weekTotal = weekCounts.reduce((a, b) => a + b, 0);

  const mostActiveDay = weeklyData.reduce(
    (max, cur) => (cur.count > max.count ? cur : max),
    { label: "-", count: 0 },
  );

  // Upcoming & Overdue: งานที่ยังไม่เสร็จ และครบกำหนดภายใน 7 วัน (รวมงานที่เลยกำหนด)
  const in7Days = toLocalDateStr(
    new Date(today.getFullYear(), today.getMonth(), today.getDate() + 7),
  );
  const daysUntil = (dateStr) =>
    Math.round(
      (new Date(dateStr + "T00:00:00") - new Date(todayStr + "T00:00:00")) / 86400000,
    );
  const upcomingTasks = tasks
    .filter((t) => t.status !== "Completed" && t.dueDate && t.dueDate <= in7Days)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const overdueCount = upcomingTasks.filter((t) => t.dueDate < todayStr).length;

  const getUrgency = (dueDate) => {
    const diff = daysUntil(dueDate);
    if (diff < 0) return { cls: "overdue", text: `เลยกำหนด ${Math.abs(diff)} วัน` };
    if (diff === 0) return { cls: "today", text: "ครบกำหนดวันนี้" };
    if (diff === 1) return { cls: "soon", text: "พรุ่งนี้" };
    return { cls: "soon", text: `อีก ${diff} วัน` };
  };

  const goToTasks = (status) => navigate(`/tasks?view=list&status=${encodeURIComponent(status)}`);

  return (
    <div className="dashboard-page">
      {/* Top Welcome Header */}
      <div className="dashboard-topbar">
        <div className="topbar-welcome">
          <div className="welcome-tag">DAILY OVERVIEW</div>
          <h1 className="dash-title">
            {greeting},{" "}
            <span className="gradient-text">{user.name || "ผู้ใช้งาน"}</span>
          </h1>
          <p className="dash-desc">
            {totalTasks > 0
              ? `คุณมีงานค้างอยู่ ${totalTasks - completedTasks} รายการ และทำเสร็จแล้ว ${completedTasks} รายการ`
              : "เริ่มต้นวางแผนงานของคุณให้มีประสิทธิภาพได้ที่นี่"}
          </p>
        </div>

        <div className="topbar-actions">
          <button className="add-task-btn" onClick={handleOpenAddModal}>
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M5 12h14" />
              <path d="M12 5v14" />
            </svg>
            <span>เพิ่มงานใหม่</span>
          </button>
        </div>
      </div>

      {/* 4 Stat Cards */}
      <div className="stats-row">
        {/* Total Tasks */}
        <div className="stat-card total-card is-clickable" role="button" tabIndex={0} onClick={() => goToTasks("All")} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); goToTasks("All"); } }} title="ดูงานทั้งหมด">
          <div className="stat-header">
            <span className="stat-label">Total Tasks</span>
            <div className="stat-icon blue">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect width="18" height="18" x="3" y="3" rx="2" />
                <path d="M9 12h6" />
                <path d="M9 16h6" />
                <path d="M9 8h6" />
              </svg>
            </div>
          </div>
          <div className="stat-number">{totalTasks}</div>
          <div className="stat-footer">
            <span className="stat-caption">งานทั้งหมดที่คุณสร้างในระบบ</span>
          </div>
        </div>

        {/* Completed Tasks */}
        <div className="stat-card completed-card is-clickable" role="button" tabIndex={0} onClick={() => goToTasks("Completed")} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); goToTasks("Completed"); } }} title="ดูงานที่เสร็จสิ้น">
          <div className="stat-header">
            <span className="stat-label">Completed</span>
            <div className="stat-icon green">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </div>
          </div>
          <div className="stat-number-row">
            <span className="stat-number">{completedTasks}</span>
            <span className="completion-badge">{completionRate}%</span>
          </div>
          <div className="stat-progress-bar">
            <div
              className="stat-progress-fill"
              style={{ width: `${completionRate}%` }}
            />
          </div>
        </div>

        {/* In Progress */}
        <div className="stat-card progress-card is-clickable" role="button" tabIndex={0} onClick={() => goToTasks("In Progress")} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); goToTasks("In Progress"); } }} title="ดูงานที่กำลังทำ">
          <div className="stat-header">
            <span className="stat-label">In Progress</span>
            <div className="stat-icon amber">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
            </div>
          </div>
          <div className="stat-number">{inProgressTasks}</div>
          <div className="stat-footer">
            <span className="stat-caption inprogress-text">
              ● กำลังดำเนินการอยู่
            </span>
          </div>
        </div>

        {/* Not Started */}
        <div className="stat-card pending-card is-clickable" role="button" tabIndex={0} onClick={() => goToTasks("Not Started")} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); goToTasks("Not Started"); } }} title="ดูงานที่รอดำเนินการ">
          <div className="stat-header">
            <span className="stat-label">Not Started</span>
            <div className="stat-icon slate">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="12" cy="12" r="10" />
                <line x1="12" x2="12" y1="8" y2="12" />
                <line x1="12" x2="12.01" y1="16" y2="16" />
              </svg>
            </div>
          </div>
          <div className="stat-number">{notStartedTasks}</div>
          <div className="stat-footer">
            <span className="stat-caption">งานที่รอดำเนินการ</span>
          </div>
        </div>
      </div>

      {/* Main Grid: Weekly Chart & Recent Tasks */}
      <div className="dashboard-grid">
        {/* Weekly Activity Chart */}
        <div className="dashboard-card chart-card">
          <div className="card-header">
            <div>
              <div className="card-tag">ANALYTICS</div>
              <h3>Weekly Activity</h3>
              <p>งานที่ครบกำหนดในสัปดาห์นี้ ({weekTotal} งาน)</p>
            </div>
            <span className="badge-pill">
              {formatShortDate(weekStartStr)} – {formatShortDate(weekEndStr)}
            </span>
          </div>

          <div className="chart-canvas">
            <div className="chart-grid-lines">
              <span className="grid-line" />
              <span className="grid-line" />
              <span className="grid-line" />
            </div>

            <div className="chart-bars-container">
              {weeklyData.map((item, idx) => (
                <div key={idx} className={`chart-col ${item.isToday ? "is-today" : ""}`}>
                  <div className="bar-track">
                    <div
                      className={`bar-fill ${item.count > 0 ? "active" : ""}`}
                      style={{ height: item.height }}
                      title={`${item.label} ${formatShortDate(item.dateStr)}: ${item.count} งาน`}
                    >
                      {item.count > 0 && (
                        <span className="bar-tooltip">{item.count}</span>
                      )}
                    </div>
                  </div>
                  <span className="bar-label">{item.isToday ? "วันนี้" : item.day}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="chart-legend-box">
            <div className="legend-icon">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" />
                <path d="M9 18h6" />
                <path d="M10 22h4" />
              </svg>
            </div>
            <div className="legend-text">
              {mostActiveDay.count > 0 ? (
                <span>
                  วันที่มีงานกำหนดส่งมากที่สุดคือ{" "}
                  <strong>
                    วัน{mostActiveDay.label} ({mostActiveDay.count} งาน)
                  </strong>
                </span>
              ) : (
                <span>
                  ยังไม่มีงานกำหนดส่งในสัปดาห์นี้ เริ่มสร้างงานได้ที่ปุ่ม{" "}
                  <strong>เพิ่มงานใหม่</strong>
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Upcoming & Overdue */}
        <div className="dashboard-card upcoming-card">
          <div className="card-header">
            <div>
              <div className="card-tag">DEADLINES</div>
              <h3>Upcoming</h3>
              <p>งานที่เลยกำหนดและงานที่ครบกำหนดภายใน 7 วัน</p>
            </div>
            {overdueCount > 0 && (
              <span className="badge-pill danger">เลยกำหนด {overdueCount}</span>
            )}
          </div>

          <div className="upcoming-list">
            {upcomingTasks.length === 0 ? (
              <div className="upcoming-empty">
                <div className="upcoming-empty-icon">
                  <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                </div>
                <h4>ไม่มีงานเร่งด่วน</h4>
                <p>ไม่มีงานที่เลยกำหนดหรือใกล้ถึงกำหนดในอีก 7 วัน</p>
              </div>
            ) : (
              upcomingTasks.slice(0, 5).map((task) => {
                const urgency = getUrgency(task.dueDate);
                return (
                  <div key={task.id} className="upcoming-row">
                    <span
                      className="upcoming-color"
                      style={{ backgroundColor: task.color || DEFAULT_TASK_COLOR }}
                    />
                    <div
                      className="upcoming-info"
                      role="button"
                      tabIndex={0}
                      onClick={() => handleOpenEditModal(task)}
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); handleOpenEditModal(task); } }}
                      title="คลิกเพื่อแก้ไขงาน"
                    >
                      <span className="upcoming-title">{task.title}</span>
                      <span className="upcoming-date">
                        {formatDateRange(task.startDate, task.dueDate)}
                      </span>
                    </div>
                    <span className={`urgency-chip ${urgency.cls}`}>{urgency.text}</span>
                    <button
                      type="button"
                      className={`task-quick-check-btn`}
                      onClick={() => handleToggleTaskStatus(task)}
                      title="ทำเครื่องหมายว่าเสร็จสิ้น"
                      aria-label="ทำเครื่องหมายว่าเสร็จสิ้น"
                    />
                  </div>
                );
              })
            )}
            {upcomingTasks.length > 5 && (
              <Link to="/tasks?view=list" className="upcoming-more">
                และอีก {upcomingTasks.length - 5} งาน →
              </Link>
            )}
          </div>
        </div>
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
                  <option value="Not Started">Not Started (รอดำเนินการ)</option>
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
                      onClick={() => setFormData({ ...formData, color: c.value })}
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
                <button type="submit" className="btn-submit" disabled={isSubmitting}>
                  {isSubmitting ? "กำลังบันทึก..." : (editingTask ? "บันทึกการแก้ไข" : "สร้างงานใหม่")}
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

export default Dashboard;
