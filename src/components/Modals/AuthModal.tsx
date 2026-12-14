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

export const AuthModal: React.FC = () => {
  const { authModalOpen, authModalMode, closeAuthModal, setUser, switchAccount, setToast } = usePlayerStore();
  const [mode, setMode] = useState<AuthMode>(authModalMode);
  const [savedAccounts, setSavedAccounts] = useState<SavedAccountEntry[]>(() => getSavedAccounts());

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [showPass, setShowPass] = useState(false);

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  useEffect(() => {
    if (authModalOpen) {
      setMode(authModalMode);
      setErrorMsg(null);
      setInfoMsg(null);
      setErrorCode(null);
      setOtpCode('');
      setSavedAccounts(getSavedAccounts());
    }
  }, [authModalOpen, authModalMode]);

  const handleQuickLogin = async (acc: SavedAccountEntry) => {
    if (busy) return;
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
    setErrorCode(null);
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!window.norzi || busy) return;
    setErrorMsg(null);
    setInfoMsg(null);
    setErrorCode(null);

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
          ? `Облачный аккаунт создан! Добро пожаловать, ${account.displayName}`
          : `С возвращением, ${account.displayName}!`
      );
    } catch (err: any) {
      const parsed = parseAuthError(err);
      setErrorMsg(parsed.message);
      setErrorCode(parsed.code || null);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifySignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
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
    if (busy) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      await resendSignupOtp(email.trim());
      setInfoMsg('Код отправлен повторно на вашу почту.');
    } catch (err: any) {
      setErrorMsg(parseAuthError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const handleForgotSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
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
    if (busy) return;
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
    if (!window.norzi || busy) return;
    const gMode = mode === 'register' ? 'register' : 'login';
    setErrorMsg(null);
    setErrorCode(null);
    setBusy(true);
    try {
      const localGoogle = await window.norzi.authGoogleSignIn(gMode);
      const finalAccount = await syncGoogleUserToCloud(
        localGoogle.email,
        localGoogle.displayName,
        localGoogle.avatarUrl,
        gMode
      );
      setUser(finalAccount);
      closeAuthModal();
      setToast(
        gMode === 'register'
          ? `Регистрация через Google завершена: ${finalAccount.displayName}`
          : `Вход через Google: ${finalAccount.displayName}`
      );
    } catch (err: any) {
      const parsed = parseAuthError(err);
      setErrorMsg(parsed.message);
      setErrorCode(parsed.code || null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {authModalOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={() => !busy && closeAuthModal()}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xl flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md rounded-3xl mono-surface border border-white/15 p-7 shadow-[0_30px_90px_rgba(0,0,0,0.85)] overflow-hidden"
          >
            <div
              style={{ backgroundColor: 'var(--bloom-a)' }}
              className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-72 h-40 rounded-full blur-[70px] opacity-60"
            />

            <button
              onClick={() => !busy && closeAuthModal()}
              className="absolute top-5 right-5 w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.14] text-zinc-400 hover:text-white flex items-center justify-center transition-colors z-10"
              title="Закрыть"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="relative z-10">
              <div
                style={{ fontFamily: "'Druk Wide Bold', sans-serif" }}
                className="text-base tracking-wider uppercase text-white mb-1"
              >
                NORZIFY
              </div>
              <h2 className="text-xl font-bold text-white">
                {mode === 'login' && 'Вход в аккаунт'}
                {mode === 'register' && 'Регистрация аккаунта'}
                {mode === 'verify-signup' && 'Подтверждение почты'}
                {mode === 'forgot' && 'Сброс пароля'}
                {mode === 'verify-reset' && 'Новый пароль'}
              </h2>
              <p className="text-xs text-zinc-400 mt-1">
                {mode === 'login' && 'Войдите по почте и паролю или через Google-аккаунт.'}
                {mode === 'register' && 'Создайте облачный профиль — на почту придёт код подтверждения.'}
                {mode === 'verify-signup' && `Введите код из письма, отправленного на ${email}.`}
                {mode === 'forgot' && 'Укажите почту аккаунта — отправим код для сброса пароля.'}
                {mode === 'verify-reset' && `Введите код из письма (${email}) и придумайте новый пароль.`}
              </p>

              {(mode === 'login' || mode === 'register') && savedAccounts.length > 0 && (
                <div className="mt-4 space-y-2">
                  <div className="text-[10.5px] font-semibold uppercase tracking-wider text-zinc-400">
                    Сохранённые аккаунты
                  </div>
                  <div className="space-y-1.5 max-h-36 overflow-y-auto pr-0.5">
                    {savedAccounts.map((acc) => (
                      <div
                        key={acc.id}
                        className="group flex items-center gap-2.5 p-2 rounded-2xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] hover:border-white/20 transition-all"
                      >
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleQuickLogin(acc)}
                          className="flex items-center gap-2.5 flex-1 min-w-0 text-left cursor-pointer disabled:opacity-50"
                        >
                          <div
                            style={{ borderColor: `${acc.accentColor || '#FFFFFF'}65` }}
                            className="w-9 h-9 rounded-full overflow-hidden bg-zinc-900 border shrink-0 flex items-center justify-center"
                          >
                            {acc.avatarUrl ? (
                              <img src={acc.avatarUrl} alt={acc.displayName} className="w-full h-full object-cover" />
                            ) : (
                              <User className="w-4 h-4 text-zinc-400" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-white truncate">{acc.displayName}</div>
                            <div className="text-[10.5px] text-zinc-400 truncate">
                              @{acc.username} · {acc.provider === 'google' ? 'Google' : acc.email}
                            </div>
                          </div>
                          <ArrowRight className="w-3.5 h-3.5 text-zinc-400 group-hover:text-white shrink-0 mr-1 transition-colors" />
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSavedAccounts(removeSavedAccount(acc.id));
                          }}
                          title="Удалить из сохранённых"
                          className="w-6 h-6 rounded-full hover:bg-white/10 text-zinc-500 hover:text-rose-400 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {(mode === 'login' || mode === 'register') && (
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-white/[0.06] border border-white/[0.10] mt-4">
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className={`py-2.5 rounded-xl text-xs font-semibold transition-all ${
                      mode === 'login' ? 'bg-white text-black shadow-sm' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    Вход
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode('register')}
                    className={`py-2.5 rounded-xl text-xs font-semibold transition-all ${
                      mode === 'register' ? 'bg-white text-black shadow-sm' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    Регистрация
                  </button>
                </div>
              )}

              <AnimatePresence>
                {infoMsg && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className="mt-4 p-3 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 text-xs text-emerald-200 flex items-start gap-2.5"
                  >
                    <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <div className="flex-1">{infoMsg}</div>
                  </motion.div>
                )}
              </AnimatePresence>

              <AnimatePresence>
                {errorMsg && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className="mt-4 p-3 rounded-2xl bg-red-500/15 border border-red-500/35 text-xs text-red-200 flex items-start gap-2.5"
                  >
                    <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                    <div className="flex-1 space-y-1.5">
                      <div>{errorMsg}</div>
                      {errorCode === 'GOOGLE_NOT_REGISTERED' && (
                        <button
                          type="button"
                          onClick={() => switchMode('register')}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-white underline underline-offset-2"
                        >
                          Перейти к регистрации <ArrowRight className="w-3 h-3" />
                        </button>
                      )}
                      {errorCode === 'GOOGLE_ALREADY_EXISTS' && (
                        <button
                          type="button"
                          onClick={() => switchMode('login')}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-white underline underline-offset-2"
                        >
                          Перейти ко входу <ArrowRight className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {(mode === 'login' || mode === 'register') && (
                <>
                  <div className="mt-5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleGoogleAuth}
                      className="w-full h-11 rounded-2xl bg-white text-black hover:bg-zinc-200 disabled:opacity-60 font-semibold text-xs flex items-center justify-center gap-2.5 transition-colors shadow-lg"
                    >
                      {busy ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <svg className="w-4 h-4" viewBox="0 0 24 24">
                          <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                          <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                          <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                          <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                        </svg>
                      )}
                      <span>{mode === 'login' ? 'Войти через Google' : 'Зарегистрироваться через Google'}</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-3 my-4 text-[10px] font-mono uppercase tracking-widest text-zinc-500">
                    <div className="flex-1 h-px bg-white/[0.08]" />
                    <span>или почта и пароль</span>
                    <div className="flex-1 h-px bg-white/[0.08]" />
                  </div>

                  <form onSubmit={handleEmailSubmit} className="space-y-3">
                    {mode === 'register' && (
                      <div className="relative">
                        <User className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Ваше имя или никнейм"
                          className="w-full h-11 pl-10 pr-3 rounded-xl bg-white/[0.05] border border-white/[0.10] text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-white/40"
                        />
                      </div>
                    )}

                    <div className="relative">
                      <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="Электронная почта"
                        className="w-full h-11 pl-10 pr-3 rounded-xl bg-white/[0.05] border border-white/[0.10] text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-white/40"
                      />
                    </div>

                    <div className="relative">
                      <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPass ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Пароль (минимум 6 символов)"
                        className="w-full h-11 pl-10 pr-10 rounded-xl bg-white/[0.05] border border-white/[0.10] text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-white/40"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"
                      >
                        {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>

                    {mode === 'login' && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => switchMode('forgot')}
                          className="text-[11px] text-zinc-400 hover:text-white transition-colors"
                        >
                          Забыли пароль?
                        </button>
                      </div>
                    )}

                    {mode === 'register' && (
                      <div className="relative">
                        <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type={showPass ? 'text' : 'password'}
                          required
                          minLength={6}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Повторите пароль"
                          className="w-full h-11 pl-10 pr-3 rounded-xl bg-white/[0.05] border border-white/[0.10] text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-white/40"
                        />
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full h-11 rounded-2xl bg-white/[0.14] hover:bg-white/[0.22] border border-white/15 disabled:opacity-60 text-xs font-semibold text-white transition-colors mt-1"
                    >
                      {busy ? 'Подождите...' : mode === 'login' ? 'Войти' : 'Создать аккаунт'}
                    </button>
                  </form>
                </>
              )}

              {mode === 'verify-signup' && (
                <form onSubmit={handleVerifySignup} className="mt-5 space-y-3">
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\s+/g, ''))}
                      placeholder="Код из письма (6 цифр)"
                      className="w-full h-11 pl-10 pr-3 rounded-xl bg-white/[0.05] border border-white/[0.10] text-sm font-mono tracking-widest text-white placeholder-zinc-500 focus:outline-none focus:border-white/40"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy || otpCode.trim().length < 4}
                    className="w-full h-11 rounded-2xl bg-white text-black hover:bg-zinc-200 disabled:opacity-60 text-xs font-semibold transition-colors"
                  >
                    {busy ? 'Проверка...' : 'Подтвердить и войти'}
                  </button>
                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={() => switchMode('register')}
                      className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-white"
                    >
                      <ArrowLeft className="w-3 h-3" /> Назад
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleResendSignup}
                      className="text-[11px] text-zinc-300 hover:text-white underline underline-offset-2"
                    >
                      Отправить код снова
                    </button>
                  </div>
                </form>
              )}

              {mode === 'forgot' && (
                <form onSubmit={handleForgotSend} className="mt-5 space-y-3">
                  <div className="relative">
                    <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Электронная почта аккаунта"
                      className="w-full h-11 pl-10 pr-3 rounded-xl bg-white/[0.05] border border-white/[0.10] text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-white/40"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full h-11 rounded-2xl bg-white text-black hover:bg-zinc-200 disabled:opacity-60 text-xs font-semibold transition-colors"
                  >
                    {busy ? 'Отправка...' : 'Отправить код на почту'}
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="w-full py-1.5 inline-flex items-center justify-center gap-1 text-[11px] text-zinc-400 hover:text-white"
                  >
                    <ArrowLeft className="w-3 h-3" /> Вернуться ко входу
                  </button>
                </form>
              )}

              {mode === 'verify-reset' && (
                <form onSubmit={handleVerifyReset} className="mt-5 space-y-3">
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\s+/g, ''))}
                      placeholder="Код из письма"
                      className="w-full h-11 pl-10 pr-3 rounded-xl bg-white/[0.05] border border-white/[0.10] text-sm font-mono tracking-widest text-white placeholder-zinc-500 focus:outline-none focus:border-white/40"
                    />
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPass ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Новый пароль (минимум 6 символов)"
                      className="w-full h-11 pl-10 pr-10 rounded-xl bg-white/[0.05] border border-white/[0.10] text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-white/40"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"
                    >
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPass ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Повторите новый пароль"
                      className="w-full h-11 pl-10 pr-3 rounded-xl bg-white/[0.05] border border-white/[0.10] text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-white/40"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full h-11 rounded-2xl bg-white text-black hover:bg-zinc-200 disabled:opacity-60 text-xs font-semibold transition-colors"
                  >
                    {busy ? 'Сохранение...' : 'Сбросить пароль и войти'}
                  </button>
                </form>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
