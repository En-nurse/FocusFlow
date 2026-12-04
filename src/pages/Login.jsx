import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import "./Login.css";

import InputField from "../components/InputField";
import Button from "../components/Button";
import { EyeIcon, EyeOffIcon } from "../components/EyeIcons";
import { supabase } from "../lib/supabase";
import { getDefaultLandingPreference } from "../lib/preferences";

function LoginForm() {
  const location = useLocation();
  const successMessage = location.state?.successMessage || "";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage("");
    setLoading(true);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        if (error.message.includes("Invalid login credentials")) {
          setErrorMessage("อีเมลหรือรหัสผ่านไม่ถูกต้อง");
        } else if (error.message.includes("Email not confirmed")) {
          setErrorMessage("กรุณายืนยันอีเมลก่อนเข้าสู่ระบบ");
        } else {
          setErrorMessage(error.message || "เกิดข้อผิดพลาดในการเข้าสู่ระบบ");
        }
        return;
      }

      if (data?.user) {
        const inviteRedirect = location.state?.redirectTo;
        if (typeof inviteRedirect === "string" && inviteRedirect.startsWith("/invite/")) {
          navigate(inviteRedirect, { replace: true });
          return;
        }
        const remoteLanding = data.user.user_metadata?.focusflow_settings?.defaultLanding;
        const landing = ["dashboard", "tasks", "calendar"].includes(remoteLanding)
          ? remoteLanding
          : getDefaultLandingPreference();
        navigate(`/${landing}`);
      }
    } catch {
      setErrorMessage("เกิดข้อผิดพลาดในการเชื่อมต่อ กรุณาลองใหม่อีกครั้ง");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-container">
      <div className="login-box">
        <h1>Login</h1>

        {successMessage && !errorMessage && (
          <div className="login-success-message">{successMessage}</div>
        )}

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
            disabled={loading}
          />

          <InputField
            label="Password"
            type={showPassword ? "text" : "password"}
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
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

          <div className="forgot-password-row">
            <Link to="/forgot-password">ลืมรหัสผ่าน?</Link>
          </div>

          <Button type="submit" disabled={loading}>
            {loading ? "กำลังเข้าสู่ระบบ..." : "Login"}
          </Button>
        </form>

        <div className="auth-switch-link">
          <span>Don't have an account? </span>
          <Link to="/register">Register</Link>
        </div>
      </div>
    </div>
  );
}

export default LoginForm;
