import React, { useState } from 'react';
import { CheckCircle2, Eye, EyeOff, KeyRound, X } from 'lucide-react';
import { api } from '../services/api.js';

/**
 * Hộp thoại Đổi mật khẩu cho cả Giáo viên và Học sinh,
 * hoặc Đặt lại mật khẩu cho Học sinh khi Giáo viên thao tác.
 */
export default function ChangePasswordModal({ open, onClose, targetStudent = null, targetAccount = null, onSuccess }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  if (!open) return null;

  const targetUser = targetAccount || targetStudent;
  const isResetMode = Boolean(targetUser);
  const isTeacherReset = targetUser?.role === 'teacher';

  const handleClose = () => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setError('');
    setSuccessMsg('');
    onClose?.();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (!isResetMode && !currentPassword) {
      setError('Vui lòng nhập mật khẩu hiện tại.');
      return;
    }
    if (!newPassword || newPassword.length < 4) {
      setError('Mật khẩu mới phải có ít nhất 4 ký tự.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Mật khẩu mới nhập lại không khớp.');
      return;
    }

    setLoading(true);
    try {
      const res = isResetMode
        ? isTeacherReset
          ? await api.resetTeacherAccountPassword(targetUser.id, newPassword)
          : await api.resetStudentPassword(targetUser.id, newPassword)
        : await api.changePassword({ currentPassword, newPassword });

      const msg = res?.message || 'Đã cập nhật mật khẩu thành công!';
      setSuccessMsg(msg);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onSuccess?.(msg);
    } catch (err) {
      setError(err.message || 'Không thể đổi mật khẩu. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#185ABD]/10 text-[#185ABD]">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                {isResetMode
                  ? isTeacherReset
                    ? 'Đặt lại mật khẩu Giáo viên'
                    : 'Đặt lại mật khẩu Học sinh'
                  : 'Đổi mật khẩu tài khoản'}
              </h2>
              <p className="text-xs text-slate-500">
                {isResetMode
                  ? `${targetUser.fullName} (@${targetUser.username})`
                  : 'Nhập mật khẩu hiện tại và mật khẩu mới (tối thiểu 4 ký tự)'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Đóng"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
          {!isResetMode && (
            <div>
              <label className="block text-xs font-bold text-slate-700">Mật khẩu hiện tại</label>
              <input
                type={showPw ? 'text' : 'password'}
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Nhập mật khẩu đang dùng"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#185ABD]"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700">Mật khẩu mới</label>
            <div className="relative mt-1">
              <input
                type={showPw ? 'text' : 'password'}
                required
                minLength={4}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Ít nhất 4 ký tự"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 pr-10 text-sm outline-none focus:border-[#185ABD]"
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700"
                title={showPw ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              >
                {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700">Nhập lại mật khẩu mới</label>
            <input
              type={showPw ? 'text' : 'password'}
              required
              minLength={4}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Gõ lại giống mật khẩu mới"
              className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#185ABD]"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-[#DC2626]">
              {error}
            </div>
          )}

          {successMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-[#16A34A]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={handleClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
            >
              {successMsg ? 'Đóng' : 'Hủy'}
            </button>
            {!successMsg && (
              <button
                type="submit"
                disabled={loading}
                className="rounded-xl bg-[#185ABD] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#103E85] disabled:opacity-60"
              >
                {loading ? 'Đang lưu...' : isResetMode ? 'Đặt lại mật khẩu' : 'Lưu mật khẩu mới'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
