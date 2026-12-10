import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, ShieldCheck, Copy, Check, X, ArrowRight } from 'lucide-react';
import { apiRequest, setMemoryToken } from '../api.ts';
import { signInWithGooglePopup } from '../firebase.ts';
import type { UserProfile, UserSettings } from '../types.ts';

interface AuthModalProps {
  initialMode: 'login' | 'register' | 'recover';
  inviteCodeFromUrl?: string | null;
  joinRefFromUrl?: string | null;
  onClose: () => void;
  onAuthenticated: (user: UserProfile, settings: UserSettings) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  initialMode,
  inviteCodeFromUrl,
  joinRefFromUrl,
  onClose,
  onAuthenticated,
}) => {
  const [mode, setMode] = useState<'login' | 'register' | 'recover' | 'created'>(initialMode);
  const [fullName, setFullName] = useState('');
  const [accountId, setAccountId] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [recoveryCodeInput, setRecoveryCodeInput] = useState('');
  const [recoveryEmailInput, setRecoveryEmailInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [createdPayload, setCreatedPayload] = useState<{
    accountId: string;
    recoveryCode: string;
    user: UserProfile;
    settings: UserSettings;
  } | null>(null);
  const [copiedField, setCopiedField] = useState<'id' | 'rec' | null>(null);

  const copyText = async (text: string, field: 'id' | 'rec') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      // ignore
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (fullName.trim().length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const detectedTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      const data = await apiRequest<{
        accountId: string;
        recoveryCode: string;
        sessionToken: string;
        user: UserProfile;
        settings: UserSettings;
      }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          fullName: fullName.trim(),
          password,
          confirmPassword,
          timezone: detectedTz,
          joinRef: joinRefFromUrl || undefined,
        }),
      });
      setMemoryToken(data.sessionToken);
      setCreatedPayload({
        accountId: data.accountId,
        recoveryCode: data.recoveryCode,
        user: data.user,
        settings: data.settings,
      });
      setMode('created');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!accountId.trim() || !password) {
      setError('Please enter your Account ID and password.');
      return;
    }
    setLoading(true);
    try {
      const data = await apiRequest<{
        sessionToken: string;
        user: UserProfile;
        settings: UserSettings;
      }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          accountId: accountId.trim(),
          password,
        }),
      });
      setMemoryToken(data.sessionToken);
      onAuthenticated(data.user, data.settings);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRecover = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (password.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const data = await apiRequest<{
        success: boolean;
        newRecoveryCode: string;
        message: string;
      }>('/api/auth/recover', {
        method: 'POST',
        body: JSON.stringify({
          accountId: accountId.trim(),
          recoveryCode: recoveryCodeInput.trim(),
          recoveryEmail: recoveryEmailInput.trim() || undefined,
          newPassword: password,
          confirmPassword,
        }),
      });
      setSuccessMsg(
        `Password updated. Your new Recovery Code is ${data.newRecoveryCode} — save it before signing in.`
      );
      setPassword('');
      setConfirmPassword('');
      setRecoveryCodeInput('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Account recovery failed.');
    } finally {
      setLoading(false);
    }
  };

  const [googleLoading, setGoogleLoading] = useState(false);

  const handleGoogleSignIn = async () => {
    setError(null);
    setSuccessMsg(null);
    setGoogleLoading(true);
    try {
      const { idToken } = await signInWithGooglePopup();
      const detectedTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      const data = await apiRequest<{
        sessionToken: string;
        user: UserProfile;
        settings: UserSettings;
      }>('/api/auth/google', {
        method: 'POST',
        body: JSON.stringify({
          idToken,
          timezone: detectedTz,
          joinRef: joinRefFromUrl || undefined,
        }),
      });
      setMemoryToken(data.sessionToken);
      onAuthenticated(data.user, data.settings);
    } catch (err: unknown) {
      const code = (err as { code?: string } | null)?.code;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setError('Google sign-in was cancelled. Try again whenever you are ready.');
      } else if (code === 'auth/popup-blocked') {
        setError('Your browser blocked the Google sign-in popup. Allow popups for this site or use Account ID sign-in.');
      } else {
        setError(err instanceof Error ? err.message : 'Google sign-in failed.');
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-zinc-800">
          <h2 id="auth-modal-title" className="font-display text-lg font-bold text-slate-900 dark:text-zinc-100">
            {mode === 'register' && 'Create your actual app account'}
            {mode === 'login' && 'Sign in to Freshness Pocket Keeper'}
            {mode === 'recover' && 'Recover account access'}
            {mode === 'created' && 'Save your Account ID & Recovery Code'}
          </h2>
          {mode !== 'created' && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close authentication modal"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        <div className="p-6">
          {inviteCodeFromUrl && mode !== 'created' && (
            <div className="mb-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 p-3 text-xs text-emerald-900 dark:text-emerald-200">
              You have a Family Connect invitation waiting. Sign in or create an account to accept it automatically.
            </div>
          )}

          {joinRefFromUrl && !inviteCodeFromUrl && mode === 'register' && (
            <div className="mb-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 p-3 text-xs text-emerald-900 dark:text-emerald-200">
              Member sign-up link applied (<span className="font-mono font-semibold">{joinRefFromUrl}</span>). Create your account with a 6+ character password.
            </div>
          )}

          {error && (
            <div className="mb-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 p-3 text-sm text-rose-800 dark:text-rose-200">
              {error}
            </div>
          )}

          {successMsg && (
            <div className="mb-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 p-3 text-sm text-emerald-900 dark:text-emerald-200">
              {successMsg}
            </div>
          )}

          {mode === 'created' && createdPayload && (
            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-4">
                <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <p className="text-sm text-emerald-950 dark:text-emerald-100 leading-relaxed">
                  Welcome, <strong>{createdPayload.user.fullName}</strong>. No email or phone number was required. Use your unique Account ID below whenever you sign in.
                </p>
              </div>

              <div className="space-y-3">
                <div className="rounded-xl border border-slate-200 dark:border-zinc-700 p-3.5 bg-slate-50 dark:bg-zinc-950">
                  <div className="text-xs text-slate-500 dark:text-zinc-400">Your Unique Account ID</div>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <code className="font-mono text-lg font-semibold tracking-wide text-slate-900 dark:text-zinc-100 tabular-nums">
                      {createdPayload.accountId}
                    </code>
                    <button
                      type="button"
                      onClick={() => copyText(createdPayload.accountId, 'id')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-700"
                    >
                      {copiedField === 'id' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedField === 'id' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 p-3.5 bg-amber-50/60 dark:bg-amber-950/20">
                  <div className="text-xs font-medium text-amber-900 dark:text-amber-300">
                    One-Time Account Recovery Code
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <code className="font-mono text-sm font-semibold text-slate-900 dark:text-zinc-100 tabular-nums">
                      {createdPayload.recoveryCode}
                    </code>
                    <button
                      type="button"
                      onClick={() => copyText(createdPayload.recoveryCode, 'rec')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-white dark:bg-zinc-800 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-zinc-200 hover:bg-amber-50"
                    >
                      {copiedField === 'rec' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedField === 'rec' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <p className="mt-2 text-xs text-amber-900/80 dark:text-amber-200/80 leading-relaxed">
                    Because no email or phone number is collected at sign-up, this Recovery Code is the only way to reset a forgotten password unless you optionally configure a recovery email inside Settings later.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onAuthenticated(createdPayload.user, createdPayload.settings)}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 transition-colors cursor-pointer"
              >
                Continue to Workspace
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}

          {(mode === 'register' || mode === 'login') && (
            <div className="mb-5">
              <button
                type="button"
                onClick={() => void handleGoogleSignIn()}
                disabled={loading || googleLoading}
                className="w-full inline-flex items-center justify-center gap-2.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-4 py-2.5 text-sm font-semibold text-slate-800 dark:text-zinc-100 hover:bg-slate-50 dark:hover:bg-zinc-800 disabled:opacity-60 transition-colors cursor-pointer"
              >
                <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                {googleLoading ? 'Connecting to Google...' : 'Continue with Google'}
              </button>

              <div className="relative my-4 flex items-center">
                <div className="grow border-t border-slate-200 dark:border-zinc-800" />
                <span className="mx-3 shrink-0 text-xs text-slate-400 dark:text-zinc-500">
                  or use Account ID &amp; Password
                </span>
                <div className="grow border-t border-slate-200 dark:border-zinc-800" />
              </div>
            </div>
          )}

          {mode === 'register' && (
            <form onSubmit={handleRegister} className="space-y-4">
              <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
                No email address or phone number required. We will generate a unique Account ID for you automatically.
              </p>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-zinc-200 mb-1.5">
                  Full name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Meera Sharma"
                  className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-zinc-200 mb-1.5">
                  Password (min 6 characters)
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 py-2.5 pr-10 text-sm text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-zinc-200 mb-1.5">
                  Confirm password
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 transition-colors cursor-pointer"
              >
                {loading ? 'Creating account...' : 'Create Account'}
              </button>

              <div className="pt-2 text-center text-sm text-slate-600 dark:text-zinc-400">
                Already have an Account ID?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setMode('login');
                  }}
                  className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  Sign in
                </button>
              </div>
            </form>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-zinc-200 mb-1.5">
                  Unique Account ID
                </label>
                <input
                  type="text"
                  required
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  placeholder="e.g. FPK-4829-ABC"
                  className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 py-2.5 font-mono text-sm text-slate-900 dark:text-zinc-100 uppercase focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-sm font-medium text-slate-700 dark:text-zinc-200">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setMode('recover');
                    }}
                    className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 py-2.5 pr-10 text-sm text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 transition-colors cursor-pointer"
              >
                {loading ? 'Signing in...' : 'Sign In'}
              </button>

              <div className="pt-2 text-center text-sm text-slate-600 dark:text-zinc-400">
                New to Freshness Pocket Keeper?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setMode('register');
                  }}
                  className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  Create an account
                </button>
              </div>
            </form>
          )}

          {mode === 'recover' && (
            <form onSubmit={handleRecover} className="space-y-4">
              <div className="flex items-start gap-2.5 rounded-xl bg-slate-100 dark:bg-zinc-800 p-3 text-xs text-slate-700 dark:text-zinc-300 leading-relaxed">
                <KeyRound className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  Because we do not require phone numbers or emails at sign-up, account recovery requires your Account ID and Recovery Code (plus your optional recovery email if configured).
                </span>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-zinc-200 mb-1">
                  Account ID
                </label>
                <input
                  type="text"
                  required
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  placeholder="FPK-XXXX-XXX"
                  className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 py-2 font-mono text-sm uppercase"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-zinc-200 mb-1">
                  Recovery Code
                </label>
                <input
                  type="text"
                  required
                  value={recoveryCodeInput}
                  onChange={(e) => setRecoveryCodeInput(e.target.value)}
                  placeholder="REC-XXXX-XXXX-XXXX"
                  className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 py-2 font-mono text-sm uppercase"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-zinc-200 mb-1">
                  Configured Recovery Email (if set)
                </label>
                <input
                  type="email"
                  value={recoveryEmailInput}
                  onChange={(e) => setRecoveryEmailInput(e.target.value)}
                  placeholder="Optional"
                  className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-zinc-200 mb-1">
                  New Password (min 6 characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-zinc-200 mb-1">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 py-2 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
              >
                {loading ? 'Resetting password...' : 'Reset Password'}
              </button>

              <div className="text-center text-sm">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setSuccessMsg(null);
                    setMode('login');
                  }}
                  className="text-emerald-700 dark:text-emerald-400 font-medium hover:underline cursor-pointer"
                >
                  Back to Sign In
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
