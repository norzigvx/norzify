import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Shield,
  Search,
  Activity,
  Check,
  X,
  Loader2,
  Globe,
  Lock,
  Radio,
  Wifi,
  RefreshCw
} from 'lucide-react';
import { usePlayerStore } from '../../store/usePlayerStore';
import {
  colorToRgba,
  getMinimalPalette,
  getThemeBloomColor,
  isCoverDrivenTheme,
  isLightThemeId,
  isMinimalTheme,
  isNoBloomTheme
} from '../../utils/themeColors';

interface ProxyConfigState {
  enabled: boolean;
  protocol: 'socks5' | 'http';
  host: string;
  port: number;
  username: string;
  password: string;
  detectedApp: string;
}

interface DetectedItem {
  protocol: 'socks5' | 'http';
  host: string;
  port: number;
  appName: string;
}

interface TestResultState {
  soundcloud: { ok: boolean; ms: number; status?: number; error?: string };
  youtube: { ok: boolean; ms: number; status?: number; error?: string };
  viaProxy: boolean;
}

interface IpInfoState {
  ok: boolean;
  ip: string;
  country: string;
  countryCode: string;
  city: string;
  viaProxy: boolean;
  proxyLabel: string;
  error?: string;
}

const SUPPORTED_VPNS: Array<{
  id: string;
  name: string;
  tag: string;
  protocol: 'socks5' | 'http';
  port: number;
  hint: string;
}> = [
  {
    id: 'happ',
    name: 'Happ',
    tag: 'Рекомендуем',
    protocol: 'socks5',
    port: 10808,
    hint: 'Включите режим Proxy (без системного TUN) — стандартный порт 10808.'
  },
  {
    id: 'hiddify',
    name: 'Hiddify',
    tag: 'VLESS / Reality',
    protocol: 'http',
    port: 12334,
    hint: 'Режим «Только прокси» в настройках — локальный порт 12334.'
  },
  {
    id: 'v2rayn',
    name: 'v2rayN',
    tag: 'SOCKS5 / HTTP',
    protocol: 'socks5',
    port: 10808,
    hint: 'Включите сервер без системного прокси — порт SOCKS5 10808.'
  },
  {
    id: 'nekoray',
    name: 'Nekoray / Throne',
    tag: 'SOCKS5',
    protocol: 'socks5',
    port: 2080,
    hint: 'Обычный режим прокси без TUN — стандартный порт 2080.'
  },
  {
    id: 'amnezia',
    name: 'AmneziaVPN',
    tag: 'AmneziaWG / XRay',
    protocol: 'socks5',
    port: 1080,
    hint: 'Локальный SOCKS5-порт 1080 или Split Tunneling на Norzify.exe.'
  },
  {
    id: 'clash',
    name: 'Clash Verge',
    tag: 'Mixed Proxy',
    protocol: 'http',
    port: 7897,
    hint: 'Отключите System Proxy / TUN — порт 7897 (или 7890).'
  }
];

