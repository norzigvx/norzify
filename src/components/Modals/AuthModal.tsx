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
import {
  getSolidThemePalette,
  getThemeBloomColor,
  isCoverDrivenTheme,
  isLightThemeId,
  isNoBloomTheme
} from '../../utils/themeColors';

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
  const [switchingId, setSwitchingId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [showPass, setShowPass] = useState(false);

  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockUntil, setLockUntil] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const isLightTheme = isLightThemeId(settings.theme);
  const noBloom = isNoBloomTheme(settings.theme);
  const solidPal = getSolidThemePalette(settings.theme);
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

  const anyBusy = busy || googleBusy || Boolean(switchingId);

  const handleQuickLogin = async (acc: SavedAccountEntry) => {
    if (anyBusy) return;
    setSwitchingId(acc.id);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const ok = await switchAccount(acc);
      if (ok) {
        closeAuthModal();
      } else {
        setEmail(acc.email);
        setMode('login');
        setInfoMsg(`Сессия завершилась — введите пароль для ${acc.email}`);
      }
    } finally {
      setSwitchingId(null);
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

    if (Date.now() < lockUntil) {
      const left = Math.ceil((lockUntil - Date.now()) / 1000);
      setErrorMsg(`Подождите ${left} сек. перед следующей попыткой`);
      return;
    }

    if (mode === 'register') {
      if (password.length < 6 || password.length > 128) {
        setErrorMsg('Пароль должен содержать от 6 до 128 символов');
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
      setFailedAttempts(0);
      setUser(account);
      setPassword('');
      setConfirmPassword('');
      closeAuthModal();
      setToast(
        mode === 'register'
          ? `Аккаунт создан · Добро пожаловать, ${account.displayName}`
          : `С возвращением, ${account.displayName}`
      );
    } catch (err: any) {
      const nextFails = failedAttempts + 1;
      setFailedAttempts(nextFails);
      if (nextFails >= 5) {
        setLockUntil(Date.now() + 30_000);
        setFailedAttempts(0);
      }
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
      setToast(`Почта подтверждена · Добро пожаловать, ${account.displayName}`);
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
    if (password.length < 6 || password.length > 128) {
      setErrorMsg('Новый пароль должен содержать от 6 до 128 символов');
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
      setToast('Пароль изменён · Вы вошли в аккаунт');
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

  const modalBg = noBloom
    ? solidPal.modalBg
    : isLightTheme
      ? 'rgba(250, 250, 252, 0.96)'
      : 'rgba(13, 13, 18, 0.95)';

  const fieldBg = noBloom
    ? solidPal.modalCard
    : isLightTheme
      ? 'rgba(0, 0, 0, 0.045)'
      : 'rgba(255, 255, 255, 0.055)';

  const headingCls = isLightTheme ? 'text-zinc-950' : 'text-white';
  const subCls = isLightTheme ? 'text-zinc-500' : 'text-zinc-400';

  const inputCls = `w-full h-12 pl-11 pr-4 rounded-2xl text-[14px] font-medium focus:outline-none transition-all ${
    isLightTheme
      ? 'text-zinc-950 placeholder:text-zinc-400 focus:ring-2 focus:ring-zinc-950/15'
      : 'text-white placeholder:text-zinc-500 focus:ring-2 focus:ring-white/20'
  }`;

  const primaryBtnStyle = noBloom
    ? { backgroundColor: solidPal.btnBg, color: solidPal.btnText }
    : isLightTheme
      ? { backgroundColor: '#111114', color: '#ffffff' }
      : { backgroundColor: '#ffffff', color: '#09090b' };

  const visibleAccounts = savedAccounts.slice(0, 6);

  return (
    <AnimatePresence>
      {authModalOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={() => !anyBusy && closeAuthModal()}
          className="fixed inset-0 z-[120] bg-black/70 backdrop-blur-xl flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: modalBg,
              boxShadow: noBloom
                ? '0 28px 80px rgba(0, 0, 0, 0.65)'
                : isLightTheme
                  ? `0 28px 80px rgba(0, 0, 0, 0.16), 0 0 54px ${bloomRgba(bloomColor, 0.16)}`
                  : `0 34px 96px rgba(0, 0, 0, 0.85), 0 0 64px ${bloomRgba(bloomColor, 0.22)}`
            }}
            className="relative w-full max-w-[468px] rounded-[30px] p-7 sm:p-8 overflow-hidden"
          >
            {/* Soft ambient top bloom (bloom themes only) */}
            {!noBloom && (
              <div
                aria-hidden="true"
                style={{
                  background: `radial-gradient(ellipse 80% 60% at 50% -10%, ${bloomRgba(bloomColor, isLightTheme ? 0.22 : 0.34)} 0%, transparent 72%)`
                }}
                className="pointer-events-none absolute inset-x-0 top-0 h-44"
              />
            )}

            {/* Close button */}
            <button
              type="button"
              onClick={() => !anyBusy && closeAuthModal()}
              className={`absolute top-5 right-5 w-9 h-9 rounded-full flex items-center justify-center transition-colors z-10 cursor-pointer ${
                isLightTheme
                  ? 'bg-black/[0.06] hover:bg-black/[0.12] text-zinc-600 hover:text-zinc-950'
                  : 'bg-white/[0.07] hover:bg-white/[0.14] text-zinc-400 hover:text-white'
              }`}
              title="Закрыть"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="relative z-10">
              {/* Clean Editorial Header */}
              <div className="flex items-center gap-3 mb-5">
                <div
                  style={primaryBtnStyle}
                  className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0"
                >
                  <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none">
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
                <div className="min-w-0">
                  <h2 className={`text-[22px] font-bold tracking-tight leading-tight ${headingCls}`}>
                    {mode === 'login' && 'Вход в Norzify'}
                    {mode === 'register' && 'Новый аккаунт'}
                    {mode === 'verify-signup' && 'Подтвердите почту'}
                    {mode === 'forgot' && 'Сброс пароля'}
                    {mode === 'verify-reset' && 'Новый пароль'}
                  </h2>
                  <p className={`text-[13px] mt-0.5 leading-snug ${subCls}`}>
                    {mode === 'login' && 'Облачный профиль, плейлисты и синхронизация'}
                    {mode === 'register' && 'Создайте профиль за пару секунд'}
                    {mode === 'verify-signup' && `Код отправлен на ${email}`}
                    {mode === 'forgot' && 'Отправим код для восстановления на почту'}
                    {mode === 'verify-reset' && `Код из письма для ${email}`}
                  </p>
                </div>
              </div>

              {/* Saved Accounts Picker — Clean Grid, ZERO Scrollbar */}
              {(mode === 'login' || mode === 'register') && visibleAccounts.length > 0 && (
                <div className="mb-5 space-y-2.5">
                  <div className={`text-[12px] font-semibold ${subCls}`}>Сохранённые аккаунты</div>
                  <div
                    className={`grid gap-2 ${
                      visibleAccounts.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
                    }`}
                  >
                    {visibleAccounts.map((acc) => {
                      const isSwitching = switchingId === acc.id;
                      const sessionActive = !acc.sessionExpiresAt || Date.now() < acc.sessionExpiresAt;
                      return (
                        <div
                          key={acc.id}
                          style={{ backgroundColor: fieldBg }}
                          className={`group relative flex items-center gap-2.5 p-2.5 rounded-2xl transition-all ${
                            isLightTheme ? 'hover:bg-black/[0.08]' : 'hover:bg-white/[0.10]'
                          }`}
                        >
                          <button
                            type="button"
                            disabled={anyBusy}
                            onClick={() => handleQuickLogin(acc)}
                            className="flex items-center gap-2.5 flex-1 min-w-0 text-left cursor-pointer disabled:opacity-50"
                          >
                            <div className="relative shrink-0">
                              <div className="w-9 h-9 rounded-full overflow-hidden bg-zinc-900 flex items-center justify-center">
                                {acc.avatarUrl ? (
                                  <img
                                    src={acc.avatarUrl}
                                    alt={acc.displayName}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <User className="w-4 h-4 text-zinc-400" />
                                )}
                              </div>
                              {sessionActive && (
                                <span
                                  title="Активная сессия"
                                  className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-[#111116]"
                                />
                              )}
                            </div>
                            <div className="min-w-0 flex-1 pr-3">
                              <div className={`text-[13px] font-semibold truncate leading-tight ${headingCls}`}>
                                {acc.displayName}
                              </div>
                              <div className={`text-[11px] truncate mt-0.5 ${subCls}`}>
                                {isSwitching ? 'Входим...' : `@${acc.username}`}
                              </div>
                            </div>
                          </button>

                          {isSwitching ? (
                            <Loader2 className={`w-3.5 h-3.5 animate-spin shrink-0 ${subCls}`} />
                          ) : (
                            <button
                              type="button"
                              disabled={anyBusy}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSavedAccounts(removeSavedAccount(acc.id));
                              }}
                              title="Убрать из списка"
                              className={`absolute top-1.5 right-1.5 w-5 h-5 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer ${
                                isLightTheme
                                  ? 'hover:bg-black/10 text-zinc-500 hover:text-rose-500'
                                  : 'hover:bg-white/15 text-zinc-400 hover:text-rose-400'
                              }`}
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Smooth Mode Switcher */}
              {(mode === 'login' || mode === 'register') && (
                <div
                  style={{ backgroundColor: fieldBg }}
                  className="relative grid grid-cols-2 p-1 rounded-2xl mb-4"
                >
                  {(['login', 'register'] as const).map((tab) => {
                    const active = mode === tab;
                    return (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => switchMode(tab)}
                        className={`relative z-10 py-2.5 rounded-xl text-[13px] font-semibold transition-colors cursor-pointer ${
                          active
                            ? ''
                            : isLightTheme
                              ? 'text-zinc-500 hover:text-zinc-900'
                              : 'text-zinc-400 hover:text-white'
                        }`}
                        style={active ? { color: primaryBtnStyle.color } : undefined}
                      >
                        {active && (
                          <motion.span
                            layoutId="norzify-auth-tab-pill"
                            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            style={{ backgroundColor: primaryBtnStyle.backgroundColor }}
                            className="absolute inset-0 rounded-xl -z-10"
                          />
                        )}
                        {tab === 'login' ? 'Вход' : 'Регистрация'}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Info / Error Messages */}
              <AnimatePresence>
                {infoMsg && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className="mb-4 px-4 py-3 rounded-2xl bg-emerald-500/14 text-[13px] text-emerald-300 flex items-start gap-2.5"
                  >
                    <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <div className="flex-1 leading-snug">{infoMsg}</div>
                  </motion.div>
                )}
              </AnimatePresence>

              <AnimatePresence>
                {errorMsg && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className={`mb-4 px-4 py-3 rounded-2xl text-[13px] flex items-start gap-2.5 ${
                      isLightTheme ? 'bg-rose-500/12 text-rose-700' : 'bg-rose-500/14 text-rose-200'
                    }`}
                  >
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <div className="flex-1 leading-snug">{errorMsg}</div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Login / Register Form */}
              {(mode === 'login' || mode === 'register') && (
                <div className="space-y-4">
                  <form onSubmit={handleEmailSubmit} className="space-y-2.5">
                    {mode === 'register' && (
                      <div className="relative">
                        <User className={`w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 ${subCls}`} />
                        <input
                          type="text"
                          value={name}
                          maxLength={48}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Никнейм"
                          style={{ backgroundColor: fieldBg }}
                          className={inputCls}
                        />
                      </div>
                    )}

                    <div className="relative">
                      <Mail className={`w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 ${subCls}`} />
                      <input
                        type="email"
                        required
                        maxLength={254}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="Электронная почта"
                        style={{ backgroundColor: fieldBg }}
                        className={inputCls}
                      />
                    </div>

                    <div className="relative">
                      <Lock className={`w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 ${subCls}`} />
                      <input
                        type={showPass ? 'text' : 'password'}
                        required
                        minLength={6}
                        maxLength={128}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Пароль"
                        style={{ backgroundColor: fieldBg }}
                        className={`${inputCls} pr-11`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass((v) => !v)}
                        className={`absolute right-3.5 top-1/2 -translate-y-1/2 p-1 cursor-pointer ${subCls} hover:opacity-100`}
                      >
                        {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>

                    {mode === 'register' && (
                      <div className="relative">
                        <Lock className={`w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 ${subCls}`} />
                        <input
                          type={showPass ? 'text' : 'password'}
                          required
                          minLength={6}
                          maxLength={128}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Повторите пароль"
                          style={{ backgroundColor: fieldBg }}
                          className={inputCls}
                        />
                      </div>
                    )}

                    {mode === 'login' && (
                      <div className="flex justify-end pt-0.5">
                        <button
                          type="button"
                          onClick={() => switchMode('forgot')}
                          className={`text-[12px] font-medium transition-opacity cursor-pointer ${subCls} hover:opacity-100`}
                        >
                          Забыли пароль?
                        </button>
                      </div>
                    )}

                    <motion.button
                      type="submit"
                      whileHover={{ scale: anyBusy ? 1 : 1.01 }}
                      whileTap={{ scale: anyBusy ? 1 : 0.985 }}
                      disabled={anyBusy}
                      style={primaryBtnStyle}
                      className="w-full h-12 rounded-2xl disabled:opacity-60 text-[14px] font-bold transition-opacity mt-1 flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>{busy ? 'Подождите...' : mode === 'login' ? 'Войти' : 'Создать аккаунт'}</span>
                    </motion.button>
                  </form>

                  <div className={`flex items-center gap-3 text-[12px] ${subCls}`}>
                    <div className={`flex-1 h-px ${isLightTheme ? 'bg-black/[0.08]' : 'bg-white/[0.08]'}`} />
                    <span>или</span>
                    <div className={`flex-1 h-px ${isLightTheme ? 'bg-black/[0.08]' : 'bg-white/[0.08]'}`} />
                  </div>

                  <motion.button
                    type="button"
                    whileHover={{ scale: anyBusy ? 1 : 1.01 }}
                    whileTap={{ scale: anyBusy ? 1 : 0.985 }}
                    disabled={anyBusy}
                    onClick={handleGoogleAuth}
                    style={{ backgroundColor: fieldBg }}
                    className={`w-full h-12 rounded-2xl disabled:opacity-60 font-semibold text-[14px] flex items-center justify-center gap-2.5 transition-colors cursor-pointer ${
                      isLightTheme
                        ? 'text-zinc-900 hover:bg-black/[0.08]'
                        : 'text-white hover:bg-white/[0.11]'
                    }`}
                  >
                    {googleBusy ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <svg className="w-4 h-4" viewBox="0 0 24 24">
                        <path
                          fill="#4285F4"
                          d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                        />
                        <path
                          fill="#34A853"
                          d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                        />
                        <path
                          fill="#EA4335"
                          d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                        />
                      </svg>
                    )}
                    <span>{googleBusy ? 'Ожидание Google...' : 'Продолжить через Google'}</span>
                  </motion.button>
                </div>
              )}

              {/* Email Signup OTP Verification */}
              {mode === 'verify-signup' && (
                <form onSubmit={handleVerifySignup} className="space-y-3.5">
                  <div className="relative">
                    <KeyRound className={`w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 ${subCls}`} />
                    <input
                      type="text"
                      inputMode="numeric"
                      autoFocus
                      required
                      maxLength={8}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/[^0-9]/g, ''))}
                      placeholder="Код из письма"
                      style={{ backgroundColor: fieldBg }}
                      className={`${inputCls} text-center text-lg font-bold tracking-[0.32em] pl-11 pr-11`}
                    />
                  </div>
                  <motion.button
                    type="submit"
                    whileTap={{ scale: 0.985 }}
                    disabled={anyBusy || otpCode.trim().length < 6}
                    style={primaryBtnStyle}
                    className="w-full h-12 rounded-2xl disabled:opacity-50 text-[14px] font-bold transition-opacity flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>{busy ? 'Проверка...' : 'Подтвердить и войти'}</span>
                  </motion.button>
                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={() => switchMode('register')}
                      className={`inline-flex items-center gap-1.5 text-[12px] font-medium cursor-pointer ${subCls} hover:opacity-100`}
                    >
                      <ArrowLeft className="w-3.5 h-3.5" /> Назад
                    </button>
                    <button
                      type="button"
                      disabled={anyBusy || resendCooldown > 0}
                      onClick={handleResendSignup}
                      className={`text-[12px] font-semibold cursor-pointer disabled:opacity-45 ${headingCls}`}
                    >
                      {resendCooldown > 0 ? `Повторить через ${resendCooldown}с` : 'Отправить код снова'}
                    </button>
                  </div>
                </form>
              )}

              {/* Forgot Password */}
              {mode === 'forgot' && (
                <form onSubmit={handleForgotSend} className="space-y-3">
                  <div className="relative">
                    <Mail className={`w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 ${subCls}`} />
                    <input
                      type="email"
                      autoFocus
                      required
                      maxLength={254}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Электронная почта аккаунта"
                      style={{ backgroundColor: fieldBg }}
                      className={inputCls}
                    />
                  </div>
                  <motion.button
                    type="submit"
                    whileTap={{ scale: 0.985 }}
                    disabled={anyBusy}
                    style={primaryBtnStyle}
                    className="w-full h-12 rounded-2xl disabled:opacity-60 text-[14px] font-bold transition-opacity flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>{busy ? 'Отправка...' : 'Отправить код'}</span>
                  </motion.button>
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className={`w-full py-1.5 inline-flex items-center justify-center gap-1.5 text-[12px] font-medium cursor-pointer ${subCls} hover:opacity-100`}
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> Вернуться ко входу
                  </button>
                </form>
              )}

              {/* Verify Reset Password */}
              {mode === 'verify-reset' && (
                <form onSubmit={handleVerifyReset} className="space-y-2.5">
                  <div className="relative">
                    <KeyRound className={`w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 ${subCls}`} />
                    <input
                      type="text"
                      inputMode="numeric"
                      autoFocus
                      required
                      maxLength={8}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/[^0-9]/g, ''))}
                      placeholder="Код из письма"
                      style={{ backgroundColor: fieldBg }}
                      className={`${inputCls} tracking-[0.22em] font-semibold`}
                    />
                  </div>
                  <div className="relative">
                    <Lock className={`w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 ${subCls}`} />
                    <input
                      type={showPass ? 'text' : 'password'}
                      required
                      minLength={6}
                      maxLength={128}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Новый пароль"
                      style={{ backgroundColor: fieldBg }}
                      className={`${inputCls} pr-11`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      className={`absolute right-3.5 top-1/2 -translate-y-1/2 p-1 cursor-pointer ${subCls}`}
                    >
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className={`w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 ${subCls}`} />
                    <input
                      type={showPass ? 'text' : 'password'}
                      required
                      minLength={6}
                      maxLength={128}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Повторите новый пароль"
                      style={{ backgroundColor: fieldBg }}
                      className={inputCls}
                    />
                  </div>
                  <motion.button
                    type="submit"
                    whileTap={{ scale: 0.985 }}
                    disabled={anyBusy}
                    style={primaryBtnStyle}
                    className="w-full h-12 rounded-2xl disabled:opacity-60 text-[14px] font-bold transition-opacity mt-1 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>{busy ? 'Сохранение...' : 'Сохранить пароль'}</span>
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
