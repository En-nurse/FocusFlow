import TaskImage from "./TaskImage";
import "./UserAvatar.css";

function getInitial(name, email) {
  const source = (name || "").trim() || (email || "").split("@")[0].trim();
  return Array.from(source)[0]?.toLocaleUpperCase() || "?";
}

export default function UserAvatar({ src, name, email, alt = "", className = "" }) {
  const initial = getInitial(name, email);
  const fallback = (
    <span className={`${className} user-avatar-initial`} aria-label={alt || name || email || initial}>
      {initial}
    </span>
  );

  return src ? <TaskImage src={src} alt={alt} className={className} fallback={fallback} /> : fallback;
}
