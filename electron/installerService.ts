import fs from 'fs';
import path from 'path';
import { app, shell } from 'electron';
import { execFile } from 'child_process';

// Use Electron's unpatched `original-fs` so `resources/app.asar` is copied as a regular file, not traversed as a virtual directory!
// eslint-disable-next-line @typescript-eslint/no-var-requires
const origFs: typeof fs = (() => {
  try {
    return require('original-fs');
  } catch {
    return fs;
  }
})();

export interface InstallOptions {
  targetDir: string;
  desktopShortcut: boolean;
  startMenuShortcut: boolean;
}

export interface InstallProgress {
  percent: number;
  stage: string;
  currentFile?: string;
}

function collectFiles(srcDir: string, relBase = ''): Array<{ src: string; rel: string; size: number }> {
  const results: Array<{ src: string; rel: string; size: number }> = [];
  const entries = origFs.readdirSync(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(srcDir, entry.name);
    const rel = relBase ? path.join(relBase, entry.name) : entry.name;
    // Never copy the installer marker file into the installed app!
    if (rel.toLowerCase().replace(/\\/g, '/') === 'resources/installer.mode') {
      continue;
    }
    if (entry.isDirectory()) {
      results.push(...collectFiles(full, rel));
    } else if (entry.isFile()) {
      const stat = origFs.statSync(full);
      results.push({ src: full, rel, size: stat.size });
    }
  }
  return results;
}

function runRegAdd(keyPath: string, valueName: string, type: string, data: string): Promise<void> {
  return new Promise((resolve) => {
    execFile(
      'reg.exe',
      ['add', keyPath, '/v', valueName, '/t', type, '/d', data, '/f'],
      { windowsHide: true },
      () => resolve()
    );
  });
}

export function getDefaultInstallDir(): string {
  const localAppData = process.env.LOCALAPPDATA || path.join(app.getPath('home'), 'AppData', 'Local');
  return path.join(localAppData, 'Programs', 'Norzify');
}

export async function runInstallation(
  options: InstallOptions,
  onProgress: (p: InstallProgress) => void
): Promise<{ installedExe: string }> {
  const sourceDir = path.dirname(process.execPath);
  const targetDir = path.resolve(options.targetDir);

  if (/[&|<>^"%!\r\n]/.test(targetDir)) {
    throw new Error('Путь установки содержит недопустимые спецсимволы');
  }

  if (path.resolve(sourceDir).toLowerCase() === targetDir.toLowerCase()) {
    throw new Error('Выберите папку, отличную от папки запуска установщика');
  }

  onProgress({ percent: 4, stage: 'Подготовка файлов...' });
  origFs.mkdirSync(targetDir, { recursive: true });

  const files = collectFiles(sourceDir);
  const totalBytes = Math.max(1, files.reduce((acc, f) => acc + f.size, 0));
  let copiedBytes = 0;

  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const dest = path.join(targetDir, f.rel);
    origFs.mkdirSync(path.dirname(dest), { recursive: true });
    await origFs.promises.copyFile(f.src, dest);
    copiedBytes += f.size;

    const pct = Math.min(88, 6 + Math.round((copiedBytes / totalBytes) * 82));
    if (i % 2 === 0 || i === files.length - 1) {
      onProgress({
        percent: pct,
        stage: 'Копирование файлов Norzify...',
        currentFile: path.basename(f.rel)
      });
    }
  }

  const installedExe = path.join(targetDir, 'Norzify.exe');
  // Ensure marker file is definitely absent in installed directory
  const markerInTarget = path.join(targetDir, 'resources', 'installer.mode');
  if (origFs.existsSync(markerInTarget)) {
    origFs.unlinkSync(markerInTarget);
  }

  onProgress({ percent: 92, stage: 'Создание ярлыков...' });

  if (options.desktopShortcut) {
    const desktopLink = path.join(app.getPath('desktop'), 'Norzify.lnk');
    shell.writeShortcutLink(desktopLink, 'create', {
      target: installedExe,
      cwd: targetDir,
      description: 'Norzify — OLED Music Player',
      icon: installedExe,
      iconIndex: 0
    });
  }

  if (options.startMenuShortcut) {
    const startMenuDir = path.join(
      process.env.APPDATA || path.join(app.getPath('home'), 'AppData', 'Roaming'),
      'Microsoft',
      'Windows',
      'Start Menu',
      'Programs',
      'Norzify'
    );
    fs.mkdirSync(startMenuDir, { recursive: true });
    const startLink = path.join(startMenuDir, 'Norzify.lnk');
    shell.writeShortcutLink(startLink, 'create', {
      target: installedExe,
      cwd: targetDir,
      description: 'Norzify — OLED Music Player',
      icon: installedExe,
      iconIndex: 0
    });
  }

  onProgress({ percent: 96, stage: 'Регистрация в Windows...' });

  // Create clean uninstall script and register in HKCU Installed Apps
  const uninstallCmd = path.join(targetDir, 'uninstall-norzify.cmd');
  const desktopLnk = path.join(app.getPath('desktop'), 'Norzify.lnk');
  const startMenuFolder = path.join(
    process.env.APPDATA || path.join(app.getPath('home'), 'AppData', 'Roaming'),
    'Microsoft',
    'Windows',
    'Start Menu',
    'Programs',
    'Norzify'
  );
  fs.writeFileSync(
    uninstallCmd,
    `@echo off\r\ntaskkill /F /IM Norzify.exe >nul 2>&1\r\ndel /Q "${desktopLnk}" >nul 2>&1\r\nrmdir /S /Q "${startMenuFolder}" >nul 2>&1\r\nreg delete "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Norzify" /f >nul 2>&1\r\nstart "" cmd /c "timeout /t 2 >nul & rmdir /S /Q \\"${targetDir}\\""\r\n`,
    'utf8'
  );

  const regKey = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Norzify';
  await Promise.all([
    runRegAdd(regKey, 'DisplayName', 'REG_SZ', 'Norzify'),
    runRegAdd(regKey, 'DisplayVersion', 'REG_SZ', app.getVersion() || '1.3.0'),
    runRegAdd(regKey, 'Publisher', 'REG_SZ', 'norzi (@programstool)'),
    runRegAdd(regKey, 'DisplayIcon', 'REG_SZ', installedExe),
    runRegAdd(regKey, 'InstallLocation', 'REG_SZ', targetDir),
    runRegAdd(regKey, 'UninstallString', 'REG_SZ', `cmd.exe /c "${uninstallCmd}"`),
    runRegAdd(regKey, 'NoModify', 'REG_DWORD', '1'),
    runRegAdd(regKey, 'NoRepair', 'REG_DWORD', '1')
  ]);

  onProgress({ percent: 100, stage: 'Установка завершена!' });
  return { installedExe };
}

export async function runSilentUpdate(targetDir: string): Promise<void> {
  // Give the previous Norzify.exe a moment to release file locks before overwriting
  for (let attempt = 0; attempt < 8; attempt++) {
    try {
      await runInstallation(
        { targetDir, desktopShortcut: false, startMenuShortcut: false },
        () => {}
      );
      const installedExe = path.join(path.resolve(targetDir), 'Norzify.exe');
      if (origFs.existsSync(installedExe)) {
        const { spawn } = require('child_process');
        const child = spawn(installedExe, [], {
          cwd: path.resolve(targetDir),
          detached: true,
          stdio: 'ignore'
        });
        child.unref();
      }
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 800));
    }
  }
}
