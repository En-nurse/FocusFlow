import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

function TaskComments({ taskId, members = [], isEnglish = false }) {
  const [open, setOpen] = useState(false);
  const [comments, setComments] = useState([]);
  const [body, setBody] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const loadComments = useCallback(async () => {
    setLoading(true);
    setError("");
    const { data, error: queryError } = await supabase
      .from("task_comments")
      .select("id, task_id, author_id, body, created_at")
      .eq("task_id", taskId)
      .order("created_at", { ascending: true });
    if (queryError) setError(queryError.message || (isEnglish ? "Could not load comments" : "โหลดความคิดเห็นไม่สำเร็จ"));
    else setComments(data || []);
    setLoading(false);
  }, [taskId, isEnglish]);

  useEffect(() => {
    if (open) loadComments();
  }, [open, loadComments]);

  const addComment = async (event) => {
    event.preventDefault();
    const text = body.trim();
    if (!text || sending) return;
    setSending(true);
    setError("");
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) throw new Error(isEnglish ? "Please sign in again" : "กรุณาเข้าสู่ระบบใหม่");
      const { data, error: insertError } = await supabase
        .from("task_comments")
        .insert({ task_id: String(taskId), author_id: authData.user.id, body: text })
        .select("id, task_id, author_id, body, created_at")
        .single();
      if (insertError) throw insertError;
      setComments((current) => [...current, data]);
      setBody("");
    } catch (submitError) {
      setError(submitError.message || (isEnglish ? "Could not add comment" : "ส่งความคิดเห็นไม่สำเร็จ"));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="task-comments">
      <button type="button" className="task-comments-toggle" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        {isEnglish ? "Comments" : "ความคิดเห็น"} <span>{open ? "−" : "+"}</span>
      </button>
      {open && <div className="task-comments-body">
        {loading ? <p className="task-comments-empty">{isEnglish ? "Loading comments..." : "กำลังโหลดความคิดเห็น..."}</p> : comments.length ? <div className="task-comment-list">
          {comments.map((comment) => {
            const member = members.find((item) => item.user_id === comment.author_id);
            const author = member?.display_name || (isEnglish ? "Workspace member" : "สมาชิก Workspace");
            return <article className="task-comment" key={comment.id}>
              <div className="task-comment-meta"><strong>{author}</strong><time dateTime={comment.created_at}>{new Intl.DateTimeFormat(isEnglish ? "en" : "th", { dateStyle: "medium", timeStyle: "short" }).format(new Date(comment.created_at))}</time></div>
              <p>{comment.body}</p>
            </article>;
          })}
        </div> : !error && <p className="task-comments-empty">{isEnglish ? "No comments yet." : "ยังไม่มีความคิดเห็น"}</p>}
        {error && <p className="task-comments-error" role="alert">{error}</p>}
        <form className="task-comment-form" onSubmit={addComment}>
          <textarea value={body} maxLength={4000} rows={2} required placeholder={isEnglish ? "Write a comment..." : "เขียนความคิดเห็น..."} onChange={(event) => setBody(event.target.value)} />
          <button type="submit" disabled={sending || !body.trim()}>{sending ? (isEnglish ? "Sending..." : "กำลังส่ง...") : (isEnglish ? "Comment" : "ส่งความคิดเห็น")}</button>
        </form>
      </div>}
    </div>
  );
}

export default TaskComments;
