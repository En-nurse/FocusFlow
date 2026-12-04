import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { useSettings } from "../context/useSettings";
import { useTasks } from "../context/useTasks";
import "./Workspace.css";

function AcceptWorkspaceInvite() {
  const { token } = useParams();
  const navigate = useNavigate();
  const { settings } = useSettings();
  const { fetchTasks } = useTasks();
  const isEnglish = settings.language === "en";
  const [state, setState] = useState("accepting");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    const accept = async () => {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData.user) {
        if (active) {
          setState("error");
          setMessage(isEnglish ? "Sign in with the invited email address, then open this invite link again." : "กรุณาเข้าสู่ระบบด้วยอีเมลที่ได้รับคำเชิญ แล้วเปิดลิงก์นี้อีกครั้ง");
        }
        return;
      }
      const { error } = await supabase.rpc("accept_workspace_invite", { p_token: token });
      if (!active) return;
      if (error) {
        setState("error");
        setMessage(error.message || (isEnglish ? "This invitation could not be accepted." : "ไม่สามารถยอมรับคำเชิญนี้ได้"));
      } else {
        await fetchTasks().catch(() => {});
        setState("success");
        setMessage(isEnglish ? "You joined the workspace." : "เข้าร่วม Workspace แล้ว");
      }
    };
    accept();
    return () => { active = false; };
  }, [token, isEnglish]);

  useEffect(() => {
    if (state !== "success") return undefined;
    const timeout = window.setTimeout(() => navigate("/workspace", { replace: true }), 1400);
    return () => window.clearTimeout(timeout);
  }, [state, navigate]);

  return (
    <main className="workspace-page invite-accept-page">
      <section className="workspace-card invite-accept-card">
        <span className="workspace-eyebrow">{isEnglish ? "WORKSPACE INVITATION" : "คำเชิญเข้าร่วม WORKSPACE"}</span>
        <h1>{state === "success" ? (isEnglish ? "Welcome to the team" : "ยินดีต้อนรับสู่ทีม") : (isEnglish ? "Join a workspace" : "เข้าร่วม Workspace")}</h1>
        <p className={state === "error" ? "invite-error-text" : ""}>{state === "accepting" ? (isEnglish ? "Checking your invitation..." : "กำลังตรวจสอบคำเชิญ...") : message}</p>
        {state === "accepting" && <div className="workspace-loading" role="status">{isEnglish ? "Please wait" : "กรุณารอสักครู่"}</div>}
        {state === "error" && <div className="invite-actions"><Link to="/login" state={{ redirectTo: `/invite/${token}` }} className="workspace-primary-button">{isEnglish ? "Sign in" : "เข้าสู่ระบบ"}</Link><Link to="/register" state={{ redirectTo: `/invite/${token}` }} className="workspace-secondary-button">{isEnglish ? "Create account" : "สมัครบัญชี"}</Link></div>}
      </section>
    </main>
  );
}

export default AcceptWorkspaceInvite;
