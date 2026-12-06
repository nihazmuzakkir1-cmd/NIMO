import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldAlert,
  ShieldCheck,
  User,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useStore } from '../context/StoreContext';
import { AppView } from '../types/store';
import { NimoLogo } from './NimoLogo';

interface AdminLoginViewProps {
  onNavigate: (view: AppView) => void;
  noticeMessage?: string | null;
  recoveryToken?: string | null;
  onClearRecoveryToken?: () => void;
}

type PanelMode = 'auth' | 'recovery' | 'reset';

export function AdminLoginView({
  onNavigate,
  noticeMessage,
  recoveryToken,
  onClearRecoveryToken,
}: AdminLoginViewProps) {
  const {
    currentUser,
    hasAdminAccount,
    hasEnvAdminPasscode,
    emailProviderConfigured,
    bootstrapAdmin,
    loginAdmin,
    requestAdminRecovery,
    verifyAdminRecoveryToken,
    resetAdminPasswordWithToken,
  } = useStore();

  const [panelMode, setPanelMode] = useState<PanelMode>(recoveryToken ? 'reset' : 'auth');
  const [name, setName] = useState('NIMO Store Admin');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [passcode, setPasscode] = useState('');
  const [usePasscode, setUsePasscode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [localNotice, setLocalNotice] = useState<string | null>(null);

  // Recovery request form state
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [recoveryMode, setRecoveryMode] = useState<'both' | 'password' | 'username'>('both');

  // Recovery token reset form state
  const [checkingToken, setCheckingToken] = useState(false);
  const [tokenValid, setTokenValid] = useState(false);
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  useEffect(() => {
    let cancelled = false;
    if (!recoveryToken) {
      if (panelMode === 'reset') {
        setPanelMode('auth');
      }
      return;
    }

    setPanelMode('reset');
    setError(null);
    setTokenError(null);
    setTokenValid(false);
    setCheckingToken(true);

    void verifyAdminRecoveryToken(recoveryToken).then((res) => {
      if (cancelled) return;
      setCheckingToken(false);
      if (res.ok && res.valid) {
        setTokenValid(true);
      } else {
        setTokenValid(false);
        setTokenError(res.error || 'This recovery link is invalid or has expired.');
      }
    });

    return () => {
      cancelled = true;
    };
  }, [recoveryToken, verifyAdminRecoveryToken]);

  const isSetupMode = !hasAdminAccount && !hasEnvAdminPasscode && !usePasscode;
  const isNonAdminSignedIn = Boolean(currentUser && currentUser.role !== 'admin');
  const activeNotice = localNotice || noticeMessage;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLocalNotice(null);
    setBusy(true);
    try {
      if (isSetupMode) {
        const res = await bootstrapAdmin(name, username, email, password);
        if (!res.ok) {
          setError(res.error || 'Could not configure Admin account.');
          return;
        }
      } else {
        const res = await loginAdmin(
          usePasscode ? { passcode } : { identifier, password }
        );
        if (!res.ok) {
          setError(res.error || 'Invalid Admin credentials.');
          return;
        }
      }
      onNavigate('admin');
    } finally {
      setBusy(false);
    }
  };

  const handleRecoveryRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLocalNotice(null);
    setBusy(true);
    try {
      const res = await requestAdminRecovery({
        email: recoveryEmail.trim(),
        mode: recoveryMode,
      });
      if (!res.ok) {
        setError(res.error || 'Could not process recovery request.');
        return;
      }
      setLocalNotice(
        res.message ||
          'If authorized, recovery instructions have been sent to the administrator email.'
      );
      setRecoveryEmail('');
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!recoveryToken) {
      setError('Missing recovery token.');
      return;
    }
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('Passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      const res = await resetAdminPasswordWithToken({
        token: recoveryToken,
        newPassword,
      });
      if (!res.ok) {
        setError(res.error || 'Unable to reset password.');
        return;
      }
      setNewPassword('');
      setConfirmNewPassword('');
      setLocalNotice(
        res.message || 'Admin password updated successfully. Sign in using your new password.'
      );
      onClearRecoveryToken?.();
      setPanelMode('auth');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-md space-y-5">
        <div className="flex items-center justify-between">
          <div className="bg-white px-3 py-1.5 rounded-lg inline-flex items-center">
            <NimoLogo />
          </div>
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Storefront</span>
          </button>
        </div>

        <div className="bg-white rounded-2xl p-6 sm:p-7 shadow-xl border border-slate-200 space-y-5">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-[#2874F0]" />
            </div>
            <div>
              <h1 className="font-display text-xl font-bold text-slate-950">
                {panelMode === 'reset'
                  ? 'Reset Admin Password'
                  : panelMode === 'recovery'
                    ? 'Recover Admin Access'
                    : isSetupMode
                      ? 'Initialize Store Admin Account'
                      : 'NIMO Secure Admin Login'}
              </h1>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                {panelMode === 'reset'
                  ? 'Create a strong new password for your NIMO Store Admin dashboard.'
                  : panelMode === 'recovery'
                    ? 'Recovery emails are restricted exclusively to the authorized administrator email address.'
                    : isSetupMode
                      ? 'Set your private Admin username, email, and password to lock and manage your NIMO dashboard.'
                      : 'Authorized administrators only. Protected with salted scrypt authentication and server sessions.'}
              </p>
            </div>
          </div>

          {activeNotice && (
            <div className="flex items-start gap-2 text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <span>{activeNotice}</span>
            </div>
          )}

          {isNonAdminSignedIn && (
            <div className="flex items-start gap-2 text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2.5">
              <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span>
                You are currently signed in as <strong>{currentUser?.name}</strong> (
                {currentUser?.role}). Signing in below as Admin will switch your session to Store
                Administrator.
              </span>
            </div>
          )}

          {panelMode === 'reset' ? (
            <div className="space-y-4">
              {checkingToken ? (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 text-center">
                  Validating recovery link...
                </div>
              ) : !tokenValid ? (
                <div className="space-y-4">
                  <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
                    {tokenError || 'This recovery link is invalid or expired.'}
                  </div>
                  <div className="grid grid-cols-1 gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        onClearRecoveryToken?.();
                        setError(null);
                        setPanelMode('recovery');
                      }}
                      className="min-h-[44px] w-full rounded-xl bg-[#2874F0] text-white text-xs sm:text-sm font-semibold hover:bg-[#1E5FCC] cursor-pointer"
                    >
                      Request a New Recovery Email
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClearRecoveryToken?.();
                        setError(null);
                        setPanelMode('auth');
                      }}
                      className="min-h-[42px] w-full rounded-xl border border-slate-300 text-slate-700 text-xs sm:text-sm font-semibold hover:bg-slate-50 cursor-pointer"
                    >
                      Back to Admin Sign In
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleResetPassword} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      New Admin Password *
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        maxLength={128}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Minimum 8 characters"
                        autoComplete="new-password"
                        className="w-full min-h-[44px] pl-9 pr-10 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2874F0]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-2.5 p-1.5 text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Confirm New Password *
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        maxLength={128}
                        value={confirmNewPassword}
                        onChange={(e) => setConfirmNewPassword(e.target.value)}
                        placeholder="Re-enter new password"
                        autoComplete="new-password"
                        className="w-full min-h-[44px] pl-9 pr-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2874F0]"
                      />
                    </div>
                  </div>

                  {error && (
                    <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[46px] w-full rounded-xl bg-[#2874F0] text-white text-sm font-semibold hover:bg-[#1E5FCC] disabled:opacity-50 cursor-pointer"
                  >
                    {busy ? 'Updating Password...' : 'Save New Password'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onClearRecoveryToken?.();
                      setError(null);
                      setPanelMode('auth');
                    }}
                    className="w-full text-center text-xs font-semibold text-slate-600 hover:text-[#2874F0] cursor-pointer"
                  >
                    Cancel and Return to Sign In
                  </button>
                </form>
              )}
            </div>
          ) : panelMode === 'recovery' ? (
            <form onSubmit={handleRecoveryRequest} className="space-y-4">
              {!emailProviderConfigured && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 space-y-1.5">
                  <p className="font-bold">Email Service Not Configured</p>
                  <p>
                    Admin recovery requires an email transport on the server. Configure{' '}
                    <span className="font-mono font-semibold">SMTP_HOST</span>,{' '}
                    <span className="font-mono font-semibold">SMTP_USER</span> &amp;{' '}
                    <span className="font-mono font-semibold">SMTP_PASS</span> (or{' '}
                    <span className="font-mono font-semibold">GMAIL_USER</span> &amp;{' '}
                    <span className="font-mono font-semibold">GMAIL_APP_PASSWORD</span>, or{' '}
                    <span className="font-mono font-semibold">RESEND_API_KEY</span>) in server Secrets.
                  </p>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  What would you like to recover?
                </label>
                <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-lg">
                  {[
                    { id: 'both', label: 'Both' },
                    { id: 'password', label: 'Password' },
                    { id: 'username', label: 'Username' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setRecoveryMode(opt.id as 'both' | 'password' | 'username')}
                      className={`min-h-[36px] rounded-md text-xs font-semibold cursor-pointer ${
                        recoveryMode === opt.id
                          ? 'bg-white text-[#2874F0] shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Authorized Recovery Email Address *
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                  <input
                    type="email"
                    required
                    value={recoveryEmail}
                    onChange={(e) => {
                      setRecoveryEmail(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="Enter authorized admin email"
                    autoComplete="email"
                    className="w-full min-h-[44px] pl-9 pr-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2874F0]"
                  />
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  Recovery links expire in 15 minutes and can be used only once.
                </p>
              </div>

              {error && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={busy || !emailProviderConfigured || !recoveryEmail.trim()}
                className="min-h-[46px] w-full rounded-xl bg-[#2874F0] text-white text-sm font-semibold hover:bg-[#1E5FCC] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {busy
                  ? 'Sending Recovery Email...'
                  : recoveryMode === 'username'
                    ? 'Send Admin Username Reminder'
                    : recoveryMode === 'password'
                      ? 'Send Password Reset Link'
                      : 'Send Username & Reset Link'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setLocalNotice(null);
                  setPanelMode('auth');
                }}
                className="w-full text-center text-xs font-semibold text-slate-600 hover:text-[#2874F0] cursor-pointer"
              >
                Back to Admin Sign In
              </button>
            </form>
          ) : (
            <>
              {hasEnvAdminPasscode && (
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => {
                      setUsePasscode(false);
                      setError(null);
                    }}
                    className={`min-h-[38px] rounded-md text-xs font-semibold cursor-pointer ${
                      !usePasscode ? 'bg-white text-[#2874F0] shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Email / Username
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUsePasscode(true);
                      setError(null);
                    }}
                    className={`min-h-[38px] rounded-md text-xs font-semibold cursor-pointer ${
                      usePasscode ? 'bg-white text-[#2874F0] shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Access Passcode
                  </button>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {usePasscode ? (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Admin Environment Passcode *
                    </label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={passcode}
                        onChange={(e) => setPasscode(e.target.value)}
                        placeholder="Enter ADMIN_PASSCODE"
                        className="w-full min-h-[44px] pl-9 pr-10 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2874F0]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide passcode' : 'Show passcode'}
                        className="absolute right-2.5 top-2.5 p-1.5 text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                ) : isSetupMode ? (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Admin Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="NIMO Store Admin"
                        className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2874F0]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Admin Username *
                      </label>
                      <div className="relative">
                        <User className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                        <input
                          type="text"
                          required
                          minLength={3}
                          maxLength={32}
                          pattern="[A-Za-z0-9._-]+"
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                          placeholder="nimo_admin"
                          autoComplete="username"
                          className="w-full min-h-[44px] pl-9 pr-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2874F0]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Admin Email *
                      </label>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="admin@nimofashion.in"
                        autoComplete="email"
                        className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2874F0]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Create Admin Password *
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={8}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Minimum 8 characters"
                          autoComplete="new-password"
                          className="w-full min-h-[44px] pl-9 pr-10 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2874F0]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-2.5 p-1.5 text-slate-500 hover:text-slate-800 cursor-pointer"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Admin Email or Username *
                      </label>
                      <div className="relative">
                        <User className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                        <input
                          type="text"
                          required
                          value={identifier}
                          onChange={(e) => setIdentifier(e.target.value)}
                          placeholder="admin@nimofashion.in or username"
                          autoComplete="username"
                          className="w-full min-h-[44px] pl-9 pr-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2874F0]"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-xs font-semibold text-slate-700">
                          Password *
                        </label>
                        {hasAdminAccount && (
                          <button
                            type="button"
                            onClick={() => {
                              setError(null);
                              setLocalNotice(null);
                              setPanelMode('recovery');
                            }}
                            className="text-xs font-semibold text-[#2874F0] hover:underline cursor-pointer"
                          >
                            Forgot Username or Password?
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={8}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Enter Admin password"
                          autoComplete="current-password"
                          className="w-full min-h-[44px] pl-9 pr-10 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#2874F0]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-2.5 p-1.5 text-slate-500 hover:text-slate-800 cursor-pointer"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  </>
                )}

                {error && (
                  <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[46px] w-full rounded-xl bg-[#2874F0] text-white text-sm font-semibold hover:bg-[#1E5FCC] disabled:opacity-50 cursor-pointer"
                >
                  {busy
                    ? 'Authenticating...'
                    : isSetupMode
                      ? 'Create Admin Account & Open Dashboard'
                      : 'Sign In to Admin Dashboard'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
