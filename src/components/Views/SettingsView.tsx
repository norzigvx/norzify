import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  SlidersHorizontal,
  FolderOpen,
  Trash2,
  Palette,
  Volume2,
  Radio,
  Bell,
  Sparkles,
  Layout,
  User,
  Keyboard,
  Mail,
  KeyRound,
  LogOut,
  ImagePlus,
  RotateCcw,
  Check,
  Maximize2,
  Disc3,
  Info,
  Wand2,
  Download,
  RefreshCw,
  Loader2,
  X,
  ChevronLeft,
  ChevronRight,
  Plus,
  Image,
  Pencil,
  Clock,
  Headphones,
  Heart,
  Shield
} from 'lucide-react';
import { SettingsVpnTab } from './SettingsVpnTab';
import {
  colorToRgba,
  getMinimalPalette,
  getThemeBloomColor,
  isCoverDrivenTheme,
  isBrandTheme,
  isLightThemeId,
  isMinimalTheme,
  isNoBloomTheme
} from '../../utils/themeColors';
import { ConfirmModal } from '../Modals/ConfirmModal';
import { CosmicParticlesBackdrop } from '../CosmicParticlesBackdrop';
import { SettingsLivePreview } from '../SettingsLivePreview';
import {
  AVATAR_FRAMES,
  CARD_FRAMES,
  AvatarFrameId,
  CardFrameId,
  AvatarFrameOverlay,
  ProfileCardFrameOverlay,
  decodeProfileFrames,
  encodeProfileFrames,
  isCustomGradientFrame,
  parseCustomGradientFrame,
  buildCustomGradientFrame,
  ProfilePanelTheme,
  DEFAULT_PROFILE_PANEL_THEME,
  getProfilePanelStyle,
  isProfilePanelLight
} from '../ProfileFrames';
import {
  NICK_GRADIENTS,
  NickGradientId,
  getNickGradientStyle,
  buildCustomNickGradient,
  parseCustomNickGradient
} from '../NickGradients';
import { usePlayerStore } from '../../store/usePlayerStore';
import {
  AnimSpeed,
  BgPattern,
  BloomLevel,
  BorderRadiusPreset,
  CoverShape,
  CustomThemePreset,
  FontFamilyOption,
  FontSizeOption,
  FullscreenCoverAnim,
  FullscreenCoverShape,
  FullscreenLayout,
  FullscreenLyricsPos,
  LyricsAnimStyle,
  FullscreenViz,
  GlassBlurPreset,
  MiniPlayerStyle,
  ProgressStyle,
  SearchPosition,
  SidebarPosition,
  TabStyle,
  ThemeId,
  TrackDensity
} from '../../types';
import { formatCombo, HOTKEY_META, HotkeyAction, keyboardEventToCombo } from '../../utils/hotkeys';
import {
  getCloudTasteShelf,
  hasCloudSession,
  setCloudTasteShelf,
  TasteShelf,
  updateCloudProfile,
  uploadCloudImage
} from '../../services/cloudService';

type SettingsTab = 'appearance' | 'account' | 'vpn' | 'hotkeys' | 'audio' | 'about';
type AppearanceSubTab = 'navigation' | 'interface' | 'effects' | 'themes' | 'wave' | 'miniplayer' | 'fullscreen';

const THEMES: Array<{ id: ThemeId; name: string; desc: string; bg: string; bloom: string }> = [
  { id: 'oled', name: 'Oled Bloom', desc: 'Чистый чёрный + живой блум', bg: '#000000', bloom: 'rgba(255,255,255,0.45)' },
  {
    id: 'minimal',
    name: 'Minimal',
    desc: 'Матовый чёрный без блума и 3D',
    bg: '#060608',
    bloom: 'rgba(161,161,170,0.20)'
  },
  {
    id: 'minimal-white',
    name: 'Minimal White',
    desc: 'Светлая матовая без блума и 3D',
    bg: '#F3F4F6',
    bloom: 'rgba(100,116,139,0.22)'
  },
  {
    id: 'minimal-discord',
    name: 'Minimal Discord',
    desc: 'Тёмно-синий графит без блума',
    bg: '#1E1F22',
    bloom: '#5865F2'
  },
  {
    id: 'minimal-slate',
    name: 'Minimal Navy',
    desc: 'Глубокий синий без блума и 3D',
    bg: '#0A101C',
    bloom: '#8DA8D6'
  },
  {
    id: 'minimal-forest',
    name: 'Minimal Forest',
    desc: 'Матовый хвойный без блума и 3D',
    bg: '#0A100C',
    bloom: '#9AC2A7'
  },
  {
    id: 'minimal-mocha',
    name: 'Minimal Mocha',
    desc: 'Тёплый кофейный без блума и 3D',
    bg: '#110D0B',
    bloom: '#D4B8A3'
  },
  {
    id: 'glow',
    name: 'Glow',
    desc: 'Живой цвет обложки (3с)',
    bg: 'linear-gradient(135deg, #1a0b2e 0%, #091d36 50%, #2b0920 100%)',
    bloom: 'conic-gradient(from 45deg, #a855f7, #38bdf8, #f43f5e, #f59e0b, #a855f7)'
  },
  { id: 'pure-white', name: 'Pure White', desc: 'Светлая студия', bg: '#F4F5F7', bloom: 'rgba(160,170,190,0.65)' },
  { id: 'violet', name: 'Violet', desc: 'Фиолетовый bloom', bg: '#080412', bloom: 'rgba(139,92,246,0.9)' },
  { id: 'sky', name: 'Sky', desc: 'Небесный bloom', bg: '#040B16', bloom: 'rgba(56,189,248,0.9)' },
  { id: 'crimson', name: 'Crimson', desc: 'Рубиновый bloom', bg: '#120408', bloom: 'rgba(244,63,94,0.9)' },
  { id: 'emerald', name: 'Emerald', desc: 'Изумрудный bloom', bg: '#03120B', bloom: 'rgba(16,185,129,0.9)' },
  { id: 'amber', name: 'Amber', desc: 'Янтарный bloom', bg: '#120C03', bloom: 'rgba(245,158,11,0.9)' },
  { id: 'rose', name: 'Rose', desc: 'Розовый bloom', bg: '#13050F', bloom: 'rgba(236,72,153,0.9)' },
  { id: 'cyber', name: 'Cyberpunk', desc: 'Неон циан + маджента', bg: 'linear-gradient(135deg,#070720,#16062c)', bloom: 'rgba(34,211,238,0.9)' },
  { id: 'sakura', name: 'Sakura', desc: 'Нежная сакура', bg: '#160711', bloom: 'rgba(251,182,206,0.9)' },
  { id: 'ocean', name: 'Deep Ocean', desc: 'Морская бездна', bg: '#03121b', bloom: 'rgba(45,212,191,0.9)' },
  { id: 'sunset', name: 'Sunset', desc: 'Тёплый закат', bg: 'linear-gradient(135deg,#1d0907,#1b0719)', bloom: 'rgba(249,115,22,0.9)' },
  { id: 'mint', name: 'Mint Neon', desc: 'Свежий мятный', bg: '#041410', bloom: 'rgba(110,231,183,0.9)' },
  { id: 'gold', name: 'Royal Gold', desc: 'Обсидиан и золото', bg: '#141003', bloom: 'rgba(250,204,21,0.9)' },
  {
    id: 'gta6',
    name: 'GTA 6 · Vice City',
    desc: 'Пальмы, закат и неон',
    bg: 'linear-gradient(135deg, #1b0530 0%, #6b21a8 50%, #f43f5e 100%)',
    bloom: 'conic-gradient(from 30deg, #ff2e93, #fbbf24, #22d3ee, #ff2e93)'
  },
  {
    id: 'spotify',
    name: 'Spotify',
    desc: 'Фирменный зелёный · без bloom/blur',
    bg: '#121212',
    bloom: '#1DB954'
  },
  {
    id: 'soundcloud',
    name: 'SoundCloud',
    desc: 'Оранжевый стиль · без bloom/blur',
    bg: '#111111',
    bloom: '#FF5500'
  },
  {
    id: 'yandex',
    name: 'Yandex Music',
    desc: 'Жёлтый акцент · без bloom/blur',
    bg: '#0f0f0f',
    bloom: '#FFCC00'
  },
  {
    id: 'white-sky',
    name: 'White Sky',
    desc: 'Белая с голубым bloom',
    bg: 'linear-gradient(135deg,#ffffff,#e0f2fe)',
    bloom: '#38BDF8'
  },
  {
    id: 'white-rose',
    name: 'White Rose',
    desc: 'Белая с розовым bloom',
    bg: 'linear-gradient(135deg,#ffffff,#ffe4e6)',
    bloom: '#F43F5E'
  },
  {
    id: 'white-violet',
    name: 'White Violet',
    desc: 'Белая с фиолетовым bloom',
    bg: 'linear-gradient(135deg,#ffffff,#ede9fe)',
    bloom: '#8B5CF6'
  },
  {
    id: 'white-mint',
    name: 'White Mint',
    desc: 'Белая с мятным bloom',
    bg: 'linear-gradient(135deg,#ffffff,#d1fae5)',
    bloom: '#10B981'
  },
  {
    id: 'white-amber',
    name: 'White Amber',
    desc: 'Белая с янтарным bloom',
    bg: 'linear-gradient(135deg,#ffffff,#fef3c7)',
    bloom: '#F59E0B'
  },
  {
    id: 'white-sunset',
    name: 'White Sunset',
    desc: 'Белая с закатным bloom',
    bg: 'linear-gradient(135deg,#ffffff,#ffedd5)',
    bloom: '#F97316'
  },
  { id: 'obsidian', name: 'Obsidian', desc: 'Графит и холодный титан', bg: '#090A0C', bloom: 'rgba(186,198,216,0.6)' },
  { id: 'espresso', name: 'Espresso', desc: 'Тёмный эспрессо и карамель', bg: '#0E0A08', bloom: '#C28554' },
  { id: 'matcha', name: 'Matcha', desc: 'Японский матча и мох', bg: '#080D0A', bloom: '#84B07A' },
  { id: 'bordeaux', name: 'Bordeaux', desc: 'Винный бордо и бархат', bg: '#100609', bloom: '#A83854' },
  { id: 'slate', name: 'Slate Studio', desc: 'Скандинавский сине-серый', bg: '#0A0E14', bloom: '#6E96C2' },
  { id: 'tokyo', name: 'Tokyo Midnight', desc: 'Глубокий индиго и луна', bg: '#070812', bloom: '#727CE0' },
  { id: 'copper', name: 'Copper', desc: 'Матовая медь и бронза', bg: '#0F0907', bloom: '#C4724A' },
  {
    id: 'white-sandstone',
    name: 'Sandstone',
    desc: 'Тёплый песок и камень',
    bg: 'linear-gradient(135deg,#f8f5ef,#e8dfd0)',
    bloom: '#C4986A'
  },
  {
    id: 'white-arctic',
    name: 'Arctic',
    desc: 'Ледяной светлый минимализм',
    bg: 'linear-gradient(135deg,#f5f9fd,#dce8f5)',
    bloom: '#78A8DA'
  },
  {
    id: 'white-paper',
    name: 'Paper',
    desc: 'Архивная бумага и тушь',
    bg: 'linear-gradient(135deg,#faf8f4,#ebe6dc)',
    bloom: '#8C8880'
  }
];

