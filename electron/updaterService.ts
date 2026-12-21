import fs from 'fs';
import os from 'os';
import path from 'path';
import zlib from 'zlib';
import crypto from 'crypto';
import { app } from 'electron';
import { spawn } from 'child_process';

const SUPABASE_URL = 'https://npncfsowrcdmriidzmhd.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_yatXrBCKpwxHI-101VmPjw_dOmMzd7h';

// Ed25519 public key for cryptographic verification of update packages (N-05)
const UPDATE_SIGNING_PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEADFW2ke/mBjbZ/VWbvfW6YJtrpS3WNm6WSpHoChbxgbU=
-----END PUBLIC KEY-----`;

const ALLOWED_UPDATE_URL_PREFIXES = [
  'https://npncfsowrcdmriidzmhd.supabase.co/storage/v1/object/public/updates/',
  'https://github.com/norzigvx/norzify/releases/'
];

let lastCheckedSignature: string | null = null;
let lastCheckedDownloadUrl: string | null = null;

export interface UpdateInfo {
  available: boolean;
  currentVersion: string;
  currentBuild: number;
  latestVersion?: string;
  latestBuild?: number;
  notes?: string;
  downloadUrl?: string;
  fileSizeMb?: number;
  signature?: string;
  error?: string;
}

export interface UpdateProgress {
  percent: number;
  stage: string;
}

function readPackageMeta(): { version: string; buildNumber: number } {
  try {
    const pkgPath = path.join(__dirname, '../package.json');
    if (fs.existsSync(pkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      const rawVer = String(pkg.version || '1.3.0').replace(/\.0$/, '');
      const buildNumber = Number(pkg.norziBuild) || 11;
      return { version: rawVer, buildNumber };
    }
  } catch {
    // ignore
  }
  return { version: '1.3', buildNumber: 11 };
}

function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const va = pa[i] || 0;
    const vb = pb[i] || 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

export function getAppVersionInfo(): { version: string; buildNumber: number; isPackaged: boolean } {
  const { version, buildNumber } = readPackageMeta();
  return { version, buildNumber, isPackaged: app.isPackaged };
}

export async function checkForAppUpdates(): Promise<UpdateInfo> {
  const { version: currentVersion, buildNumber: currentBuild } = readPackageMeta();
  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/app_releases?select=*&order=build_number.desc&limit=1`,
      {
        cache: 'no-store',
        headers: {
          apikey: SUPABASE_PUBLISHABLE_KEY,
          Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`
        },
        signal: AbortSignal.timeout(6500)
      }
    );

    if (!res.ok) {
      return {
        available: false,
        currentVersion,
        currentBuild
      };
    }

    const rows: any[] = await res.json();
    const latest = Array.isArray(rows) ? rows[0] : null;
    if (!latest || !latest.download_url) {
      return { available: false, currentVersion, currentBuild };
    }

    const latestVersion = String(latest.version || currentVersion).replace(/\.0$/, '');
    const latestBuild = Number(latest.build_number) || 0;
    const isNewer =
      latestBuild > currentBuild ||
      (latestBuild === 0 && compareVersions(latestVersion, currentVersion) > 0);

    const dlUrl = String(latest.download_url);
    const sig = latest.signature ? String(latest.signature).trim() : undefined;
    lastCheckedDownloadUrl = dlUrl;
    lastCheckedSignature = sig || null;

    return {
      available: isNewer,
      currentVersion,
      currentBuild,
      latestVersion,
      latestBuild,
      notes: String(latest.notes || ''),
      downloadUrl: dlUrl,
      fileSizeMb: latest.file_size_mb ? Number(latest.file_size_mb) : undefined,
      signature: sig
    };
  } catch (err: any) {
    return {
      available: false,
      currentVersion,
      currentBuild,
      error: err?.message || 'Ошибка сети при проверке обновлений'
    };
  }
}

export async function downloadAndInstallUpdate(
  downloadUrl: string,
  onProgress: (p: UpdateProgress) => void,
  onBeforeQuit: () => void,
  expectedSignature?: string
): Promise<void> {
  let parsedUpdateUrl: URL;
  try {
    parsedUpdateUrl = new URL(downloadUrl);
  } catch {
    throw new Error('Заблокирована некорректная ссылка на обновление');
  }
  const normalizedHref = parsedUpdateUrl.href;
  const hasTraversal =
    parsedUpdateUrl.pathname.includes('..') || /%2e/i.test(downloadUrl) || parsedUpdateUrl.protocol !== 'https:';
  if (hasTraversal || !ALLOWED_UPDATE_URL_PREFIXES.some((p) => normalizedHref.startsWith(p))) {
    throw new Error('Заблокирована недоверенная ссылка на обновление');
  }

  const sigBase64 = (expectedSignature || (downloadUrl === lastCheckedDownloadUrl ? lastCheckedSignature : '') || '').trim();
  if (!sigBase64) {
    throw new Error('Обновление отклонено: отсутствует цифровая подпись Ed25519');
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'norzify-upd-'));

  onProgress({ percent: 2, stage: 'Подключение к серверу обновлений...' });
  const sep = normalizedHref.includes('?') ? '&' : '?';
  const res = await fetch(`${normalizedHref}${sep}cb=${Date.now()}`, {
    headers: { 'Cache-Control': 'no-cache' },
    signal: AbortSignal.timeout(180_000)
  });
  if (!res.ok || !res.body) {
    throw new Error(`Ошибка скачивания обновления: HTTP ${res.status}`);
  }

  const MAX_UPDATE_BYTES = 250 * 1024 * 1024;
  const totalBytes = Number(res.headers.get('content-length')) || 0;
  if (totalBytes > MAX_UPDATE_BYTES) {
    throw new Error('Размер файла обновления превышает допустимый лимит');
  }
  const chunks: Buffer[] = [];
  let received = 0;

  const reader = res.body.getReader();
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      const buf = Buffer.from(value);
      chunks.push(buf);
      received += buf.length;
      if (received > MAX_UPDATE_BYTES) {
        throw new Error('Размер файла обновления превышает допустимый лимит');
      }
      if (totalBytes > 0) {
        const pct = Math.min(82, Math.max(4, Math.round((received / totalBytes) * 80)));
        onProgress({
          percent: pct,
          stage: `Скачивание (${(received / 1048576).toFixed(1)} / ${(totalBytes / 1048576).toFixed(1)} МБ)...`
        });
      } else {
        onProgress({
          percent: 45,
          stage: `Скачивание (${(received / 1048576).toFixed(1)} МБ)...`
        });
      }
    }
  }

  const rawBuf = Buffer.concat(chunks);
  if (rawBuf.length < 100_000) {
    throw new Error('Скачанный файл обновления повреждён или слишком мал');
  }

  // Cryptographically verify Ed25519 signature of the downloaded update package before executing/extracting!
  onProgress({ percent: 84, stage: 'Проверка цифровой подписи Ed25519...' });
  let sigValid = false;
  try {
    sigValid = crypto.verify(null, rawBuf, UPDATE_SIGNING_PUBLIC_KEY, Buffer.from(sigBase64, 'base64'));
  } catch {
    sigValid = false;
  }
  if (!sigValid) {
    throw new Error('Обновление отклонено: неверная цифровая подпись пакета (Ed25519)');
  }

  const cleanUrl = downloadUrl.split('?')[0].toLowerCase();
  const isExe = cleanUrl.endsWith('.exe');
  const isGz = cleanUrl.endsWith('.gz');

  const appDir = path.dirname(process.execPath);

  if (!app.isPackaged) {
    throw new Error('Автообновление работает только в установленной версии Norzify.exe');
  }

  if (isExe) {
    onProgress({ percent: 92, stage: 'Запуск тихого обновления...' });
    const setupPath = path.join(tmpDir, 'Norzify-Update-Setup.exe');
    fs.writeFileSync(setupPath, rawBuf);
    onProgress({ percent: 100, stage: 'Перезапуск Norzify...' });

    const child = spawn(setupPath, ['--silent-update', appDir], {
      detached: true,
      stdio: 'ignore'
    });
    child.unref();
    onBeforeQuit();
    setTimeout(() => app.exit(0), 200);
    return;
  }

  // Hot-swap .asar.gz / .asar (~14 MB fast patch!)
  onProgress({ percent: 88, stage: 'Распаковка обновления...' });
  const asarBuf = isGz ? zlib.gunzipSync(rawBuf) : rawBuf;
  if (asarBuf.length < 1_000_000) {
    throw new Error('Повреждённый пакет app.asar');
  }

  const newAsarPath = path.join(tmpDir, 'app.asar.new');
  fs.writeFileSync(newAsarPath, asarBuf);

  const targetAsarPath = path.join(process.resourcesPath, 'app.asar');
  const scriptPath = path.join(tmpDir, 'apply-update.cmd');

  if ([newAsarPath, targetAsarPath, process.execPath].some((p) => /[&|<>^"%!\r\n]/.test(p))) {
    throw new Error('Путь установки содержит недопустимые спецсимволы для скрипта обновления');
  }

  // Force-close current PID after app.exit(0), overwrite resources/app.asar, and relaunch Norzify.exe
  const cmdContent = `@echo off
chcp 65001 >nul 2>&1
timeout /t 1 /nobreak >nul
taskkill /F /PID ${process.pid} >nul 2>&1
set /a tries=0
:waitloop
set /a tries+=1
copy /Y "${newAsarPath}" "${targetAsarPath}" >nul 2>&1
if errorlevel 1 (
  if %tries% GEQ 20 goto launch
  timeout /t 1 /nobreak >nul
  goto waitloop
)
del /Q "${newAsarPath}" >nul 2>&1
:launch
start "" "${process.execPath}"
del /Q "%~f0" >nul 2>&1
`;
  fs.writeFileSync(scriptPath, cmdContent, 'utf8');

  onProgress({ percent: 100, stage: 'Перезапуск и применение обновления...' });
  const child = spawn('cmd.exe', ['/c', scriptPath], {
    detached: true,
    windowsHide: true,
    stdio: 'ignore'
  });
  child.unref();
  onBeforeQuit();
  setTimeout(() => app.exit(0), 200);
}
