import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Mail,
  Lock,
  User,
  Eye,
  EyeOff,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  Loader2,
  KeyRound,
  ShieldCheck
} from 'lucide-react';
import {
  getSavedAccounts,
  loginCloudEmail,
  registerCloudEmail,
  removeSavedAccount,
  resendSignupOtp,
  SavedAccountEntry,
  sendPasswordResetOtp,
  syncGoogleUserToCloud,
  verifyResetOtpAndChangePassword,
  verifySignupOtp
} from '../../services/cloudService';
import { usePlayerStore } from '../../store/usePlayerStore';
import { getThemeBloomColor, isCoverDrivenTheme } from '../../utils/themeColors';

type AuthMode = 'login' | 'register' | 'verify-signup' | 'forgot' | 'verify-reset';

function parseAuthError(err: any): { code?: string; message: string } {
  let raw = String(err?.message || err || 'Ошибка авторизации');
  raw = raw.replace(/^Error invoking remote method '[^']+':\s*(Error:\s*)?/i, '').trim();
  if (raw.startsWith('GOOGLE_NOT_REGISTERED:')) {
    return { code: 'GOOGLE_NOT_REGISTERED', message: raw.slice('GOOGLE_NOT_REGISTERED:'.length) };
  }
  if (raw.startsWith('GOOGLE_ALREADY_EXISTS:')) {
    return { code: 'GOOGLE_ALREADY_EXISTS', message: raw.slice('GOOGLE_ALREADY_EXISTS:'.length) };
  }
  if (raw.startsWith('OTP_REQUIRED:')) {
    return { code: 'OTP_REQUIRED', message: raw.slice('OTP_REQUIRED:'.length) };
  }
  return { message: raw };
}

function bloomRgba(color: string | null | undefined, alpha: number): string {
  const a = Math.max(0, Math.min(1, alpha));
  if (!color) return `rgba(139, 92, 246, ${a})`;
  const rgb = color.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgb) return `rgba(${rgb[1]}, ${rgb[2]}, ${rgb[3]}, ${a})`;
  const hex = color.replace('#', '').trim();
  if (/^[0-9a-f]{6}$/i.test(hex)) {
    return `rgba(${parseInt(hex.slice(0, 2), 16)}, ${parseInt(hex.slice(2, 4), 16)}, ${parseInt(hex.slice(4, 6), 16)}, ${a})`;
  }
  return `rgba(139, 92, 246, ${a})`;
}

