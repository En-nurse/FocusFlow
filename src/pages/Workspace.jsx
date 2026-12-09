import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";
import { useSettings } from "../context/useSettings";
import { useToast } from "../context/useToast";
import { useTasks } from "../context/useTasks";
import TaskComments from "../components/TaskComments";
import TaskDetailsModal from "../components/TaskDetailsModal";
import UserAvatar from "../components/UserAvatar";
import TaskModal from "../components/TaskModal";
import { DEFAULT_TASK_COLOR } from "../constants/taskColors";
import { formatDisplayDate, useLocalDateString } from "../lib/date";
import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_SIZE } from "../lib/taskStorage";
import "./Workspace.css";

function Workspace() {
  const { settings } = useSettings();
  const { showToast, showConfirm } = useToast();
  const { tasks, loadingTasks, addTask, updateTask, updateTaskStatus, fetchTasks } = useTasks();
  const todayStr = useLocalDateString();
  const isEnglish = settings.language === "en";
  const t = (thai, english) => isEnglish ? english : thai;
  const [workspaces, setWorkspaces] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [members, setMembers] = useState([]);
  const [workspaceName, setWorkspaceName] = useState("");
  const [createWorkspaceOpen, setCreateWorkspaceOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteUrl, setInviteUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingWorkspace, setSavingWorkspace] = useState(false);
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [addingMember, setAddingMember] = useState(false);
  const [creatingTask, setCreatingTask] = useState(false);
  const [savingTaskEdit, setSavingTaskEdit] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [viewingTask, setViewingTask] = useState(null);
  const [editImageFile, setEditImageFile] = useState(null);
  const [editFormData, setEditFormData] = useState({
    title: "",
    description: "",
    startDate: "",
    dueDate: "",
    status: "Not Started",
    color: DEFAULT_TASK_COLOR,
    imageUrl: "",
  });
  const [sharedTaskTitle, setSharedTaskTitle] = useState("");
  const [sharedTaskDescription, setSharedTaskDescription] = useState("");
  const [sharedTaskStartDate, setSharedTaskStartDate] = useState(todayStr);
  const [sharedTaskAssignee, setSharedTaskAssignee] = useState("");
  const [sharedTaskDueDate, setSharedTaskDueDate] = useState(todayStr);
  const [loadError, setLoadError] = useState("");

  const selectedWorkspace = useMemo(
    () => workspaces.find((workspace) => workspace.id === selectedId) || null,
    [workspaces, selectedId],
  );
  const canManageSharedTasks = ["owner", "admin"].includes(selectedWorkspace?.role);
  const sharedTasks = useMemo(
    () => tasks.filter((task) => task.workspaceId === selectedId),
    [tasks, selectedId],
  );

  const loadWorkspaces = useCallback(async (preferredId = "") => {
    setLoading(true);
    setLoadError("");
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) throw new Error(t("กรุณาเข้าสู่ระบบใหม่", "Please sign in again"));

      const { data: memberships, error: membershipError } = await supabase
        .from("workspace_members")
        .select("workspace_id, role")
        .eq("user_id", authData.user.id);
      if (membershipError) throw membershipError;

      const ids = (memberships || []).map((membership) => membership.workspace_id);
      if (!ids.length) {
        setWorkspaces([]);
        setSelectedId("");
        setMembers([]);
        setCreateWorkspaceOpen(true);
        return;
      }

      const { data, error } = await supabase
        .from("workspaces")
        .select("id, name, owner_id, created_at")
        .in("id", ids)
        .order("created_at", { ascending: true });
      if (error) throw error;
      const items = (data || []).map((workspace) => ({
        ...workspace,
        role: memberships.find((membership) => membership.workspace_id === workspace.id)?.role || "member",
      }));
      setWorkspaces(items);
      setCreateWorkspaceOpen(false);
      setSelectedId((current) => {
        const targetId = preferredId || current;
        return items.some((workspace) => workspace.id === targetId) ? targetId : items[0]?.id || "";
      });
    } catch (error) {
      setLoadError(error.message || t("โหลด พื้นที่ทำงาน ไม่สำเร็จ", "Could not load workspaces"));
    } finally {
      setLoading(false);
    }
  }, [isEnglish]);

  useEffect(() => { loadWorkspaces(); }, [loadWorkspaces]);

  useEffect(() => {
    let active = true;
    const loadMembers = async () => {
      if (!selectedId) { setMembers([]); return; }
      const { data, error } = await supabase.rpc("list_workspace_members", { p_workspace_id: selectedId });
      if (!active) return;
      if (error) {
        setMembers([]);
        setLoadError(error.message || t("โหลดสมาชิกไม่สำเร็จ", "Could not load workspace members"));
      } else {
        setMembers(data || []);
        setLoadError("");
      }
    };
    loadMembers();
    return () => { active = false; };
  }, [selectedId, isEnglish]);

  const handleCreateWorkspace = async (event) => {
    event.preventDefault();
    if (savingWorkspace) return;
    setSavingWorkspace(true);
    try {
      const { data, error } = await supabase.rpc("create_workspace", { p_name: workspaceName.trim() });
      if (error) throw error;
      setWorkspaceName("");
      await loadWorkspaces(data);
      await fetchTasks();
      showToast(t("สร้าง พื้นที่ทำงาน แล้ว", "Workspace created"), "success");
    } catch (error) {
      showToast(error.message || t("สร้าง พื้นที่ทำงาน ไม่สำเร็จ", "Could not create workspace"), "error");
    } finally {
      setSavingWorkspace(false);
    }
  };

  const handleCreateSharedTask = async (event) => {
    event.preventDefault();
    if (!selectedId || !canManageSharedTasks || creatingTask) return;
    if (sharedTaskStartDate > sharedTaskDueDate) {
      showToast(t("วันเริ่มงานต้องไม่อยู่หลังวันครบกำหนด", "Start date must be on or before the due date"), "error");
      return;
    }
    setCreatingTask(true);
    try {
      await addTask({
        title: sharedTaskTitle.trim(),
        description: sharedTaskDescription.trim(),
        startDate: sharedTaskStartDate,
        dueDate: sharedTaskDueDate,
        workspaceId: selectedId,
        assignedTo: sharedTaskAssignee || null,
      });
      setSharedTaskTitle("");
      setSharedTaskDescription("");
      setSharedTaskStartDate(todayStr);
      setSharedTaskDueDate(todayStr);
      setSharedTaskAssignee("");
      showToast(t("สร้างงานใน พื้นที่ทำงาน แล้ว", "Workspace task created"), "success");
    } catch (error) {
      showToast(error.message || t("สร้างงานไม่สำเร็จ", "Could not create task"), "error");
    } finally {
      setCreatingTask(false);
    }
  };

  const changeAssignee = async (task, assignedTo) => {
    try {
      await updateTask(task.id, { assignedTo: assignedTo || null });
      showToast(t("อัปเดตผู้รับผิดชอบแล้ว", "Assignee updated"), "success");
    } catch (error) {
      showToast(error.message || t("เปลี่ยนผู้รับผิดชอบไม่สำเร็จ", "Could not update assignee"), "error");
    }
  };

  const toggleTaskStatus = async (task) => {
    try {
      await updateTaskStatus(task.id, task.status === "Completed" ? "Not Started" : "Completed");
    } catch (error) {
      showToast(error.message || t("เปลี่ยนสถานะงานไม่สำเร็จ", "Could not update task status"), "error");
    }
  };

  const openTaskEditor = (task) => {
    if (!canManageSharedTasks) return;
    setEditImageFile(null);
    setEditingTask(task);
    setEditFormData({
      title: task.title || "",
      description: task.description || "",
      startDate: task.startDate || "",
      dueDate: task.dueDate || "",
      status: task.status || "Not Started",
      color: task.color || DEFAULT_TASK_COLOR,
      imageUrl: task.imageUrl || "",
    });
  };

  const closeTaskEditor = () => {
    if (editFormData.imageUrl?.startsWith("blob:")) URL.revokeObjectURL(editFormData.imageUrl);
    setEditImageFile(null);
    setEditingTask(null);
  };

  const handleEditImageChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      showToast(t("รองรับเฉพาะไฟล์ JPG, PNG และ WebP", "Only JPG, PNG, and WebP images are supported"), "error");
      return;
    }
    if (file.size > MAX_IMAGE_SIZE) {
      showToast(t("รูปภาพต้องมีขนาดไม่เกิน 2MB", "Image must be 2 MB or smaller"), "error");
      return;
    }
    if (editFormData.imageUrl?.startsWith("blob:")) URL.revokeObjectURL(editFormData.imageUrl);
    setEditImageFile(file);
    setEditFormData((previous) => ({ ...previous, imageUrl: URL.createObjectURL(file) }));
  };

  const handleRemoveEditImage = () => {
    if (editFormData.imageUrl?.startsWith("blob:")) URL.revokeObjectURL(editFormData.imageUrl);
    setEditImageFile(null);
    setEditFormData((previous) => ({ ...previous, imageUrl: "" }));
  };

  const saveTaskEdit = async (event) => {
    event.preventDefault();
    if (!canManageSharedTasks || !editingTask || !editFormData.title.trim() || savingTaskEdit) return;
    if (editFormData.startDate && editFormData.dueDate && editFormData.startDate > editFormData.dueDate) {
      showToast(t("วันเริ่มต้องไม่อยู่หลังวันครบกำหนด", "Start date must be on or before the due date"), "error");
      return;
    }
    setSavingTaskEdit(true);
    try {
      const payload = { ...editFormData, imageFile: editImageFile };
      if (payload.imageUrl?.startsWith("blob:")) delete payload.imageUrl;
      await updateTask(editingTask.id, payload);
      showToast(t("บันทึกการแก้ไขงานแล้ว", "Task changes saved"), "success");
      closeTaskEditor();
    } catch (error) {
      showToast(error.message || t("แก้ไขงานไม่สำเร็จ", "Could not update task"), "error");
    } finally {
      setSavingTaskEdit(false);
    }
  };

  const handleCreateInvite = async () => {
    if (!selectedWorkspace || creatingInvite) return;
    setCreatingInvite(true);
    setInviteUrl("");
    try {
      const { data: token, error } = await supabase.rpc("create_workspace_invite", {
        p_workspace_id: selectedWorkspace.id,
      });
      if (error) throw error;
      setInviteUrl(`${window.location.origin}/invite/${token}`);
      showToast(t("สร้างลิงก์เชิญแล้ว", "Invitation link created"), "success");
    } catch (error) {
      showToast(error.message || t("สร้างคำเชิญไม่สำเร็จ", "Could not create invitation"), "error");
    } finally {
      setCreatingInvite(false);
    }
  };

  const handleAddMember = (event) => {
    event.preventDefault();
    if (!selectedWorkspace || addingMember) return;
    const email = inviteEmail.trim();
    showConfirm({
      title: t("เพิ่มสมาชิกในทีม", "Add team member"),
      message: t(`เพิ่มบัญชี ${email} เข้า Workspace ${selectedWorkspace.name} โดยตรงหรือไม่?`, `Add ${email} directly to ${selectedWorkspace.name}?`),
      confirmText: t("เพิ่มสมาชิก", "Add member"),
      cancelText: t("ยกเลิก", "Cancel"),
      type: "info",
      onConfirm: async () => {
        setAddingMember(true);
        try {
          const { error } = await supabase.rpc("add_workspace_member_by_email", {
            p_workspace_id: selectedWorkspace.id,
            p_email: email,
          });
          if (error) throw error;
          setInviteEmail("");
          const { data, error: membersError } = await supabase.rpc("list_workspace_members", { p_workspace_id: selectedWorkspace.id });
          if (membersError) throw membersError;
          setMembers(data || []);
          await fetchTasks().catch(() => {});
          showToast(t("เพิ่มสมาชิกเข้าทีมแล้ว", "Member added to the workspace"), "success");
        } catch (error) {
          showToast(error.message || t("เพิ่มสมาชิกไม่สำเร็จ", "Could not add member"), "error");
        } finally {
          setAddingMember(false);
        }
      },
    });
  };

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      showToast(t("คัดลอกลิงก์แล้ว", "Invite link copied"), "success");
    } catch {
      showToast(t("คัดลอกไม่ได้ กรุณาเลือกและคัดลอกลิงก์เอง", "Could not copy. Select and copy the link manually."), "error");
    }
  };

  return (
    <main className="workspace-page">
      <header className="workspace-header">
        <div className="workspace-header-row">
          <div><h1>{t("ทีมและ พื้นที่ทำงาน", "Teams & Workspaces")}</h1><p>{t("จัดการสมาชิก เชิญทีม และทำงานร่วมกันในพื้นที่เดียว", "Manage members, invite teammates, and work together in one shared space")}</p></div>
          {!loading && workspaces.length > 0 && <button type="button" className="workspace-secondary-button" onClick={() => setCreateWorkspaceOpen((open) => !open)}>{createWorkspaceOpen ? t("ปิด", "Close") : t("＋ พื้นที่ทำงาน ใหม่", "＋ New workspace")}</button>}
        </div>
      </header>

      {loadError && <div className="workspace-error" role="alert">{loadError}</div>}
      {loading ? <div className="workspace-loading" role="status">{t("กำลังโหลด พื้นที่ทำงาน...", "Loading workspaces...")}</div> : (
        <div className={`workspace-grid ${workspaces.length > 0 && !createWorkspaceOpen ? "has-workspaces" : ""}`}>
          {(!workspaces.length || createWorkspaceOpen) && <section className="workspace-card workspace-create-card">
            <div className="workspace-card-icon" aria-hidden="true">＋</div>
            <div>
              <h2>{t("สร้าง พื้นที่ทำงาน", "Create a workspace")}</h2>
              <p>{t("เริ่มพื้นที่ทำงานร่วมกันใหม่ คุณจะเป็นเจ้าของ พื้นที่ทำงาน นี้", "Start a shared space. You will be its owner.")}</p>
            </div>
            <form className="workspace-create-form" onSubmit={handleCreateWorkspace}>
              <label htmlFor="workspace-name">{t("ชื่อ พื้นที่ทำงาน", "Workspace name")}</label>
              <input id="workspace-name" value={workspaceName} maxLength={80} minLength={2} required onChange={(event) => setWorkspaceName(event.target.value)} placeholder={t("เช่น ทีมออกแบบ", "e.g. Design team")} />
              <button className="workspace-primary-button" type="submit" disabled={savingWorkspace}>{savingWorkspace ? t("กำลังสร้าง...", "Creating...") : t("สร้าง พื้นที่ทำงาน", "Create workspace")}</button>
            </form>
          </section>}

          <section className="workspace-card workspace-members-card">
            <div className="workspace-section-head">
              <div className="workspace-team-title"><h2>{t("สมาชิกในทีม", "Team members")} <span>{members.length}</span></h2><p>{t("เลือก พื้นที่ทำงาน เพื่อดูสมาชิกและจัดการคำเชิญ", "Select a workspace to view members and manage invitations")}</p></div>
              {workspaces.length > 0 && <select value={selectedId} onChange={(event) => { setSelectedId(event.target.value); setInviteUrl(""); }} aria-label={t("เลือก พื้นที่ทำงาน", "Select workspace")}>{workspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}</select>}
            </div>

            {!workspaces.length ? <div className="workspace-empty-state">{t("ยังไม่มี พื้นที่ทำงาน สร้าง พื้นที่ทำงาน แรกของคุณเพื่อเริ่มเชิญสมาชิก", "No workspaces yet. Create your first workspace to start inviting people.")}</div> : (
              <>
                <div className="workspace-member-list">
                  {members.map((member) => <div className="workspace-member" key={member.user_id}>
                    <UserAvatar
                      src={member.avatar_path}
                      name={member.display_name}
                      email={member.email}
                      className="workspace-member-avatar"
                      alt={member.display_name || member.email || ""}
                    />
                    <div className="workspace-member-copy"><strong>{member.display_name}</strong><span>{member.email}</span></div>
                    <span className={`workspace-role ${member.role === "owner" ? "is-owner" : ""}`}>{member.role === "owner" ? t("เจ้าของ", "Owner") : member.role === "admin" ? t("ผู้ดูแล", "Admin") : t("สมาชิก", "Member")}</span>
                  </div>)}
                  {!members.length && <div className="workspace-empty-state">{t("ยังไม่มีสมาชิกที่แสดงได้", "No members to display")}</div>}
                </div>

                {selectedWorkspace?.role === "owner" || selectedWorkspace?.role === "admin" ? <>
                  <div className="workspace-divider" />
                  <div className="workspace-invite-form">
                    <label>{t("ลิงก์เชิญทีม", "Team invite link")}</label>
                    <p>{t("สร้างลิงก์ที่ไม่ผูกกับอีเมล ใช้เชิญสมาชิกได้หลายคนภายใน 7 วัน", "Create an email-free link that multiple people can use for 7 days")}</p>
                    <button className="workspace-primary-button" type="button" onClick={handleCreateInvite} disabled={creatingInvite}>{creatingInvite ? t("กำลังสร้าง...", "Creating...") : t("สร้างลิงก์เชิญ", "Create invite link")}</button>
                  </div>
                  {inviteUrl && <div className="workspace-invite-result"><input readOnly value={inviteUrl} aria-label={t("ลิงก์เชิญ", "Invitation link")} /><button type="button" className="workspace-secondary-button" onClick={copyInvite}>{t("คัดลอก", "Copy")}</button><small>{t("ทุกคนที่มีลิงก์และเข้าสู่ระบบสามารถเข้าร่วมได้ ลิงก์นี้หมดอายุใน 7 วัน", "Anyone with this link can join while signed in. It expires in 7 days.")}</small></div>}
                  <div className="workspace-divider" />
                  <form className="workspace-invite-form" onSubmit={handleAddMember}>
                    <label htmlFor="workspace-invite-email">{t("เพิ่มสมาชิกด้วยอีเมล", "Add an existing member by email")}</label>
                    <p>{t("หัวหน้าสามารถเพิ่มบัญชีที่มีอยู่แล้วได้โดยตรง", "Workspace owners can add an existing account directly")}</p>
                    <div className="workspace-invite-input-row">
                      <input id="workspace-invite-email" type="email" value={inviteEmail} required onChange={(event) => setInviteEmail(event.target.value)} placeholder="name@example.com" />
                      <button className="workspace-secondary-button" type="submit" disabled={addingMember}>{addingMember ? t("กำลังเพิ่ม...", "Adding...") : t("เพิ่มสมาชิก", "Add member")}</button>
                    </div>
                  </form>
                </> : <p className="workspace-member-note">{t("เฉพาะเจ้าของ พื้นที่ทำงาน เท่านั้นที่สร้างลิงก์เชิญได้ในเวอร์ชันนี้", "Only workspace owners can create invite links in this version")}</p>}
              </>
            )}
          </section>
        </div>
      )}

      {!loading && selectedWorkspace && <section className="workspace-card workspace-tasks-card">
        <div className="workspace-section-head">
          <div><h2>{t("งานของ พื้นที่ทำงาน", "Workspace tasks")}</h2></div>
          <span className="workspace-task-count">{sharedTasks.length}</span>
        </div>
        {canManageSharedTasks && <form className="workspace-task-form" onSubmit={handleCreateSharedTask}>
          <label htmlFor="shared-task-title">{t("ชื่องาน", "Task title")}</label>
          <input id="shared-task-title" value={sharedTaskTitle} maxLength={160} required onChange={(event) => setSharedTaskTitle(event.target.value)} placeholder={t("ชื่องานที่ต้องทำร่วมกัน", "A task for your team")} />
          <textarea value={sharedTaskDescription} maxLength={4000} rows={2} onChange={(event) => setSharedTaskDescription(event.target.value)} placeholder={t("รายละเอียดเพิ่มเติม (ไม่บังคับ)", "Additional details (optional)")} />
          <div className="workspace-task-form-actions">
            <label className="workspace-task-date-field" htmlFor="shared-task-start-date">
              <span>{t("วันเริ่มงาน", "Start date")}</span>
              <input id="shared-task-start-date" type="date" value={sharedTaskStartDate} max={sharedTaskDueDate || undefined} required onChange={(event) => setSharedTaskStartDate(event.target.value)} />
            </label>
            <label className="workspace-task-date-field" htmlFor="shared-task-due-date">
              <span>{t("วันที่ครบกำหนด", "Due date")}</span>
              <input id="shared-task-due-date" type="date" value={sharedTaskDueDate} min={sharedTaskStartDate || undefined} required onChange={(event) => setSharedTaskDueDate(event.target.value)} />
            </label>
            <label className="workspace-task-assignee-field">
              <span>{t("ผู้รับผิดชอบ", "Assignee")}</span>
              <select value={sharedTaskAssignee} onChange={(event) => setSharedTaskAssignee(event.target.value)}>
                <option value="">{t("ยังไม่มอบหมาย", "Unassigned")}</option>
                {members.map((member) => <option key={member.user_id} value={member.user_id}>{member.display_name}</option>)}
              </select>
            </label>
            <button className="workspace-primary-button" type="submit" disabled={creatingTask}>{creatingTask ? t("กำลังสร้าง...", "Creating...") : t("เพิ่มงาน", "Add task")}</button>
          </div>
        </form>}
        <div className="workspace-task-list">
          {loadingTasks && <p className="workspace-task-empty">{t("กำลังโหลดงาน...", "Loading tasks...")}</p>}
          {!loadingTasks && !sharedTasks.length && <p className="workspace-task-empty">{t("ยังไม่มีงานใน พื้นที่ทำงาน นี้", "No tasks in this workspace yet")}</p>}
          {sharedTasks.map((task) => {
            const assignee = members.find((member) => member.user_id === task.assignedTo);
            return <article className="workspace-task" key={task.id}>
              <div className="workspace-task-topline">
                <button type="button" className={`workspace-task-check ${task.status === "Completed" ? "is-complete" : ""}`} aria-label={task.status === "Completed" ? t("ทำเครื่องหมายว่ายังไม่เสร็จ", "Mark as incomplete") : t("ทำเครื่องหมายว่าเสร็จ", "Mark as completed")} onClick={() => toggleTaskStatus(task)}>
                  {task.status === "Completed" && (
                    <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  )}
                </button>
                <div className="workspace-task-copy"><h3 className={task.status === "Completed" ? "is-complete" : ""}>{task.title}</h3>{task.description && <p>{task.description}</p>}</div>
                <div className="workspace-task-controls">
                  <select value={task.assignedTo || ""} disabled={!canManageSharedTasks} onChange={(event) => changeAssignee(task, event.target.value)} aria-label={t(`ผู้รับผิดชอบของ ${task.title}`, `Assignee for ${task.title}`)}>
                    <option value="">{t("ยังไม่มอบหมาย", "Unassigned")}</option>
                    {members.map((member) => <option key={member.user_id} value={member.user_id}>{member.display_name}</option>)}
                  </select>
                  <button type="button" className="workspace-view-task" onClick={() => setViewingTask(task)}>{t("ดูรายละเอียด", "Details")}</button>
                  {canManageSharedTasks && <button type="button" className="workspace-edit-task" onClick={() => openTaskEditor(task)}>{t("แก้ไข", "Edit")}</button>}
                </div>
              </div>
              <div className="workspace-task-meta"><span>{task.status === "Completed" ? t("เสร็จแล้ว", "Completed") : t("กำลังดำเนินการ", "Open")}</span><span>{t("ช่วงวันที่", "Dates")}: {formatDisplayDate(task.startDate) || t("ไม่ระบุ", "Not set")} – {formatDisplayDate(task.dueDate) || t("ไม่ระบุ", "Not set")}</span><span>{t("ผู้รับผิดชอบ", "Assigned to")}: {assignee?.display_name || t("ไม่มี", "Nobody")}</span></div>
              <TaskComments taskId={task.id} members={members} isEnglish={isEnglish} />
            </article>;
          })}
        </div>
      </section>}
      <TaskModal
        open={Boolean(editingTask)}
        mode="edit"
        values={editFormData}
        onChange={(field, value) => setEditFormData((previous) => ({ ...previous, [field]: value }))}
        onSubmit={saveTaskEdit}
        onClose={closeTaskEditor}
        onImageChange={handleEditImageChange}
        onRemoveImage={handleRemoveEditImage}
        isSubmitting={savingTaskEdit}
        tr={t}
      />
      <TaskDetailsModal
        task={viewingTask}
        assigneeName={members.find((member) => member.user_id === viewingTask?.assignedTo)?.display_name || ""}
        onClose={() => setViewingTask(null)}
        tr={t}
        formatDate={formatDisplayDate}
      />
    </main>
  );
}

export default Workspace;
