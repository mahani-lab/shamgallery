import React, { useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Plus,
  Shield,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { AdminEditableText } from '../../admin/AdminLiveEditContext';
import {
  ALL_ADMIN_PERMISSIONS,
  DEFAULT_ROLE_PERMISSIONS,
  PERMISSION_LABELS,
  ROLE_LABELS,
} from '../../data/adminUsers';
import {
  ActiveSessionRecord,
  AdminPermission,
  AdminRole,
  ManagedUser,
  SecurityLogEntry,
} from '../../types/store';
import { evaluatePasswordStrength, normalizePhoneNumber, toPersianDigits } from '../../utils/storeLogic';

interface UsersRolesTabProps {
  authToken: string;
  currentUserId: string;
  users: ManagedUser[];
  activityLogs: SecurityLogEntry[];
  onSaveUsers: (
    nextUsers: ManagedUser[],
    newPasswords: Record<string, string>,
    summary: string
  ) => void;
  onNotify?: (msg: string, type?: 'success' | 'error') => void;
}

const STAFF_ROLES: AdminRole[] = [
  'super-admin',
  'sales-manager',
  'product-manager',
  'content-manager',
  'accountant',
  'support-agent',
];

export const UsersRolesTab: React.FC<UsersRolesTabProps> = ({
  authToken,
  currentUserId,
  users,
  activityLogs,
  onSaveUsers,
  onNotify,
}) => {
  const staffUsers = users.filter((u) => u.role !== 'vip-customer');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showCreatePassword, setShowCreatePassword] = useState(false);
  const [editingPassUserId, setEditingPassUserId] = useState<string | null>(null);
  const [staffNewPasswords, setStaffNewPasswords] = useState<Record<string, string>>({});
  const [showStaffPasswords, setShowStaffPasswords] = useState<Record<string, boolean>>({});
  const [role, setRole] = useState<AdminRole>('sales-manager');
  const [permissions, setPermissions] = useState<AdminPermission[]>(
    DEFAULT_ROLE_PERMISSIONS['sales-manager']
  );
  const [sessions, setSessions] = useState<Array<ActiveSessionRecord & { isCurrent?: boolean }>>([]);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadSessions = async () => {
    try {
      const res = await fetch('/api/admin/sessions', {
        credentials: 'include',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        setSessions(data.sessions || []);
      }
    } catch {
      // ignore network error in offline tests
    }
  };

  useEffect(() => {
    loadSessions();
  }, [authToken]);

  const notify = (msg: string) => {
    setFeedback(msg);
    onNotify?.(msg, 'success');
    setTimeout(() => setFeedback(null), 4000);
  };

  const passEval = evaluatePasswordStrength(password);

  const handleCreateAdmin = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = normalizePhoneNumber(phone);
    const cleanEmail = email.trim().toLowerCase();
    if (!fullName.trim()) {
      onNotify?.('لطفاً نام و نام خانوادگی مدیر را وارد کنید.', 'error');
      return;
    }
    if (!/^09\d{9}$/.test(cleanPhone)) {
      onNotify?.('شماره موبایل معتبر ۱۱ رقمی (شروع با ۰۹) الزامی است.', 'error');
      return;
    }
    if (!passEval.isValidMinLength) {
      onNotify?.('رمز عبور باید حداقل ۶ کاراکتر باشد.', 'error');
      return;
    }
    const newId = `usr-${Date.now()}`;
    const created: ManagedUser = {
      id: newId,
      username: cleanEmail ? cleanEmail.split('@')[0] : cleanPhone,
      fullName: fullName.trim(),
      email: cleanEmail,
      phone: cleanPhone,
      role,
      permissions,
      status: 'active',
      createdAt: 'هم‌اکنون',
    };
    onSaveUsers(
      [...users, created],
      { [newId]: password },
      `تعریف مدیر جدید: ${created.fullName} (${ROLE_LABELS[role]})`
    );
    setFullName('');
    setEmail('');
    setPhone('');
    setPassword('');
    notify(`مدیر جدید «${created.fullName}» تعریف شد.`);
  };

  const handleRevokeSession = async (sessionId: string) => {
    const res = await fetch(`/api/admin/sessions/${sessionId}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      notify('نشست فعال مدیر با موفقیت بسته شد.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#0A1830]" />
            <AdminEditableText
              contentKey="admin.tab.users.title"
              fallback="کاربران، نقش‌های مدیریتی، دسترسی‌ها و نشست‌های فعال"
            />
          </h2>
          <p className="text-xs text-slate-500">
            ۶ نقش تخصصی مدیریت، کنترل دسترسی دقیق به هر بخش (شامل مخفی‌سازی مالی)، گزارش فعالیت و لغو نشست‌ها
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {feedback && (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{feedback}</span>
            </span>
          )}
        </div>
      </div>

      {/* Staff List + New Admin Form */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 text-xs">
        <div className="xl:col-span-7 space-y-3">
          {staffUsers.map((st) => (
            <div
              key={st.id}
              className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-extrabold text-sm text-slate-900">{st.fullName}</p>
                  <p className="text-slate-500" dir="ltr">
                    {st.email} · {st.phone}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={st.role}
                    disabled={st.id === currentUserId}
                    onChange={(e) => {
                      const nextRole = e.target.value as AdminRole;
                      onSaveUsers(
                        users.map((u) =>
                          u.id === st.id
                            ? {
                                ...u,
                                role: nextRole,
                                permissions: DEFAULT_ROLE_PERMISSIONS[nextRole],
                              }
                            : u
                        ),
                        {},
                        `تغییر نقش ${st.fullName} به ${ROLE_LABELS[nextRole]}`
                      );
                      notify(`نقش ${st.fullName} تغییر یافت.`);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 font-bold"
                  >
                    {STAFF_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABELS[r]}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={st.id === currentUserId}
                    onClick={() => {
                      onSaveUsers(
                        users.map((u) =>
                          u.id === st.id
                            ? { ...u, status: u.status === 'active' ? 'suspended' : 'active' }
                            : u
                        ),
                        {},
                        `تغییر وضعیت فعالیت ${st.fullName}`
                      );
                      notify(`وضعیت ${st.fullName} تغییر یافت.`);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg font-bold cursor-pointer disabled:opacity-40 ${
                      st.status === 'active'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    {st.status === 'active' ? 'فعال' : 'غیرفعال'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingPassUserId((prev) => (prev === st.id ? null : st.id))
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold cursor-pointer"
                  >
                    <KeyRound className="w-3 h-3 text-[#A87D47]" />
                    <span>تغییر رمز</span>
                  </button>
                  {st.id !== currentUserId && (
                    <button
                      type="button"
                      onClick={() => {
                        onSaveUsers(
                          users.filter((u) => u.id !== st.id),
                          {},
                          `حذف حساب مدیر ${st.fullName}`
                        );
                        notify(`حساب مدیر ${st.fullName} حذف شد.`);
                      }}
                      aria-label={`حذف ${st.fullName}`}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {editingPassUserId === st.id && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 min-w-[200px]">
                    <input
                      type={showStaffPasswords[st.id] ? 'text' : 'password'}
                      dir="ltr"
                      value={staffNewPasswords[st.id] || ''}
                      onChange={(e) =>
                        setStaffNewPasswords((p) => ({ ...p, [st.id]: e.target.value }))
                      }
                      placeholder="رمز عبور جدید (حداقل ۶ کاراکتر)"
                      aria-label={`رمز عبور جدید ${st.fullName}`}
                      className="w-full px-3 pl-9 py-1.5 rounded-lg bg-white border border-slate-200 text-left"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setShowStaffPasswords((p) => ({ ...p, [st.id]: !p[st.id] }))
                      }
                      aria-label={showStaffPasswords[st.id] ? 'مخفی کردن رمز عبور' : 'نمایش رمز عبور'}
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showStaffPasswords[st.id] ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const nextPass = (staffNewPasswords[st.id] || '').trim();
                      const check = evaluatePasswordStrength(nextPass);
                      if (!check.isValidMinLength) {
                        onNotify?.('رمز عبور جدید باید حداقل ۶ کاراکتر باشد.', 'error');
                        return;
                      }
                      onSaveUsers(
                        users,
                        { [st.id]: nextPass },
                        `تغییر رمز عبور ${st.fullName}`
                      );
                      setStaffNewPasswords((p) => ({ ...p, [st.id]: '' }));
                      setEditingPassUserId(null);
                      notify(`رمز عبور جدید برای «${st.fullName}» ثبت شد.`);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#0A1830] text-white font-bold cursor-pointer"
                  >
                    ثبت رمز جدید
                  </button>
                </div>
              )}

              {/* Granular Permissions Toggles */}
              <div className="pt-2 border-t border-slate-100">
                <p className="text-[11px] font-bold text-slate-600 mb-2">
                  دسترسی‌های مجاز ({toPersianDigits(st.permissions.length)} بخش):
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {ALL_ADMIN_PERMISSIONS.map((perm) => {
                    const hasPerm = st.permissions.includes(perm);
                    return (
                      <button
                        key={perm}
                        type="button"
                        disabled={st.role === 'super-admin'}
                        onClick={() => {
                          const nextPerms = hasPerm
                            ? st.permissions.filter((p) => p !== perm)
                            : [...st.permissions, perm];
                          onSaveUsers(
                            users.map((u) =>
                              u.id === st.id ? { ...u, permissions: nextPerms } : u
                            ),
                            {},
                            `به‌روزرسانی سطح دسترسی ${st.fullName}`
                          );
                        }}
                        className={`px-2 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition ${
                          hasPerm
                            ? 'bg-[#0A1830] text-white border-[#0A1830]'
                            : 'bg-slate-50 text-slate-500 border-slate-200'
                        }`}
                      >
                        {PERMISSION_LABELS[perm]}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Create New Admin Form */}
        <form
          onSubmit={handleCreateAdmin}
          className="xl:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-3 h-fit"
        >
          <h3 className="text-sm font-extrabold text-slate-900 pb-2 border-b border-slate-100 flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-[#A87D47]" />
            <span>تعریف مدیر جدید با نقش تخصصی</span>
          </h3>
          <div>
            <label className="block font-bold text-slate-700 mb-1">نام و نام خانوادگی *</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">موبایل ورود *</label>
              <input
                type="tel"
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0912..."
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">ایمیل (اختیاری)</label>
              <input
                type="email"
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="اختیاری"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">نقش مدیر</label>
              <select
                value={role}
                onChange={(e) => {
                  const r = e.target.value as AdminRole;
                  setRole(r);
                  setPermissions(DEFAULT_ROLE_PERMISSIONS[r]);
                }}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 font-bold"
              >
                {STAFF_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">رمز عبور (حداقل ۶ حرف) *</label>
              <div className="relative">
                <input
                  type={showCreatePassword ? 'text' : 'password'}
                  dir="ltr"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 pl-9 py-2 rounded-xl bg-slate-50 border border-slate-200 text-left"
                />
                <button
                  type="button"
                  onClick={() => setShowCreatePassword((p) => !p)}
                  aria-label={showCreatePassword ? 'مخفی کردن رمز عبور' : 'نمایش رمز عبور'}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showCreatePassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>
          {password && (
            <p className="text-[11px] font-bold text-slate-600">
              قدرت رمز: {passEval.label} {passEval.tips[0] ? `(${passEval.tips[0]})` : ''}
            </p>
          )}
          <div className="max-h-36 overflow-y-auto p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            {ALL_ADMIN_PERMISSIONS.map((perm) => (
              <label key={perm} className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={permissions.includes(perm)}
                  onChange={(e) =>
                    setPermissions((prev) =>
                      e.target.checked ? [...prev, perm] : prev.filter((p) => p !== perm)
                    )
                  }
                />
                <span>{PERMISSION_LABELS[perm]}</span>
              </label>
            ))}
          </div>
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-[#0A1830] text-white font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#C99E67]" />
            <span>ثبت مدیر جدید</span>
          </button>
        </form>
      </div>

      {/* Active Sessions & Admin Activity Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#A87D47]" />
              <span>نشست‌های فعال مدیران ({toPersianDigits(sessions.length)})</span>
            </h3>
            <button
              type="button"
              onClick={loadSessions}
              className="text-xs font-bold text-[#0A1830] hover:underline cursor-pointer"
            >
              بروزرسانی
            </button>
          </div>
          {sessions.map((s) => (
            <div
              key={s.id}
              className="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200"
            >
              <div>
                <p className="font-extrabold text-slate-900">
                  {s.userName} ({ROLE_LABELS[s.role]}){' '}
                  {s.isCurrent ? '· نشست فعلی شما' : ''}
                </p>
                <p className="text-[11px] text-slate-500 truncate max-w-xs" dir="ltr">
                  {s.userAgent}
                </p>
              </div>
              {!s.isCurrent && (
                <button
                  type="button"
                  onClick={() => handleRevokeSession(s.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
                >
                  <LogOut className="w-3 h-3" />
                  <span>بستن نشست</span>
                </button>
              )}
            </div>
          ))}
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2 pb-2 border-b border-slate-100">
            <Activity className="w-4 h-4 text-[#0A1830]" />
            <span>گزارش ثبت‌شده فعالیت‌های مدیران</span>
          </h3>
          <div className="space-y-1.5 max-h-64 overflow-y-auto">
            {activityLogs.length === 0 ? (
              <p className="text-slate-500 py-4 text-center">گزارش فعالیتی ثبت نشده است.</p>
            ) : (
              activityLogs.slice(0, 20).map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200"
                >
                  <div>
                    <p className="font-bold text-slate-800">{log.action}</p>
                    <p className="text-[11px] text-slate-500">عامل: {log.actor}</p>
                  </div>
                  <span className="text-[11px] text-slate-400 shrink-0">{log.timestamp}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