const ToggleRow: React.FC<{
  title: string;
  subtitle: string;
  checked: boolean;
  onChange: () => void;
}> = ({ title, subtitle, checked, onChange }) => {
  const theme = usePlayerStore((s) => s.settings.theme);
  const isMinimal = isMinimalTheme(theme);
  const isBrand = isBrandTheme(theme);
  const isLight = isLightThemeId(theme);
  const brandPal = isBrand ? getMinimalPalette(theme) : null;
  if (isBrand && brandPal) {
    return (
      <div
        onClick={onChange}
        style={{
          backgroundColor: checked ? 'rgba(255,255,255,0.04)' : 'transparent',
          borderColor: brandPal.border
        }}
        className="flex items-center justify-between gap-4 px-4 py-3.5 rounded-[12px] border transition-colors cursor-pointer hover:bg-white/[0.04]"
      >
        <div className="min-w-0 pr-2">
          <div className="text-[13px] font-semibold text-white leading-snug">{title}</div>
          <div className="text-[12px] text-[#B3B3B3] mt-0.5 leading-snug">{subtitle}</div>
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onChange();
          }}
          style={{
            backgroundColor: checked ? brandPal.btnBg : '#3E3E42'
          }}
          className="w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 cursor-pointer"
        >
          <div
            style={{
              backgroundColor: checked ? brandPal.btnText : '#FFFFFF'
            }}
            className={`w-5 h-5 rounded-full transition-transform ${
              checked ? 'translate-x-5' : 'translate-x-0'
            }`}
          />
        </button>
      </div>
    );
  }
  if (isMinimal) {
    return (
      <div
        data-minimal-row={checked ? 'on' : 'off'}
        onClick={onChange}
        className={`flex items-center justify-between gap-4 px-4 py-3.5 rounded-[12px] border transition-colors cursor-pointer ${
          isLight
            ? checked
              ? 'bg-[#EAECEF] border-black/[0.20]'
              : 'bg-white border-black/[0.08] hover:border-black/[0.15]'
            : checked
              ? 'bg-white/[0.07] border-white/[0.24]'
              : 'bg-black/25 border-white/[0.07] hover:border-white/[0.14]'
        }`}
      >
        <div className="min-w-0 pr-2">
          <div className={`text-[13px] font-semibold leading-snug ${isLight ? 'text-zinc-900' : 'text-white'}`}>
            {title}
          </div>
          <div className={`text-[12px] mt-0.5 leading-snug ${isLight ? 'text-zinc-500' : 'text-[#7E7E86]'}`}>
            {subtitle}
          </div>
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onChange();
          }}
          className={`shrink-0 px-3 py-1.5 rounded-[8px] border text-[11px] font-medium uppercase tracking-[0.06em] inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
            isLight
              ? checked
                ? 'bg-zinc-900 border-zinc-900 text-white'
                : 'bg-black/[0.03] border-black/[0.12] text-zinc-500 hover:text-zinc-800'
              : checked
                ? 'bg-white/[0.08] border-white/[0.28] text-white'
                : 'bg-white/[0.02] border-white/[0.08] text-[#6E6E76] hover:text-zinc-300'
          }`}
        >
          {checked && <Check className="w-3 h-3 shrink-0" />}
          <span>{checked ? 'Включено' : 'Выключено'}</span>
        </button>
      </div>
    );
  }
  return (
    <div className="flex items-center justify-between py-3.5 border-b border-white/[0.06] last:border-b-0">
      <div className="pr-4">
        <div className="text-sm font-medium text-white">{title}</div>
        <div className="text-xs text-zinc-400 mt-0.5">{subtitle}</div>
      </div>
      <button
        onClick={onChange}
        className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${checked ? 'bg-white' : 'bg-white/15'}`}
      >
        <div
          className={`w-5 h-5 rounded-full transition-transform ${
            checked ? 'translate-x-5 bg-black' : 'translate-x-0 bg-zinc-400'
          }`}
        />
      </button>
    </div>
  );
};

function Segmented<T extends string>({
  options,
  value,
  onChange
}: {
  options: Array<{ id: T; label: string }>;
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-white/[0.06] border border-white/[0.10]">
      {options.map((opt) => (
        <button
          key={opt.id}
          onClick={() => onChange(opt.id)}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
            value === opt.id ? 'bg-white text-black shadow-sm' : 'text-zinc-400 hover:text-white'
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

export const SettingsView: React.FC<{ minimalModal?: boolean; onClose?: () => void }> = ({
  minimalModal = false,
  onClose
}) => {
  const {
    settings,
    stats,
    playlists,
    crossfadeSec,
    normalizeEnabled,
    user,
    hotkeys,
    settingsTab,
    coverBloomColor,
    sidebarEditMode,
    setSidebarEditMode,
    updateSettings,
    resetDesignSettings,
    setCrossfade,
    toggleNormalize,
    setEqModalOpen,
    clearSearchCache,
    setHotkey,
    resetHotkeys,
    setUser,
    logoutUser,
    openAuthModal,
    setSettingsTab,
    setSettingsFocus,
    setActiveView,
    setToast
  } = usePlayerStore();

  const tab = settingsTab;
  const setTab = setSettingsTab;
  const [subTab, setSubTabState] = useState<AppearanceSubTab>(() => {
    try {
      const saved = localStorage.getItem('norzify_settings_subtab');
      if (
        saved === 'navigation' ||
        saved === 'interface' ||
        saved === 'effects' ||
        saved === 'themes' ||
        saved === 'wave' ||
        saved === 'miniplayer' ||
        saved === 'fullscreen'
      ) {
        return saved;
      }
    } catch {}
    return 'navigation';
  });
  const setSubTab = (next: AppearanceSubTab) => {
    try {
      localStorage.setItem('norzify_settings_subtab', next);
    } catch {}
    setSubTabState(next);
  };

  // Auto-exit iOS sidebar edit mode when leaving Settings
  useEffect(() => {
    return () => {
      setSidebarEditMode(false);
    };
  }, [setSidebarEditMode]);
  const [fontPage, setFontPage] = useState(0);
  const [recordingAction, setRecordingAction] = useState<HotkeyAction | null>(null);

  // Google OAuth config state
  const [googleClientId, setGoogleClientId] = useState('');
  const [googleClientSecret, setGoogleClientSecret] = useState('');
  const [showGoogleCfg, setShowGoogleCfg] = useState(false);

  // Discord Rich Presence state
  const [discordEnabled, setDiscordEnabled] = useState(true);
  const [discordConnected, setDiscordConnected] = useState(false);
  const [discordClientId, setDiscordClientId] = useState('');
  const [showDiscordAdv, setShowDiscordAdv] = useState(false);

  // Profile Editor state
  const [profName, setProfName] = useState('');
  const [profUsername, setProfUsername] = useState('');
  const [profStatus, setProfStatus] = useState('');
  const [profBio, setProfBio] = useState('');
  const [profAvatarFrame, setProfAvatarFrame] = useState<AvatarFrameId>('none');
  const [profCardFrame, setProfCardFrame] = useState<CardFrameId>('none');
  const [profNickGradient, setProfNickGradient] = useState<NickGradientId>('none');
  const [customGradC1, setCustomGradC1] = useState('#ff4d6d');
  const [customGradC2, setCustomGradC2] = useState('#38bdf8');
  const [customGradAnim, setCustomGradAnim] = useState(true);
  const [profFrameTab, setProfFrameTab] = useState<'avatar' | 'card' | 'nick'>('avatar');
  const [profFrameFilter, setProfFrameFilter] = useState<'all' | 'animated' | 'static'>('all');
  const [customFrameC1, setCustomFrameC1] = useState('#f472b6');
  const [customFrameC2, setCustomFrameC2] = useState('#818cf8');
  const [customFrameAnim, setCustomFrameAnim] = useState(true);
  const [customFrameBloom, setCustomFrameBloom] = useState<number>(2);
  const [profPanelTheme, setProfPanelTheme] = useState<ProfilePanelTheme>({ ...DEFAULT_PROFILE_PANEL_THEME });
  const [profAutoStatus, setProfAutoStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const lastSavedSigRef = React.useRef<string>('');
  const [tasteShelf, setTasteShelf] = useState<TasteShelf>({ tracks: [], albums: [], artists: [] });
  const [shelfTab, setShelfTab] = useState<'tracks' | 'albums' | 'artists'>('tracks');
  const [shelfQuery, setShelfQuery] = useState('');
  const [shelfSearchRes, setShelfSearchRes] = useState<any[]>([]);
  const [shelfSearching, setShelfSearching] = useState(false);
  const [profAccent, setProfAccent] = useState('#FFFFFF');
  const [profSaving, setProfSaving] = useState(false);
  const [profUploading, setProfUploading] = useState<'avatar' | 'banner' | 'background' | null>(null);
  const [autoLaunch, setAutoLaunch] = useState(true);
  const [customThemeModalOpen, setCustomThemeModalOpen] = useState(false);
  const [editingPresetId, setEditingPresetId] = useState<string | null>(null);
  const [draftCustomThemeName, setDraftCustomThemeName] = useState('Моя тема');
  const [draftCustomTheme, setDraftCustomTheme] = useState<{
    bloomColor: string;
    surfaceOpacity: number;
    backgroundUrl: string | null;
  }>({
    bloomColor: settings.customTheme?.bloomColor || '#8B5CF6',
    surfaceOpacity: settings.customTheme?.surfaceOpacity ?? 0.65,
    backgroundUrl: settings.customTheme?.backgroundUrl || null
  });
  const [pendingDeletePreset, setPendingDeletePreset] = useState<CustomThemePreset | null>(null);
  const [confirmResetDesignOpen, setConfirmResetDesignOpen] = useState(false);
  const [renamingPresetId, setRenamingPresetId] = useState<string | null>(null);
  const [renamingPresetValue, setRenamingPresetValue] = useState('');
  const [accountBgParallax, setAccountBgParallax] = useState({ x: 0, y: 0 });

  // Auto-updater state
  const [appInfo, setAppInfo] = useState<{ version: string; buildNumber: number; isPackaged: boolean }>({
    version: '1.4',
    buildNumber: 36,
    isPackaged: true
  });
  const [updateCheckRes, setUpdateCheckRes] = useState<{
    available: boolean;
    latestVersion?: string;
    latestBuild?: number;
    notes?: string;
    downloadUrl?: string;
    fileSizeMb?: number;
    error?: string;
  } | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [installingUpdate, setInstallingUpdate] = useState(false);
  const [updateProg, setUpdateProg] = useState<{ percent: number; stage: string } | null>(null);

  useEffect(() => {
    window.norzi?.getAutoLaunch?.().then((enabled) => {
      if (typeof enabled === 'boolean') setAutoLaunch(enabled);
    });
    window.norzi?.updaterGetInfo?.().then((info) => {
      if (info) setAppInfo(info);
    });
    const unsubUpd = window.norzi?.onUpdaterProgress?.((ev) => setUpdateProg(ev));
    window.norzi?.authGetGoogleConfig().then((cfg) => {
      if (cfg) {
        setGoogleClientId(cfg.clientId || '');
        setGoogleClientSecret(cfg.clientSecret || '');
      }
    });
    window.norzi?.discordGetStatus().then((st) => {
      if (st) {
        setDiscordEnabled(st.enabled);
        setDiscordConnected(st.connected);
        setDiscordClientId(st.clientId || '');
      }
    });
    return () => {
      unsubUpd?.();
    };
  }, []);

  useEffect(() => {
    if (user) {
      setProfName(user.displayName);
      setProfUsername(user.username);
      setProfStatus(user.statusText || '');
      setProfBio(user.bio);
      const frames = decodeProfileFrames(user.badge);
      setProfAvatarFrame(frames.avatarFrame);
      setProfCardFrame(frames.cardFrame);
      setProfNickGradient(frames.nickGradient);
      setProfPanelTheme(frames.panelTheme);
      const parsedCustom = parseCustomNickGradient(frames.nickGradient);
      if (parsedCustom) {
        setCustomGradC1(parsedCustom.c1);
        setCustomGradC2(parsedCustom.c2);
        setCustomGradAnim(parsedCustom.animated);
      }
      // Hydrate local profile appearance settings from Cloud (or migrate old local values to Cloud)
      const cloudApp = frames.appearance;
      if (frames.hasCloudAppearance) {
        const patchLocal: Record<string, any> = {};
        if (cloudApp.bgDim !== undefined) patchLocal.profileBgDim = cloudApp.bgDim;
        if (cloudApp.bgBlur !== undefined) patchLocal.profileBgBlur = cloudApp.bgBlur;
        if (cloudApp.statsBloomMode !== undefined) patchLocal.profileStatsBloomMode = cloudApp.statsBloomMode;
        if (cloudApp.statsBloomColor !== undefined) patchLocal.profileStatsBloomColor = cloudApp.statsBloomColor;
        if (cloudApp.glassOpacity !== undefined) patchLocal.profileGlassOpacity = cloudApp.glassOpacity;
        if (Object.keys(patchLocal).length > 0) {
          updateSettings(patchLocal);
        }
      }
      getCloudTasteShelf(user.id).then(setTasteShelf).catch(() => {});
      const acc = user.accentColor || '#FFFFFF';
      setProfAccent(acc);
      const effectiveAppearance = frames.hasCloudAppearance
        ? cloudApp
        : {
            bgDim: settings.profileBgDim ?? 0.45,
            bgBlur: settings.profileBgBlur ?? 6,
            statsBloomMode: settings.profileStatsBloomMode || 'profile',
            statsBloomColor: settings.profileStatsBloomColor || '#8B5CF6',
            glassOpacity: settings.profileGlassOpacity ?? 0.16,
            topArtistName: cloudApp.topArtistName || null,
            topArtistAvatarUrl: cloudApp.topArtistAvatarUrl || null
          };
      const initialBadge = encodeProfileFrames(
        frames.avatarFrame,
        frames.cardFrame,
        frames.nickGradient,
        frames.panelTheme,
        effectiveAppearance
      );
      lastSavedSigRef.current = JSON.stringify({
        displayName: (user.displayName || '').trim(),
        username: (user.username || '').trim().replace(/^@/, ''),
        statusText: (user.statusText || '').trim(),
        bio: (user.bio || '').trim(),
        badge: frames.hasCloudAppearance ? initialBadge : user.badge || '',
        accentColor: acc
      });
    }
  }, [user?.id]);

  // Interactive keybind recorder
  useEffect(() => {
    if (!recordingAction) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') {
        setRecordingAction(null);
        return;
      }
      const combo = keyboardEventToCombo(e);
      if (combo) {
        setHotkey(recordingAction, combo);
        setRecordingAction(null);
        setToast(`Клавиша назначена: ${formatCombo(combo)}`);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [recordingAction]);

  const saveProfilePatch = async (silent = false) => {
    if (!window.norzi || !user) return;
    const existingDec = decodeProfileFrames(user.badge);
    const patch = {
      displayName: profName.trim(),
      username: profUsername.trim().replace(/^@/, ''),
      statusText: profStatus.trim(),
      bio: profBio.trim(),
      badge: encodeProfileFrames(profAvatarFrame, profCardFrame, profNickGradient, profPanelTheme, {
        bgDim: settings.profileBgDim ?? 0.45,
        bgBlur: settings.profileBgBlur ?? 6,
        statsBloomMode: settings.profileStatsBloomMode || 'profile',
        statsBloomColor: settings.profileStatsBloomColor || '#8B5CF6',
        glassOpacity: settings.profileGlassOpacity ?? 0.16,
        topArtistName: existingDec.appearance.topArtistName || null,
        topArtistAvatarUrl: existingDec.appearance.topArtistAvatarUrl || null
      }),
      accentColor: profAccent
    };
    const sig = JSON.stringify(patch);
    if (silent && sig === lastSavedSigRef.current) return;
    lastSavedSigRef.current = sig;
    setProfSaving(true);
    setProfAutoStatus('saving');
    try {
      const inCloud = await hasCloudSession();
      if (inCloud) {
        const cloudUpdated = await updateCloudProfile(patch);
        await window.norzi.authUpdateProfile(patch).catch(() => null);
        if (cloudUpdated) setUser(cloudUpdated);
        if (!silent) setToast('Профиль сохранён в облаке');
      } else {
        const updated = await window.norzi.authUpdateProfile(patch);
        setUser(updated);
        if (!silent) setToast('Профиль обновлён');
      }
      setProfAutoStatus('saved');
    } catch (err: any) {
      if (!silent) {
        const msg = String(err?.message || 'Ошибка сохранения профиля').replace(
          /^Error invoking remote method '[^']+':\s*(Error:\s*)?/i,
          ''
        );
        setToast(msg);
      }
      setProfAutoStatus('idle');
    } finally {
      setProfSaving(false);
    }
  };

  // Instant Cloud Auto-Save whenever ANY profile setting changes (no need to click Save!)
  useEffect(() => {
    if (!user || !lastSavedSigRef.current) return;
    const t = setTimeout(() => {
      saveProfilePatch(true);
    }, 360);
    return () => clearTimeout(t);
  }, [
    user?.id,
    profName,
    profUsername,
    profStatus,
    profBio,
    profAvatarFrame,
    profCardFrame,
    profNickGradient,
    profAccent,
    profPanelTheme,
    settings.profileBgDim,
    settings.profileBgBlur,
    settings.profileStatsBloomMode,
    settings.profileStatsBloomColor,
    settings.profileGlassOpacity
  ]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveProfilePatch(false);
  };

  const clearProfileImage = async (kind: 'avatar' | 'banner' | 'background') => {
    if (!window.norzi || profUploading) return;
    setProfUploading(kind);
    try {
      const patch =
        kind === 'avatar'
          ? { avatarUrl: null }
          : kind === 'banner'
            ? { bannerUrl: null }
            : { backgroundUrl: null };
      const inCloud = await hasCloudSession();
      if (inCloud) {
        const cloudUpdated = await updateCloudProfile(patch);
        await window.norzi.authUpdateProfile(patch).catch(() => null);
        if (cloudUpdated) setUser(cloudUpdated);
      } else {
        const updated = await window.norzi.authUpdateProfile(patch);
        setUser(updated);
      }
      setToast(kind === 'avatar' ? 'Аватар удалён' : kind === 'banner' ? 'Баннер удалён' : 'Фон удалён');
    } catch (err: any) {
      setToast(err?.message || 'Не удалось удалить изображение');
    } finally {
      setProfUploading(null);
    }
  };

  // Live search for Taste Shelf (tracks / albums / artists)
  useEffect(() => {
    const q = shelfQuery.trim();
    if (q.length < 2 || !window.norzi) {
      setShelfSearchRes([]);
      setShelfSearching(false);
      return;
    }
    let cancelled = false;
    setShelfSearching(true);
    const t = setTimeout(async () => {
      try {
        if (shelfTab === 'tracks') {
          const res = await window.norzi?.searchTracks(q, 'soundcloud', 0);
          if (!cancelled) setShelfSearchRes(Array.isArray(res) ? res.slice(0, 8) : []);
        } else if (shelfTab === 'albums') {
          const res = await window.norzi?.searchAlbums(q);
          if (!cancelled) setShelfSearchRes(Array.isArray(res) ? res.slice(0, 8) : []);
        } else {
          const res = await window.norzi?.searchArtists(q);
          if (!cancelled) setShelfSearchRes(Array.isArray(res) ? res.slice(0, 8) : []);
        }
      } catch {
        if (!cancelled) setShelfSearchRes([]);
      } finally {
        if (!cancelled) setShelfSearching(false);
      }
    }, 260);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [shelfQuery, shelfTab]);

  const updateShelfCloud = (next: TasteShelf, msg?: string) => {
    setTasteShelf(next);
    setCloudTasteShelf(next).catch(() => {});
    if (msg) setToast(msg);
  };

  const pickProfileImage = async (kind: 'avatar' | 'banner' | 'background') => {
    if (!window.norzi || profUploading) return;
    const file = await window.norzi.pickImageFile();
    if (!file) return;
    setProfUploading(kind);
    try {
      const inCloud = await hasCloudSession();
      if (inCloud) {
        const uploadKind: 'avatar' | 'banner' | 'bg' = kind === 'background' ? 'bg' : kind;
        const publicUrl = await uploadCloudImage(file, uploadKind);
        if (!publicUrl) throw new Error('Не удалось загрузить изображение');
        const patch =
          kind === 'avatar'
            ? { avatarUrl: publicUrl }
            : kind === 'banner'
              ? { bannerUrl: publicUrl }
              : { backgroundUrl: publicUrl };
        const cloudUpdated = await updateCloudProfile(patch);
        await window.norzi.authUpdateProfile(patch).catch(() => null);
        if (cloudUpdated) setUser(cloudUpdated);
      } else {
        const updated = await window.norzi.authUpdateProfile(
          kind === 'avatar'
            ? { avatarFilePath: file }
            : kind === 'banner'
              ? { bannerFilePath: file }
              : { backgroundFilePath: file }
        );
        setUser(updated);
      }
      setToast(kind === 'avatar' ? 'Аватар обновлён' : kind === 'banner' ? 'Баннер обновлён' : 'Фон обновлён');
    } catch (err: any) {
      setToast(err?.message || 'Ошибка загрузки изображения');
    } finally {
      setProfUploading(null);
    }
  };

  const mainTabs: Array<{ id: SettingsTab; label: string; icon: React.ReactNode }> = [
    { id: 'appearance', label: 'Вид', icon: <Palette className="w-4 h-4" /> },
    { id: 'account', label: 'Аккаунт', icon: <User className="w-4 h-4" /> },
    { id: 'vpn', label: 'VPN', icon: <Shield className="w-4 h-4" /> },
    { id: 'hotkeys', label: 'Горячие клавиши', icon: <Keyboard className="w-4 h-4" /> },
    { id: 'audio', label: 'Аудио и система', icon: <Volume2 className="w-4 h-4" /> },
    { id: 'about', label: 'О программе', icon: <Info className="w-4 h-4" /> }
  ];

  const appearanceSubTabs: Array<{ id: AppearanceSubTab; label: string }> = [
    { id: 'navigation', label: 'Навигация' },
    { id: 'interface', label: 'Интерфейс' },
    { id: 'effects', label: 'Фон и эффекты' },
    { id: 'themes', label: `Темы (${THEMES.length})` },
    { id: 'wave', label: 'Моя волна' },
    { id: 'miniplayer', label: 'Мини-плеер' },
    { id: 'fullscreen', label: 'Fullscreen' }
  ];

  const activeAccountBg = tab === 'account' ? user?.backgroundUrl || null : null;

  useEffect(() => {
    if (!activeAccountBg || settings.gameMode) {
      setAccountBgParallax({ x: 0, y: 0 });
      return;
    }
    const onMove = (e: MouseEvent) => {
      const nx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 16;
      const ny = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 12;
      setAccountBgParallax({ x: nx, y: ny });
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    return () => window.removeEventListener('mousemove', onMove);
  }, [activeAccountBg, settings.gameMode]);

  const minimalNavItems: Array<{
    key: string;
    group: 'appearance' | 'account' | 'app';
    tab: SettingsTab;
    subTab?: AppearanceSubTab;
    label: string;
    desc: string;
    icon: React.ReactNode;
  }> = [
    { key: 'navigation', group: 'appearance', tab: 'appearance', subTab: 'navigation', label: 'Навигация', desc: 'Боковая панель, вкладки и расположение поиска.', icon: <Layout className="w-4 h-4" /> },
    { key: 'interface', group: 'appearance', tab: 'appearance', subTab: 'interface', label: 'Интерфейс', desc: 'Шрифты, масштаб, плотность списков и обложки.', icon: <SlidersHorizontal className="w-4 h-4" /> },
    { key: 'effects', group: 'appearance', tab: 'appearance', subTab: 'effects', label: 'Фон и эффекты', desc: 'Параметры фона, анимаций и отображения.', icon: <Sparkles className="w-4 h-4" /> },
    { key: 'themes', group: 'appearance', tab: 'appearance', subTab: 'themes', label: 'Темы', desc: 'Выбор темы оформления и пользовательские пресеты.', icon: <Palette className="w-4 h-4" /> },
    { key: 'wave', group: 'appearance', tab: 'appearance', subTab: 'wave', label: 'Волна', desc: 'Оформление и поведение Моей волны.', icon: <Radio className="w-4 h-4" /> },
    { key: 'miniplayer', group: 'appearance', tab: 'appearance', subTab: 'miniplayer', label: 'Мини-плеер', desc: 'Нижняя панель управления воспроизведением.', icon: <Disc3 className="w-4 h-4" /> },
    { key: 'fullscreen', group: 'appearance', tab: 'appearance', subTab: 'fullscreen', label: 'Fullscreen', desc: 'Полноэкранный режим, текст песен и ползунок.', icon: <Maximize2 className="w-4 h-4" /> },
    { key: 'account', group: 'account', tab: 'account', label: 'Профиль', desc: 'Профиль, оформление карточки и облачная синхронизация.', icon: <User className="w-4 h-4" /> },
    { key: 'vpn', group: 'account', tab: 'vpn', label: 'VPN', desc: 'Локальный прокси для SoundCloud и YouTube (только для Norzify).', icon: <Shield className="w-4 h-4" /> },
    { key: 'hotkeys', group: 'app', tab: 'hotkeys', label: 'Управление', desc: 'Горячие клавиши плеера и навигации.', icon: <Keyboard className="w-4 h-4" /> },
    { key: 'audio', group: 'app', tab: 'audio', label: 'Аудио и система', desc: 'Воспроизведение, кроссфейд, кэш и поведение приложения.', icon: <Volume2 className="w-4 h-4" /> },
    { key: 'about', group: 'app', tab: 'about', label: 'О программе', desc: 'Версия Norzify, обновления и информация о сборке.', icon: <Info className="w-4 h-4" /> }
  ];

  const activeMinimalNav =
    minimalNavItems.find((item) =>
      tab === 'appearance' ? item.tab === 'appearance' && item.subTab === subTab : item.tab === tab
    ) || minimalNavItems[0];

  // Live contextual spotlight sync for the right-shifted app stage
  useEffect(() => {
    if (!minimalModal) return;
    if (tab === 'appearance') {
      if (subTab === 'navigation') setSettingsFocus('navigation');
      else if (subTab === 'effects') setSettingsFocus('effects');
      else if (subTab === 'wave') setSettingsFocus('wave');
      else if (subTab === 'miniplayer') setSettingsFocus('miniplayer');
      else if (subTab === 'fullscreen') setSettingsFocus('fullscreen');
      else setSettingsFocus('none');
    } else {
      setSettingsFocus('none');
    }
  }, [minimalModal, tab, subTab, setSettingsFocus]);

  useEffect(() => {
    return () => {
      setSettingsFocus('none');
    };
  }, [setSettingsFocus]);

  const settingsTabsBody = (
        <AnimatePresence mode="wait">
          {/* ==================== TAB 1: ВИД ==================== */}
          {tab === 'appearance' && (
            <motion.div
              key="tab-appearance"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="space-y-5"
            >
              {/* Sub-tabs: Главный / Темы / Мини-плеер / Fullscreen (hidden in Minimal modal since they live in left sidebar) */}
              {!minimalModal && (
                <div className="flex flex-wrap items-center gap-2">
                  {appearanceSubTabs.map((st) => (
                    <button
                      key={st.id}
                      onClick={() => setSubTab(st.id)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-medium border transition-all ${
                        subTab === st.id
                          ? 'bg-white text-black border-white'
                          : 'bg-white/[0.04] text-zinc-400 hover:text-white border-white/[0.10]'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              )}

              {/* ==================== SUBTAB: НАВИГАЦИЯ ==================== */}
              {subTab === 'navigation' && (() => {
                const isZenRail = (settings.sidebarStyle || 'zen-rail') === 'zen-rail';
                const isTopBar = (settings.sidebarPosition || 'left') === 'top';
                return (
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
                    <section className="rounded-3xl mono-surface p-6 space-y-5">
                      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                        <Layout className="w-4 h-4 text-white" />
                        <span>Боковая панель</span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/[0.06]">
                        <div>
                          <div className="text-sm font-medium text-white">Расположение</div>
                          <div className="text-xs text-zinc-400">Сторона экрана для панели навигации</div>
                        </div>
                        <Segmented<SidebarPosition>
                          value={settings.sidebarPosition || 'left'}
                          onChange={(sidebarPosition) => {
                            if (sidebarPosition === 'top' && isZenRail) {
                              updateSettings({ sidebarPosition, sidebarStyle: 'classic' });
                            } else {
                              updateSettings({ sidebarPosition });
                            }
                          }}
                          options={
                            isZenRail
                              ? [
                                  { id: 'left', label: 'Слева' },
                                  { id: 'right', label: 'Справа' }
                                ]
                              : [
                                  { id: 'left', label: 'Слева' },
                                  { id: 'right', label: 'Справа' },
                                  { id: 'top', label: 'Сверху' }
                                ]
                          }
                        />
                      </div>

                      {!isTopBar && (
                        <div className="pt-3 border-t border-white/[0.06] space-y-2.5">
                          <div className="text-sm font-medium text-white">Стиль панели</div>
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                            {(
                              [
                                { id: 'zen-rail', label: 'Узкий док', desc: 'Минимал-иконки' },
                                { id: 'classic', label: 'Классика', desc: 'Полный список' },
                                { id: 'floating', label: 'Парящий док', desc: 'Скруглённая капсула' },
                                { id: 'glass-bloom', label: 'Кристальный блум', desc: 'Свечение панели' },
                                { id: 'neon-rail', label: 'Неоновая линия', desc: 'Светящаяся грань' },
                                { id: 'archive', label: 'Архивный', desc: 'Строгий стиль' },
                                { id: 'cards', label: 'Карточный', desc: 'Отдельные плашки' }
                              ] as const
                            ).map((st) => {
                              const active = (settings.sidebarStyle || 'zen-rail') === st.id;
                              return (
                                <button
                                  key={st.id}
                                  type="button"
                                  onClick={() => updateSettings({ sidebarStyle: st.id })}
                                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                                    active
                                      ? 'bg-white text-black border-white shadow-lg'
                                      : 'bg-white/[0.04] text-white border-white/[0.08] hover:bg-white/[0.09]'
                                  }`}
                                >
                                  <div className="text-xs font-bold leading-tight">{st.label}</div>
                                  <div className={`text-[10px] mt-0.5 ${active ? 'text-zinc-700' : 'text-zinc-400'}`}>
                                    {st.desc}
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {isZenRail && !isTopBar && (
                        <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/[0.08] space-y-3.5">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <div className="text-sm font-medium text-white">Блум «Узкого дока»</div>
                              <div className="text-xs text-zinc-400">
                                {Math.round((settings.zenRailBloom ?? 0.65) * 100)}%
                              </div>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={1}
                              step={0.05}
                              value={settings.zenRailBloom ?? 0.65}
                              onChange={(e) => updateSettings({ zenRailBloom: parseFloat(e.target.value) })}
                              className="w-48 accent-white cursor-pointer"
                            />
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-white/[0.06]">
                            <div>
                              <div className="text-sm font-medium text-white">Прозрачность «Узкого дока»</div>
                              <div className="text-xs text-zinc-400">
                                {Math.round((settings.zenRailOpacity ?? 0.92) * 100)}%
                              </div>
                            </div>
                            <input
                              type="range"
                              min={0.2}
                              max={1}
                              step={0.05}
                              value={settings.zenRailOpacity ?? 0.92}
                              onChange={(e) => updateSettings({ zenRailOpacity: parseFloat(e.target.value) })}
                              className="w-48 accent-white cursor-pointer"
                            />
                          </div>
                        </div>
                      )}

                      {!isZenRail && !isTopBar && (
                        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/[0.06]">
                          <div>
                            <div className="text-sm font-medium text-white">Прозрачность панели</div>
                            <div className="text-xs text-zinc-400">
                              {Math.round((settings.sidebarOpacity ?? 0.85) * 100)}%
                            </div>
                          </div>
                          <input
                            type="range"
                            min={0.35}
                            max={1}
                            step={0.05}
                            value={settings.sidebarOpacity ?? 0.85}
                            onChange={(e) => updateSettings({ sidebarOpacity: parseFloat(e.target.value) })}
                            className="w-48 accent-white cursor-pointer"
                          />
                        </div>
                      )}
                    </section>

                    <section className="rounded-3xl mono-surface p-6 space-y-5">
                      <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                        Вкладки и поиск
                      </div>

                      {!isZenRail && (
                        <>
                          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/[0.06]">
                            <div className="text-sm font-medium text-white">Стиль активной вкладки</div>
                            <Segmented<TabStyle>
                              value={settings.tabStyle}
                              onChange={(tabStyle) => updateSettings({ tabStyle })}
                              options={[
                                { id: 'pill', label: 'Пилюли' },
                                { id: 'glass', label: 'Стекло' },
                                { id: 'minimal', label: 'Минимал' }
                              ]}
                            />
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/[0.06]">
                            <div className="text-sm font-medium text-white">Позиция поиска</div>
                            <Segmented<SearchPosition>
                              value={settings.searchPosition}
                              onChange={(searchPosition) => updateSettings({ searchPosition })}
                              options={[
                                { id: 'sidebar', label: 'В сайдбаре' },
                                { id: 'topbar', label: 'В шапке' }
                              ]}
                            />
                          </div>
                        </>
                      )}

                      <div className="pt-2 border-t border-white/[0.06] space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <div className="text-sm font-medium text-white">Порядок вкладок</div>
                            <div className="text-xs text-zinc-400">Перетаскивайте иконки прямо на панели</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setSidebarEditMode(!sidebarEditMode)}
                            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all border cursor-pointer ${
                              sidebarEditMode
                                ? 'bg-white text-black border-white shadow-[0_0_24px_rgba(255,255,255,0.35)]'
                                : 'bg-white/[0.07] text-white border-white/[0.14] hover:bg-white/[0.14]'
                            }`}
                          >
                            {sidebarEditMode ? 'Готово' : 'Редактировать'}
                          </button>
                        </div>

                        {!isZenRail && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {(
                              [
                                { id: 'discover', label: 'Обзор' },
                                { id: 'search', label: 'Поиск' },
                                { id: 'taste-map', label: 'Карта вкуса' },
                                { id: 'library', label: 'Медиатека' },
                                { id: 'friends', label: 'Друзья' }
                              ] as const
                            ).map((t) => {
                              const hiddenTabs = settings.hiddenSidebarTabs || [];
                              const isHidden = hiddenTabs.includes(t.id);
                              return (
                                <button
                                  key={t.id}
                                  type="button"
                                  onClick={() => {
                                    const next = isHidden
                                      ? hiddenTabs.filter((id) => id !== t.id)
                                      : [...hiddenTabs, t.id];
                                    updateSettings({ hiddenSidebarTabs: next });
                                  }}
                                  className={`px-3 py-1 rounded-full text-[11px] font-medium border transition-all cursor-pointer ${
                                    isHidden
                                      ? 'bg-white/[0.03] text-zinc-500 border-white/[0.06] line-through hover:text-zinc-300'
                                      : 'bg-white/[0.10] text-white border-white/[0.18] hover:bg-white/[0.16]'
                                  }`}
                                >
                                  {t.label}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </section>
                  </div>
                );
              })()}

              {/* ==================== SUBTAB: ИНТЕРФЕЙС ==================== */}
              {subTab === 'interface' && (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
                  <section className="rounded-3xl mono-surface p-6 space-y-5">
                    <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      Шрифты и масштаб
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/[0.06]">
                      <div>
                        <div className="text-sm font-medium text-white">Масштаб интерфейса</div>
                        <div className="text-xs text-zinc-400">{Math.round(settings.uiScale * 100)}%</div>
                      </div>
                      <input
                        type="range"
                        min={0.9}
                        max={1.1}
                        step={0.05}
                        value={settings.uiScale}
                        onChange={(e) => updateSettings({ uiScale: parseFloat(e.target.value) })}
                        className="w-48 accent-white cursor-pointer"
                      />
                    </div>

                    <div className="space-y-3 pt-3 border-t border-white/[0.06]">
                      {(() => {
                        const FONT_OPTIONS: Array<{ id: FontFamilyOption; name: string; css: string; desc: string }> = [
                          { id: 'montserrat', name: 'Montserrat', css: "'Montserrat', sans-serif", desc: 'По умолчанию' },
                          { id: 'open-sans', name: 'Open Sans', css: "'Open Sans', sans-serif", desc: 'Нейтральный' },
                          { id: 'nunito', name: 'Nunito', css: "'Nunito', sans-serif", desc: 'Мягкий' },
                          { id: 'druk', name: 'Druk Wide', css: "'Druk Wide Bold', sans-serif", desc: 'Широкий' },
                          { id: 'soyuz-grotesk', name: 'Soyuz Grotesk', css: "'Soyuz Grotesk', sans-serif", desc: 'Гротеск' },
                          { id: 'advent-pro', name: 'Advent Pro', css: "'Advent Pro UltraExpanded', sans-serif", desc: 'Ультра-широкий' },
                          { id: 'lack', name: 'Lack', css: "'Lack', sans-serif", desc: 'Минимал' },
                          { id: 'lack-line', name: 'Lack Line', css: "'Lack Line', sans-serif", desc: 'Линейный' },
                          { id: '3270-condensed', name: '3270 Mono', css: "'3270 Condensed', monospace", desc: 'Терминал' }
                        ];
                        const pageSize = 4;
                        const totalPages = Math.ceil(FONT_OPTIONS.length / pageSize);
                        const safePage = Math.max(0, Math.min(totalPages - 1, fontPage));
                        const visibleFonts = FONT_OPTIONS.slice(safePage * pageSize, safePage * pageSize + pageSize);
                        return (
                          <>
                            <div className="flex items-center justify-between gap-2">
                              <div className="text-sm font-medium text-white">Шрифт</div>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={safePage === 0}
                                  onClick={() => setFontPage((p) => Math.max(0, p - 1))}
                                  className="w-7 h-7 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] disabled:opacity-30 border border-white/[0.10] text-white flex items-center justify-center cursor-pointer"
                                >
                                  <ChevronLeft className="w-3.5 h-3.5" />
                                </button>
                                <span className="text-[11px] font-mono text-zinc-400 px-1 tabular-nums">
                                  {safePage + 1}/{totalPages}
                                </span>
                                <button
                                  type="button"
                                  disabled={safePage >= totalPages - 1}
                                  onClick={() => setFontPage((p) => Math.min(totalPages - 1, p + 1))}
                                  className="w-7 h-7 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] disabled:opacity-30 border border-white/[0.10] text-white flex items-center justify-center cursor-pointer"
                                >
                                  <ChevronRight className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              {visibleFonts.map((f) => {
                                const active = (settings.fontFamily || 'montserrat') === f.id;
                                return (
                                  <button
                                    key={f.id}
                                    onClick={() => updateSettings({ fontFamily: f.id })}
                                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                                      active
                                        ? 'border-white bg-white/[0.12] ring-1 ring-white/40'
                                        : 'border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.07]'
                                    }`}
                                  >
                                    <div style={{ fontFamily: f.css }} className="text-sm font-bold text-white truncate">
                                      {f.name}
                                    </div>
                                    <div className="text-[10px] text-zinc-500 mt-0.5 truncate">{f.desc}</div>
                                  </button>
                                );
                              })}
                            </div>
                          </>
                        );
                      })()}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/[0.06]">
                      <div className="text-sm font-medium text-white">Размер шрифта</div>
                      <Segmented<FontSizeOption>
                        value={settings.fontSize}
                        onChange={(fontSize) => updateSettings({ fontSize })}
                        options={[
                          { id: 'sm', label: 'Мелкий' },
                          { id: 'md', label: 'Обычный' },
                          { id: 'lg', label: 'Крупный' }
                        ]}
                      />
                    </div>
                  </section>

                  <section className="rounded-3xl mono-surface p-6 space-y-5">
                    <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      Панели и списки
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/[0.06]">
                      <div className="text-sm font-medium text-white">Скругление углов</div>
                      <Segmented<BorderRadiusPreset>
                        value={settings.borderRadius || 'normal'}
                        onChange={(borderRadius) => updateSettings({ borderRadius })}
                        options={[
                          { id: 'sharp', label: 'Острые' },
                          { id: 'normal', label: 'Стандарт' },
                          { id: 'rounded', label: 'Мягкие' },
                          { id: 'ultra', label: 'Ультра' }
                        ]}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/[0.06]">
                      <div className="text-sm font-medium text-white">Плотность треков</div>
                      <Segmented<TrackDensity>
                        value={settings.trackDensity || 'comfortable'}
                        onChange={(trackDensity) => updateSettings({ trackDensity })}
                        options={[
                          { id: 'compact', label: 'Компакт' },
                          { id: 'comfortable', label: 'Стандарт' },
                          { id: 'spacious', label: 'Просторно' }
                        ]}
                      />
                    </div>

                    <div className="pt-3 border-t border-white/[0.06] grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-zinc-200 font-medium">Плотность поиска</span>
                          <span className="font-mono text-zinc-400">
                            {Math.round((settings.searchPanelOpacity ?? 0.62) * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={20}
                          max={95}
                          step={5}
                          value={Math.round((settings.searchPanelOpacity ?? 0.62) * 100)}
                          onChange={(e) => updateSettings({ searchPanelOpacity: Number(e.target.value) / 100 })}
                          className="w-full accent-white cursor-pointer"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-zinc-200 font-medium">Блум поиска</span>
                          <span className="font-mono text-zinc-400">
                            {Math.round((settings.searchPanelBloom ?? 0.45) * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          value={Math.round((settings.searchPanelBloom ?? 0.45) * 100)}
                          onChange={(e) => updateSettings({ searchPanelBloom: Number(e.target.value) / 100 })}
                          className="w-full accent-white cursor-pointer"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/[0.06]">
                      <div>
                        <div className="text-sm font-medium text-white">Дата выхода треков</div>
                        <div className="text-xs text-zinc-400">Показывать дату релиза у треков в списках и мини-плеере</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => updateSettings({ showTrackReleaseDate: !(settings.showTrackReleaseDate ?? false) })}
                        className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 cursor-pointer ${
                          (settings.showTrackReleaseDate ?? false) ? 'bg-white' : 'bg-white/15'
                        }`}
                      >
                        <div
                          className={`w-5 h-5 rounded-full transition-transform ${
                            (settings.showTrackReleaseDate ?? false) ? 'translate-x-5 bg-black' : 'translate-x-0 bg-zinc-400'
                          }`}
                        />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/[0.06]">
                      <div>
                        <div className="text-sm font-medium text-white">Скринсейвер (Ambient)</div>
                        <div className="text-xs text-zinc-400">Обложка и часы при бездействии</div>
                      </div>
                      <div className="flex items-center gap-2">
                        {(settings.ambientScreensaver ?? true) && (
                          <div className="flex items-center gap-1">
                            {[1, 2, 3, 5].map((m) => (
                              <button
                                key={m}
                                type="button"
                                onClick={() => updateSettings({ ambientIdleMinutes: m })}
                                className={`px-2 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                                  (settings.ambientIdleMinutes ?? 2) === m
                                    ? 'bg-white text-black border-white'
                                    : 'bg-white/[0.04] text-zinc-400 hover:text-white border-white/[0.08]'
                                }`}
                              >
                                {m}м
                              </button>
                            ))}
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => updateSettings({ ambientScreensaver: !(settings.ambientScreensaver ?? true) })}
                          className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 cursor-pointer ${
                            (settings.ambientScreensaver ?? true) ? 'bg-white' : 'bg-white/15'
                          }`}
                        >
                          <div
                            className={`w-5 h-5 rounded-full transition-transform ${
                              (settings.ambientScreensaver ?? true) ? 'translate-x-5 bg-black' : 'translate-x-0 bg-zinc-400'
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  </section>
                </div>
              )}

              {/* ==================== SUBTAB: ФОН И ЭФФЕКТЫ ==================== */}
              {subTab === 'effects' && (() => {
                const gm = Boolean(settings.gameMode);
                return (
                  <div className="space-y-4">
                    {gm && (
                      <div className="rounded-2xl bg-amber-500/10 border border-amber-400/25 px-4 py-3 flex items-center justify-between gap-3 text-xs text-amber-200">
                        <span>Игровой режим включён — тяжёлые визуальные эффекты отключены для максимального FPS.</span>
                        <button
                          type="button"
                          onClick={() => updateSettings({ gameMode: false })}
                          className="px-3 py-1 rounded-lg bg-white text-black font-semibold shrink-0 cursor-pointer"
                        >
                          Выключить
                        </button>
                      </div>
                    )}

                    <div className={`grid grid-cols-1 xl:grid-cols-2 gap-5 items-start ${gm ? 'opacity-45 pointer-events-none select-none' : ''}`}>
                      <section className="rounded-3xl mono-surface p-6 space-y-5">
                        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                          <Wand2 className="w-4 h-4 text-white" />
                          <span>Фон</span>
                        </div>

                        <div className="pt-1 border-t border-white/[0.06]">
                          <ToggleRow
                            title="Анимированный фон"
                            subtitle="Паттерны и фоновые слои"
                            checked={settings.animatedBg}
                            onChange={() => updateSettings({ animatedBg: !settings.animatedBg })}
                          />
                          {settings.animatedBg && (
                            <ToggleRow
                              title="Параллакс сетки"
                              subtitle="Смещение фона вслед за курсором"
                              checked={settings.parallaxGrid}
                              onChange={() => updateSettings({ parallaxGrid: !settings.parallaxGrid })}
                            />
                          )}
                          <ToggleRow
                            title="3D-частицы и пыль"
                            subtitle="Плавающие частицы на фоне"
                            checked={settings.cosmicDust ?? true}
                            onChange={() => updateSettings({ cosmicDust: !(settings.cosmicDust ?? true) })}
                          />
                        </div>

                        {settings.animatedBg && (
                          <div className="space-y-3 pt-3 border-t border-white/[0.06]">
                            <div className="text-sm font-medium text-white">Паттерн фона</div>
                            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                              {(
                                [
                                  { id: 'stars', label: 'Космос', cls: 'bg-pattern-stars' },
                                  { id: 'grid', label: 'Сетка', cls: 'mono-grid-bg' },
                                  { id: 'dots', label: 'Точки', cls: 'bg-pattern-dots' },
                                  { id: 'diagonal', label: 'Диагональ', cls: 'bg-pattern-diagonal' },
                                  { id: 'hex', label: 'Соты', cls: 'bg-pattern-hex' },
                                  { id: 'waves', label: 'Волны', cls: 'bg-pattern-waves' },
                                  { id: 'crosshair', label: 'Матрица +', cls: 'bg-pattern-crosshair' },
                                  { id: 'scanlines', label: 'Линии', cls: 'bg-pattern-scanlines' },
                                  { id: 'aurora', label: 'Аврора', cls: '' },
                                  { id: 'clean', label: 'Чистый', cls: '' }
                                ] as Array<{ id: BgPattern; label: string; cls: string }>
                              ).map((pat) => {
                                const active = (settings.bgPattern || 'stars') === pat.id;
                                return (
                                  <button
                                    key={pat.id}
                                    onClick={() => updateSettings({ bgPattern: pat.id })}
                                    className={`rounded-2xl border p-2 text-left transition-all overflow-hidden cursor-pointer ${
                                      active
                                        ? 'border-white bg-white/[0.12] ring-1 ring-white/40'
                                        : 'border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.07]'
                                    }`}
                                  >
                                    <div
                                      style={{ backgroundColor: 'var(--bg-base)' }}
                                      className="relative h-10 w-full rounded-xl overflow-hidden border border-white/[0.08] mb-1.5"
                                    >
                                      {pat.id === 'aurora' ? (
                                        <div
                                          style={{
                                            background:
                                              'conic-gradient(from 120deg at 50% 50%, var(--bloom-a), transparent 40%, var(--bloom-b), transparent 80%, var(--bloom-a))'
                                          }}
                                          className="absolute inset-0 blur-md opacity-90"
                                        />
                                      ) : pat.cls ? (
                                        <div className={`absolute inset-0 ${pat.cls} opacity-95`} />
                                      ) : (
                                        <div
                                          style={{ backgroundColor: 'var(--bloom-a)' }}
                                          className="w-8 h-8 rounded-full blur-md opacity-60 mx-auto my-1"
                                        />
                                      )}
                                      {active && (
                                        <div className="absolute top-1 right-1 w-4 h-4 rounded-full bg-white text-black flex items-center justify-center shadow">
                                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                                        </div>
                                      )}
                                    </div>
                                    <div className="text-[11px] font-semibold text-white truncate px-0.5">
                                      {pat.label}
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </section>

                      <section className="rounded-3xl mono-surface p-6 space-y-5">
                        <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                          Свет, стекло и анимации
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/[0.06]">
                          <div className="text-sm font-medium text-white">Матовое стекло (Blur)</div>
                          <Segmented<GlassBlurPreset>
                            value={settings.glassBlur || 'medium'}
                            onChange={(glassBlur) => updateSettings({ glassBlur })}
                            options={[
                              { id: 'none', label: 'Нет' },
                              { id: 'soft', label: 'Лёгкое' },
                              { id: 'medium', label: 'Среднее' },
                              { id: 'heavy', label: 'Ультра' }
                            ]}
                          />
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/[0.06]">
                          <div>
                            <div className="text-sm font-medium text-white">Сила Bloom-свечения</div>
                            <div className="text-xs text-zinc-400">
                              {Math.round((settings.bloomIntensity ?? 2.0) * 100)}%
                            </div>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={2.5}
                            step={0.1}
                            value={settings.bloomIntensity ?? 2.0}
                            onChange={(e) => updateSettings({ bloomIntensity: parseFloat(e.target.value) })}
                            className="w-48 accent-white cursor-pointer"
                          />
                        </div>

                        <div className="pt-2 border-t border-white/[0.06]">
                          <ToggleRow
                            title="Блум профиля исполнителя"
                            subtitle="Свечение позади баннера и по краям карточки артиста"
                            checked={settings.artistBannerBloom ?? true}
                            onChange={() => updateSettings({ artistBannerBloom: !(settings.artistBannerBloom ?? true) })}
                          />
                          <ToggleRow
                            title="3D-наклон и подсветка граней"
                            subtitle="Реакция карточек и кнопок на курсор"
                            checked={settings.enable3dTilt ?? true}
                            onChange={() => updateSettings({ enable3dTilt: !(settings.enable3dTilt ?? true) })}
                          />
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/[0.06]">
                          <div className="text-sm font-medium text-white">Скорость анимаций</div>
                          <Segmented<AnimSpeed>
                            value={settings.animSpeed || 'normal'}
                            onChange={(animSpeed) => updateSettings({ animSpeed })}
                            options={[
                              { id: 'normal', label: 'Плавные' },
                              { id: 'fast', label: 'Быстрые' },
                              { id: 'off', label: 'Выкл (FPS)' }
                            ]}
                          />
                        </div>
                      </section>
                    </div>
                  </div>
                );
              })()}

              {subTab === 'themes' && (
                <section className="rounded-3xl mono-surface p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      <Palette className="w-4 h-4 text-white" />
                      <span>Цветовые темы с Bloom-блюром</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingPresetId(null);
                        setDraftCustomThemeName(`Моя тема ${(settings.customThemePresets?.length || 0) + 1}`);
                        setDraftCustomTheme({
                          bloomColor: settings.customTheme?.bloomColor || '#8B5CF6',
                          surfaceOpacity: settings.customTheme?.surfaceOpacity ?? 0.65,
                          backgroundUrl: settings.customTheme?.backgroundUrl || null
                        });
                        setCustomThemeModalOpen(true);
                      }}
                      className="px-4 py-2 rounded-xl bg-white text-black hover:bg-zinc-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Создать свою тему</span>
                    </button>
                  </div>

                  {/* Saved Custom Theme Presets */}
                  {(settings.customThemePresets?.length || 0) > 0 && (
                    <div className="space-y-2.5 pb-3 border-b border-white/[0.06]">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                          Сохранённые пресеты ({settings.customThemePresets?.length})
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                        {(settings.customThemePresets || []).map((preset) => {
                          const isActivePreset =
                            settings.theme === 'custom' &&
                            settings.customTheme?.bloomColor === preset.bloomColor &&
                            settings.customTheme?.surfaceOpacity === preset.surfaceOpacity &&
                            (settings.customTheme?.backgroundUrl || null) === (preset.backgroundUrl || null);
                          const isRenaming = renamingPresetId === preset.id;
                          return (
                            <div
                              key={preset.id}
                              onClick={() => {
                                if (isRenaming) return;
                                updateSettings({
                                  theme: 'custom',
                                  customTheme: {
                                    bloomColor: preset.bloomColor,
                                    surfaceOpacity: preset.surfaceOpacity,
                                    backgroundUrl: preset.backgroundUrl
                                  }
                                });
                                setToast(`Тема «${preset.name}» применена`);
                              }}
                              className={`group relative p-3 rounded-2xl border text-left overflow-hidden transition-all cursor-pointer ${
                                isActivePreset
                                  ? 'border-white ring-1 ring-white/40 bg-white/[0.09]'
                                  : 'border-white/[0.10] bg-black/35 hover:border-white/30'
                              }`}
                            >
                              <div className="relative h-14 rounded-xl mb-2.5 overflow-hidden bg-[#07070b] border border-white/10">
                                {preset.backgroundUrl && (
                                  <img
                                    src={preset.backgroundUrl}
                                    alt=""
                                    className="absolute inset-0 w-full h-full object-cover opacity-75"
                                  />
                                )}
                                <div
                                  style={{
                                    background: `radial-gradient(circle at 80% 20%, ${preset.bloomColor}99 0%, transparent 65%)`
                                  }}
                                  className="absolute inset-0"
                                />
                                <div className="absolute top-1.5 right-1.5 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setEditingPresetId(preset.id);
                                      setDraftCustomThemeName(preset.name);
                                      setDraftCustomTheme({
                                        bloomColor: preset.bloomColor,
                                        surfaceOpacity: preset.surfaceOpacity,
                                        backgroundUrl: preset.backgroundUrl
                                      });
                                      setCustomThemeModalOpen(true);
                                    }}
                                    className="p-1.5 rounded-lg bg-black/70 hover:bg-black/90 text-zinc-200 hover:text-white transition-colors"
                                    title="Изменить пресет"
                                  >
                                    <SlidersHorizontal className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setRenamingPresetId(preset.id);
                                      setRenamingPresetValue(preset.name);
                                    }}
                                    className="p-1.5 rounded-lg bg-black/70 hover:bg-black/90 text-zinc-200 hover:text-white transition-colors"
                                    title="Переименовать"
                                  >
                                    <Pencil className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setPendingDeletePreset(preset);
                                    }}
                                    className="p-1.5 rounded-lg bg-black/70 hover:bg-rose-500/80 text-zinc-200 hover:text-white transition-colors"
                                    title="Удалить пресет"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>

                              {isRenaming ? (
                                <div
                                  className="flex items-center gap-1.5"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <input
                                    autoFocus
                                    value={renamingPresetValue}
                                    onChange={(e) => setRenamingPresetValue(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        const clean = renamingPresetValue.trim() || preset.name;
                                        const next = (settings.customThemePresets || []).map((p) =>
                                          p.id === preset.id ? { ...p, name: clean } : p
                                        );
                                        updateSettings({ customThemePresets: next });
                                        setRenamingPresetId(null);
                                        setToast('Пресет переименован');
                                      } else if (e.key === 'Escape') {
                                        setRenamingPresetId(null);
                                      }
                                    }}
                                    className="flex-1 min-w-0 h-7 px-2 rounded-lg bg-white/[0.08] border border-white/25 text-xs text-white focus:outline-none"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const clean = renamingPresetValue.trim() || preset.name;
                                      const next = (settings.customThemePresets || []).map((p) =>
                                        p.id === preset.id ? { ...p, name: clean } : p
                                      );
                                      updateSettings({ customThemePresets: next });
                                      setRenamingPresetId(null);
                                      setToast('Пресет переименован');
                                    }}
                                    className="p-1.5 rounded-lg bg-white text-black hover:bg-zinc-200"
                                  >
                                    <Check className="w-3 h-3" />
                                  </button>
                                </div>
                              ) : (
                                <div className="flex items-center justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="text-xs font-bold text-white truncate">{preset.name}</div>
                                    <div className="text-[10px] text-zinc-400 mt-0.5 flex items-center gap-1.5">
                                      <span
                                        style={{ backgroundColor: preset.bloomColor }}
                                        className="w-2 h-2 rounded-full inline-block shrink-0"
                                      />
                                      <span className="font-mono">{Math.round(preset.surfaceOpacity * 100)}%</span>
                                      {preset.backgroundUrl && <span>· Фон</span>}
                                    </div>
                                  </div>
                                  {isActivePreset && (
                                    <span className="px-2 py-0.5 rounded-full bg-white text-black text-[9px] font-bold shrink-0">
                                      Активна
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
                    {/* Custom User Theme Card */}
                    <motion.button
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.96 }}
                      onClick={() => {
                        if (settings.customTheme?.backgroundUrl || settings.theme === 'custom') {
                          updateSettings({ theme: 'custom' });
                        } else {
                          setEditingPresetId(null);
                          setDraftCustomThemeName(`Моя тема ${(settings.customThemePresets?.length || 0) + 1}`);
                          setDraftCustomTheme({
                            bloomColor: settings.customTheme?.bloomColor || '#8B5CF6',
                            surfaceOpacity: settings.customTheme?.surfaceOpacity ?? 0.65,
                            backgroundUrl: settings.customTheme?.backgroundUrl || null
                          });
                          setCustomThemeModalOpen(true);
                        }
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        setEditingPresetId(null);
                        setDraftCustomThemeName(`Моя тема ${(settings.customThemePresets?.length || 0) + 1}`);
                        setDraftCustomTheme({
                          bloomColor: settings.customTheme?.bloomColor || '#8B5CF6',
                          surfaceOpacity: settings.customTheme?.surfaceOpacity ?? 0.65,
                          backgroundUrl: settings.customTheme?.backgroundUrl || null
                        });
                        setCustomThemeModalOpen(true);
                      }}
                      className={`relative p-3.5 rounded-2xl border text-left overflow-hidden transition-all ${
                        settings.theme === 'custom'
                          ? 'border-white ring-1 ring-white/40 bg-white/[0.08]'
                          : 'border-dashed border-white/[0.22] hover:border-white/45 bg-white/[0.03]'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-3">
                        <span
                          style={{ background: settings.customTheme?.bloomColor || '#8B5CF6' }}
                          className="w-7 h-7 rounded-full border border-white/25"
                        />
                        <span
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingPresetId(null);
                            setDraftCustomThemeName(`Моя тема ${(settings.customThemePresets?.length || 0) + 1}`);
                            setDraftCustomTheme({
                              bloomColor: settings.customTheme?.bloomColor || '#8B5CF6',
                              surfaceOpacity: settings.customTheme?.surfaceOpacity ?? 0.65,
                              backgroundUrl: settings.customTheme?.backgroundUrl || null
                            });
                            setCustomThemeModalOpen(true);
                          }}
                          className="px-2 py-0.5 rounded-md bg-white/[0.10] hover:bg-white/[0.20] text-[10px] font-semibold text-zinc-200 cursor-pointer"
                        >
                          Настроить
                        </span>
                      </div>
                      <div className="text-xs font-bold text-white">Своя тема</div>
                      <div className="text-[10px] text-zinc-400 mt-0.5 truncate">
                        {settings.customTheme?.backgroundUrl ? 'Свой фон + блум' : 'Фон, блум и стекло'}
                      </div>
                    </motion.button>

                    {THEMES.map((t) => {
                      const active = settings.theme === t.id;
                      return (
                        <motion.button
                          key={t.id}
                          whileHover={{ y: -2 }}
                          whileTap={{ scale: 0.96 }}
                          onClick={() => updateSettings({ theme: t.id })}
                          className={`relative p-3.5 rounded-2xl border text-left overflow-hidden transition-all ${
                            active
                              ? 'border-white ring-2 ring-white/40 bg-white/[0.08]'
                              : 'border-white/[0.10] bg-black/40 hover:border-white/30'
                          }`}
                        >
                          <div
                            style={{ background: t.bg }}
                            className="h-14 rounded-xl mb-3 relative overflow-hidden border border-white/10"
                          >
                            <div
                              style={{ background: t.bloom }}
                              className="w-16 h-16 rounded-full blur-xl absolute -top-3 -right-3"
                            />
                            <div className="absolute bottom-2 left-2.5 flex gap-1">
                              <span className="w-4 h-1.5 rounded-full bg-white/85" />
                              <span className="w-2 h-1.5 rounded-full bg-white/35" />
                            </div>
                          </div>
                          <div className="text-xs font-bold text-white flex items-center justify-between">
                            <span>{t.name}</span>
                            {active && <Check className="w-3.5 h-3.5" />}
                          </div>
                          <div className="text-[11px] text-zinc-400">{t.desc}</div>
                        </motion.button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/[0.06]">
                    <div className="flex items-center gap-2 text-sm font-medium text-white">
                      <Sparkles className="w-4 h-4" />
                      <span>Интенсивность Bloom-блюра</span>
                    </div>
                    <Segmented<BloomLevel>
                      value={settings.bloom}
                      onChange={(bloom) => updateSettings({ bloom })}
                      options={[
                        { id: 'off', label: 'Выкл' },
                        { id: 'soft', label: 'Мягкий' },
                        { id: 'vivid', label: 'Яркий' }
                      ]}
                    />
                  </div>

                  {isCoverDrivenTheme(settings.theme) && (
                    <div className="pt-2 border-t border-white/[0.06] space-y-4">
                      <ToggleRow
                        title="Bloom в цвет обложки"
                        subtitle="Подсветка фона цветом текущего трека (для OLED и Glow)"
                        checked={settings.coverBloom}
                        onChange={() => updateSettings({ coverBloom: !settings.coverBloom })}
                      />

                      {settings.coverBloom && (
                        <>
                          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/[0.05]">
                            <div>
                              <div className="text-sm font-medium text-white">Сила Bloom обложки</div>
                              <div className="text-xs text-zinc-400">
                                {Math.round((settings.coverBloomStrength ?? 0.3) * 100)}%
                              </div>
                            </div>
                            <div className="flex items-center gap-3 w-56">
                              <input
                                type="range"
                                min={0}
                                max={2.5}
                                step={0.1}
                                value={settings.coverBloomStrength ?? 0.3}
                                onChange={(e) => {
                                  const val = parseFloat(e.target.value);
                                  updateSettings({ coverBloomStrength: val, coverBloom: val > 0 });
                                }}
                                className="flex-1 accent-white cursor-pointer"
                              />
                              <span className="text-xs font-mono text-white w-11 text-right">
                                {Math.round((settings.coverBloomStrength ?? 0.3) * 100)}%
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-1.5">
                            {[
                              { label: 'Выкл', val: 0 },
                              { label: 'Мягкий', val: 0.3 },
                              { label: 'Средний', val: 1.0 },
                              { label: 'Яркий', val: 1.6 },
                              { label: 'Ультра', val: 2.3 }
                            ].map((p) => {
                              const cur = settings.coverBloom ? (settings.coverBloomStrength ?? 0.3) : 0;
                              const active = Math.abs(cur - p.val) < 0.15;
                              return (
                                <button
                                  key={p.label}
                                  onClick={() => updateSettings({ coverBloomStrength: p.val, coverBloom: p.val > 0 })}
                                  className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                                    active
                                      ? 'bg-white text-black border-white'
                                      : 'bg-white/[0.04] text-zinc-300 border-white/[0.08] hover:bg-white/[0.1]'
                                  }`}
                                >
                                  {p.label}
                                </button>
                              );
                            })}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </section>
              )}

              {subTab === 'wave' && (
                <section className="rounded-3xl mono-surface p-6 space-y-6">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      <Radio className="w-4 h-4 text-white" />
                      <span>Моя волна · Космос и кинетика</span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        updateSettings({
                          waveKineticStyle: 'orbital',
                          waveBeatIntensity: 1.2,
                          waveEdgeBlur: 20,
                          waveBloomIntensity: 1.1,
                          waveDriftSpeed: 'slow',
                          waveShowStars: true,
                          waveShowCovers: true,
                          waveShowArtists: true,
                          waveShowQueue: true,
                          waveShowVibeBadge: true
                        })
                      }
                      className="text-[11px] text-zinc-400 hover:text-white flex items-center gap-1.5 transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Сбросить
                    </button>
                  </div>

                  {/* Kinetic Sphere Style */}
                  <div className="space-y-2.5">
                    <div>
                      <div className="text-sm font-medium text-white">Кинетический стиль сферы</div>
                      <div className="text-xs text-zinc-400">Анимация и графика сферы, реагирующая на бит трека</div>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {(
                        [
                          { id: 'orbital', label: 'Орбиты', desc: 'Кинетические дуги' },
                          { id: 'pulse', label: 'Импульс', desc: 'Ударные кольца' },
                          { id: 'nebula', label: 'Небула', desc: 'Живые волны' },
                          { id: 'minimal', label: 'Минимал', desc: 'Чистая сфера' }
                        ] as const
                      ).map((opt) => {
                        const active = (settings.waveKineticStyle || 'orbital') === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => updateSettings({ waveKineticStyle: opt.id })}
                            className={`p-3 rounded-2xl border text-left transition-all ${
                              active
                                ? 'bg-white text-black border-white shadow-lg'
                                : 'bg-white/[0.04] hover:bg-white/[0.09] text-white border-white/[0.08]'
                            }`}
                          >
                            <div className="text-xs font-bold">{opt.label}</div>
                            <div className={`text-[10px] mt-0.5 ${active ? 'text-black/70' : 'text-zinc-400'}`}>
                              {opt.desc}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Beat Pulse Intensity */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div>
                      <div className="text-sm font-medium text-white">Сила пульсации под бит</div>
                      <div className="text-xs text-zinc-400">Насколько мощно сфера реагирует на бас и удары ({Math.round((settings.waveBeatIntensity ?? 1.2) * 100)}%)</div>
                    </div>
                    <div className="flex items-center gap-3 w-56">
                      <input
                        type="range"
                        min={0}
                        max={2}
                        step={0.1}
                        value={settings.waveBeatIntensity ?? 1.2}
                        onChange={(e) => updateSettings({ waveBeatIntensity: parseFloat(e.target.value) })}
                        className="flex-1 accent-white cursor-pointer"
                      />
                      <span className="text-xs font-mono text-white w-11 text-right">
                        {Math.round((settings.waveBeatIntensity ?? 1.2) * 100)}%
                      </span>
                    </div>
                  </div>

                  {/* Gaussian Edge Blur */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-medium text-white">Размытие по Гауссу по краям</div>
                      <div className="text-xs text-zinc-400">Глубина мягкого краевого блюра панели ({settings.waveEdgeBlur ?? 20}px)</div>
                    </div>
                    <div className="flex items-center gap-3 w-56">
                      <input
                        type="range"
                        min={0}
                        max={36}
                        step={2}
                        value={settings.waveEdgeBlur ?? 20}
                        onChange={(e) => updateSettings({ waveEdgeBlur: parseInt(e.target.value, 10) })}
                        className="flex-1 accent-white cursor-pointer"
                      />
                      <span className="text-xs font-mono text-white w-11 text-right">
                        {settings.waveEdgeBlur ?? 20}px
                      </span>
                    </div>
                  </div>

                  {/* Cover Bloom Intensity on Wave */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-medium text-white">Яркость блума цвета обложки</div>
                      <div className="text-xs text-zinc-400">Насыщенность ореола сферы под цвет текущего трека ({Math.round((settings.waveBloomIntensity ?? 1.1) * 100)}%)</div>
                    </div>
                    <div className="flex items-center gap-3 w-56">
                      <input
                        type="range"
                        min={0.2}
                        max={1.8}
                        step={0.1}
                        value={settings.waveBloomIntensity ?? 1.1}
                        onChange={(e) => updateSettings({ waveBloomIntensity: parseFloat(e.target.value) })}
                        className="flex-1 accent-white cursor-pointer"
                      />
                      <span className="text-xs font-mono text-white w-11 text-right">
                        {Math.round((settings.waveBloomIntensity ?? 1.1) * 100)}%
                      </span>
                    </div>
                  </div>

                  {/* Space Drift Speed */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-medium text-white">Скорость полёта в космосе</div>
                      <div className="text-xs text-zinc-400">Темп дрейфа обложек и имён артистов</div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {(
                        [
                          { id: 'calm', label: 'Очень медленно' },
                          { id: 'slow', label: 'Плавно' },
                          { id: 'normal', label: 'Живее' }
                        ] as const
                      ).map((opt) => {
                        const active = (settings.waveDriftSpeed || 'slow') === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => updateSettings({ waveDriftSpeed: opt.id })}
                            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                              active
                                ? 'bg-white text-black border-white'
                                : 'bg-white/[0.04] text-zinc-400 hover:text-white border-white/[0.08]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Feature Toggles Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/[0.07]">
                    {(
                      [
                        {
                          key: 'waveShowCovers' as const,
                          title: 'Летающие обложки треков',
                          desc: 'Чёткие обложки в невесомости вокруг сферы'
                        },
                        {
                          key: 'waveShowArtists' as const,
                          title: 'Летающие ники артистов',
                          desc: 'Медленно плывущие имена исполнителей'
                        },
                        {
                          key: 'waveShowStars' as const,
                          title: 'Звёздное поле',
                          desc: 'Мерцающие минималистичные звёзды на фоне'
                        },
                        {
                          key: 'waveShowQueue' as const,
                          title: 'Очередь «Далее в волне»',
                          desc: 'Следующие треки внутри расширенной панели'
                        },
                        {
                          key: 'waveShowVibeBadge' as const,
                          title: 'Живой индикатор ритма',
                          desc: 'Показывает энергию бита и статус потока сверху справа'
                        }
                      ]
                    ).map((item) => {
                      const on = settings[item.key] ?? true;
                      return (
                        <div
                          key={item.key}
                          className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-white/[0.03] border border-white/[0.07]"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-white">{item.title}</div>
                            <div className="text-[11px] text-zinc-400 mt-0.5">{item.desc}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => updateSettings({ [item.key]: !on })}
                            className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                              on ? 'bg-white' : 'bg-white/15'
                            }`}
                          >
                            <div
                              className={`w-5 h-5 rounded-full transition-transform ${
                                on ? 'translate-x-5 bg-black' : 'translate-x-0 bg-zinc-400'
                              }`}
                            />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {subTab === 'miniplayer' && (
                <section className="rounded-3xl mono-surface p-6 space-y-5">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    <Disc3 className="w-4 h-4 text-white" />
                    <span>Мини-плеер (нижняя панель)</span>
                  </div>

                  {(settings.progressStyle || 'capsule-fill') !== 'capsule-fill' && (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="text-sm font-medium text-white">Стиль панели</div>
                          <div className="text-xs text-zinc-400">Классическая полоса, капсула или компакт</div>
                        </div>
                        <Segmented<MiniPlayerStyle>
                          value={settings.miniPlayerStyle}
                          onChange={(miniPlayerStyle) => updateSettings({ miniPlayerStyle })}
                          options={[
                            { id: 'classic', label: 'Классический' },
                            { id: 'floating', label: 'Капсула' },
                            { id: 'compact', label: 'Компактный' }
                          ]}
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/[0.06]">
                        <div className="text-sm font-medium text-white">Форма обложки</div>
                        <Segmented<CoverShape>
                          value={settings.coverShape}
                          onChange={(coverShape) => updateSettings({ coverShape })}
                          options={[
                            { id: 'rounded', label: 'Закруглённый' },
                            { id: 'vinyl', label: 'Винил (круг)' }
                          ]}
                        />
                      </div>
                    </>
                  )}

                  <div className="space-y-3 pt-3 border-t border-white/[0.06]">
                    <div>
                      <div className="text-sm font-medium text-white">Тип ползунка (прогресс-бара)</div>
                      <div className="text-xs text-zinc-400">
                        Выберите оформление прогресса трека — включая компактную капсулу с фоновой заливкой
                      </div>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                      {(
                        [
                          { id: 'pulse', label: 'Обычный', desc: 'Стандартный ползунок' },
                          { id: 'capsule-fill', label: 'Капсула-фон', desc: 'Компактная заливка' },
                          { id: 'glow', label: 'Светящийся', desc: 'Яркое неоновое свечение' },
                          { id: 'waveform', label: 'Волна', desc: 'Анимация под бит (Mirror)' },
                          { id: 'top-edge', label: 'Верхняя грань', desc: 'Полоса по верху бара' },
                          { id: 'segments', label: 'Сегменты', desc: 'Капсульные деления' },
                          { id: 'minimal', label: 'Минимал', desc: 'Тонкая чистая линия' }
                        ] as Array<{ id: ProgressStyle; label: string; desc: string }>
                      ).map((opt) => {
                        const active = (settings.progressStyle || 'pulse') === opt.id;
                        return (
                          <button
                            key={opt.id}
                            onClick={() => updateSettings({ progressStyle: opt.id })}
                            className={`relative p-3 rounded-2xl border text-left transition-all ${
                              active
                                ? 'border-white bg-white/[0.12] ring-1 ring-white/40'
                                : 'border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.07] hover:border-white/20'
                            }`}
                          >
                            {/* Miniature Live Preview */}
                            <div className="h-9 w-full rounded-xl bg-black/50 border border-white/10 mb-2 overflow-hidden relative flex items-center justify-center px-2">
                              {opt.id === 'capsule-fill' && (
                                <div className="w-full h-6 rounded-full bg-[#09090b] border border-white/10 overflow-hidden relative flex items-center px-1.5 gap-1.5">
                                  <div className="absolute inset-y-0 left-0 w-[64%] bg-[#0c2916]" />
                                  <div className="relative z-10 w-3.5 h-3.5 rounded-full bg-emerald-400/90" />
                                  <div className="relative z-10 w-6 h-1.5 rounded-full bg-white/80" />
                                  <div className="relative z-10 ml-auto flex gap-0.5">
                                    <span className="w-1.5 h-1.5 rounded-full bg-white/70" />
                                    <span className="w-1.5 h-1.5 rounded-full bg-white/40" />
                                  </div>
                                </div>
                              )}
                              {opt.id === 'glow' && (
                                <div className="w-full flex items-center gap-1">
                                  <div className="w-1 h-1 rounded-full bg-white/50" />
                                  <div className="flex-1 h-1.5 rounded-full bg-white/15 relative">
                                    <div className="w-[62%] h-full bg-white rounded-full shadow-[0_0_12px_#fff,0_0_20px_#a855f7]" />
                                  </div>
                                  <div className="w-1 h-1 rounded-full bg-white/30" />
                                </div>
                              )}
                              {opt.id === 'waveform' && (
                                <div className="w-full flex items-center justify-between gap-[2px] h-5">
                                  {[35, 65, 45, 90, 55, 100, 70, 40, 80, 60, 45, 75, 50, 30].map((h, i) => (
                                    <span
                                      key={i}
                                      style={{ height: `${h}%` }}
                                      className={`flex-1 rounded-full ${i < 9 ? 'bg-white' : 'bg-white/25'}`}
                                    />
                                  ))}
                                </div>
                              )}
                              {opt.id === 'top-edge' && (
                                <div className="w-full h-full flex flex-col justify-between">
                                  <div className="w-full h-[3px] bg-white/15 -mx-2 relative">
                                    <div className="w-[65%] h-full bg-white" />
                                  </div>
                                  <div className="flex items-center justify-center gap-1.5 pb-1.5">
                                    <span className="w-2 h-2 rounded-full bg-white/40" />
                                    <span className="w-3.5 h-3.5 rounded-full bg-white" />
                                    <span className="w-2 h-2 rounded-full bg-white/40" />
                                  </div>
                                </div>
                              )}
                              {opt.id === 'segments' && (
                                <div className="w-full flex items-center gap-1">
                                  {Array.from({ length: 10 }).map((_, i) => (
                                    <span
                                      key={i}
                                      className={`flex-1 h-1.5 rounded-full ${i < 6 ? 'bg-white' : 'bg-white/20'}`}
                                    />
                                  ))}
                                </div>
                              )}
                              {opt.id === 'pulse' && (
                                <div className="w-full flex items-center gap-1">
                                  <div className="w-1 h-1 rounded-full bg-white/45" />
                                  <div className="flex-1 h-1.5 rounded-full bg-white/15 overflow-hidden">
                                    <div className="w-[58%] h-full bg-white rounded-full" />
                                  </div>
                                  <div className="w-1 h-1 rounded-full bg-white/30" />
                                </div>
                              )}
                              {opt.id === 'minimal' && (
                                <div className="w-full h-[2px] rounded-full bg-white/15 overflow-hidden">
                                  <div className="w-[55%] h-full bg-white" />
                                </div>
                              )}
                              {active && (
                                <div className="absolute top-1 right-1 w-3.5 h-3.5 rounded-full bg-white text-black flex items-center justify-center">
                                  <Check className="w-2 h-2 stroke-[3]" />
                                </div>
                              )}
                            </div>
                            <div className="text-xs font-bold text-white truncate">{opt.label}</div>
                            <div className="text-[10px] text-zinc-400 truncate">{opt.desc}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/[0.06]">
                    <div>
                      <div className="text-sm font-medium text-white">Прозрачность мини-плеера</div>
                      <div className="text-xs text-zinc-400">
                        Плотность фона нижней панели ({Math.round((settings.miniPlayerOpacity ?? 0.85) * 100)}%)
                      </div>
                    </div>
                    <div className="flex items-center gap-3 w-52">
                      <input
                        type="range"
                        min={0.35}
                        max={1}
                        step={0.05}
                        value={settings.miniPlayerOpacity ?? 0.85}
                        onChange={(e) => updateSettings({ miniPlayerOpacity: parseFloat(e.target.value) })}
                        className="flex-1 accent-white cursor-pointer"
                      />
                      <span className="text-xs font-mono text-white w-10 text-right">
                        {Math.round((settings.miniPlayerOpacity ?? 0.85) * 100)}%
                      </span>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-white/[0.06]">
                    <ToggleRow
                      title="Размытие стекла мини-плеера"
                      subtitle="Эффект матового стекла (backdrop-blur) на нижней панели"
                      checked={settings.miniPlayerBlur ?? true}
                      onChange={() => updateSettings({ miniPlayerBlur: !(settings.miniPlayerBlur ?? true) })}
                    />
                    <ToggleRow
                      title="Показывать обложку трека"
                      subtitle="Отображать миниатюру обложки слева в мини-плеере"
                      checked={settings.miniPlayerShowCover ?? true}
                      onChange={() => updateSettings({ miniPlayerShowCover: !(settings.miniPlayerShowCover ?? true) })}
                    />
                    <ToggleRow
                      title="Аватарка исполнителя рядом с ником"
                      subtitle="Показывать круглую аватарку автора слева от его имени в нижнем плеере"
                      checked={settings.miniPlayerShowArtistAvatar ?? true}
                      onChange={() =>
                        updateSettings({ miniPlayerShowArtistAvatar: !(settings.miniPlayerShowArtistAvatar ?? true) })
                      }
                    />
                    <ToggleRow
                      title="Бейдж источника (SC / YT)"
                      subtitle="Показывать источник текущего трека рядом с исполнителем"
                      checked={settings.miniPlayerShowSource ?? true}
                      onChange={() => updateSettings({ miniPlayerShowSource: !(settings.miniPlayerShowSource ?? true) })}
                    />
                    <ToggleRow
                      title="Светящаяся рамка мини-плеера"
                      subtitle="Подсветка контура нижней панели"
                      checked={settings.miniPlayerGlowBorder ?? false}
                      onChange={() => updateSettings({ miniPlayerGlowBorder: !(settings.miniPlayerGlowBorder ?? false) })}
                    />
                    {(settings.coverShape === 'vinyl' || settings.progressStyle === 'capsule-fill') && (
                      <ToggleRow
                        title="Винил-вращение обложки"
                        subtitle="Вращение круглой обложки во время воспроизведения"
                        checked={Boolean(settings.vinylSpin)}
                        onChange={() => updateSettings({ vinylSpin: !settings.vinylSpin })}
                      />
                    )}
                  </div>
                </section>
              )}

              {subTab === 'fullscreen' && (
                <section className="rounded-3xl mono-surface p-6 space-y-5">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    <Maximize2 className="w-4 h-4 text-white" />
                    <span>Полноэкранный плеер (Fullscreen)</span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-medium text-white">Анимация обложки</div>
                      <div className="text-xs text-zinc-400">Бас-отскок под бит (Beat Bounce), 3D-наклон, винил или пульс</div>
                    </div>
                    <Segmented<FullscreenCoverAnim>
                      value={settings.fullscreenCoverAnim}
                      onChange={(fullscreenCoverAnim) => updateSettings({ fullscreenCoverAnim })}
                      options={[
                        { id: 'bounce', label: 'Бас-отскок' },
                        { id: 'tilt', label: '3D-бит' },
                        { id: 'vinyl', label: 'Винил' },
                        { id: 'pulse', label: 'Пульс' },
                        { id: 'static', label: 'Статика' }
                      ]}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/[0.06]">
                    <div>
                      <div className="text-sm font-medium text-white">Сила отскока под бас</div>
                      <div className="text-xs text-zinc-400">Чувствительность реакции обложки и свечения на кик/бас</div>
                    </div>
                    <div className="flex items-center gap-3 w-52">
                      <input
                        type="range"
                        min={0.5}
                        max={2.0}
                        step={0.1}
                        value={settings.fullscreenBounceStrength}
                        onChange={(e) => updateSettings({ fullscreenBounceStrength: parseFloat(e.target.value) })}
                        className="flex-1 accent-white cursor-pointer"
                      />
                      <span className="text-xs font-mono text-white w-10 text-right">
                        {settings.fullscreenBounceStrength.toFixed(1)}x
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/[0.06]">
                    <div>
                      <div className="text-sm font-medium text-white">Макет Fullscreen</div>
                      <div className="text-xs text-zinc-400">Расположение обложки и визуализатора на экране</div>
                    </div>
                    <Segmented<FullscreenLayout>
                      value={settings.fullscreenLayout}
                      onChange={(fullscreenLayout) => updateSettings({ fullscreenLayout })}
                      options={[
                        { id: 'split', label: 'Сплит' },
                        { id: 'centered', label: 'По центру' },
                        { id: 'cinema', label: 'Кино' }
                      ]}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/[0.06]">
                    <div>
                      <div className="text-sm font-medium text-white">Форма обложки</div>
                      <div className="text-xs text-zinc-400">Геометрия обложки в полноэкранном режиме</div>
                    </div>
                    <Segmented<FullscreenCoverShape>
                      value={settings.fullscreenCoverShape}
                      onChange={(fullscreenCoverShape) => updateSettings({ fullscreenCoverShape })}
                      options={[
                        { id: 'rounded', label: 'Закругл.' },
                        { id: 'circle', label: 'Круг' },
                        { id: 'sharp', label: 'Острая' }
                      ]}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/[0.06]">
                    <div>
                      <div className="text-sm font-medium text-white">Визуализатор по умолчанию</div>
                      <div className="text-xs text-zinc-400">Отображение живого звука на 60fps Canvas</div>
                    </div>
                    <Segmented<FullscreenViz>
                      value={settings.fullscreenViz}
                      onChange={(fullscreenViz) => updateSettings({ fullscreenViz })}
                      options={[
                        { id: 'spectrum', label: 'Spectrum' },
                        { id: 'mirror', label: 'Mirror' },
                        { id: 'waveform', label: 'Wave' },
                        { id: 'none', label: 'Скрыть' }
                      ]}
                    />
                  </div>

                  <div className="pt-2 border-t border-white/[0.06]">
                    <ToggleRow
                      title="Свечение вокруг обложки в такт басу"
                      subtitle="Цветной Bloom-ореол обложки пульсирует на каждом ударе бита"
                      checked={settings.fullscreenGlow}
                      onChange={() => updateSettings({ fullscreenGlow: !settings.fullscreenGlow })}
                    />
                    <ToggleRow
                      title="Размытый фон из обложки"
                      subtitle="Мягкий bloom-фон из обложки на весь экран"
                      checked={settings.fullscreenBlur}
                      onChange={() => updateSettings({ fullscreenBlur: !settings.fullscreenBlur })}
                    />
                    <ToggleRow
                      title="Фоновая сетка в Fullscreen"
                      subtitle="Показывать анимированную архитектурную сетку на фоне"
                      checked={settings.fullscreenGrid}
                      onChange={() => updateSettings({ fullscreenGrid: !settings.fullscreenGrid })}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/[0.06]">
                    <div>
                      <div className="text-sm font-medium text-white">Позиция текста в Fullscreen</div>
                      <div className="text-xs text-zinc-400">Расположение синхронной кинетической лирики</div>
                    </div>
                    <Segmented<FullscreenLyricsPos>
                      value={settings.fullscreenLyricsPos || 'right'}
                      onChange={(fullscreenLyricsPos) => updateSettings({ fullscreenLyricsPos })}
                      options={[
                        { id: 'right', label: 'Справа' },
                        { id: 'left', label: 'Слева' },
                        { id: 'center', label: 'По центру' },
                        { id: 'cinema', label: 'Снизу' }
                      ]}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/[0.06]">
                    <div>
                      <div className="text-sm font-medium text-white">Анимация текста (лирики)</div>
                      <div className="text-xs text-zinc-400">Стиль появления и подсветки слов в плеере и Fullscreen</div>
                    </div>
                    <Segmented<LyricsAnimStyle>
                      value={settings.lyricsAnim || 'fade-up'}
                      onChange={(lyricsAnim) => updateSettings({ lyricsAnim })}
                      options={[
                        { id: 'fade-up', label: 'По строкам' },
                        { id: 'words', label: 'По словам' },
                        { id: 'karaoke', label: 'Караоке' },
                        { id: 'slide', label: 'Слайд' },
                        { id: 'minimal', label: 'Минимал' },
                        { id: 'kinetic', label: 'По буквам' }
                      ]}
                    />
                  </div>
                </section>
              )}
            </motion.div>
          )}

          {/* ==================== TAB 2: АККАУНТ ==================== */}
          {tab === 'account' && (
            <motion.div
              key="tab-account"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="space-y-5"
            >
              {!user ? (
                <section className="relative rounded-[30px] mono-surface border border-white/[0.11] p-7 sm:p-8 space-y-6 overflow-hidden">
                  <div
                    aria-hidden="true"
                    style={{ background: 'radial-gradient(ellipse 65% 60% at 15% 0%, var(--bloom-a), transparent 72%)' }}
                    className="pointer-events-none absolute inset-x-0 top-0 h-40 opacity-30"
                  />
                  <div className="relative z-10 flex items-start gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-white/[0.08] border border-white/[0.14] flex items-center justify-center shrink-0">
                      <User className="w-5 h-5 text-white" />
                    </div>
                    <div>
                      <div style={{ fontFamily: "'Druk Wide Bold', sans-serif" }} className="text-[10px] tracking-[0.16em] uppercase text-zinc-400 mb-1">
                        NORZIFY CLOUD
                      </div>
                      <h2 className="text-xl font-bold text-white">Аккаунт Norzify</h2>
                      <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                        Войдите или создайте аккаунт через Google или почту, чтобы синхронизировать профиль, плейлисты и друзей.
                      </p>
                    </div>
                  </div>

                  <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <motion.button
                      whileTap={{ scale: 0.985 }}
                      onClick={() => openAuthModal('login')}
                      className="h-12 rounded-2xl bg-white text-black hover:bg-zinc-200 font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <User className="w-4 h-4" />
                      <span>Войти в аккаунт</span>
                    </motion.button>
                    <motion.button
                      whileTap={{ scale: 0.985 }}
                      onClick={() => openAuthModal('register')}
                      className="h-12 rounded-2xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.14] text-white font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <Mail className="w-4 h-4" />
                      <span>Регистрация</span>
                    </motion.button>
                  </div>

                  <div className="pt-2 border-t border-white/[0.06]">
                    <button
                      onClick={() => setShowGoogleCfg((v) => !v)}
                      className="text-[11px] text-zinc-400 hover:text-white underline"
                    >
                      {showGoogleCfg ? 'Скрыть настройки Google OAuth API' : 'Настройки Google OAuth API (подключено)'}
                    </button>

                    {showGoogleCfg && (
                      <div className="mt-3 p-4 rounded-2xl bg-black/45 border border-white/[0.10] space-y-3">
                        <div className="text-[11px] text-zinc-400">
                          Redirect URI для Google Cloud Console:{' '}
                          <code className="text-white font-mono">http://127.0.0.1:48291/oauth/callback</code>
                        </div>
                        <input
                          value={googleClientId}
                          onChange={(e) => setGoogleClientId(e.target.value)}
                          placeholder="Google Client ID"
                          className="w-full h-9 px-3 rounded-xl bg-white/[0.06] border border-white/[0.10] text-xs text-white focus:outline-none focus:border-white/40"
                        />
                        <input
                          type="password"
                          value={googleClientSecret}
                          onChange={(e) => setGoogleClientSecret(e.target.value)}
                          placeholder="Google Client Secret"
                          className="w-full h-9 px-3 rounded-xl bg-white/[0.06] border border-white/[0.10] text-xs text-white focus:outline-none focus:border-white/40"
                        />
                        <button
                          onClick={async () => {
                            await window.norzi?.authSaveGoogleConfig(googleClientId, googleClientSecret);
                            setToast('Ключи Google OAuth сохранены');
                          }}
                          className="px-4 py-2 rounded-xl bg-white text-black text-xs font-semibold"
                        >
                          Сохранить ключи Google
                        </button>
                      </div>
                    )}
                  </div>
                </section>
              ) : (
                /* Profile Customization — Static Profile Preview Left (does NOT scroll with viewport) + Editors Right */
                <form onSubmit={handleSaveProfile} className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                  {/* Left Column: Static Profile Preview + 3 Real KPI Cards (exact ProfileView layout) */}
                  <div data-theme="oled" className="xl:col-span-5 space-y-4">
                    {(() => {
                      const isTransparent = (settings.profileStatsBloomMode || 'profile') === 'transparent';
                      const glassOp = settings.profileGlassOpacity ?? 0.16;
                      const panelIsLight = !isTransparent && isProfilePanelLight(profPanelTheme);
                      const statsBloomMode = settings.profileStatsBloomMode || 'profile';
                      const kpiBloom =
                        statsBloomMode === 'transparent'
                          ? 'rgba(255,255,255,0)'
                          : statsBloomMode === 'track'
                            ? coverBloomColor || profAccent
                            : statsBloomMode === 'custom'
                              ? settings.profileStatsBloomColor || profAccent
                              : profAccent;
                      const livePanelStyle: React.CSSProperties = isTransparent
                        ? {
                            background: `rgba(18, 18, 24, ${glassOp.toFixed(2)})`,
                            borderColor: 'rgba(255,255,255,0.14)',
                            boxShadow: 'none',
                            backdropFilter: 'none'
                          }
                        : {
                            ...getProfilePanelStyle(profPanelTheme),
                            borderColor: `${profAccent}40`,
                            boxShadow:
                              profPanelTheme.bloom === false
                                ? '0 18px 46px rgba(0,0,0,0.42)'
                                : `0 22px 60px rgba(0,0,0,0.42), 0 0 36px ${profAccent}22`
                          };
                      const kpiPanelStyle: React.CSSProperties = isTransparent
                        ? {
                            background: `rgba(18, 18, 24, ${glassOp.toFixed(2)})`,
                            borderColor: 'rgba(255,255,255,0.14)',
                            boxShadow: 'none',
                            backdropFilter: 'none'
                          }
                        : {
                            ...getProfilePanelStyle(profPanelTheme),
                            borderColor: `${kpiBloom}32`,
                            boxShadow:
                              profPanelTheme.bloom === false
                                ? '0 14px 36px rgba(0,0,0,0.34)'
                                : `0 16px 40px rgba(0,0,0,0.36), 0 0 28px ${kpiBloom}1C`
                          };
                      const hollowNumStyle: React.CSSProperties = {
                        fontFamily: "'Druk Wide Bold', sans-serif",
                        color: 'transparent',
                        WebkitTextStroke: panelIsLight ? '1.6px rgba(9, 9, 11, 0.92)' : '1.6px rgba(255, 255, 255, 0.94)',
                        paintOrder: 'stroke fill'
                      };
                      const nickStyle = getNickGradientStyle(profNickGradient);
                      const textMain = panelIsLight ? 'text-zinc-950' : 'text-white';
                      const textSub = panelIsLight ? 'text-zinc-700' : 'text-zinc-400';
                      const chipCls = panelIsLight
                        ? 'bg-black/[0.06] border-black/[0.10] text-zinc-900'
                        : 'bg-white/[0.06] border-white/[0.10] text-zinc-200';
                      const hoursListened = ((stats?.totalSeconds || 0) / 3600).toFixed(1);
                      const likesPlaylist = playlists.find((p) => p.id === 'my-likes');
                      const likedCount = likesPlaylist?.trackCount ?? 0;

                      return (
                        <>
                          <section
                            style={livePanelStyle}
                            className={`relative rounded-[28px] border transition-all duration-300 ${
                              profCardFrame !== 'none' ? 'mt-16 mb-2' : 'mt-0'
                            }`}
                          >
                            <ProfileCardFrameOverlay frameId={profCardFrame} />

                            {/* Banner Preview */}
                            <div
                              style={
                                !user.bannerUrl
                                  ? {
                                      background: `radial-gradient(circle at 20% 20%, ${profAccent}88 0%, transparent 60%), radial-gradient(circle at 82% 35%, ${profAccent}48 0%, transparent 58%), linear-gradient(135deg, ${profAccent}24 0%, var(--bg-base) 100%)`
                                    }
                                  : undefined
                              }
                              className="relative h-44 rounded-t-[27px] border-b border-white/[0.06] overflow-hidden transition-all duration-300"
                            >
                              {user.bannerUrl && (
                                <img src={user.bannerUrl} alt="banner" className="w-full h-full object-cover" />
                              )}
                              <div
                                style={{ background: 'linear-gradient(to top, rgba(0,0,0,0.72), transparent)' }}
                                className="absolute inset-0 pointer-events-none"
                              />
                              <div className="absolute right-3.5 bottom-3 z-30 flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={profUploading !== null}
                                  onClick={() => pickProfileImage('banner')}
                                  className="px-3 py-1.5 rounded-xl bg-black/65 hover:bg-black/85 backdrop-blur-xl border border-white/15 text-[11px] font-medium text-white flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                                >
                                  {profUploading === 'banner' ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <ImagePlus className="w-3.5 h-3.5" />
                                  )}
                                  <span>Баннер / GIF</span>
                                </button>
                                {user.bannerUrl && (
                                  <button
                                    type="button"
                                    disabled={profUploading !== null}
                                    onClick={() => clearProfileImage('banner')}
                                    className="p-1.5 rounded-xl bg-black/65 hover:bg-rose-500/35 backdrop-blur-xl border border-white/15 text-zinc-200 hover:text-white transition-colors cursor-pointer"
                                    title="Убрать баннер"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Avatar + Identity + Bio */}
                            <div className="px-5 pb-5 -mt-12 relative z-30 space-y-4">
                              <div className="flex items-end justify-between gap-3">
                                <div className="relative shrink-0">
                                  <button
                                    type="button"
                                    disabled={profUploading !== null}
                                    onClick={() => pickProfileImage('avatar')}
                                    style={{
                                      borderColor: profAccent,
                                      boxShadow: isTransparent ? 'none' : `0 0 28px ${profAccent}55`
                                    }}
                                    className="relative w-24 h-24 rounded-full overflow-hidden bg-zinc-950 border-2 shadow-2xl group flex items-center justify-center transition-all cursor-pointer"
                                    title="Загрузить фото или GIF аватар"
                                  >
                                    {user.avatarUrl ? (
                                      <img src={user.avatarUrl} alt={user.displayName} className="w-full h-full object-cover" />
                                    ) : (
                                      <User className="w-9 h-9 text-zinc-500" />
                                    )}
                                    <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center gap-0.5 transition-opacity">
                                      {profUploading === 'avatar' ? (
                                        <Loader2 className="w-5 h-5 text-white animate-spin" />
                                      ) : (
                                        <>
                                          <ImagePlus className="w-4 h-4 text-white" />
                                          <span className="text-[9px] font-semibold text-white/90">GIF / Фото</span>
                                        </>
                                      )}
                                    </div>
                                  </button>
                                  <AvatarFrameOverlay frameId={profAvatarFrame} />
                                </div>

                                <div className="flex items-center gap-1.5 pb-1">
                                  <button
                                    type="button"
                                    onClick={() => setActiveView('profile')}
                                    className={`px-3 py-1.5 rounded-xl border text-[11px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${chipCls}`}
                                  >
                                    <User className="w-3.5 h-3.5" />
                                    <span>Профиль</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => logoutUser()}
                                    className="p-2 rounded-xl bg-white/[0.05] hover:bg-rose-500/20 border border-white/[0.10] hover:border-rose-500/35 text-zinc-300 hover:text-rose-200 transition-colors cursor-pointer"
                                    title="Выйти из аккаунта"
                                  >
                                    <LogOut className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              <div className="space-y-1.5 min-w-0">
                                {profStatus.trim() && (
                                  <span
                                    style={{ borderColor: `${profAccent}55`, backgroundColor: `${profAccent}1E` }}
                                    className={`inline-flex px-2.5 py-0.5 rounded-full border text-[10px] font-medium max-w-full truncate ${textMain}`}
                                  >
                                    {profStatus}
                                  </span>
                                )}
                                <h2
                                  style={nickStyle}
                                  className={`text-xl font-druk leading-tight truncate ${
                                    profNickGradient === 'none' ? textMain : ''
                                  }`}
                                >
                                  {profName || user.displayName}
                                </h2>
                                <div className={`text-xs font-mono truncate ${textSub}`}>
                                  @{profUsername || user.username}
                                </div>
                                {profBio.trim() && (
                                  <p className={`text-xs leading-relaxed pt-1 line-clamp-3 ${textSub}`}>
                                    {profBio}
                                  </p>
                                )}
                              </div>
                            </div>
                          </section>

                          {/* 3 Real KPI Panels positioned identically to ProfileView, updating in real time */}
                          <div className="grid grid-cols-3 gap-3">
                            {[
                              {
                                label: 'Часов музыки',
                                value: hoursListened,
                                icon: <Clock className="w-3.5 h-3.5" />
                              },
                              {
                                label: 'Прослушиваний',
                                value: String(stats?.totalPlays ?? 0),
                                icon: <Headphones className="w-3.5 h-3.5" />
                              },
                              {
                                label: 'Любимых треков',
                                value: String(likedCount),
                                icon: <Heart className="w-3.5 h-3.5" />
                              }
                            ].map((kpi) => (
                              <div
                                key={kpi.label}
                                style={kpiPanelStyle}
                                className="relative rounded-3xl border p-4 flex flex-col justify-between gap-3 overflow-hidden transition-all duration-300"
                              >
                                {!isTransparent && profPanelTheme.bloom !== false && (
                                  <div
                                    aria-hidden="true"
                                    style={{
                                      background: `radial-gradient(circle at 85% 15%, ${kpiBloom}28 0%, transparent 65%)`
                                    }}
                                    className="pointer-events-none absolute inset-0"
                                  />
                                )}
                                <div className="relative z-10 flex items-center justify-between gap-1.5">
                                  <span className={`text-[9px] font-semibold uppercase tracking-[0.10em] leading-tight ${textSub}`}>
                                    {kpi.label}
                                  </span>
                                  <div
                                    style={{
                                      backgroundColor: `${profAccent}18`,
                                      color: profAccent,
                                      borderColor: `${profAccent}32`
                                    }}
                                    className="w-7 h-7 rounded-xl border flex items-center justify-center shrink-0"
                                  >
                                    {kpi.icon}
                                  </div>
                                </div>
                                <div
                                  style={hollowNumStyle}
                                  className="relative z-10 text-2xl sm:text-[26px] font-bold leading-none tracking-tight tabular-nums select-none truncate"
                                >
                                  {kpi.value}
                                </div>
                              </div>
                            ))}
                          </div>
                        </>
                      );
                    })()}
                  </div>

                  {/* Right Column: Minimalist Profile Info & Media Controls */}
                  <section className="xl:col-span-7 rounded-[26px] mono-surface border border-white/[0.08] p-6 space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="text-[11px] font-medium text-zinc-400 block mb-1.5">Имя</label>
                        <input
                          value={profName}
                          onChange={(e) => setProfName(e.target.value)}
                          placeholder="Твоё имя"
                          className="w-full h-10 px-3.5 rounded-xl bg-white/[0.04] border border-white/[0.09] focus:border-white/30 text-sm text-white focus:outline-none transition-colors"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-medium text-zinc-400 block mb-1.5">Никнейм (@)</label>
                        <input
                          value={profUsername}
                          onChange={(e) => setProfUsername(e.target.value)}
                          placeholder="username"
                          className="w-full h-10 px-3.5 rounded-xl bg-white/[0.04] border border-white/[0.09] focus:border-white/30 text-sm text-white focus:outline-none transition-colors"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-medium text-zinc-400 block mb-1.5">Статус</label>
                        <input
                          maxLength={60}
                          value={profStatus}
                          onChange={(e) => setProfStatus(e.target.value)}
                          placeholder="Короткий статус"
                          className="w-full h-10 px-3.5 rounded-xl bg-white/[0.04] border border-white/[0.09] focus:border-white/30 text-sm text-white focus:outline-none transition-colors"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-medium text-zinc-400 block mb-1.5">О себе</label>
                        <input
                          value={profBio}
                          onChange={(e) => setProfBio(e.target.value)}
                          placeholder="Пара слов о себе"
                          className="w-full h-10 px-3.5 rounded-xl bg-white/[0.04] border border-white/[0.09] focus:border-white/30 text-sm text-white focus:outline-none transition-colors"
                        />
                      </div>
                    </div>

                    {/* File-only Media Uploads (PNG / JPG / WEBP / GIF) + Custom Color Picker */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
                      {/* Avatar File Tile */}
                      <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/[0.08] flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white">Аватар</div>
                          <div className="text-[10px] text-zinc-500">PNG, JPG, GIF</div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={profUploading !== null}
                            onClick={() => pickProfileImage('avatar')}
                            className="px-2.5 h-8 rounded-xl bg-white/[0.09] hover:bg-white/[0.16] text-[11px] font-medium text-white transition-colors"
                          >
                            Файл
                          </button>
                          {user.avatarUrl && (
                            <button
                              type="button"
                              onClick={() => clearProfileImage('avatar')}
                              className="w-8 h-8 rounded-xl bg-white/[0.04] hover:bg-rose-500/20 text-zinc-400 hover:text-rose-300 flex items-center justify-center transition-colors"
                              title="Убрать"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Banner File Tile */}
                      <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/[0.08] flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white">Баннер</div>
                          <div className="text-[10px] text-zinc-500">PNG, JPG, GIF</div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={profUploading !== null}
                            onClick={() => pickProfileImage('banner')}
                            className="px-2.5 h-8 rounded-xl bg-white/[0.09] hover:bg-white/[0.16] text-[11px] font-medium text-white transition-colors"
                          >
                            Файл
                          </button>
                          {user.bannerUrl && (
                            <button
                              type="button"
                              onClick={() => clearProfileImage('banner')}
                              className="w-8 h-8 rounded-xl bg-white/[0.04] hover:bg-rose-500/20 text-zinc-400 hover:text-rose-300 flex items-center justify-center transition-colors"
                              title="Убрать"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Background File Tile */}
                      <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/[0.08] flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white">Фон</div>
                          <div className="text-[10px] text-zinc-500">PNG, JPG, GIF</div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={profUploading !== null}
                            onClick={() => pickProfileImage('background')}
                            className="px-2.5 h-8 rounded-xl bg-white/[0.09] hover:bg-white/[0.16] text-[11px] font-medium text-white transition-colors"
                          >
                            {profUploading === 'background' ? '...' : 'Файл'}
                          </button>
                          {user.backgroundUrl && (
                            <button
                              type="button"
                              onClick={() => clearProfileImage('background')}
                              className="w-8 h-8 rounded-xl bg-white/[0.04] hover:bg-rose-500/20 text-zinc-400 hover:text-rose-300 flex items-center justify-center transition-colors"
                              title="Убрать"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Custom Profile Color Picker (single sleek custom picker!) */}
                      <label className="p-3 rounded-2xl bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.08] flex items-center justify-between gap-2 cursor-pointer transition-colors relative">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white">Цвет профиля</div>
                          <div className="text-[10px] font-mono text-zinc-400 uppercase">{profAccent}</div>
                        </div>
                        <div
                          style={{
                            backgroundColor: profAccent,
                            boxShadow: `0 0 16px ${profAccent}66`
                          }}
                          className="w-8 h-8 rounded-xl border border-white/30 shrink-0"
                        />
                        <input
                          type="color"
                          value={/^#[0-9a-f]{6}$/i.test(profAccent) ? profAccent : '#8B5CF6'}
                          onChange={(e) => setProfAccent(e.target.value.toUpperCase())}
                          className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
                        />
                      </label>
                    </div>

                    {/* Compact Background Dim & Blur Sliders */}
                    {user.backgroundUrl && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                        <div className="p-3.5 rounded-2xl bg-white/[0.025] border border-white/[0.07] space-y-1.5">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-zinc-300">Затемнение фона</span>
                            <span className="font-mono text-white">
                              {Math.round((settings.profileBgDim ?? 0.45) * 100)}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={0.95}
                            step={0.05}
                            value={settings.profileBgDim ?? 0.45}
                            onChange={(e) => updateSettings({ profileBgDim: parseFloat(e.target.value) })}
                            className="w-full accent-white cursor-pointer"
                          />
                        </div>
                        <div className="p-3.5 rounded-2xl bg-white/[0.025] border border-white/[0.07] space-y-1.5">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-zinc-300">Размытие фона</span>
                            <span className="font-mono text-white">
                              {Math.round(settings.profileBgBlur ?? 6)}px
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={32}
                            step={1}
                            value={settings.profileBgBlur ?? 6}
                            onChange={(e) => updateSettings({ profileBgBlur: parseFloat(e.target.value) })}
                            className="w-full accent-white cursor-pointer"
                          />
                        </div>
                      </div>
                    )}

                    {/* All Profile Panels Color / Gradient & Cloud Bloom Toggle */}
                    <div className="p-4 rounded-2xl bg-white/[0.025] border border-white/[0.08] space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="text-xs font-bold text-white">Цвет всех панелей профиля (облако)</div>
                          <div className="text-[11px] text-zinc-400">
                            Меняет фон всех карточек твоего профиля — видят и друзья
                          </div>
                        </div>
                        {/* Mini Live Preview */}
                        <div
                          style={{
                            ...getProfilePanelStyle(profPanelTheme),
                            borderColor: `${profAccent}45`
                          }}
                          className="w-28 h-9 rounded-xl border bg-[#101014]/80 flex items-center justify-center text-[10px] font-semibold text-zinc-200 shadow-inner"
                        >
                          {profPanelTheme.mode === 'default'
                            ? 'Стандарт'
                            : profPanelTheme.mode === 'glass'
                              ? 'Стекло'
                              : profPanelTheme.mode === 'solid'
                                ? 'Статичный'
                                : 'Градиент'}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {(
                          [
                            { id: 'default', label: 'Стандарт' },
                            { id: 'glass', label: 'Стекло' },
                            { id: 'solid', label: 'Цвет' },
                            { id: 'gradient', label: 'Градиент' }
                          ] as const
                        ).map((opt) => {
                          const active = profPanelTheme.mode === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() =>
                                setProfPanelTheme((p) => ({
                                  ...p,
                                  mode: opt.id,
                                  dim: opt.id === 'glass' ? (p.dim === 78 || p.dim === undefined ? 28 : p.dim) : (p.dim ?? 78)
                                }))
                              }
                              className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                                active
                                  ? 'bg-white text-black border-white shadow'
                                  : 'bg-white/[0.04] text-zinc-300 hover:text-white border-white/[0.08]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>

                      {/* Panel Dim / Opacity Slider (Cloud synced, visible to everyone!) */}
                      <div className="pt-2 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-zinc-300 font-medium">Затемнение / плотность панелей (видно всем)</span>
                          <span className="font-mono text-white font-semibold">
                            {profPanelTheme.dim ?? (profPanelTheme.mode === 'glass' ? 28 : 78)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={95}
                          step={5}
                          value={profPanelTheme.dim ?? (profPanelTheme.mode === 'glass' ? 28 : 78)}
                          onChange={(e) => setProfPanelTheme((p) => ({ ...p, dim: Number(e.target.value) }))}
                          className="w-full accent-white cursor-pointer"
                        />
                      </div>

                      {profPanelTheme.mode !== 'default' && (
                        <div className="flex flex-wrap items-center gap-2.5 pt-1">
                          <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-black/40 border border-white/[0.12] cursor-pointer">
                            <input
                              type="color"
                              value={profPanelTheme.c1}
                              onChange={(e) => setProfPanelTheme((p) => ({ ...p, c1: e.target.value }))}
                              className="w-5 h-5 rounded cursor-pointer bg-transparent border-0 p-0"
                            />
                            <span className="text-[11px] font-mono text-zinc-200">
                              {profPanelTheme.mode === 'gradient' ? 'Цвет 1' : 'Цвет панелей'} · {profPanelTheme.c1.toUpperCase()}
                            </span>
                          </label>

                          {profPanelTheme.mode === 'gradient' && (
                            <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-black/40 border border-white/[0.12] cursor-pointer">
                              <input
                                type="color"
                                value={profPanelTheme.c2}
                                onChange={(e) => setProfPanelTheme((p) => ({ ...p, c2: e.target.value }))}
                                className="w-5 h-5 rounded cursor-pointer bg-transparent border-0 p-0"
                              />
                              <span className="text-[11px] font-mono text-zinc-200">
                                Цвет 2 · {profPanelTheme.c2.toUpperCase()}
                              </span>
                            </label>
                          )}

                          {/* Quick curated dark & tinted swatches */}
                          <div className="flex items-center gap-1.5 ml-auto">
                            {[
                              { c1: '#0d0d12', c2: '#1a1026' },
                              { c1: '#140c14', c2: '#2d1224' },
                              { c1: '#09131c', c2: '#10283d' },
                              { c1: '#0b1713', c2: '#112e23' },
                              { c1: '#1a0c0e', c2: '#331118' }
                            ].map((sw, idx) => (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => setProfPanelTheme((p) => ({ ...p, c1: sw.c1, c2: sw.c2 }))}
                                style={{
                                  background:
                                    profPanelTheme.mode === 'gradient'
                                      ? `linear-gradient(135deg, ${sw.c1}, ${sw.c2})`
                                      : sw.c1
                                }}
                                className="w-6 h-6 rounded-full border border-white/25 hover:scale-110 transition-transform"
                                title="Быстрый пресет"
                              />
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Cloud Profile Bloom Toggle */}
                      <div className="flex items-center justify-between pt-3 border-t border-white/[0.07]">
                        <div>
                          <div className="text-xs font-semibold text-white">Блум в моём профиле (облако)</div>
                          <div className="text-[11px] text-zinc-400">
                            Отключите, если хотите чистый профиль без цветного свечения
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setProfPanelTheme((p) => ({ ...p, bloom: !p.bloom }))}
                          className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                            profPanelTheme.bloom ? 'bg-white' : 'bg-white/15'
                          }`}
                        >
                          <div
                            className={`w-5 h-5 rounded-full transition-transform ${
                              profPanelTheme.bloom ? 'translate-x-5 bg-black' : 'translate-x-0 bg-zinc-400'
                            }`}
                          />
                        </button>
                      </div>
                    </div>

                    {/* Profile Stats Cards Bloom Color Mode */}
                    <div className="p-4 rounded-2xl bg-white/[0.025] border border-white/[0.07] space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-semibold text-white">Цвет блума панелей статистики</div>
                          <div className="text-[11px] text-zinc-400">
                            «Часов музыки», «Прослушиваний», «Любимых треков» и «Полка вкуса»
                          </div>
                        </div>
                        {(settings.profileStatsBloomMode || 'profile') === 'custom' && (
                          <label className="inline-flex items-center gap-2 px-2.5 py-1 rounded-xl bg-white/[0.06] border border-white/[0.12] cursor-pointer">
                            <input
                              type="color"
                              value={settings.profileStatsBloomColor || '#8B5CF6'}
                              onChange={(e) => updateSettings({ profileStatsBloomColor: e.target.value })}
                              className="w-5 h-5 rounded cursor-pointer bg-transparent border-0 p-0"
                            />
                            <span className="text-[11px] font-mono text-white">
                              {(settings.profileStatsBloomColor || '#8B5CF6').toUpperCase()}
                            </span>
                          </label>
                        )}
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {(
                          [
                            { id: 'profile', label: 'Цвет профиля' },
                            { id: 'track', label: 'Цвет трека' },
                            { id: 'custom', label: 'Свой цвет' },
                            { id: 'transparent', label: 'Прозрачный' }
                          ] as const
                        ).map((opt) => {
                          const active = (settings.profileStatsBloomMode || 'profile') === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => updateSettings({ profileStatsBloomMode: opt.id })}
                              className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-all ${
                                active
                                  ? 'bg-white text-black border-white shadow'
                                  : 'bg-white/[0.04] text-zinc-300 hover:text-white border-white/[0.08]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>

                      {(settings.profileStatsBloomMode || 'profile') === 'transparent' && (
                        <div className="pt-3 border-t border-white/[0.07] space-y-1.5">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-zinc-300 font-medium">
                              Прозрачность стеклянных панелей (без блюра и блума)
                            </span>
                            <span className="font-mono text-white font-semibold">
                              {Math.round((settings.profileGlassOpacity ?? 0.16) * 100)}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={4}
                            max={75}
                            step={2}
                            value={Math.round((settings.profileGlassOpacity ?? 0.16) * 100)}
                            onChange={(e) =>
                              updateSettings({ profileGlassOpacity: Number(e.target.value) / 100 })
                            }
                            className="w-full accent-white cursor-pointer"
                          />
                        </div>
                      )}
                    </div>
                  </section>

                  {/* ==================== FREE FRAMES SHOWCASE (DISCORD-SHOP STYLE) ==================== */}
                  <section className="xl:col-span-12 rounded-[26px] mono-surface border border-white/[0.08] p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-bold font-display text-white">Украшения профиля</h3>
                        <p className="text-[11px] text-zinc-400 mt-0.5">
                          31 рамка аватара и 28 рамок панели (статика + плавная луп-анимация) — все бесплатные
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <div className="flex items-center gap-1 p-1 rounded-full bg-white/[0.04] border border-white/[0.08]">
                          {(
                            [
                              { id: 'all', label: 'Все' },
                              { id: 'animated', label: 'Анимация' },
                              { id: 'static', label: 'Статика' }
                            ] as const
                          ).map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => setProfFrameFilter(f.id)}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-all ${
                                profFrameFilter === f.id
                                  ? 'bg-white/15 text-white'
                                  : 'text-zinc-400 hover:text-white'
                              }`}
                            >
                              {f.label}
                            </button>
                          ))}
                        </div>

                        <div className="flex items-center gap-1 p-1 rounded-full bg-white/[0.05] border border-white/[0.08]">
                          <button
                            type="button"
                            onClick={() => setProfFrameTab('avatar')}
                            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
                              profFrameTab === 'avatar'
                                ? 'bg-white text-black shadow'
                                : 'text-zinc-400 hover:text-white'
                            }`}
                          >
                            Рамки аватара
                          </button>
                          <button
                            type="button"
                            onClick={() => setProfFrameTab('card')}
                            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
                              profFrameTab === 'card'
                                ? 'bg-white text-black shadow'
                                : 'text-zinc-400 hover:text-white'
                            }`}
                          >
                            Рамки панели
                          </button>
                          <button
                            type="button"
                            onClick={() => setProfFrameTab('nick')}
                            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
                              profFrameTab === 'nick'
                                ? 'bg-white text-black shadow'
                                : 'text-zinc-400 hover:text-white'
                            }`}
                          >
                            Градиент ника
                          </button>
                        </div>
                      </div>
                    </div>

                    {profFrameTab === 'nick' ? (
                      <div className="space-y-4">
                        {/* Custom Gradient Creator (Static or Animated — Saved in Cloud) */}
                        <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/[0.10] space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <div className="text-xs font-bold text-white">Создать свой градиент ника</div>
                              <div className="text-[11px] text-zinc-400">
                                Выберите 2 цвета и режим (статичный или анимированный) — виден всем в облаке
                              </div>
                            </div>
                            <div
                              style={{
                                fontFamily: "'Druk Wide Bold', sans-serif",
                                ...getNickGradientStyle(buildCustomNickGradient(customGradC1, customGradC2, customGradAnim))
                              }}
                              className="text-base font-bold truncate max-w-[200px]"
                            >
                              {profName || user?.displayName || 'NORZIFY'}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2.5">
                            <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/[0.05] border border-white/[0.10] cursor-pointer">
                              <input
                                type="color"
                                value={customGradC1}
                                onChange={(e) => {
                                  const v = e.target.value;
                                  setCustomGradC1(v);
                                  setProfNickGradient(buildCustomNickGradient(v, customGradC2, customGradAnim));
                                }}
                                className="w-5 h-5 rounded cursor-pointer bg-transparent border-0 p-0"
                              />
                              <span className="text-[11px] font-mono text-zinc-200">{customGradC1.toUpperCase()}</span>
                            </label>

                            <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/[0.05] border border-white/[0.10] cursor-pointer">
                              <input
                                type="color"
                                value={customGradC2}
                                onChange={(e) => {
                                  const v = e.target.value;
                                  setCustomGradC2(v);
                                  setProfNickGradient(buildCustomNickGradient(customGradC1, v, customGradAnim));
                                }}
                                className="w-5 h-5 rounded cursor-pointer bg-transparent border-0 p-0"
                              />
                              <span className="text-[11px] font-mono text-zinc-200">{customGradC2.toUpperCase()}</span>
                            </label>

                            <div className="flex items-center gap-1 p-1 rounded-xl bg-white/[0.05] border border-white/[0.08]">
                              <button
                                type="button"
                                onClick={() => {
                                  setCustomGradAnim(false);
                                  setProfNickGradient(buildCustomNickGradient(customGradC1, customGradC2, false));
                                }}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                                  !customGradAnim ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'
                                }`}
                              >
                                Статика
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setCustomGradAnim(true);
                                  setProfNickGradient(buildCustomNickGradient(customGradC1, customGradC2, true));
                                }}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                                  customGradAnim ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'
                                }`}
                              >
                                Анимация
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                setProfNickGradient(buildCustomNickGradient(customGradC1, customGradC2, customGradAnim))
                              }
                              className={`ml-auto px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                                profNickGradient.startsWith('custom:')
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                                  : 'bg-white text-black hover:bg-zinc-200'
                              }`}
                            >
                              {profNickGradient.startsWith('custom:') ? 'Выбран свой' : 'Применить'}
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                          {NICK_GRADIENTS.filter((g) =>
                            g.id === 'none' || profFrameFilter === 'all'
                              ? true
                              : profFrameFilter === 'animated'
                                ? Boolean(g.animated)
                                : !g.animated
                          ).map((grad) => {
                            const selected = profNickGradient === grad.id;
                            return (
                              <button
                                key={grad.id}
                                type="button"
                                onClick={() => setProfNickGradient(grad.id)}
                                className={`p-3.5 rounded-2xl border text-left transition-all flex flex-col justify-between gap-3 ${
                                  selected
                                    ? 'bg-white/[0.12] border-white shadow-lg'
                                    : 'bg-white/[0.03] hover:bg-white/[0.07] border-white/[0.08]'
                                }`}
                              >
                                <div
                                  style={{
                                    fontFamily: "'Druk Wide Bold', sans-serif",
                                    ...getNickGradientStyle(grad.id)
                                  }}
                                  className="text-sm font-bold truncate"
                                >
                                  {profName || user?.displayName || 'NORZIFY'}
                                </div>
                                <div className="flex items-center justify-between gap-1">
                                  <span className="text-[11px] font-medium text-zinc-200 truncate">{grad.name}</span>
                                  <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-white/10 text-zinc-300 shrink-0">
                                    {grad.animated ? 'Аним.' : grad.tag}
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : profFrameTab === 'avatar' ? (
                      <div className="space-y-4">
                        {/* Custom Gradient Avatar Frame Builder */}
                        <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/[0.10] space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <div className="text-xs font-bold text-white">Свой градиент рамки аватара</div>
                              <div className="text-[11px] text-zinc-400">
                                Обводка с градиентом, мягким блумом и анимацией
                              </div>
                            </div>
                            <div className="relative w-12 h-12 shrink-0">
                              <div className="w-12 h-12 rounded-full overflow-hidden bg-zinc-900 border border-white/10 flex items-center justify-center">
                                {user.avatarUrl ? (
                                  <img src={user.avatarUrl} alt="" className="w-full h-full object-cover" />
                                ) : (
                                  <User className="w-5 h-5 text-zinc-500" />
                                )}
                              </div>
                              <AvatarFrameOverlay
                                frameId={buildCustomGradientFrame(
                                  customFrameC1,
                                  customFrameC2,
                                  customFrameAnim,
                                  customFrameBloom
                                )}
                              />
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2.5">
                            <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-black/40 border border-white/10 cursor-pointer text-[11px] text-zinc-300">
                              <input
                                type="color"
                                value={customFrameC1}
                                onChange={(e) => setCustomFrameC1(e.target.value)}
                                className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer"
                              />
                              Цвет 1
                            </label>
                            <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-black/40 border border-white/10 cursor-pointer text-[11px] text-zinc-300">
                              <input
                                type="color"
                                value={customFrameC2}
                                onChange={(e) => setCustomFrameC2(e.target.value)}
                                className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer"
                              />
                              Цвет 2
                            </label>
                            <button
                              type="button"
                              onClick={() => setCustomFrameAnim((v) => !v)}
                              className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold border transition-colors ${
                                customFrameAnim
                                  ? 'bg-white text-black border-white'
                                  : 'bg-white/[0.06] text-zinc-300 border-white/10 hover:bg-white/[0.12]'
                              }`}
                            >
                              {customFrameAnim ? 'Анимация: ВКЛ' : 'Статичный'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setCustomFrameBloom((b) => (b + 1) % 3)}
                              className="px-3 py-1.5 rounded-xl text-[11px] font-semibold bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-200 transition-colors"
                            >
                              Блум: {customFrameBloom === 2 ? 'Сильный' : customFrameBloom === 1 ? 'Мягкий' : 'Выкл'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setProfAvatarFrame(
                                  buildCustomGradientFrame(
                                    customFrameC1,
                                    customFrameC2,
                                    customFrameAnim,
                                    customFrameBloom
                                  )
                                )
                              }
                              className={`ml-auto px-4 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                                isCustomGradientFrame(profAvatarFrame)
                                  ? 'bg-emerald-400 text-black'
                                  : 'bg-white text-black hover:bg-zinc-200'
                              }`}
                            >
                              {isCustomGradientFrame(profAvatarFrame) ? 'Применено' : 'Применить'}
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                        {AVATAR_FRAMES.filter((f) =>
                          profFrameFilter === 'all'
                            ? true
                            : profFrameFilter === 'animated'
                              ? Boolean(f.animated)
                              : !f.animated
                        ).map((frame) => {
                          const selected = profAvatarFrame === frame.id;
                          return (
                            <button
                              key={frame.id}
                              type="button"
                              onClick={() => setProfAvatarFrame(frame.id)}
                              style={
                                selected
                                  ? {
                                      borderColor: frame.previewAccent,
                                      boxShadow: `0 0 24px ${frame.previewAccent}28`
                                    }
                                  : undefined
                              }
                              className={`group relative rounded-2xl p-4 border text-left transition-all flex flex-col justify-between gap-4 ${
                                selected
                                  ? 'bg-white/[0.08]'
                                  : 'bg-white/[0.025] border-white/[0.07] hover:bg-white/[0.055] hover:border-white/[0.16]'
                              }`}
                            >
                              {selected && (
                                <span
                                  style={{ backgroundColor: frame.previewAccent }}
                                  className="absolute top-2.5 right-2.5 z-30 w-5 h-5 rounded-full text-black flex items-center justify-center shadow"
                                >
                                  <Check className="w-3 h-3 stroke-[3]" />
                                </span>
                              )}

                              {/* Miniature Avatar + Frame Preview */}
                              <div className="py-3 flex items-center justify-center">
                                <div className="relative w-16 h-16">
                                  <div className="w-16 h-16 rounded-full overflow-hidden bg-zinc-800/90 border border-white/10 flex items-center justify-center">
                                    {user.avatarUrl ? (
                                      <img
                                        src={user.avatarUrl}
                                        alt=""
                                        className="w-full h-full object-cover opacity-90"
                                      />
                                    ) : (
                                      <User className="w-7 h-7 text-zinc-500" />
                                    )}
                                  </div>
                                  <AvatarFrameOverlay frameId={frame.id} />
                                </div>
                              </div>

                              <div>
                                <div className="text-xs font-semibold text-white truncate">{frame.name}</div>
                                <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                                  <span className="text-[11px] font-semibold text-emerald-400">
                                    {frame.tag}
                                  </span>
                                  {frame.animated && (
                                    <span className="px-1.5 py-0.5 rounded-md bg-white/[0.10] border border-white/15 text-[9px] font-semibold uppercase tracking-wider text-zinc-200">
                                      Анимация
                                    </span>
                                  )}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {/* Custom Gradient Profile Card Frame Builder */}
                        <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/[0.10] space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <div className="text-xs font-bold text-white">Свой градиент рамки панели</div>
                              <div className="text-[11px] text-zinc-400">
                                Градиентная обводка профиля с блумом и плавной анимацией
                              </div>
                            </div>
                            <div className="relative w-32 h-12 rounded-xl bg-zinc-950/90 border border-white/[0.06] shrink-0">
                              <ProfileCardFrameOverlay
                                frameId={buildCustomGradientFrame(
                                  customFrameC1,
                                  customFrameC2,
                                  customFrameAnim,
                                  customFrameBloom
                                )}
                              />
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2.5">
                            <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-black/40 border border-white/10 cursor-pointer text-[11px] text-zinc-300">
                              <input
                                type="color"
                                value={customFrameC1}
                                onChange={(e) => setCustomFrameC1(e.target.value)}
                                className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer"
                              />
                              Цвет 1
                            </label>
                            <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-black/40 border border-white/10 cursor-pointer text-[11px] text-zinc-300">
                              <input
                                type="color"
                                value={customFrameC2}
                                onChange={(e) => setCustomFrameC2(e.target.value)}
                                className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer"
                              />
                              Цвет 2
                            </label>
                            <button
                              type="button"
                              onClick={() => setCustomFrameAnim((v) => !v)}
                              className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold border transition-colors ${
                                customFrameAnim
                                  ? 'bg-white text-black border-white'
                                  : 'bg-white/[0.06] text-zinc-300 border-white/10 hover:bg-white/[0.12]'
                              }`}
                            >
                              {customFrameAnim ? 'Анимация: ВКЛ' : 'Статичный'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setCustomFrameBloom((b) => (b + 1) % 3)}
                              className="px-3 py-1.5 rounded-xl text-[11px] font-semibold bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-200 transition-colors"
                            >
                              Блум: {customFrameBloom === 2 ? 'Сильный' : customFrameBloom === 1 ? 'Мягкий' : 'Выкл'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setProfCardFrame(
                                  buildCustomGradientFrame(
                                    customFrameC1,
                                    customFrameC2,
                                    customFrameAnim,
                                    customFrameBloom
                                  )
                                )
                              }
                              className={`ml-auto px-4 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                                isCustomGradientFrame(profCardFrame)
                                  ? 'bg-emerald-400 text-black'
                                  : 'bg-white text-black hover:bg-zinc-200'
                              }`}
                            >
                              {isCustomGradientFrame(profCardFrame) ? 'Применено' : 'Применить'}
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                        {CARD_FRAMES.filter((f) =>
                          profFrameFilter === 'all'
                            ? true
                            : profFrameFilter === 'animated'
                              ? Boolean(f.animated)
                              : !f.animated
                        ).map((frame) => {
                          const selected = profCardFrame === frame.id;
                          return (
                            <button
                              key={frame.id}
                              type="button"
                              onClick={() => setProfCardFrame(frame.id)}
                              style={
                                selected
                                  ? {
                                      borderColor: frame.previewAccent,
                                      boxShadow: `0 0 24px ${frame.previewAccent}28`
                                    }
                                  : undefined
                              }
                              className={`group relative rounded-2xl p-4 border text-left transition-all flex flex-col justify-between gap-3.5 ${
                                selected
                                  ? 'bg-white/[0.08]'
                                  : 'bg-white/[0.025] border-white/[0.07] hover:bg-white/[0.055] hover:border-white/[0.16]'
                              }`}
                            >
                              {selected && (
                                <span
                                  style={{ backgroundColor: frame.previewAccent }}
                                  className="absolute top-2.5 right-2.5 z-30 w-5 h-5 rounded-full text-black flex items-center justify-center shadow"
                                >
                                  <Check className="w-3 h-3 stroke-[3]" />
                                </span>
                              )}

                              {/* Miniature Profile Card Preview */}
                              <div className="relative h-24 mt-7 mb-2 mx-1 rounded-xl bg-zinc-950/90 border border-white/[0.08] p-3 flex items-end gap-2.5">
                                <div
                                  style={{
                                    background: `radial-gradient(circle at 25% 20%, ${frame.previewAccent}40, transparent 70%)`
                                  }}
                                  className="absolute inset-0 rounded-xl pointer-events-none"
                                />
                                <ProfileCardFrameOverlay frameId={frame.id} compact />
                                <div className="relative z-10 w-8 h-8 rounded-full bg-white/15 border border-white/20 shrink-0" />
                                <div className="relative z-10 space-y-1 flex-1 min-w-0">
                                  <div className="h-2 w-16 rounded-full bg-white/30" />
                                  <div className="h-1.5 w-10 rounded-full bg-white/15" />
                                </div>
                              </div>

                              <div>
                                <div className="text-xs font-semibold text-white truncate">{frame.name}</div>
                                <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                                  <span className="text-[11px] font-semibold text-emerald-400">
                                    {frame.tag}
                                  </span>
                                  {frame.animated && (
                                    <span className="px-1.5 py-0.5 rounded-md bg-white/[0.10] border border-white/15 text-[9px] font-semibold uppercase tracking-wider text-zinc-200">
                                      Анимация
                                    </span>
                                  )}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                        </div>
                      </div>
                    )}
                  </section>

                  {/* ==================== CLOUD TASTE SHELF (UP TO 3 TRACKS / ALBUMS / ARTISTS) ==================== */}
                  <section className="xl:col-span-12 rounded-[26px] mono-surface border border-white/[0.08] p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-bold font-display text-white">Полка вкуса (видна всем в профиле)</h3>
                        <p className="text-[11px] text-zinc-400 mt-0.5">
                          Закрепите до 3 любимых треков, 3 альбомов и 3 исполнителей — сохраняется в облаке
                        </p>
                      </div>
                      <div className="flex items-center gap-1 p-1 rounded-full bg-white/[0.05] border border-white/[0.08]">
                        {(
                          [
                            { id: 'tracks' as const, label: `Треки (${tasteShelf.tracks.length}/3)` },
                            { id: 'albums' as const, label: `Альбомы (${tasteShelf.albums.length}/3)` },
                            { id: 'artists' as const, label: `Артисты (${tasteShelf.artists.length}/3)` }
                          ]
                        ).map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                              setShelfTab(t.id);
                              setShelfQuery('');
                              setShelfSearchRes([]);
                            }}
                            className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-all ${
                              shelfTab === t.id ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'
                            }`}
                          >
                            {t.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Current Pinned Items for Active Shelf Tab */}
                    {shelfTab === 'tracks' && tasteShelf.tracks.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        {tasteShelf.tracks.map((tr) => (
                          <div
                            key={tr.id}
                            className="flex items-center gap-2.5 p-2.5 rounded-2xl bg-white/[0.04] border border-white/[0.09]"
                          >
                            <div className="w-10 h-10 rounded-xl overflow-hidden bg-zinc-900 shrink-0">
                              {tr.coverUrl && <img src={tr.coverUrl} alt="" className="w-full h-full object-cover" />}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-semibold text-white truncate">{tr.title}</div>
                              <div className="text-[10px] text-zinc-400 truncate">{tr.artist}</div>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                updateShelfCloud(
                                  { ...tasteShelf, tracks: tasteShelf.tracks.filter((x) => x.id !== tr.id) },
                                  'Трек убран с полки'
                                )
                              }
                              className="p-1 text-zinc-400 hover:text-rose-400"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {shelfTab === 'albums' && tasteShelf.albums.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        {tasteShelf.albums.map((alb) => (
                          <div
                            key={alb.id}
                            className="flex items-center gap-2.5 p-2.5 rounded-2xl bg-white/[0.04] border border-white/[0.09]"
                          >
                            <div className="w-10 h-10 rounded-xl overflow-hidden bg-zinc-900 shrink-0">
                              {alb.coverUrl && <img src={alb.coverUrl} alt="" className="w-full h-full object-cover" />}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-semibold text-white truncate">{alb.title}</div>
                              <div className="text-[10px] text-zinc-400 truncate">{alb.artist}</div>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                updateShelfCloud(
                                  { ...tasteShelf, albums: tasteShelf.albums.filter((x) => x.id !== alb.id) },
                                  'Альбом убран с полки'
                                )
                              }
                              className="p-1 text-zinc-400 hover:text-rose-400"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {shelfTab === 'artists' && tasteShelf.artists.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        {tasteShelf.artists.map((ar) => (
                          <div
                            key={ar.name}
                            className="flex items-center gap-2.5 p-2.5 rounded-2xl bg-white/[0.04] border border-white/[0.09]"
                          >
                            <div className="w-10 h-10 rounded-full overflow-hidden bg-zinc-900 shrink-0">
                              {ar.avatarUrl && <img src={ar.avatarUrl} alt="" className="w-full h-full object-cover" />}
                            </div>
                            <div className="min-w-0 flex-1 text-xs font-semibold text-white truncate">{ar.name}</div>
                            <button
                              type="button"
                              onClick={() =>
                                updateShelfCloud(
                                  { ...tasteShelf, artists: tasteShelf.artists.filter((x) => x.name !== ar.name) },
                                  'Артист убран с полки'
                                )
                              }
                              className="p-1 text-zinc-400 hover:text-rose-400"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Search Input to Add */}
                    <div className="relative">
                      <input
                        type="text"
                        value={shelfQuery}
                        onChange={(e) => setShelfQuery(e.target.value)}
                        placeholder={
                          shelfTab === 'tracks'
                            ? 'Найти трек, чтобы добавить на полку...'
                            : shelfTab === 'albums'
                              ? 'Найти альбом, чтобы добавить на полку...'
                              : 'Найти исполнителя, чтобы добавить на полку...'
                        }
                        className="w-full h-10 px-3.5 rounded-xl bg-white/[0.05] border border-white/[0.10] text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-white/30"
                      />
                      {shelfSearching && (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-zinc-400 absolute right-3 top-1/2 -translate-y-1/2" />
                      )}
                    </div>

                    {shelfSearchRes.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-52 overflow-y-auto pr-1">
                        {shelfSearchRes.map((item, idx) => (
                          <button
                            key={item.id || item.name || idx}
                            type="button"
                            onClick={() => {
                              if (shelfTab === 'tracks') {
                                if (tasteShelf.tracks.length >= 3) {
                                  setToast('Максимум 3 трека на полке');
                                  return;
                                }
                                if (tasteShelf.tracks.some((x) => x.id === item.id)) return;
                                updateShelfCloud(
                                  { ...tasteShelf, tracks: [...tasteShelf.tracks, item] },
                                  `Добавлено на полку: ${item.title}`
                                );
                              } else if (shelfTab === 'albums') {
                                if (tasteShelf.albums.length >= 3) {
                                  setToast('Максимум 3 альбома на полке');
                                  return;
                                }
                                if (tasteShelf.albums.some((x) => x.id === item.id)) return;
                                updateShelfCloud(
                                  {
                                    ...tasteShelf,
                                    albums: [
                                      ...tasteShelf.albums,
                                      {
                                        id: String(item.id),
                                        title: String(item.title || ''),
                                        artist: String(item.artist || ''),
                                        coverUrl: item.coverUrl || null
                                      }
                                    ]
                                  },
                                  `Альбом добавлен: ${item.title}`
                                );
                              } else {
                                if (tasteShelf.artists.length >= 3) {
                                  setToast('Максимум 3 исполнителя на полке');
                                  return;
                                }
                                if (tasteShelf.artists.some((x) => x.name === item.name)) return;
                                updateShelfCloud(
                                  {
                                    ...tasteShelf,
                                    artists: [
                                      ...tasteShelf.artists,
                                      { name: String(item.name || ''), avatarUrl: item.avatarUrl || null }
                                    ]
                                  },
                                  `Артист добавлен: ${item.name}`
                                );
                              }
                              setShelfQuery('');
                              setShelfSearchRes([]);
                            }}
                            className="flex items-center gap-2.5 p-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.10] border border-white/[0.07] text-left transition-colors"
                          >
                            <div
                              className={`w-9 h-9 overflow-hidden bg-zinc-900 shrink-0 ${
                                shelfTab === 'artists' ? 'rounded-full' : 'rounded-lg'
                              }`}
                            >
                              {(item.coverUrl || item.avatarUrl) && (
                                <img
                                  src={item.coverUrl || item.avatarUrl}
                                  alt=""
                                  className="w-full h-full object-cover"
                                />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-semibold text-white truncate">
                                {item.title || item.name}
                              </div>
                              {item.artist && (
                                <div className="text-[10px] text-zinc-400 truncate">{item.artist}</div>
                              )}
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </section>

                  <div className="xl:col-span-12 flex items-center justify-end gap-2.5 text-xs">
                    <span className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/[0.08] text-zinc-300">
                      {profAutoStatus === 'saving' ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
                          <span>Сохранение в облаке...</span>
                        </>
                      ) : (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Все изменения сохраняются автоматически</span>
                        </>
                      )}
                    </span>
                  </div>
                </form>
              )}
            </motion.div>
          )}

          {/* ==================== TAB 2.5: VPN ==================== */}
          {tab === 'vpn' && <SettingsVpnTab />}

          {/* ==================== TAB 3: ГОРЯЧИЕ КЛАВИШИ ==================== */}
          {tab === 'hotkeys' && (
            <motion.div
              key="tab-hotkeys"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="rounded-3xl mono-surface p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold font-display text-white">Горячие клавиши</h2>
                  <p className="text-xs text-zinc-400">Нажмите на любую комбинацию, чтобы переназначить (Esc — отмена)</p>
                </div>
                <button
                  onClick={() => resetHotkeys()}
                  className="px-3.5 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.10] text-xs font-medium text-white flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Сбросить
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
                {HOTKEY_META.map((item) => {
                  const isRec = recordingAction === item.action;
                  return (
                    <div
                      key={item.action}
                      className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/[0.07]"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="text-xs font-medium text-white truncate">{item.label}</div>
                        <div className="text-[10px] text-zinc-500">{item.group}</div>
                      </div>
                      <button
                        onClick={() => setRecordingAction(isRec ? null : item.action)}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-mono font-semibold border transition-all shrink-0 ${
                          isRec
                            ? 'bg-white text-black border-white animate-pulse'
                            : 'bg-black/50 text-zinc-200 hover:text-white border-white/[0.14]'
                        }`}
                      >
                        {isRec ? 'Нажмите...' : formatCombo(hotkeys[item.action])}
                      </button>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}

          {/* ==================== TAB 4: АУДИО И СИСТЕМА ==================== */}
          {tab === 'audio' && (
            <motion.div
              key="tab-audio"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start"
            >
              <section className="rounded-3xl mono-surface p-6 space-y-4">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  <Volume2 className="w-4 h-4 text-white" />
                  <span>Аудио и воспроизведение</span>
                </div>

                <div className="py-1">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium text-white">Crossfade (плавный переход)</span>
                    <span className="text-xs font-mono text-white">{crossfadeSec} сек</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={12}
                    step={1}
                    value={crossfadeSec}
                    onChange={(e) => setCrossfade(parseInt(e.target.value, 10))}
                    className="w-full accent-white cursor-pointer"
                  />
                </div>

                <ToggleRow
                  title="Нормализация громкости (ReplayGain)"
                  subtitle="Выравнивает громкость локальных файлов, SoundCloud и YouTube"
                  checked={normalizeEnabled}
                  onChange={toggleNormalize}
                />

                <button
                  onClick={() => setEqModalOpen(true)}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-black hover:bg-zinc-200 text-xs font-semibold transition-colors"
                >
                  <SlidersHorizontal className="w-4 h-4" />
                  Открыть 10-полосный эквалайзер
                </button>
              </section>

              <section className="rounded-3xl mono-surface p-6">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2">
                  <Radio className="w-4 h-4 text-white" />
                  <span>Моя волна и система</span>
                </div>

                <ToggleRow
                  title="Бесконечное автопополнение «Моей волны»"
                  subtitle="Автоматически подбирать разнообразные похожие треки"
                  checked={settings.waveAutoRefill}
                  onChange={() => updateSettings({ waveAutoRefill: !settings.waveAutoRefill })}
                />

                <ToggleRow
                  title="Системные уведомления при смене трека"
                  subtitle="Показывать уведомление Windows, когда окно свёрнуто"
                  checked={settings.notifications}
                  onChange={() => updateSettings({ notifications: !settings.notifications })}
                />

                <ToggleRow
                  title="Запускать Norzify при включении компьютера"
                  subtitle="Автоматический запуск плеера при входе в Windows"
                  checked={autoLaunch}
                  onChange={async () => {
                    const next = !autoLaunch;
                    setAutoLaunch(next);
                    await window.norzi?.setAutoLaunch?.(next);
                    setToast(next ? 'Автозапуск с Windows включён' : 'Автозапуск с Windows отключён');
                  }}
                />

                <div className="pt-3 mt-1 border-t border-white/[0.06] flex items-center justify-between text-xs text-zinc-400">
                  <span className="flex items-center gap-2">
                    <Bell className="w-3.5 h-3.5 text-white" />
                    Windows SMTC (Wallpaper Engine / Windhawk / Микшер)
                  </span>
                  <span className="font-mono text-white">Активно</span>
                </div>
              </section>

              {/* Discord Rich Presence */}
              <section className="rounded-3xl mono-surface p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-semibold text-white">Discord Rich Presence</div>
                    <div className="text-xs text-zinc-400 mt-0.5">
                      Показывать текущий трек, исполнителя, обложку и время в профиле Discord
                    </div>
                  </div>
                  <button
                    onClick={async () => {
                      const next = !discordEnabled;
                      setDiscordEnabled(next);
                      const st = await window.norzi?.discordSetConfig(next, discordClientId);
                      if (st) setDiscordConnected(st.connected);
                      setToast(next ? 'Discord Rich Presence включён' : 'Discord Rich Presence выключен');
                    }}
                    className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                      discordEnabled ? 'bg-white' : 'bg-white/15'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded-full transition-transform ${
                        discordEnabled ? 'translate-x-5 bg-black' : 'translate-x-0 bg-zinc-400'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between text-xs pt-2 border-t border-white/[0.06]">
                  <span className="text-zinc-400">
                    Статус:{' '}
                    <span className="text-white font-mono">
                      {!discordEnabled
                        ? 'Отключено'
                        : discordConnected
                          ? 'Подключено к Discord'
                          : 'Ожидание запущенного Discord'}
                    </span>
                  </span>
                  <button
                    onClick={() => setShowDiscordAdv((v) => !v)}
                    className="text-[11px] text-zinc-400 hover:text-white underline"
                  >
                    {showDiscordAdv ? 'Скрыть App ID' : 'Свой Discord App ID'}
                  </button>
                </div>

                {showDiscordAdv && (
                  <div className="flex items-center gap-2 pt-2">
                    <input
                      value={discordClientId}
                      onChange={(e) => setDiscordClientId(e.target.value)}
                      placeholder="Discord Application ID (необязательно)"
                      className="flex-1 h-9 px-3 rounded-xl bg-white/[0.06] border border-white/[0.10] text-xs font-mono text-white focus:outline-none focus:border-white/40"
                    />
                    <button
                      onClick={async () => {
                        const st = await window.norzi?.discordSetConfig(discordEnabled, discordClientId);
                        if (st) setDiscordConnected(st.connected);
                        setToast('Discord App ID сохранён');
                      }}
                      className="px-4 h-9 rounded-xl bg-white text-black text-xs font-semibold"
                    >
                      Применить
                    </button>
                  </div>
                )}
              </section>

              <section className="rounded-3xl mono-surface p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-white">Кэш и файлы Norzify</div>
                    <div className="text-xs text-zinc-400 mt-0.5">База данных, обложки и оффлайн-треки</div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      onClick={() => clearSearchCache()}
                      className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.10] text-xs font-medium text-white"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Очистить кэш поиска
                    </button>
                    <button
                      onClick={() => window.norzi?.openDataDir()}
                      className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.10] text-xs font-medium text-white"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      Открыть папку данных
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pt-3 border-t border-white/[0.07]">
                  <div>
                    <div className="text-xs font-semibold text-white">Авто-обновление кэша при выходе</div>
                    <div className="text-[11px] text-zinc-400">
                      При закрытии приложения устаревший кэш автоматически очищается и обновляется
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => updateSettings({ autoCacheOnExit: !(settings.autoCacheOnExit ?? true) })}
                    className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 cursor-pointer ${
                      (settings.autoCacheOnExit ?? true) ? 'bg-white' : 'bg-white/15'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded-full transition-transform ${
                        (settings.autoCacheOnExit ?? true) ? 'translate-x-5 bg-black' : 'translate-x-0 bg-zinc-400'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/[0.07]">
                  <div>
                    <div className="text-xs font-semibold text-white">Сбросить настройки дизайна</div>
                    <div className="text-[11px] text-zinc-400">
                      Вернёт тему, сайдбар, паттерн, мини-плеер и Fullscreen к стандартным значениям
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setConfirmResetDesignOpen(true)}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/[0.08] hover:bg-rose-500/20 border border-white/[0.10] hover:border-rose-500/35 text-xs font-semibold text-zinc-200 hover:text-rose-200 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Сбросить по умолчанию</span>
                  </button>
                </div>
              </section>
            </motion.div>
          )}

          {tab === 'about' && (
            <motion.div
              key="about"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start"
            >
              <section className="xl:col-span-7 rounded-3xl mono-surface p-7 relative overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white text-black text-[11px] font-mono font-bold mb-3">
                      Версия {appInfo.version}
                    </div>
                    <h2 className="text-3xl font-druk tracking-tight text-white">NORZIFY</h2>
                    <p className="text-xs text-zinc-400 mt-1.5 max-w-lg leading-relaxed">
                      Гибридный локально-стриминговый музыкальный плеер нового поколения с живыми темами,
                      синхронными комнатами «Слушать вместе», облачными профилями, Моей волной и кинетической лирикой.
                    </p>
                  </div>
                  <div className="text-right space-y-1">
                    <div className="text-[11px] font-mono text-zinc-500 uppercase tracking-wider">Релиз</div>
                    <div className="text-xl font-druk text-white">v{appInfo.version}</div>
                    <div className="text-[11px] text-zinc-400">Build #{appInfo.buildNumber} · Win64</div>
                  </div>
                </div>

                {/* In-App Auto-Updater Bar */}
                <div className="mt-5 p-4 rounded-2xl bg-white/[0.04] border border-white/[0.09] flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-white">
                      {updateCheckRes?.available
                        ? `Доступно обновление v${updateCheckRes.latestVersion} (сборка #${updateCheckRes.latestBuild})`
                        : updateCheckRes
                          ? 'У вас установлена актуальная версия'
                          : 'Автообновление внутри приложения'}
                    </div>
                    <div className="text-[11px] text-zinc-400 mt-0.5 truncate">
                      {installingUpdate && updateProg
                        ? `${updateProg.stage} (${updateProg.percent}%)`
                        : updateCheckRes?.available && updateCheckRes.notes
                          ? updateCheckRes.notes
                          : 'Новые обновления скачиваются и применяются в 1 клик без переустановки'}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {updateCheckRes?.available && updateCheckRes.downloadUrl ? (
                      <button
                        disabled={installingUpdate}
                        onClick={async () => {
                          if (!updateCheckRes.downloadUrl || !window.norzi?.updaterInstall) return;
                          setInstallingUpdate(true);
                          try {
                            await usePlayerStore.getState().leaveListeningRoom().catch(() => {});
                            await window.norzi.updaterInstall(updateCheckRes.downloadUrl);
                          } catch (err: any) {
                            setInstallingUpdate(false);
                            setUpdateProg(null);
                            setToast(err?.message || 'Ошибка установки обновления');
                          }
                        }}
                        className="px-4 py-2 rounded-xl bg-white text-black text-xs font-bold flex items-center gap-1.5 hover:bg-zinc-200 transition-colors disabled:opacity-50"
                      >
                        {installingUpdate ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                        {installingUpdate ? 'Обновление...' : 'Обновить и перезапустить'}
                      </button>
                    ) : (
                      <button
                        disabled={checkingUpdate}
                        onClick={async () => {
                          if (!window.norzi?.updaterCheck) return;
                          setCheckingUpdate(true);
                          try {
                            const res = await window.norzi.updaterCheck();
                            setUpdateCheckRes(res);
                            if (res?.available && res?.downloadUrl) {
                              window.dispatchEvent(new CustomEvent('norzify:update-available', { detail: res }));
                            }
                            if (res.available) {
                              setToast(`Найдено обновление v${res.latestVersion} (#${res.latestBuild})!`);
                            } else if (res.error) {
                              setToast(res.error);
                            } else {
                              setToast('У вас последняя версия Norzify');
                            }
                          } finally {
                            setCheckingUpdate(false);
                          }
                        }}
                        className="px-4 py-2 rounded-xl bg-white text-black text-xs font-semibold flex items-center gap-1.5 hover:bg-zinc-200 transition-colors disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
                        {checkingUpdate ? 'Проверка...' : 'Проверить обновления'}
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6 pt-5 border-t border-white/[0.08]">
                  <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/[0.07]">
                    <div className="text-[10px] uppercase tracking-wider text-zinc-500">Движок</div>
                    <div className="text-xs font-semibold text-white mt-1">Web Audio + HLS</div>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/[0.07]">
                    <div className="text-[10px] uppercase tracking-wider text-zinc-500">Источники</div>
                    <div className="text-xs font-semibold text-white mt-1">SC · YT · Local</div>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/[0.07]">
                    <div className="text-[10px] uppercase tracking-wider text-zinc-500">Темы дизайна</div>
                    <div className="text-xs font-semibold text-white mt-1">16 Bloom-тем</div>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/[0.07]">
                    <div className="text-[10px] uppercase tracking-wider text-zinc-500">Быстрый пульт</div>
                    <div className="text-xs font-semibold text-white mt-1 font-mono">Ctrl + K</div>
                  </div>
                </div>
              </section>

              <section className="xl:col-span-5 rounded-3xl mono-surface p-6 space-y-3">
                <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Что нового в Norzify 1.3
                </div>
                <ul className="space-y-2 text-xs text-zinc-300 leading-relaxed">
                  <li>• <span className="text-white font-semibold">Студия дизайна:</span> 10 паттернов фона с превью, скругления, сила стекла, Bloom-слайдер, плотность треков, винил-вращение и кастомный акцент.</li>
                  <li>• <span className="text-white font-semibold">Audio FX + Скорость:</span> комбинируемые Reverb, Bass Boost, 8D Audio, Slowed и Nightcore в реальном времени.</li>
                  <li>• <span className="text-white font-semibold">Обзор и Чарты Топ-50:</span> Яндекс Музыка (Россия) + Global с подиумом Золото / Серебро / Бронза и «Треком дня».</li>
                  <li>• <span className="text-white font-semibold">Друзья и Комнаты:</span> профили друзей с лайками и статистикой, публичные комнаты, инвайты и контроль хоста.</li>
                  <li>• <span className="text-white font-semibold">Дата выхода треков и История поиска:</span> релизы, быстрая история запросов, таймер сна и встроенное автообновление.</li>
                  <li>• <span className="text-white font-semibold">Палитра команд Ctrl+K:</span> мгновенный доступ ко всем вкладкам, темам и функциям.</li>
                </ul>
              </section>
            </motion.div>
          )}
        </AnimatePresence>
  );

  const settingsModals = (
    <>
      {/* ==================== CUSTOM THEME CREATOR MODAL ==================== */}
      <AnimatePresence>
        {customThemeModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setCustomThemeModalOpen(false)}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              style={{
                boxShadow: `0 28px 80px rgba(0,0,0,0.85), 0 0 42px ${draftCustomTheme.bloomColor}33`
              }}
              className="w-full max-w-lg rounded-3xl bg-[#0b0b10]/95 backdrop-blur-2xl border border-white/[0.12] p-6 space-y-5"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-white">Конструктор своей темы</h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Действует по всему приложению, кроме профилей
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCustomThemeModalOpen(false)}
                  className="p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-white/[0.08] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Preset Name Input */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-white block">Название пресета</label>
                <input
                  value={draftCustomThemeName}
                  onChange={(e) => setDraftCustomThemeName(e.target.value)}
                  placeholder="Например: Ночной неон"
                  className="w-full h-10 px-3.5 rounded-xl bg-white/[0.06] border border-white/[0.12] focus:border-white/35 text-xs text-white focus:outline-none transition-colors"
                />
              </div>

              {/* Live Preview Box */}
              <div className="relative h-32 rounded-2xl overflow-hidden border border-white/[0.10] bg-[#07070b] flex items-center justify-center">
                {draftCustomTheme.backgroundUrl && (
                  <img
                    src={draftCustomTheme.backgroundUrl}
                    alt=""
                    className="absolute inset-0 w-full h-full object-cover opacity-80"
                  />
                )}
                <div
                  style={{
                    background: `radial-gradient(circle at 50% 50%, ${draftCustomTheme.bloomColor}55, transparent 70%)`
                  }}
                  className="absolute inset-0 pointer-events-none"
                />
                <div
                  style={{
                    backgroundColor: `rgba(14, 14, 20, ${draftCustomTheme.surfaceOpacity.toFixed(2)})`
                  }}
                  className="relative z-10 px-5 py-3 rounded-2xl border border-white/15 backdrop-blur-xl text-xs font-semibold text-white"
                >
                  Предпросмотр панели и блума
                </div>
              </div>

              {/* Bloom Color Picker */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">Цвет блума</span>
                  <span className="font-mono text-zinc-400">{draftCustomTheme.bloomColor.toUpperCase()}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="color"
                    value={draftCustomTheme.bloomColor}
                    onChange={(e) => setDraftCustomTheme((p) => ({ ...p, bloomColor: e.target.value }))}
                    className="w-9 h-9 rounded-xl cursor-pointer bg-transparent border-0 p-0"
                  />
                  {['#8B5CF6', '#38BDF8', '#F43F5E', '#10B981', '#F59E0B', '#EC4899', '#FFFFFF'].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setDraftCustomTheme((p) => ({ ...p, bloomColor: c }))}
                      style={{ backgroundColor: c }}
                      className={`w-7 h-7 rounded-full border transition-transform hover:scale-110 cursor-pointer ${
                        draftCustomTheme.bloomColor.toLowerCase() === c.toLowerCase()
                          ? 'border-white scale-110 ring-2 ring-white/40'
                          : 'border-white/25'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {/* Surface Opacity Slider */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">Прозрачность панелей</span>
                  <span className="font-mono text-zinc-300">
                    {Math.round(draftCustomTheme.surfaceOpacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={95}
                  step={5}
                  value={Math.round(draftCustomTheme.surfaceOpacity * 100)}
                  onChange={(e) =>
                    setDraftCustomTheme((p) => ({ ...p, surfaceOpacity: Number(e.target.value) / 100 }))
                  }
                  className="w-full accent-white cursor-pointer"
                />
              </div>

              {/* Background Image / GIF Picker */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-white">Свой фон (фото или GIF)</div>
                <div className="flex items-center gap-2">
                  <label className="flex-1 h-10 px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.12] text-xs font-medium text-white flex items-center justify-center gap-2 cursor-pointer transition-colors">
                    <Image className="w-4 h-4" />
                    <span>{draftCustomTheme.backgroundUrl ? 'Заменить фото / GIF' : 'Выбрать фото или GIF'}</span>
                    <input
                      type="file"
                      accept="image/*,.gif"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const reader = new FileReader();
                        reader.onload = () => {
                          if (typeof reader.result === 'string') {
                            setDraftCustomTheme((p) => ({ ...p, backgroundUrl: reader.result as string }));
                          }
                        };
                        reader.readAsDataURL(file);
                      }}
                    />
                  </label>
                  {draftCustomTheme.backgroundUrl && (
                    <button
                      type="button"
                      onClick={() => setDraftCustomTheme((p) => ({ ...p, backgroundUrl: null }))}
                      className="h-10 px-3 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-xs font-semibold text-rose-200 cursor-pointer"
                    >
                      Убрать
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCustomThemeModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-xs font-semibold text-zinc-300 cursor-pointer"
                >
                  Отмена
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const cleanName = draftCustomThemeName.trim() || `Тема ${(settings.customThemePresets?.length || 0) + 1}`;
                    const existing = settings.customThemePresets || [];
                    const nextPresets: CustomThemePreset[] = editingPresetId
                      ? existing.map((p) =>
                          p.id === editingPresetId ? { ...p, name: cleanName, ...draftCustomTheme } : p
                        )
                      : [
                          ...existing,
                          {
                            id: `ct_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
                            name: cleanName,
                            ...draftCustomTheme
                          }
                        ];
                    updateSettings({
                      theme: 'custom',
                      customTheme: draftCustomTheme,
                      customThemePresets: nextPresets
                    });
                    setCustomThemeModalOpen(false);
                    setEditingPresetId(null);
                    setToast(editingPresetId ? `Пресет «${cleanName}» обновлён` : `Пресет «${cleanName}» сохранён и применён`);
                  }}
                  className="px-4 py-2 rounded-xl bg-white/[0.12] hover:bg-white/[0.18] text-xs font-semibold text-white cursor-pointer"
                >
                  {editingPresetId ? 'Сохранить изменения' : 'Сохранить как пресет'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    updateSettings({
                      theme: 'custom',
                      customTheme: draftCustomTheme
                    });
                    setCustomThemeModalOpen(false);
                    setEditingPresetId(null);
                    setToast('Своя тема применена');
                  }}
                  className="px-5 py-2 rounded-xl bg-white text-black hover:bg-zinc-200 text-xs font-bold cursor-pointer"
                >
                  Применить
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Delete Custom Theme Preset Confirmation Modal */}
      <ConfirmModal
        open={Boolean(pendingDeletePreset)}
        title="Удалить пресет темы?"
        description={
          pendingDeletePreset
            ? `Пресет «${pendingDeletePreset.name}» будет удалён без возможности восстановления.`
            : ''
        }
        confirmLabel="Удалить"
        cancelLabel="Отмена"
        danger
        onCancel={() => setPendingDeletePreset(null)}
        onConfirm={() => {
          if (!pendingDeletePreset) return;
          const nextPresets = (settings.customThemePresets || []).filter((p) => p.id !== pendingDeletePreset.id);
          updateSettings({ customThemePresets: nextPresets });
          setToast(`Пресет «${pendingDeletePreset.name}» удалён`);
          setPendingDeletePreset(null);
        }}
      />

      {/* Reset Design Confirmation Modal */}
      <ConfirmModal
        open={confirmResetDesignOpen}
        title="Сбросить настройки дизайна?"
        description="Все настройки оформления (тема, сайдбар, паттерн, мини-плеер и Fullscreen) вернутся к стандартным значениям."
        confirmLabel="Сбросить"
        cancelLabel="Отмена"
        danger
        onCancel={() => setConfirmResetDesignOpen(false)}
        onConfirm={() => {
          resetDesignSettings();
          setConfirmResetDesignOpen(false);
        }}
      />
    </>
  );

  if (minimalModal) {
    const isMinimal = isMinimalTheme(settings.theme);
    const isBrand = isBrandTheme(settings.theme);
    const isSolidModal = isMinimal || isBrand;
    const isNoBloom = isNoBloomTheme(settings.theme);
    const isLightModal = isLightThemeId(settings.theme);
    const minPal = getMinimalPalette(settings.theme);
    const resolvedBloomBase = isCoverDrivenTheme(settings.theme)
      ? coverBloomColor || '#FFFFFF'
      : getThemeBloomColor(settings.theme, settings.customTheme) || '#FFFFFF';
    const modalBloom = colorToRgba(resolvedBloomBase, isLightModal ? 0.16 : 0.22);
    const modalBloomSoft = colorToRgba(resolvedBloomBase, isLightModal ? 0.07 : 0.10);

    const drawerBg = isSolidModal
      ? minPal.modalBg
      : isLightModal
        ? '#F4F6FA'
        : '#09090C';
    const drawerSidebarBg = isSolidModal
      ? minPal.modalSidebar
      : isLightModal
        ? '#ECEFF5'
        : '#070709';
    const drawerCardBg = isSolidModal
      ? minPal.modalCard
      : isLightModal
        ? '#FFFFFF'
        : '#111115';
    const drawerBorder = isSolidModal
      ? isLightModal
        ? 'rgba(0,0,0,0.09)'
        : minPal.border
      : isLightModal
        ? 'rgba(0,0,0,0.09)'
        : 'rgba(255,255,255,0.08)';

    const navGroups: Array<{ id: 'appearance' | 'account' | 'app'; title: string }> = [
      { id: 'appearance', title: 'Оформление' },
      { id: 'account', title: 'Аккаунт' },
      { id: 'app', title: 'Приложение' }
    ];

    return (
      <>
        <div
          data-settings-drawer="true"
          data-minimal-settings-modal="true"
          data-settings-modal="true"
          style={{
            backgroundColor: drawerBg,
            borderRightColor: drawerBorder
          }}
          className={`relative w-full h-full flex overflow-hidden border-r ${
            isLightModal ? 'text-zinc-900' : 'text-white'
          }`}
        >
          {/* Subtle Ambient Theme Bloom (ONLY on bloom themes, zero bloom on Minimal & Spotify/SoundCloud/Yandex) */}
          {!isNoBloom && (
            <div
              aria-hidden="true"
              style={{
                background: `radial-gradient(ellipse 75% 42% at 62% 0%, ${modalBloom} 0%, ${modalBloomSoft} 40%, transparent 72%)`,
                transition: 'background 0.7s ease'
              }}
              className="pointer-events-none absolute inset-0 z-0"
            />
          )}

          {/* ==================== LEFT NAVIGATION RAIL (ACCOUNT CARD + GROUPED MENU) ==================== */}
          <aside
            style={{
              backgroundColor: drawerSidebarBg,
              borderRightColor: drawerBorder
            }}
            className="relative z-10 w-[218px] sm:w-[232px] shrink-0 border-r flex flex-col min-h-0 overflow-hidden"
          >
            {/* Top Account Mini-Card (with user's live Avatar Frame, Card Frame, Nick Gradient & Panel Theme!) */}
            {(() => {
              const uFrames = decodeProfileFrames(user?.badge);
              const hasCustomPanel = Boolean(user && uFrames.panelTheme.mode !== 'default');
              const hasCardFrame = Boolean(user && uFrames.cardFrame !== 'none');
              const cardPanelStyle = hasCustomPanel ? getProfilePanelStyle(uFrames.panelTheme) : undefined;
              const cardIsLight = hasCustomPanel ? isProfilePanelLight(uFrames.panelTheme) : isLightModal;
              return (
                <div className="p-3 pb-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => (user ? setTab('account') : openAuthModal('login'))}
                    data-theme={hasCustomPanel || hasCardFrame ? 'oled' : undefined}
                    data-keep-gradient={hasCustomPanel || hasCardFrame ? 'true' : undefined}
                    style={
                      hasCustomPanel
                        ? cardPanelStyle
                        : {
                            backgroundColor: drawerCardBg,
                            borderColor: drawerBorder
                          }
                    }
                    className={`relative w-full p-2.5 rounded-2xl border flex items-center gap-3 text-left overflow-visible transition-colors cursor-pointer ${
                      hasCustomPanel
                        ? cardIsLight
                          ? ''
                          : 'keep-white'
                        : isLightModal
                          ? 'hover:bg-black/[0.03]'
                          : 'hover:bg-white/[0.04]'
                    }`}
                  >
                    {hasCardFrame && <ProfileCardFrameOverlay frameId={uFrames.cardFrame} compact />}
                    <div className="relative z-10 w-10 h-10 shrink-0">
                      <div
                        className={`w-10 h-10 rounded-full overflow-hidden flex items-center justify-center font-bold text-sm ${
                          cardIsLight ? 'bg-black/[0.08] text-zinc-800' : 'bg-white/[0.10] text-white'
                        }`}
                      >
                        {user?.avatarUrl ? (
                          <img src={user.avatarUrl} alt="" className="w-full h-full object-cover" />
                        ) : user ? (
                          (user.displayName || user.username || 'N').slice(0, 1).toUpperCase()
                        ) : (
                          <User className="w-4 h-4 text-zinc-400" />
                        )}
                      </div>
                      {user && <AvatarFrameOverlay frameId={uFrames.avatarFrame} />}
                    </div>
                    <div className="relative z-10 min-w-0 flex-1">
                      <div
                        style={user ? getNickGradientStyle(uFrames.nickGradient) : undefined}
                        className={`text-[13.5px] font-bold truncate leading-tight ${
                          cardIsLight ? 'text-zinc-900' : 'text-white'
                        }`}
                      >
                        {user ? user.displayName || user.username : 'Войти в аккаунт'}
                      </div>
                      <div
                        className={`text-[11.5px] truncate mt-0.5 ${
                          cardIsLight ? 'text-zinc-600' : 'text-[#8A8A94]'
                        }`}
                      >
                        {user ? `@${user.username}` : 'Облако и друзья'}
                      </div>
                    </div>
                  </button>
                </div>
              );
            })()}

            {/* Grouped Vertical Navigation */}
            <nav className="flex-1 overflow-y-auto px-3 py-2 pb-5 space-y-4">
              {navGroups.map((grp) => {
                const items = minimalNavItems.filter((it) => it.group === grp.id);
                return (
                  <div key={grp.id} className="space-y-1">
                    <div
                      className={`px-2.5 pb-1 text-[11px] font-semibold tracking-[0.02em] ${
                        isLightModal ? 'text-zinc-500' : 'text-[#6E6E78]'
                      }`}
                    >
                      {grp.title}
                    </div>
                    <div className="space-y-0.5">
                      {items.map((item) => {
                        const active = activeMinimalNav.key === item.key;
                        return (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => {
                              setTab(item.tab);
                              if (item.subTab) setSubTab(item.subTab);
                            }}
                            style={
                              isBrand && active
                                ? {
                                    backgroundColor: 'rgba(255,255,255,0.09)',
                                    boxShadow: `inset 3px 0 0 ${minPal.accent || minPal.btnBg}`
                                  }
                                : undefined
                            }
                            className={`w-full px-3 py-2 rounded-xl text-[13px] flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                              active
                                ? isLightModal
                                  ? 'bg-black/[0.08] text-zinc-950 font-semibold'
                                  : isBrand
                                    ? 'text-white font-semibold'
                                    : 'bg-white/[0.09] text-white font-semibold'
                                : isLightModal
                                  ? 'text-zinc-600 hover:text-zinc-950 hover:bg-black/[0.04]'
                                  : isBrand
                                    ? 'text-[#A7A7A7] hover:text-white hover:bg-white/[0.05]'
                                    : 'text-[#8C8C96] hover:text-white hover:bg-white/[0.04]'
                            }`}
                          >
                            <span
                              style={isBrand && active ? { color: minPal.accent || minPal.btnBg } : undefined}
                              className={
                                active
                                  ? isLightModal
                                    ? 'text-zinc-900 shrink-0'
                                    : 'text-white shrink-0'
                                  : isLightModal
                                    ? 'text-zinc-500 shrink-0'
                                    : 'text-[#74747E] shrink-0'
                              }
                            >
                              {item.icon}
                            </span>
                            <span className="truncate">{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </nav>
          </aside>

          {/* ==================== RIGHT SETTINGS CONTENT COLUMN ==================== */}
          <div className="relative z-10 flex-1 min-w-0 flex flex-col overflow-hidden">
            {/* User's Custom Profile Background inside Account tab */}
            <AnimatePresence>
              {activeAccountBg && (
                <motion.div
                  key={activeAccountBg}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.35 }}
                  className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
                >
                  <img
                    src={activeAccountBg}
                    alt=""
                    style={{
                      filter: `blur(${settings.profileBgBlur ?? 6}px)`,
                      transform: `translate3d(${(-accountBgParallax.x).toFixed(1)}px, ${(-accountBgParallax.y).toFixed(1)}px, 0) scale(${(1.06 + (settings.profileBgBlur ?? 6) * 0.004).toFixed(3)})`
                    }}
                    className="w-full h-full object-cover opacity-45 transition-transform duration-300 ease-out"
                  />
                  <div
                    style={{ backgroundColor: `rgba(0, 0, 0, ${Math.max(0.5, settings.profileBgDim ?? 0.55)})` }}
                    className="absolute inset-0"
                  />
                </motion.div>
              )}
            </AnimatePresence>

            {/* Sticky Clean Section Header + Explicit Close (X) Button */}
            <header
              style={{ borderBottomColor: drawerBorder }}
              className="relative z-10 shrink-0 px-6 pt-5 pb-4 border-b flex items-start justify-between gap-4"
            >
              <div className="min-w-0">
                <h1
                  className={`text-[22px] font-bold tracking-[-0.02em] leading-tight ${
                    isLightModal ? 'text-zinc-950' : 'text-white'
                  }`}
                >
                  {activeMinimalNav.label}
                </h1>
                <p
                  className={`text-[12.5px] mt-1 leading-snug ${
                    isLightModal ? 'text-zinc-600' : isBrand ? 'text-[#B3B3B3]' : 'text-[#84848F]'
                  }`}
                >
                  {activeMinimalNav.desc}
                </p>
              </div>
              <button
                type="button"
                data-settings-close="true"
                onClick={() => onClose?.()}
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                  isLightModal
                    ? 'bg-black/[0.05] hover:bg-black/[0.11] text-zinc-700 hover:text-zinc-950'
                    : 'bg-white/[0.06] hover:bg-white/[0.14] text-zinc-300 hover:text-white'
                }`}
                title="Закрыть настройки"
                aria-label="Закрыть настройки"
              >
                <X className="w-4 h-4" />
              </button>
            </header>

            {/* Scrollable Settings Body (live-syncs every click directly to the right app stage!) */}
            <div className="relative z-10 flex-1 overflow-y-auto overflow-x-hidden px-5 sm:px-6 py-5 min-w-0">
              {settingsTabsBody}
            </div>
          </div>
        </div>
        {typeof document !== 'undefined' ? createPortal(settingsModals, document.body) : settingsModals}
      </>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* Full-bleed 3D Cosmic Space Backdrop & Cover-Color Bloom (flows behind sidebar) */}
      {settings.theme !== 'minimal' && (
        <>
          <CosmicParticlesBackdrop starCount={105} dustCount={32} />
          <div
            aria-hidden="true"
            style={{
              background: `radial-gradient(ellipse 68% 45% at 52% 8%, ${
                coverBloomColor ? coverBloomColor.replace('rgb(', 'rgba(').replace(')', ', 0.22)') : 'rgba(148,163,255,0.20)'
              } 0%, transparent 72%)`,
              transition: 'background 0.8s ease'
            }}
            className="pointer-events-none absolute inset-0 z-0"
          />
        </>
      )}

      <div className="settings-3d-deck relative z-10 h-full w-full flex flex-col py-4 sm:py-5 min-h-0 sidebar-safe-pad-x">
        {/* User's Custom Profile Background when inside Account Settings (with aspect-preserving parallax) */}
        <AnimatePresence>
          {activeAccountBg && (
            <motion.div
              key={activeAccountBg}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.35 }}
              className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
            >
              <img
                src={activeAccountBg}
                alt=""
                style={{
                  filter: `blur(${settings.profileBgBlur ?? 6}px)`,
                  transform: `translate3d(${(-accountBgParallax.x).toFixed(1)}px, ${(-accountBgParallax.y).toFixed(1)}px, 0) scale(${(1.06 + (settings.profileBgBlur ?? 6) * 0.004).toFixed(3)})`
                }}
                className="w-full h-full object-cover opacity-55 transition-transform duration-300 ease-out"
              />
              <div
                style={{ backgroundColor: `rgba(0, 0, 0, ${Math.max(0.45, settings.profileBgDim ?? 0.55)})` }}
                className="absolute inset-0"
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Compact 3D Space Header: Title + Tabs in one row + Live 3D Preview Card */}
        <div className="relative z-10 shrink-0 mb-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-2xl sm:text-3xl font-druk tracking-tight text-white">Настройки</h1>

            {/* Primary Settings Tabs */}
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-2xl mono-surface">
              {mainTabs.map((t) => {
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => setTab(t.id)}
                    data-active-tab={active ? 'true' : undefined}
                    className={`relative px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                      active ? 'text-black' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.div
                        layoutId="settings-main-tab"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 bg-white rounded-xl"
                      />
                    )}
                    <span className="relative z-10">{t.icon}</span>
                    <span className="relative z-10">{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live 3D Contextual Preview Card for every Settings Tab */}
          <SettingsLivePreview tab={tab} subTab={subTab} />
        </div>

        {/* Scrollable Tab Body */}
        <div className="relative z-10 flex-1 overflow-y-auto pr-1 pb-6">
          {settingsTabsBody}
        </div>
      </div>

      {settingsModals}
    </div>
  );
};
