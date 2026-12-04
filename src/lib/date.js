import { useEffect, useState } from "react";

const getDateFormat = () => {
  try {
    return JSON.parse(localStorage.getItem("focusflow_settings") || "{}").dateFormat || "th";
  } catch {
    return "th";
  }
};

// Return the current calendar date in the user's local time zone.
export const getLocalDateString = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export const formatDisplayDate = (dateString, { compact = false } = {}) => {
  if (!dateString) return "";
  const date = new Date(`${dateString}T00:00:00`);
  if (Number.isNaN(date.getTime())) return dateString;

  const format = getDateFormat();
  if (format === "dmy" || format === "mdy") {
    const day = String(date.getDate()).padStart(2, "0");
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const year = date.getFullYear();
    if (format === "mdy") return compact ? `${month}/${day}` : `${month}/${day}/${year}`;
    return compact ? `${day}/${month}` : `${day}/${month}/${year}`;
  }

  return date.toLocaleDateString("th-TH", {
    day: "numeric",
    month: "short",
    ...(compact ? {} : { year: "numeric" }),
  });
};

// Keep date based views current when they remain open across local midnight.
export const useLocalDateString = () => {
  const [dateString, setDateString] = useState(() => getLocalDateString());

  useEffect(() => {
    const now = new Date();
    const nextMidnight = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + 1,
    );
    const timer = setTimeout(
      () => setDateString(getLocalDateString()),
      nextMidnight.getTime() - now.getTime() + 50,
    );

    return () => clearTimeout(timer);
  }, [dateString]);

  return dateString;
};