export const AuthModal: React.FC = () => {
  const {
    authModalOpen,
    authModalMode,
    closeAuthModal,
    setUser,
    switchAccount,
    setToast,
    settings,
    coverBloomColor
  } = usePlayerStore();

  const [mode, setMode] = useState<AuthMode>(authModalMode);
  const [savedAccounts, setSavedAccounts] = useState<SavedAccountEntry[]>(() => getSavedAccounts());

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [showPass, setShowPass] = useState(false);

  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const isLightTheme = settings.theme === 'pure-white' || settings.theme.startsWith('white-');
  const coverDriven = isCoverDrivenTheme(settings.theme);
  const bloomColor = coverDriven
    ? coverBloomColor || '#8B5CF6'
    : getThemeBloomColor(settings.theme, settings.customTheme) || '#8B5CF6';

  useEffect(() => {
    if (authModalOpen) {
      setMode(authModalMode);
      setErrorMsg(null);
      setInfoMsg(null);
      setOtpCode('');
      setSavedAccounts(getSavedAccounts());
    }
  }, [authModalOpen, authModalMode]);

  useEffect(() => {
    if (!authModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy && !googleBusy) closeAuthModal();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [authModalOpen, busy, googleBusy, closeAuthModal]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = window.setTimeout(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [resendCooldown]);

  const anyBusy = busy || googleBusy;

  const handleQuickLogin = async (acc: SavedAccountEntry) => {
    if (anyBusy) return;
    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const ok = await switchAccount(acc);
      if (ok) {
        closeAuthModal();
      } else {
        setEmail(acc.email);
        setMode('login');
        setInfoMsg(`Сессия истекла — введите пароль для ${acc.email}`);
      }
    } finally {
      setBusy(false);
    }
  };

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setErrorMsg(null);
    setInfoMsg(null);
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!window.norzi || anyBusy) return;
    setErrorMsg(null);
    setInfoMsg(null);

    if (mode === 'register') {
      if (password.length < 6) {
        setErrorMsg('Пароль должен содержать минимум 6 символов');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('Пароли не совпадают');
        return;
      }
    }

    setBusy(true);
    try {
      let account;
      try {
        account =
          mode === 'register'
            ? await registerCloudEmail(email.trim(), password, name.trim())
            : await loginCloudEmail(email.trim(), password);
      } catch (cloudErr: any) {
        const parsed = parseAuthError(cloudErr);
        if (parsed.code === 'OTP_REQUIRED') {
          setMode('verify-signup');
          setInfoMsg(parsed.message);
          setOtpCode('');
          setResendCooldown(30);
          return;
        }
        const msg = String(cloudErr?.message || '');
        if (msg.toLowerCase().includes('failed to fetch') || msg.toLowerCase().includes('network')) {
          account =
            mode === 'register'
              ? await window.norzi.authRegisterEmail(email.trim(), password, name.trim())
              : await window.norzi.authLoginEmail(email.trim(), password);
        } else {
          throw cloudErr;
        }
      }
      setUser(account);
      setPassword('');
      setConfirmPassword('');
      closeAuthModal();
      setToast(
        mode === 'register'
          ? `Аккаунт создан! Добро пожаловать, ${account.displayName}`
          : `С возвращением, ${account.displayName}!`
      );
    } catch (err: any) {
      setErrorMsg(parseAuthError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifySignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (anyBusy) return;
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      const account = await verifySignupOtp(email.trim(), otpCode.trim(), name.trim());
      setUser(account);
      setPassword('');
      setConfirmPassword('');
      setOtpCode('');
      closeAuthModal();
      setToast(`Почта подтверждена! Добро пожаловать, ${account.displayName}`);
    } catch (err: any) {
      setErrorMsg(parseAuthError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const handleResendSignup = async () => {
    if (anyBusy || resendCooldown > 0) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      await resendSignupOtp(email.trim());
      setInfoMsg('Новый код отправлен на вашу почту.');
      setResendCooldown(30);
    } catch (err: any) {
      setErrorMsg(parseAuthError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const handleForgotSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (anyBusy) return;
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      await sendPasswordResetOtp(email.trim());
      setMode('verify-reset');
      setOtpCode('');
      setPassword('');
      setConfirmPassword('');
      setInfoMsg('Код для сброса пароля отправлен на вашу почту.');
    } catch (err: any) {
      setErrorMsg(parseAuthError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (anyBusy) return;
    setErrorMsg(null);
    setInfoMsg(null);
    if (password.length < 6) {
      setErrorMsg('Новый пароль должен содержать минимум 6 символов');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Пароли не совпадают');
      return;
    }
    setBusy(true);
    try {
      const account = await verifyResetOtpAndChangePassword(email.trim(), otpCode.trim(), password);
      setUser(account);
      setPassword('');
      setConfirmPassword('');
      setOtpCode('');
      closeAuthModal();
      setToast('Пароль изменён! Вы вошли в аккаунт.');
    } catch (err: any) {
      setErrorMsg(parseAuthError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleAuth = async () => {
    if (!window.norzi || anyBusy) return;
    const gMode = mode === 'register' ? 'register' : 'login';
    setErrorMsg(null);
    setInfoMsg(null);
    setGoogleBusy(true);
    try {
      const localGoogle = await window.norzi.authGoogleSignIn(gMode);
      try {
        const finalAccount = await syncGoogleUserToCloud(
          localGoogle.email,
          localGoogle.displayName,
          localGoogle.avatarUrl,
          (localGoogle as any).idToken
        );
        setUser(finalAccount);
        closeAuthModal();
        setToast(`Вход через Google: ${finalAccount.displayName}`);
      } catch (cloudErr: any) {
        const parsed = parseAuthError(cloudErr);
        if (parsed.code === 'OTP_REQUIRED') {
          setEmail(localGoogle.email);
          setName(localGoogle.displayName);
          setMode('verify-signup');
          setInfoMsg(parsed.message);
          setOtpCode('');
          setResendCooldown(30);
          return;
        }
        throw cloudErr;
      }
    } catch (err: any) {
      setErrorMsg(parseAuthError(err).message);
    } finally {
      setGoogleBusy(false);
    }
  };

  const inputCls = isLightTheme
    ? 'w-full h-11 pl-10 pr-3.5 rounded-2xl bg-black/[0.04] hover:bg-black/[0.06] focus:bg-white border border-black/[0.10] focus:border-black/35 text-sm text-zinc-950 placeholder:text-zinc-500 focus:outline-none transition-all'
    : 'w-full h-11 pl-10 pr-3.5 rounded-2xl bg-white/[0.045] hover:bg-white/[0.07] focus:bg-white/[0.08] border border-white/[0.09] focus:border-white/30 text-sm text-white placeholder:text-zinc-500 focus:outline-none transition-all';

  const headingCls = isLightTheme ? 'text-zinc-950' : 'text-white';
  const subCls = isLightTheme ? 'text-zinc-600' : 'text-zinc-400';

  return (
    <AnimatePresence>
      {authModalOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={() => !anyBusy && closeAuthModal()}
          className="fixed inset-0 z-[120] bg-black/72 backdrop-blur-xl flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={{ type: 'spring', stiffness: 360, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            style={{
              boxShadow: isLightTheme
                ? `0 28px 80px rgba(0,0,0,0.18), 0 0 48px ${bloomRgba(bloomColor, 0.14)}`
                : `0 32px 96px rgba(0,0,0,0.82), 0 0 56px ${bloomRgba(bloomColor, 0.18)}`
            }}
            className={`relative w-full max-w-[432px] rounded-[30px] border p-7 sm:p-8 overflow-hidden ${
              isLightTheme
                ? 'bg-[#f8f9fb]/95 border-black/[0.10]'
                : 'bg-[#0b0b11]/95 border-white/[0.11]'
            }`}
          >
            {/* Subtle top ambient bloom */}
            <div
              aria-hidden="true"
              style={{
                background: `radial-gradient(ellipse 75% 65% at 50% 0%, ${bloomRgba(bloomColor, isLightTheme ? 0.18 : 0.30)} 0%, transparent 72%)`
              }}
              className="pointer-events-none absolute inset-x-0 top-0 h-44"
            />

            {/* Close button */}
            <button
              type="button"
              onClick={() => !anyBusy && closeAuthModal()}
              className={`absolute top-5 right-5 w-8 h-8 rounded-xl flex items-center justify-center transition-colors z-10 cursor-pointer ${
                isLightTheme
                  ? 'bg-black/[0.05] hover:bg-black/[0.12] text-zinc-600 hover:text-zinc-950'
                  : 'bg-white/[0.06] hover:bg-white/[0.14] text-zinc-400 hover:text-white'
              }`}
              title="Закрыть"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="relative z-10">
              {/* Brand header */}
              <div className="flex items-center gap-2.5 mb-3">
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center border ${
                    isLightTheme
                      ? 'bg-zinc-950 text-white border-black/10'
                      : 'bg-white/[0.08] text-white border-white/15'
                  }`}
                >
                  <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none">
                    <path
                      d="M4 9.5C6.5 6.5 9.5 6.5 12 9.5C14.5 12.5 17.5 12.5 20 9.5"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    />
                    <path
                      d="M4 15C6.5 12 9.5 12 12 15C14.5 18 17.5 18 20 15"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>
                <span
                  style={{ fontFamily: "'Druk Wide Bold', sans-serif" }}
                  className={`text-xs tracking-[0.14em] uppercase ${headingCls}`}
                >
                  NORZIFY
                </span>
              </div>

              <h2 className={`text-[22px] font-bold tracking-tight leading-tight ${headingCls}`}>
                {mode === 'login' && 'С возвращением'}
                {mode === 'register' && 'Создать аккаунт'}
                {mode === 'verify-signup' && 'Подтвердите почту'}
                {mode === 'forgot' && 'Восстановление пароля'}
                {mode === 'verify-reset' && 'Придумайте новый пароль'}
              </h2>
              <p className={`text-xs mt-1.5 leading-relaxed ${subCls}`}>
                {mode === 'login' && 'Войдите через Google или почту, чтобы синхронизировать медиатеку и профиль.'}
                {mode === 'register' && 'Единый облачный профиль для плейлистов, статистики и друзей.'}
                {mode === 'verify-signup' && `Мы отправили 6-значный код на ${email}.`}
                {mode === 'forgot' && 'Укажите почту аккаунта — отправим код для сброса пароля.'}
                {mode === 'verify-reset' && `Введите код из письма (${email}) и новый пароль.`}
              </p>

              {/* Saved Accounts Quick Switch */}
              {(mode === 'login' || mode === 'register') && savedAccounts.length > 0 && (
                <div className="mt-4 space-y-2">
                  <div className={`text-[10px] font-semibold uppercase tracking-wider ${subCls}`}>
                    Быстрый вход
                  </div>
                  <div className="space-y-1.5 max-h-32 overflow-y-auto pr-0.5">
                    {savedAccounts.map((acc) => (
                      <div
                        key={acc.id}
                        className={`group flex items-center gap-2.5 p-2 rounded-2xl border transition-all ${
                          isLightTheme
                            ? 'bg-black/[0.03] hover:bg-black/[0.06] border-black/[0.08]'
                            : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/[0.08] hover:border-white/18'
                        }`}
                      >
                        <button
                          type="button"
                          disabled={anyBusy}
                          onClick={() => handleQuickLogin(acc)}
                          className="flex items-center gap-2.5 flex-1 min-w-0 text-left cursor-pointer disabled:opacity-50"
                        >
                          <div className="w-8 h-8 rounded-full overflow-hidden bg-zinc-900 border border-white/15 shrink-0 flex items-center justify-center">
                            {acc.avatarUrl ? (
                              <img src={acc.avatarUrl} alt={acc.displayName} className="w-full h-full object-cover" />
                            ) : (
                              <User className="w-4 h-4 text-zinc-400" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className={`text-xs font-semibold truncate ${headingCls}`}>{acc.displayName}</div>
                            <div className={`text-[10.5px] truncate ${subCls}`}>
                              @{acc.username} · {acc.provider === 'google' ? 'Google' : acc.email}
                            </div>
                          </div>
                          <ArrowRight className={`w-3.5 h-3.5 shrink-0 mr-1 transition-transform group-hover:translate-x-0.5 ${subCls}`} />
                        </button>
                        <button
                          type="button"
                          disabled={anyBusy}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSavedAccounts(removeSavedAccount(acc.id));
                          }}
                          title="Удалить из списка"
                          className="w-6 h-6 rounded-lg hover:bg-white/10 text-zinc-500 hover:text-rose-400 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Animated Mode Switcher */}
              {(mode === 'login' || mode === 'register') && (
                <div
                  className={`relative grid grid-cols-2 p-1 rounded-2xl border mt-5 ${
                    isLightTheme
                      ? 'bg-black/[0.05] border-black/[0.08]'
                      : 'bg-white/[0.05] border-white/[0.09]'
                  }`}
                >
                  {(['login', 'register'] as const).map((tab) => {
                    const active = mode === tab;
                    return (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => switchMode(tab)}
                        className={`relative z-10 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                          active
                            ? isLightTheme
                              ? 'text-white'
                              : 'text-black'
                            : isLightTheme
                              ? 'text-zinc-600 hover:text-zinc-950'
                              : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="norzify-auth-tab-pill"
                            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            className={`absolute inset-0 rounded-xl -z-10 shadow-sm ${
                              isLightTheme ? 'bg-zinc-950' : 'bg-white'
                            }`}
                          />
                        )}
                        {tab === 'login' ? 'Вход' : 'Регистрация'}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Info / Error banners */}
              <AnimatePresence>
                {infoMsg && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className="mt-4 p-3 rounded-2xl bg-emerald-500/12 border border-emerald-500/30 text-xs text-emerald-300 flex items-start gap-2.5"
                  >
                    <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <div className="flex-1 leading-relaxed">{infoMsg}</div>
                  </motion.div>
                )}
              </AnimatePresence>

              <AnimatePresence>
                {errorMsg && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className="mt-4 p-3 rounded-2xl bg-rose-500/12 border border-rose-500/30 text-xs text-rose-200 flex items-start gap-2.5"
                  >
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <div className="flex-1 leading-relaxed">{errorMsg}</div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Login / Register Main Flow */}
              {(mode === 'login' || mode === 'register') && (
                <>
                  <div className="mt-4">
                    <motion.button
                      type="button"
                      whileHover={{ scale: anyBusy ? 1 : 1.01 }}
                      whileTap={{ scale: anyBusy ? 1 : 0.985 }}
                      disabled={anyBusy}
                      onClick={handleGoogleAuth}
                      className={`w-full h-11 rounded-2xl disabled:opacity-60 font-semibold text-xs flex items-center justify-center gap-2.5 transition-colors shadow-md cursor-pointer ${
                        isLightTheme
                          ? 'bg-zinc-950 text-white hover:bg-zinc-800'
                          : 'bg-white text-black hover:bg-zinc-200'
                      }`}
                    >
                      {googleBusy ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <svg className="w-4 h-4" viewBox="0 0 24 24">
                          <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                          <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                          <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                          <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                        </svg>
                      )}
                      <span>{googleBusy ? 'Ожидание Google...' : 'Продолжить через Google'}</span>
                    </motion.button>
                  </div>

                  <div className={`flex items-center gap-3 my-4 text-[10px] font-medium uppercase tracking-widest ${subCls}`}>
                    <div className={`flex-1 h-px ${isLightTheme ? 'bg-black/[0.08]' : 'bg-white/[0.08]'}`} />
                    <span>или по почте</span>
                    <div className={`flex-1 h-px ${isLightTheme ? 'bg-black/[0.08]' : 'bg-white/[0.08]'}`} />
                  </div>

                  <form onSubmit={handleEmailSubmit} className="space-y-2.5">
                    {mode === 'register' && (
                      <div className="relative">
                        <User className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 ${subCls}`} />
                        <input
                          type="text"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Никнейм"
                          className={inputCls}
                        />
                      </div>
                    )}

                    <div className="relative">
                      <Mail className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 ${subCls}`} />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="Электронная почта"
                        className={inputCls}
                      />
                    </div>

                    <div className="relative">
                      <Lock className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 ${subCls}`} />
                      <input
                        type={showPass ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Пароль (от 6 символов)"
                        className={`${inputCls} pr-10`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass((v) => !v)}
                        className={`absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer ${subCls} hover:opacity-100`}
                      >
                        {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>

                    {mode === 'login' && (
                      <div className="flex justify-end pt-0.5">
                        <button
                          type="button"
                          onClick={() => switchMode('forgot')}
                          className={`text-[11px] font-medium transition-colors cursor-pointer ${subCls} hover:underline`}
                        >
                          Забыли пароль?
                        </button>
                      </div>
                    )}

                    {mode === 'register' && (
                      <div className="relative">
                        <Lock className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 ${subCls}`} />
                        <input
                          type={showPass ? 'text' : 'password'}
                          required
                          minLength={6}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Повторите пароль"
                          className={inputCls}
                        />
                      </div>
                    )}

                    <motion.button
                      type="submit"
                      whileTap={{ scale: anyBusy ? 1 : 0.985 }}
                      disabled={anyBusy}
                      className={`w-full h-11 rounded-2xl border disabled:opacity-60 text-xs font-semibold transition-colors mt-1.5 flex items-center justify-center gap-2 cursor-pointer ${
                        isLightTheme
                          ? 'bg-black/[0.07] hover:bg-black/[0.13] border-black/[0.12] text-zinc-950'
                          : 'bg-white/[0.11] hover:bg-white/[0.18] border-white/[0.14] text-white'
                      }`}
                    >
                      {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>{busy ? 'Подождите...' : mode === 'login' ? 'Войти' : 'Создать аккаунт'}</span>
                    </motion.button>
                  </form>
                </>
              )}

              {/* Email Signup 6-Digit OTP Verification */}
              {mode === 'verify-signup' && (
                <form onSubmit={handleVerifySignup} className="mt-5 space-y-3.5">
                  <div className="relative">
                    <KeyRound className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 ${subCls}`} />
                    <input
                      type="text"
                      inputMode="numeric"
                      autoFocus
                      required
                      maxLength={8}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/[^0-9]/g, ''))}
                      placeholder="000000"
                      className={`${inputCls} text-center font-mono text-base font-bold tracking-[0.42em] pl-10 pr-10`}
                    />
                  </div>
                  <motion.button
                    type="submit"
                    whileTap={{ scale: 0.985 }}
                    disabled={anyBusy || otpCode.trim().length < 6}
                    className={`w-full h-11 rounded-2xl disabled:opacity-50 text-xs font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer ${
                      isLightTheme
                        ? 'bg-zinc-950 text-white hover:bg-zinc-800'
                        : 'bg-white text-black hover:bg-zinc-200'
                    }`}
                  >
                    {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{busy ? 'Проверка...' : 'Подтвердить и войти'}</span>
                  </motion.button>
                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={() => switchMode('register')}
                      className={`inline-flex items-center gap-1 text-[11px] cursor-pointer ${subCls} hover:opacity-100`}
                    >
                      <ArrowLeft className="w-3 h-3" /> Назад
                    </button>
                    <button
                      type="button"
                      disabled={anyBusy || resendCooldown > 0}
                      onClick={handleResendSignup}
                      className={`text-[11px] font-medium cursor-pointer disabled:opacity-45 ${headingCls} hover:underline underline-offset-2`}
                    >
                      {resendCooldown > 0 ? `Повторить через ${resendCooldown}с` : 'Отправить код снова'}
                    </button>
                  </div>
                </form>
              )}

              {/* Forgot Password */}
              {mode === 'forgot' && (
                <form onSubmit={handleForgotSend} className="mt-5 space-y-3">
                  <div className="relative">
                    <Mail className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 ${subCls}`} />
                    <input
                      type="email"
                      autoFocus
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Электронная почта аккаунта"
                      className={inputCls}
                    />
                  </div>
                  <motion.button
                    type="submit"
                    whileTap={{ scale: 0.985 }}
                    disabled={anyBusy}
                    className={`w-full h-11 rounded-2xl disabled:opacity-60 text-xs font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer ${
                      isLightTheme
                        ? 'bg-zinc-950 text-white hover:bg-zinc-800'
                        : 'bg-white text-black hover:bg-zinc-200'
                    }`}
                  >
                    {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{busy ? 'Отправка...' : 'Отправить код на почту'}</span>
                  </motion.button>
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className={`w-full py-1.5 inline-flex items-center justify-center gap-1 text-[11px] cursor-pointer ${subCls} hover:opacity-100`}
                  >
                    <ArrowLeft className="w-3 h-3" /> Вернуться ко входу
                  </button>
                </form>
              )}

              {/* Verify Reset Password */}
              {mode === 'verify-reset' && (
                <form onSubmit={handleVerifyReset} className="mt-5 space-y-2.5">
                  <div className="relative">
                    <KeyRound className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 ${subCls}`} />
                    <input
                      type="text"
                      inputMode="numeric"
                      autoFocus
                      required
                      maxLength={8}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/[^0-9]/g, ''))}
                      placeholder="Код из письма"
                      className={`${inputCls} font-mono tracking-[0.25em]`}
                    />
                  </div>
                  <div className="relative">
                    <Lock className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 ${subCls}`} />
                    <input
                      type={showPass ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Новый пароль (от 6 символов)"
                      className={`${inputCls} pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      className={`absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer ${subCls}`}
                    >
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 ${subCls}`} />
                    <input
                      type={showPass ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Повторите новый пароль"
                      className={inputCls}
                    />
                  </div>
                  <motion.button
                    type="submit"
                    whileTap={{ scale: 0.985 }}
                    disabled={anyBusy}
                    className={`w-full h-11 rounded-2xl disabled:opacity-60 text-xs font-semibold transition-colors mt-1 flex items-center justify-center gap-2 cursor-pointer ${
                      isLightTheme
                        ? 'bg-zinc-950 text-white hover:bg-zinc-800'
                        : 'bg-white text-black hover:bg-zinc-200'
                    }`}
                  >
                    {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{busy ? 'Сохранение...' : 'Сбросить пароль и войти'}</span>
                  </motion.button>
                </form>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
