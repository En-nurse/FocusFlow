import { useState, useRef, useMemo, useEffect } from 'react';
import { useTasks } from '../context/useTasks';
import { useToast } from '../context/useToast';
import { supabase } from '../lib/supabase';
import './Profile.css';
import UserAvatar from '../components/UserAvatar';
import { uploadTaskImage, removeStorageFile, isUserStoragePath, validateImageFile } from '../lib/taskStorage';

const BIO_MAX_LENGTH = 160;
const AVATAR_MAX_SIZE = 2 * 1024 * 1024; // 2MB
const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

function Profile() {
  const { user, tasks, updateUser } = useTasks();
  const { showToast } = useToast();
  const fileInputRef = useRef(null);

  const [formData, setFormData] = useState({
    name: user.name || '',
    bio: user.bio || '',
  });
  const [avatar, setAvatar] = useState(user.avatarUrl || '');
  const [sendingReset, setSendingReset] = useState(false);
  const [savingAvatar, setSavingAvatar] = useState(false);

  useEffect(() => {
    setFormData({ name: user.name || '', bio: user.bio || '' });
  }, [user.email, user.name, user.bio]);

  useEffect(() => {
    setAvatar(user.avatarUrl || '');
  }, [user.avatarUrl]);

  const isDirty =
    formData.name.trim() !== (user.name || '') || formData.bio.trim() !== (user.bio || '');

  // สถิติงานของผู้ใช้
  const stats = useMemo(() => {
    const total = tasks.length;
    const completed = tasks.filter((t) => t.status === 'Completed').length;
    const inProgress = tasks.filter((t) => t.status === 'In Progress').length;
    const notStarted = total - completed - inProgress;
    const rate = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, completed, inProgress, notStarted, rate };
  }, [tasks]);

  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!AVATAR_TYPES.includes(file.type)) {
      showToast('รองรับเฉพาะไฟล์รูปภาพ JPG, PNG และ WebP เท่านั้น', 'error');
      return;
    }
    if (file.size > AVATAR_MAX_SIZE) {
      showToast('ขนาดไฟล์รูปภาพต้องไม่เกิน 2MB', 'error');
      return;
    }

    setSavingAvatar(true);
    let uploadedPath = '';
    try {
      validateImageFile(file);
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) throw new Error('กรุณาเข้าสู่ระบบใหม่อีกครั้ง');
      uploadedPath = await uploadTaskImage(file, authData.user.id);
      const { data, error } = await supabase.auth.updateUser({
        data: { ...authData.user.user_metadata, avatar_path: uploadedPath },
      });
      if (error) throw error;
      const oldAvatar = user.avatarUrl;
      updateUser({ avatarUrl: uploadedPath, name: data.user?.user_metadata?.full_name || user.name, bio: data.user?.user_metadata?.bio ?? user.bio });
      setAvatar(uploadedPath);
      if (oldAvatar && oldAvatar !== uploadedPath && isUserStoragePath(oldAvatar, authData.user.id)) {
        await removeStorageFile(oldAvatar, authData.user.id);
      }
      showToast('บันทึกรูปโปรไฟล์ไปยังบัญชี Supabase แล้ว', 'success');
    } catch (error) {
      if (uploadedPath) {
        const { data } = await supabase.auth.getUser();
        if (data.user) await removeStorageFile(uploadedPath, data.user.id);
      }
      showToast(error.message || 'อัปโหลดรูปโปรไฟล์ไม่สำเร็จ', 'error');
    } finally {
      setSavingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) throw new Error('กรุณาเข้าสู่ระบบใหม่อีกครั้ง');
      const { error } = await supabase.auth.updateUser({
        data: { ...authData.user.user_metadata, avatar_path: null },
      });
      if (error) throw error;
      const oldAvatar = user.avatarUrl;
      setAvatar('');
      updateUser({ avatarUrl: '' });
      if (oldAvatar && isUserStoragePath(oldAvatar, authData.user.id)) {
        await removeStorageFile(oldAvatar, authData.user.id);
      }
      showToast('ลบรูปโปรไฟล์ออกจากบัญชีแล้ว', 'success');
    } catch (error) {
      showToast(error.message || 'ลบรูปโปรไฟล์ไม่สำเร็จ', 'error');
    }
  };

  const handleSubmitProfile = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      showToast('กรุณากรอกชื่อที่แสดง', 'error');
      return;
    }
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) throw new Error('กรุณาเข้าสู่ระบบใหม่อีกครั้ง');
      const { error } = await supabase.auth.updateUser({
        data: { ...authData.user.user_metadata, full_name: formData.name.trim(), bio: formData.bio.trim() },
      });
      if (error) throw error;
      updateUser({ name: formData.name.trim(), bio: formData.bio.trim() });
      showToast('บันทึกข้อมูลส่วนตัวไปยังบัญชี Supabase แล้ว', 'success');
    } catch (error) {
      showToast(error.message || 'บันทึกข้อมูลส่วนตัวไม่สำเร็จ', 'error');
    }
  };

  const handleResetForm = () => {
    setFormData({ name: user.name || '', bio: user.bio || '' });
  };

  const handleSendPasswordReset = async () => {
    if (!user.email || sendingReset) return;
    setSendingReset(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(user.email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      showToast(`ส่งลิงก์เปลี่ยนรหัสผ่านไปที่ ${user.email} แล้ว`, 'success');
    } catch (error) {
      showToast(error.message || 'ไม่สามารถส่งลิงก์เปลี่ยนรหัสผ่านได้', 'error');
    } finally {
      setSendingReset(false);
    }
  };

  return (
    <div className="profile-page">
      {/* Header */}
      <div className="profile-header">
        <div className="profile-tag">ACCOUNT</div>
        <h1 className="profile-title">Profile</h1>
        <p className="profile-desc">จัดการข้อมูลส่วนตัวและการตั้งค่าบัญชีของคุณ</p>
      </div>

      <div className="profile-grid">
        {/* Left Column: Summary */}
        <aside className="profile-card summary-card">
          <div className="summary-cover" />

          <div className="summary-body">
            <div className="summary-avatar-wrapper">
              <UserAvatar src={avatar} name={formData.name || user.name} email={user.email} alt="Profile" className="summary-avatar-img" />
              <button
                type="button"
                className="avatar-camera-btn"
                onClick={() => fileInputRef.current?.click()}
                title="เปลี่ยนรูปโปรไฟล์"
                aria-label="เปลี่ยนรูปโปรไฟล์"
                disabled={savingAvatar}
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
                  <circle cx="12" cy="13" r="3" />
                </svg>
              </button>
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleAvatarChange}
                accept="image/jpeg,image/png,image/webp"
                style={{ display: 'none' }}
              />
            </div>

            <h2 className="summary-name">{formData.name || 'ผู้ใช้งาน'}</h2>
            <p className="summary-email">{user.email || '-'}</p>
            <span className="status-pill">
              <span className="status-dot" /> ใช้งานอยู่
            </span>

            {formData.bio ? (
              <p className="summary-bio">{formData.bio}</p>
            ) : (
              <p className="summary-bio empty">ยังไม่มีข้อความแนะนำตัว</p>
            )}

            {user.avatarUrl && (
              <button type="button" className="remove-avatar-btn" onClick={handleRemoveAvatar}>
                ใช้รูปเริ่มต้น
              </button>
            )}

            <div className="summary-divider" />

            {/* Task Stats */}
            <div className="summary-stats">
              <div className="stat-box">
                <span className="stat-value">{stats.total}</span>
                <span className="stat-label">งานทั้งหมด</span>
              </div>
              <div className="stat-box">
                <span className="stat-value in-progress">{stats.inProgress}</span>
                <span className="stat-label">กำลังทำ</span>
              </div>
              <div className="stat-box">
                <span className="stat-value completed">{stats.completed}</span>
                <span className="stat-label">เสร็จสิ้น</span>
              </div>
            </div>

            <div className="progress-block">
              <div className="progress-head">
                <span>ความคืบหน้า</span>
                <strong>{stats.rate}%</strong>
              </div>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${stats.rate}%` }} />
              </div>
            </div>
          </div>
        </aside>

        {/* Right Column */}
        <div className="profile-main-column">
          <section className="profile-card">
            <div className="card-title-bar">
              <div>
                <h3>ข้อมูลส่วนตัว</h3>
                <p className="card-subtitle">ข้อมูลนี้จะแสดงบนแถบเมนูและโปรไฟล์ของคุณ</p>
              </div>
            </div>

            <form onSubmit={handleSubmitProfile} className="profile-form">
              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="profile-name">ชื่อที่แสดง</label>
                  <input
                    id="profile-name"
                    type="text"
                    value={formData.name}
                    maxLength={60}
                    placeholder="เช่น สมชาย ใจดี"
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="profile-email">อีเมล</label>
                  <input
                    id="profile-email"
                    type="email"
                    value={user.email || ''}
                    readOnly
                    className="input-readonly"
                    title="อีเมลผูกกับบัญชีเข้าสู่ระบบ ไม่สามารถแก้ไขได้ที่นี่"
                  />
                  <span className="field-hint">อีเมลที่ใช้เข้าสู่ระบบ (แก้ไขไม่ได้)</span>
                </div>
              </div>

              <div className="form-group">
                <div className="label-row">
                  <label htmlFor="profile-bio">ข้อความแนะนำตัว (Bio)</label>
                  <span className={`char-count ${formData.bio.length >= BIO_MAX_LENGTH ? 'limit' : ''}`}>
                    {formData.bio.length}/{BIO_MAX_LENGTH}
                  </span>
                </div>
                <textarea
                  id="profile-bio"
                  rows="4"
                  maxLength={BIO_MAX_LENGTH}
                  placeholder="เล่าเกี่ยวกับตัวคุณสั้น ๆ..."
                  value={formData.bio}
                  onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
                />
              </div>

              <div className="form-submit-row">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={handleResetForm}
                  disabled={!isDirty}
                >
                  ยกเลิก
                </button>
                <button type="submit" className="save-profile-btn" disabled={!isDirty}>
                  บันทึกข้อมูล
                </button>
              </div>
            </form>
          </section>

          <section className="profile-card">
            <div className="card-title-bar">
              <div>
                <h3>ความปลอดภัย</h3>
                <p className="card-subtitle">จัดการรหัสผ่านสำหรับเข้าสู่ระบบ</p>
              </div>
            </div>

            <div className="security-row">
              <div className="security-icon">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
              </div>
              <div className="security-text">
                <strong>รหัสผ่าน</strong>
                <span>ระบบจะส่งลิงก์สำหรับตั้งรหัสผ่านใหม่ไปที่อีเมลของคุณ</span>
              </div>
              <button
                type="button"
                className="btn-secondary"
                onClick={handleSendPasswordReset}
                disabled={sendingReset || !user.email}
              >
                {sendingReset ? 'กำลังส่ง...' : 'เปลี่ยนรหัสผ่าน'}
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

export default Profile;
