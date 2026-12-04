import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import "./Login.css";

import InputField from "../components/InputField";
import Button from "../components/Button";
import { EyeIcon, EyeOffIcon } from "../components/EyeIcons";
import { supabase } from "../lib/supabase";

// อ่านข้อผิดพลาดที่ Supabase แนบมากับลิงก์ (เช่น ลิงก์หมดอายุ)
const getUrlError = () => {
  const params = new URLSearchParams(
    window.location.hash.replace(/^#/, "") || window.location.search,
  );
  return params.get("error_description") || params.get("error") || "";
};

function ResetPassword() {
  const navigate = useNavigate();

  // checking | ready | invalid
  const [linkState, setLinkState] = useState(() => (getUrlError() ? "invalid" : "checking"));
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    if (linkState !== "checking") return;
    let isMounted = true;

    // Supabase จะสร้าง session ชั่วคราวจากลิงก์ในอีเมลให้อัตโนมัติ (event: PASSWORD_RECOVERY)
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!isMounted) return;
      if (session && (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN" || event === "INITIAL_SESSION")) {
        setLinkState("ready");
      }
    });

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (isMounted && session) setLinkState("ready");
    });

    // หากรอแล้วยังไม่มี session แสดงว่าลิงก์ไม่ถูกต้องหรือหมดอายุ
    const timeoutId = setTimeout(() => {
      if (isMounted) {
        setLinkState((prev) => (prev === "checking" ? "invalid" : prev));
      }
    }, 4000);

    return () => {
      isMounted = false;
      clearTimeout(timeoutId);
      subscription?.unsubscribe();
    };
  }, [linkState]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage("");

    if (password.length < 8) {
      setErrorMessage("รหัสผ่านต้องมีความยาวอย่างน้อย 8 ตัวอักษร");
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage("รหัสผ่านและยืนยันรหัสผ่านไม่ตรงกัน");
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });

      if (error) {
        if (/different from the old password/i.test(error.message)) {
          setErrorMessage("รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านเดิม");
        } else if (/session/i.test(error.message)) {
          setErrorMessage("ลิงก์หมดอายุแล้ว กรุณาขอลิงก์รีเซ็ตรหัสผ่านใหม่");
          setLinkState("invalid");
        } else {
          setErrorMessage(error.message || "ไม่สามารถเปลี่ยนรหัสผ่านได้");
        }
        return;
      }

      // ออกจากระบบ session ชั่วคราว แล้วให้ผู้ใช้เข้าสู่ระบบด้วยรหัสผ่านใหม่
      await supabase.auth.signOut();
      navigate("/login", {
        replace: true,
        state: { successMessage: "เปลี่ยนรหัสผ่านสำเร็จ! กรุณาเข้าสู่ระบบด้วยรหัสผ่านใหม่" },
      });
    } catch {
      setErrorMessage("เกิดข้อผิดพลาดในการเชื่อมต่อ กรุณาลองใหม่อีกครั้ง");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-container">
      <div className="login-box">
        <h1>ตั้งรหัสผ่านใหม่</h1>

        {linkState === "checking" && (
          <div className="auth-checking">
            <div className="auth-checking-spinner" />
            <span>กำลังตรวจสอบลิงก์...</span>
          </div>
        )}

        {linkState === "invalid" && (
          <>
            <div className="login-error-message">
              ลิงก์รีเซ็ตรหัสผ่านไม่ถูกต้องหรือหมดอายุแล้ว กรุณาขอลิงก์ใหม่อีกครั้ง
            </div>
            <Link to="/forgot-password" className="auth-primary-link">
              ขอลิงก์รีเซ็ตรหัสผ่านใหม่
            </Link>
          </>
        )}

        {linkState === "ready" && (
          <>
            <p className="auth-subtitle">กรอกรหัสผ่านใหม่ที่ต้องการใช้ (อย่างน้อย 8 ตัวอักษร)</p>

            {errorMessage && (
              <div className="login-error-message">{errorMessage}</div>
            )}

            <form onSubmit={handleSubmit}>
              <InputField
                label="New Password"
                type={showPassword ? "text" : "password"}
                placeholder="Create new password (min. 8 chars)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoFocus
                disabled={loading}
                rightElement={
                  <button
                    type="button"
                    className="password-toggle-btn"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    disabled={loading}
                  >
                    {showPassword ? <EyeIcon /> : <EyeOffIcon />}
                  </button>
                }
              />

              <InputField
                label="Confirm New Password"
                type={showConfirmPassword ? "text" : "password"}
                placeholder="Confirm your new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                disabled={loading}
                rightElement={
                  <button
                    type="button"
                    className="password-toggle-btn"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                    disabled={loading}
                  >
                    {showConfirmPassword ? <EyeIcon /> : <EyeOffIcon />}
                  </button>
                }
              />

              <Button type="submit" disabled={loading}>
                {loading ? "กำลังบันทึก..." : "บันทึกรหัสผ่านใหม่"}
              </Button>
            </form>
          </>
        )}

        <div className="auth-switch-link">
          <Link to="/login">กลับไปหน้า Login</Link>
        </div>
      </div>
    </div>
  );
}

export default ResetPassword;