export const SettingsVpnTab: React.FC = () => {
  const settings = usePlayerStore((s) => s.settings);
  const coverBloomColor = usePlayerStore((s) => s.coverBloomColor);
  const setToast = usePlayerStore((s) => s.setToast);

  const isMinimal = isMinimalTheme(settings.theme);
  const isLight = isLightThemeId(settings.theme);
  const noBloom = isNoBloomTheme(settings.theme);
  const minPal = getMinimalPalette(settings.theme);

  const accent = isMinimal
    ? minPal.btnBg
    : (isCoverDrivenTheme(settings.theme)
        ? coverBloomColor
        : getThemeBloomColor(settings.theme, settings.customTheme)) || '#FFFFFF';

  const [cfg, setCfg] = useState<ProxyConfigState>({
    enabled: false,
    protocol: 'socks5',
    host: '127.0.0.1',
    port: 10808,
    username: '',
    password: '',
    detectedApp: ''
  });
  const [portInput, setPortInput] = useState('10808');
  const [showAuth, setShowAuth] = useState(false);
  const [saving, setSaving] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const [detectedList, setDetectedList] = useState<DetectedItem[]>([]);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<TestResultState | null>(null);
  const [ipInfo, setIpInfo] = useState<IpInfoState | null>(null);
  const [ipLoading, setIpLoading] = useState(false);
  const [flagErr, setFlagErr] = useState(false);

  const refreshIpInfo = async (override?: Partial<ProxyConfigState>, silent = false) => {
    if (!window.norzi?.proxyGetIpInfo) return;
    if (!silent) setIpLoading(true);
    try {
      const info = await window.norzi.proxyGetIpInfo(override);
      if (info) {
        setFlagErr(false);
        setIpInfo(info);
      }
    } catch {
      // ignore
    } finally {
      if (!silent) setIpLoading(false);
    }
  };

  useEffect(() => {
    window.norzi
      ?.proxyGetConfig?.()
      .then((res) => {
        if (!res) return;
        const loaded: ProxyConfigState = {
          enabled: Boolean(res.enabled),
          protocol: res.protocol === 'http' ? 'http' : 'socks5',
          host: res.host || '127.0.0.1',
          port: res.port || 10808,
          username: res.username || '',
          password: res.password || '',
          detectedApp: res.detectedApp || ''
        };
        setCfg(loaded);
        setPortInput(String(loaded.port));
        if (loaded.username) setShowAuth(true);
        refreshIpInfo(loaded);
      })
      .catch(() => {
        refreshIpInfo();
      });

    // Auto-refresh IP & country every 10s while VPN tab is open (catches country switches inside Happ/Hiddify live!)
    const iv = window.setInterval(() => {
      if (!document.hidden) refreshIpInfo(undefined, true);
    }, 10000);
    return () => window.clearInterval(iv);
  }, []);

  const persistConfig = async (next: ProxyConfigState, toastMsg?: string) => {
    setSaving(true);
    try {
      const saved = await window.norzi?.proxySetConfig?.(next);
      const effective: ProxyConfigState = saved
        ? {
            enabled: Boolean(saved.enabled),
            protocol: saved.protocol === 'http' ? 'http' : 'socks5',
            host: saved.host || '127.0.0.1',
            port: saved.port || 10808,
            username: saved.username || '',
            password: saved.password || '',
            detectedApp: saved.detectedApp || ''
          }
        : next;
      setCfg(effective);
      setPortInput(String(effective.port));
      if (toastMsg) setToast(toastMsg);
      void refreshIpInfo(effective);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleEnabled = async () => {
    const parsedPort = Math.max(1, Math.min(65535, parseInt(portInput, 10) || cfg.port || 10808));
    const next: ProxyConfigState = { ...cfg, port: parsedPort, enabled: !cfg.enabled };
    setCfg(next);
    await persistConfig(
      next,
      next.enabled
        ? `VPN-прокси включён для Norzify (${next.protocol.toUpperCase()} ${next.host}:${next.port})`
        : 'VPN-прокси выключен — прямое соединение'
    );
  };

  const handleAutoDetect = async () => {
    if (!window.norzi?.proxyAutoDetect) return;
    setDetecting(true);
    setTestResult(null);
    try {
      const res = await window.norzi.proxyAutoDetect();
      setDetectedList(res?.all || []);
      if (res?.found && res.best) {
        const next: ProxyConfigState = {
          ...cfg,
          enabled: true,
          protocol: res.best.protocol,
          host: res.best.host,
          port: res.best.port,
          detectedApp: res.best.appName
        };
        setCfg(next);
        setPortInput(String(res.best.port));
        await persistConfig(
          next,
          `Найден ${res.best.appName} (${res.best.protocol.toUpperCase()} :${res.best.port}) — подключено`
        );
      } else {
        setToast('Локальный VPN-клиент не найден. Запустите Happ / Hiddify / v2rayN в режиме Proxy.');
      }
    } finally {
      setDetecting(false);
    }
  };

  const handleTest = async () => {
    if (!window.norzi?.proxyTest) return;
    setTesting(true);
    try {
      const parsedPort = Math.max(1, Math.min(65535, parseInt(portInput, 10) || cfg.port || 10808));
      const override = { ...cfg, port: parsedPort };
      const [res] = await Promise.all([
        window.norzi.proxyTest(override),
        refreshIpInfo(override)
      ]);
      if (res) setTestResult(res);
    } finally {
      setTesting(false);
    }
  };

  const handleSelectPreset = async (vpn: (typeof SUPPORTED_VPNS)[number]) => {
    const next: ProxyConfigState = {
      ...cfg,
      protocol: vpn.protocol,
      host: '127.0.0.1',
      port: vpn.port,
      detectedApp: vpn.name
    };
    setCfg(next);
    setPortInput(String(vpn.port));
    await persistConfig(next, `Выбран профиль ${vpn.name} (${vpn.protocol.toUpperCase()} :${vpn.port})`);
  };

  const handleSaveManual = async () => {
    const parsedPort = Math.max(1, Math.min(65535, parseInt(portInput, 10) || 10808));
    const next: ProxyConfigState = { ...cfg, port: parsedPort };
    await persistConfig(next, `Настройки прокси сохранены (${next.protocol.toUpperCase()} ${next.host}:${next.port})`);
  };

  const cardClass = isMinimal
    ? `rounded-2xl p-4 border ${isLight ? 'bg-black/[0.03] border-black/[0.08]' : 'bg-white/[0.025] border-white/[0.07]'}`
    : 'rounded-2xl p-4 mono-surface border border-white/[0.08]';

  const inputClass = isLight
    ? 'w-full px-3 py-2 rounded-xl bg-black/[0.04] border border-black/[0.1] text-xs text-zinc-900 placeholder:text-zinc-500 focus:outline-none focus:border-black/30'
    : 'w-full px-3 py-2 rounded-xl bg-white/[0.04] border border-white/[0.1] text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-white/30';

  const textMain = isLight ? 'text-zinc-900' : 'text-white';
  const textSub = isLight ? 'text-zinc-600' : 'text-zinc-400';

  return (
    <motion.div
      key="tab-vpn"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.18 }}
      className="space-y-4"
    >
      {/* Druk Wide Header */}
      <div
        className={`relative overflow-hidden rounded-2xl p-5 border ${
          isMinimal
            ? isLight
              ? 'bg-black/[0.03] border-black/[0.08]'
              : 'bg-white/[0.03] border-white/[0.08]'
            : 'mono-surface border-white/[0.1]'
        }`}
        style={
          !isMinimal && !noBloom
            ? {
                boxShadow: `0 16px 40px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.08)`
              }
            : undefined
        }
      >
        {!isMinimal && !noBloom && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 -right-16 w-72 h-72 rounded-full opacity-25"
            style={{
              background: `radial-gradient(circle, ${colorToRgba(accent, 0.55)} 0%, transparent 70%)`
            }}
          />
        )}

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <h2 className={`font-druk text-lg sm:text-xl tracking-tight leading-tight ${textMain}`}>
              Для пользователей России
            </h2>
            <p className={`text-xs max-w-xl leading-relaxed ${textSub}`}>
              Прокси работает <span className={`font-semibold ${textMain}`}>только внутри Norzify</span> (SoundCloud и YouTube) — игры, браузер и остальная система идут напрямую.
            </p>
          </div>

          {/* 1-Click Master Switch */}
          <button
            type="button"
            onClick={handleToggleEnabled}
            disabled={saving}
            className={`shrink-0 flex items-center gap-3 px-4 py-2.5 rounded-xl border transition-all cursor-pointer ${
              cfg.enabled
                ? isLight
                  ? 'bg-emerald-500/15 border-emerald-600/35 text-emerald-900'
                  : 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                : isLight
                  ? 'bg-black/[0.04] border-black/[0.1] text-zinc-700 hover:bg-black/[0.07]'
                  : 'bg-white/[0.04] border-white/[0.1] text-zinc-300 hover:bg-white/[0.08]'
            }`}
          >
            <div className="flex items-center gap-2">
              <span
                className={`w-2 h-2 rounded-full ${
                  cfg.enabled ? 'bg-emerald-400' : isLight ? 'bg-zinc-400' : 'bg-zinc-500'
                }`}
              />
              <span className="text-xs font-semibold">
                {cfg.enabled ? 'Включено' : 'Выключено'}
              </span>
            </div>
            <div
              className={`w-9 h-5 rounded-full p-0.5 transition-colors flex items-center ${
                cfg.enabled
                  ? 'bg-emerald-500 justify-end'
                  : isLight
                    ? 'bg-zinc-300 justify-start'
                    : 'bg-zinc-700 justify-start'
              }`}
            >
              <span className="w-4 h-4 rounded-full bg-white shadow-sm block" />
            </div>
          </button>
        </div>

        {/* Live Country + Flag + IP + Proxy Status Row */}
        <div
          className={`relative z-10 mt-4 flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl border ${
            isLight
              ? 'bg-black/[0.03] border-black/[0.08]'
              : 'bg-white/[0.035] border-white/[0.08]'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className={`text-xs ${textSub}`}>Ваша страна —</span>
            {ipLoading && !ipInfo ? (
              <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${textSub}`}>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Определение...
              </span>
            ) : ipInfo?.ok ? (
              <span className={`inline-flex items-center gap-2 text-xs font-bold ${textMain}`}>
                {ipInfo.countryCode && !flagErr ? (
                  <img
                    src={`https://flagcdn.com/w40/${ipInfo.countryCode.toLowerCase()}.png`}
                    alt={ipInfo.countryCode}
                    onError={() => setFlagErr(true)}
                    className="w-5 h-3.5 rounded-[3px] object-cover shrink-0 shadow-sm"
                  />
                ) : ipInfo.countryCode ? (
                  <span className="px-1.5 py-0.5 rounded bg-white/10 text-[10px] font-mono">
                    {ipInfo.countryCode}
                  </span>
                ) : null}
                <span>{ipInfo.country}</span>
                {ipInfo.city && (
                  <span className={`font-normal ${textSub}`}>· {ipInfo.city}</span>
                )}
              </span>
            ) : (
              <span className="text-xs text-rose-400 font-medium">
                {ipInfo?.error || 'Не определена'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {ipInfo?.ok && ipInfo.ip && (
              <span
                className={`px-2 py-0.5 rounded-md text-[11px] font-mono ${
                  isLight ? 'bg-black/[0.05] text-zinc-700' : 'bg-white/[0.06] text-zinc-300'
                }`}
              >
                {ipInfo.ip}
              </span>
            )}
            <span
              className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold ${
                ipInfo?.viaProxy
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : isLight
                    ? 'bg-black/[0.05] text-zinc-600'
                    : 'bg-white/[0.06] text-zinc-400'
              }`}
            >
              {ipInfo?.viaProxy
                ? `Прокси · ${ipInfo.proxyLabel}`
                : 'Напрямую'}
            </span>
            <button
              type="button"
              onClick={() => refreshIpInfo()}
              disabled={ipLoading}
              title="Обновить страну и IP"
              className={`p-1 rounded-lg transition-colors cursor-pointer ${
                isLight ? 'hover:bg-black/[0.08] text-zinc-600' : 'hover:bg-white/[0.1] text-zinc-400 hover:text-white'
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${ipLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Action Row: Auto-Detect + Check Connection */}
        <div className="relative z-10 mt-4 pt-4 border-t border-white/[0.07] flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleAutoDetect}
            disabled={detecting}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              isLight
                ? 'bg-zinc-900 text-white hover:bg-zinc-800'
                : 'bg-white text-black hover:bg-zinc-200'
            }`}
          >
            {detecting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
            Автопоиск VPN
          </button>

          <button
            type="button"
            onClick={handleTest}
            disabled={testing}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
              isLight
                ? 'bg-black/[0.04] border-black/[0.12] text-zinc-900 hover:bg-black/[0.08]'
                : 'bg-white/[0.06] border-white/[0.12] text-white hover:bg-white/[0.12]'
            }`}
          >
            {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Activity className="w-3.5 h-3.5" />}
            Проверить соединение
          </button>

          {cfg.detectedApp && (
            <span
              className={`ml-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium ${
                isLight ? 'bg-black/[0.05] text-zinc-700' : 'bg-white/[0.06] text-zinc-300'
              }`}
            >
              <Wifi className="w-3 h-3 opacity-70" />
              {cfg.detectedApp} · {cfg.protocol.toUpperCase()} :{cfg.port}
            </span>
          )}
        </div>

        {/* Detected Local Ports Chips */}
        {detectedList.length > 0 && (
          <div className="relative z-10 mt-3 flex flex-wrap items-center gap-1.5">
            <span className={`text-[11px] mr-1 ${textSub}`}>Найдено на ПК:</span>
            {detectedList.map((d) => {
              const isCurrent = cfg.port === d.port && cfg.protocol === d.protocol;
              return (
                <button
                  key={`${d.protocol}-${d.port}`}
                  type="button"
                  onClick={() => {
                    const next: ProxyConfigState = {
                      ...cfg,
                      enabled: true,
                      protocol: d.protocol,
                      host: d.host,
                      port: d.port,
                      detectedApp: d.appName
                    };
                    setCfg(next);
                    setPortInput(String(d.port));
                    persistConfig(next, `Подключено: ${d.appName} (${d.protocol.toUpperCase()} :${d.port})`);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-all cursor-pointer ${
                    isCurrent
                      ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                      : isLight
                        ? 'bg-black/[0.04] border-black/[0.1] text-zinc-800 hover:bg-black/[0.08]'
                        : 'bg-white/[0.05] border-white/[0.1] text-zinc-200 hover:bg-white/[0.1]'
                  }`}
                >
                  {d.appName} ({d.protocol.toUpperCase()} :{d.port})
                </button>
              );
            })}
          </div>
        )}

        {/* Live Connection Test Result */}
        {testResult && (
          <div className="relative z-10 mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {[
              { label: 'SoundCloud', data: testResult.soundcloud },
              { label: 'YouTube', data: testResult.youtube }
            ].map((row) => (
              <div
                key={row.label}
                className={`flex items-center justify-between px-3 py-2 rounded-xl border text-xs ${
                  row.data.ok
                    ? 'bg-emerald-500/10 border-emerald-400/25 text-emerald-300'
                    : 'bg-rose-500/10 border-rose-400/25 text-rose-300'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {row.data.ok ? <Check className="w-3.5 h-3.5 shrink-0" /> : <X className="w-3.5 h-3.5 shrink-0" />}
                  <span className="font-semibold">{row.label}</span>
                  <span className="text-[10.5px] opacity-75 truncate">
                    {testResult.viaProxy ? 'через прокси' : 'напрямую'}
                  </span>
                </div>
                <span className="font-mono text-[11px] shrink-0">
                  {row.data.ok ? `${row.data.ms} мс` : row.data.error || 'Недоступен'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Manual Proxy Settings */}
      <div className={cardClass}>
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <Globe className={`w-4 h-4 ${textSub}`} />
            <h3 className={`text-xs font-bold uppercase tracking-wider ${textMain}`}>
              Параметры прокси
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setShowAuth((v) => !v)}
            className={`inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer ${textSub} hover:opacity-100`}
          >
            <Lock className="w-3 h-3" />
            {showAuth ? 'Скрыть логин/пароль' : 'Логин и пароль'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
          <div className="sm:col-span-3">
            <label className={`block text-[11px] mb-1 ${textSub}`}>Протокол</label>
            <div
              className={`grid grid-cols-2 p-0.5 rounded-xl border ${
                isLight ? 'bg-black/[0.04] border-black/[0.08]' : 'bg-white/[0.04] border-white/[0.08]'
              }`}
            >
              {(['socks5', 'http'] as const).map((proto) => (
                <button
                  key={proto}
                  type="button"
                  onClick={() => setCfg((c) => ({ ...c, protocol: proto }))}
                  className={`py-1.5 rounded-lg text-[11px] font-bold uppercase transition-all cursor-pointer ${
                    cfg.protocol === proto
                      ? isLight
                        ? 'bg-zinc-900 text-white'
                        : 'bg-white text-black'
                      : textSub
                  }`}
                >
                  {proto}
                </button>
              ))}
            </div>
          </div>

          <div className="sm:col-span-4">
            <label className={`block text-[11px] mb-1 ${textSub}`}>Адрес (Host)</label>
            <input
              type="text"
              value={cfg.host}
              onChange={(e) => setCfg((c) => ({ ...c, host: e.target.value }))}
              placeholder="127.0.0.1"
              className={inputClass}
            />
          </div>

          <div className="sm:col-span-2">
            <label className={`block text-[11px] mb-1 ${textSub}`}>Порт</label>
            <input
              type="text"
              inputMode="numeric"
              value={portInput}
              onChange={(e) => setPortInput(e.target.value.replace(/[^0-9]/g, '').slice(0, 5))}
              placeholder="10808"
              className={inputClass}
            />
          </div>

          <div className="sm:col-span-3">
            <button
              type="button"
              onClick={handleSaveManual}
              disabled={saving}
              className={`w-full py-2 px-3 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                isLight
                  ? 'bg-black/[0.06] border-black/[0.12] text-zinc-900 hover:bg-black/[0.1]'
                  : 'bg-white/[0.08] border-white/[0.14] text-white hover:bg-white/[0.14]'
              }`}
            >
              Применить
            </button>
          </div>
        </div>

        {showAuth && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-2.5">
            <div>
              <label className={`block text-[11px] mb-1 ${textSub}`}>Логин (необязательно)</label>
              <input
                type="text"
                value={cfg.username}
                onChange={(e) => setCfg((c) => ({ ...c, username: e.target.value }))}
                placeholder="username"
                className={inputClass}
              />
            </div>
            <div>
              <label className={`block text-[11px] mb-1 ${textSub}`}>Пароль (необязательно)</label>
              <input
                type="password"
                value={cfg.password}
                onChange={(e) => setCfg((c) => ({ ...c, password: e.target.value }))}
                placeholder="••••••••"
                className={inputClass}
              />
            </div>
          </div>
        )}
      </div>

      {/* Supported VPN Clients List */}
      <div className={cardClass}>
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <Shield className={`w-4 h-4 ${textSub}`} />
            <h3 className={`text-xs font-bold uppercase tracking-wider ${textMain}`}>
              Поддерживаемые VPN-клиенты
            </h3>
          </div>
          <span className={`text-[11px] ${textSub}`}>Нажмите, чтобы подставить порт</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {SUPPORTED_VPNS.map((vpn) => {
            const isSelected = cfg.port === vpn.port && cfg.protocol === vpn.protocol && cfg.host === '127.0.0.1';
            return (
              <button
                key={vpn.id}
                type="button"
                onClick={() => handleSelectPreset(vpn)}
                className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                  isSelected
                    ? isLight
                      ? 'bg-black/[0.07] border-black/30'
                      : 'bg-white/[0.09] border-white/30'
                    : isLight
                      ? 'bg-black/[0.02] border-black/[0.07] hover:bg-black/[0.05]'
                      : 'bg-white/[0.025] border-white/[0.07] hover:bg-white/[0.06]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Radio className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-emerald-400' : textSub}`} />
                    <span className={`text-xs font-bold truncate ${textMain}`}>{vpn.name}</span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-semibold shrink-0 ${
                      vpn.id === 'happ'
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : isLight
                          ? 'bg-black/[0.05] text-zinc-600'
                          : 'bg-white/[0.06] text-zinc-400'
                    }`}
                  >
                    {vpn.tag}
                  </span>
                </div>
                <p className={`text-[11px] mt-1.5 leading-snug ${textSub}`}>{vpn.hint}</p>
                <div className={`mt-2 text-[10.5px] font-mono opacity-75 ${textMain}`}>
                  {vpn.protocol.toUpperCase()} · 127.0.0.1:{vpn.port}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </motion.div>
  );
};
