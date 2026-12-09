/** Personal tasks belong to their signed-in user; shared task content is manager-only. */
export const canEditTaskDetails = (task) =>
  !task?.workspaceId || ["owner", "admin"].includes(task.workspaceRole);
