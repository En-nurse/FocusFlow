import { useState, useEffect } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { getDefaultLandingPreference } from "../lib/preferences";
import { useSettings } from "../context/useSettings";
import "./ProtectedRoute.css";

function PublicRoute({ children }) {
  const location = useLocation();
  const { settingsReady } = useSettings();
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    // ตรวจสอบ Session เริ่มต้น
    supabase.auth.getSession().then(({ data: { session: initialSession } }) => {
      if (isMounted) {
        setSession(initialSession);
        setLoading(false);
      }
    });

    // ติดตามการเปลี่ยนแปลงสถานะ Authentication
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, currentSession) => {
      if (isMounted) {
        setSession(currentSession);
        setLoading(false);
      }
    });

    return () => {
      isMounted = false;
      subscription?.unsubscribe();
    };
  }, []);

  if (loading) {
    return (
      <div className="auth-loading-screen">
        <div className="auth-loading-spinner" />
      </div>
    );
  }

  // หากผู้ใช้มี Session อยู่แล้ว ให้ Redirect ไปยัง Dashboard ทันที
  if (session) {
    const inviteRedirect = location.state?.redirectTo;
    if (typeof inviteRedirect === "string" && inviteRedirect.startsWith("/invite/")) {
      return <Navigate to={inviteRedirect} replace />;
    }
    if (!settingsReady) {
      return <div className="auth-loading-screen"><div className="auth-loading-spinner" /></div>;
    }
    const remoteLanding = session.user?.user_metadata?.focusflow_settings?.defaultLanding;
    const landing = ["dashboard", "tasks", "calendar"].includes(remoteLanding)
      ? remoteLanding
      : getDefaultLandingPreference();
    return <Navigate to={`/${landing}`} replace />;
  }

  return children ? children : <Outlet />;
}

export default PublicRoute;
