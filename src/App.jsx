import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import "./App.css";

import { TaskProvider } from "./context/TaskContext";
import { SettingsProvider } from "./context/SettingsContext";
import { ToastProvider } from "./context/ToastContext";
import Layout from "./components/Layout";
import ProtectedRoute from "./components/ProtectedRoute";
import PublicRoute from "./components/PublicRoute";
import LoginForm from "./pages/Login";
import Register from "./pages/Register";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import Dashboard from "./pages/Dashboard";
import Tasks from "./pages/Tasks";
import Calendar from "./pages/Calendar";
import Settings from "./pages/Settings";
import Workspace from "./pages/Workspace";
import AcceptWorkspaceInvite from "./pages/AcceptWorkspaceInvite";

function App() {
  return (
    <SettingsProvider>
      <ToastProvider>
        <TaskProvider>
          <BrowserRouter>
            <Routes>
            {/* Public Routes (สิทธิ์ผู้ใช้ทั่วไป: หากล็อกอินแล้วจะ Redirect ไปยัง /dashboard) */}
            <Route element={<PublicRoute />}>
              <Route path="/" element={<LoginForm />} />
              <Route path="/login" element={<LoginForm />} />
              <Route path="/register" element={<Register />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
            </Route>

            {/* หน้าตั้งรหัสผ่านใหม่: ไม่อยู่ใต้ PublicRoute เพราะลิงก์จากอีเมลจะสร้าง session ชั่วคราว */}
            <Route path="/reset-password" element={<ResetPassword />} />

            {/* Protected Routes (ต้องล็อกอินก่อนเข้าถึง: หากยังไม่ล็อกอินจะ Redirect ไปยัง /login) */}
            <Route element={<ProtectedRoute />}>
              <Route path="/invite/:token" element={<AcceptWorkspaceInvite />} />
              <Route element={<Layout />}>
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/tasks" element={<Tasks />} />
                <Route path="/kanban" element={<Navigate to="/tasks?view=board" replace />} />
                <Route path="/calendar" element={<Calendar />} />
                <Route path="/profile" element={<Navigate to="/settings?section=profile" replace />} />
                <Route path="/settings" element={<Settings />} />
                <Route path="/workspace" element={<Workspace />} />
              </Route>
            </Route>

            {/* Catch-all redirect to Dashboard */}
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </BrowserRouter>
        </TaskProvider>
      </ToastProvider>
    </SettingsProvider>
  );
}

export default App;
