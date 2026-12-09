import "./TaskOrigin.css";

export function TaskOriginBadge({ task, isEnglish = false }) {
  const isTeamTask = Boolean(task?.workspaceId);
  if (!isTeamTask) return null;

  return (
    <span
      className="task-origin-symbol team"
      title={isEnglish ? "Team task" : "งานทีม"}
      aria-label={isEnglish ? "Team task" : "งานทีม"}
      role="img"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
        <circle cx="10" cy="7" r="4" />
        <path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    </span>
  );
}
