import { useState } from "react";
import { Link } from "react-router-dom";
import "./Login.css";

import InputField from "../components/InputField";
import Button from "../components/Button";
import { supabase } from "../lib/supabase";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [sentTo, setSentTo] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage("");

    const trimmedEmail = email.trim();
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setErrorMessage("รูปแบบอีเมลไม่ถูกต้อง");
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(trimmedEmail, {
        redirectTo: `${window.location.origin}/reset-password`,
      });

      if (error) {
        if (error.status === 429 || /rate limit|security purposes/i.test(error.message)) {
          setErrorMessage("ส่งคำขอบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่อีกครั้ง");
        } else {
          setErrorMessage(error.message || "ไม่สามารถส่งลิงก์รีเซ็ตรหัสผ่านได้");
        }
        return;
      }

      // แสดงข้อความเดียวกันเสมอ เพื่อไม่เปิดเผยว่าอีเมลนี้มีบัญชีอยู่หรือไม่
      setSentTo(trimmedEmail);
    } catch {
      setErrorMessage("เกิดข้อผิดพลาดในการเชื่อมต่อ กรุณาลองใหม่อีกครั้ง");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-container">
      <div className="login-box">
        <h1>ลืมรหัสผ่าน</h1>

        {sentTo ? (
          <>
            <div className="login-success-message">
              หากมีบัญชีที่ใช้อีเมล <strong>{sentTo}</strong> ระบบได้ส่งลิงก์สำหรับตั้งรหัสผ่านใหม่ไปแล้ว
              กรุณาตรวจสอบกล่องจดหมาย (รวมถึงโฟลเดอร์สแปม)
            </div>
            <Button
              type="submit"
              onClick={() => setSentTo("")}
            >
              ส่งอีกครั้ง / ใช้อีเมลอื่น
            </Button>
          </>
        ) : (
          <>
            <p className="auth-subtitle">
              กรอกอีเมลที่ใช้สมัครสมาชิก แล้วเราจะส่งลิงก์สำหรับตั้งรหัสผ่านใหม่ให้คุณ
            </p>

            {errorMessage && (
              <div className="login-error-message">{errorMessage}</div>
            )}

            <form onSubmit={handleSubmit}>
              <InputField
                label="Email"
                type="email"
                placeholder="Enter your email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoFocus
                disabled={loading}
              />

              <Button type="submit" disabled={loading}>
                {loading ? "กำลังส่งลิงก์..." : "ส่งลิงก์รีเซ็ตรหัสผ่าน"}
              </Button>
            </form>
          </>
        )}

        <div className="auth-switch-link">
          <span>จำรหัสผ่านได้แล้ว? </span>
          <Link to="/login">กลับไปหน้า Login</Link>
        </div>
      </div>
    </div>
  );
}

export default ForgotPassword;
