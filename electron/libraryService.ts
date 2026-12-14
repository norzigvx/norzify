import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import chokidar, { FSWatcher } from 'chokidar';
import { NorziDatabase, DbTrack } from './database';
import { LocalAudioServer } from './audioServer';

const SUPPORTED_EXTS = new Set(['.mp3', '.flac', '.wav', '.ogg', '.m4a', '.opus']);

export class LibraryService {
  private db: NorziDatabase;
  private audioServer: LocalAudioServer;
  private coversDir: string;
  private watchers = new Map<string, FSWatcher>();
  private onLibraryChanged: () => void;

  constructor(db: NorziDatabase, audioServer: LocalAudioServer, userDataDir: string, onLibraryChanged: () => void) {
    this.db = db;
    this.audioServer = audioServer;
    this.coversDir = path.join(userDataDir, 'covers');
    this.onLibraryChanged = onLibraryChanged;
    fs.mkdirSync(this.coversDir, { recursive: true });
  }

  static isAudioFile(filePath: string): boolean {
    return SUPPORTED_EXTS.has(path.extname(filePath).toLowerCase());
  }

  async initWatchers(): Promise<void> {
    const folders = this.db.getWatchedFolders();
    for (const folder of folders) {
      if (fs.existsSync(folder)) {
        this.watchFolder(folder);
      }
    }
    // Backfill missing covers for any previously imported local tracks in background
    this.backfillMissingCovers().catch(() => {});
  }

  private async backfillMissingCovers(): Promise<void> {
    const allLocal = this.db.getAllTracks().filter((t) => t.source === 'local' && !t.coverUrl);
    for (const t of allLocal.slice(0, 30)) {
      await this.fetchAndSaveMissingCover(t);
    }
  }

  private cleanSearchTerm(raw: string): string {
    return raw
      .replace(/\(.*?\)|\[.*?\]/g, ' ')
      .replace(/\.(mp3|flac|wav|ogg|m4a|opus)$/i, '')
      .replace(/[_]+/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  /**
   * Automatically finds high-res cover art by track title & artist (iTunes API -> Deezer fallback),
   * downloads it into local coversDir so it works offline forever, and updates the DB.
   */
  private async fetchAndSaveMissingCover(track: DbTrack): Promise<void> {
    if (track.coverUrl) return;
    const cleanTitle = this.cleanSearchTerm(track.title);
    if (!cleanTitle) return;

    const hasArtist = track.artist && track.artist.toLowerCase() !== 'unknown artist';
    const query = hasArtist ? `${this.cleanSearchTerm(track.artist)} ${cleanTitle}` : cleanTitle;

    let remoteCover: string | null = null;

    // 1. iTunes Search API (fast, crisp 600x600 artwork, works without VPN)
    try {
      const itunesRes = await fetch(
        `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=song&limit=5`,
        { signal: AbortSignal.timeout(5000) }
      );
      if (itunesRes.ok) {
        const json: any = await itunesRes.json();
        const hit = Array.isArray(json?.results) ? json.results.find((r: any) => r.artworkUrl100) : null;
        if (hit?.artworkUrl100) {
          remoteCover = String(hit.artworkUrl100).replace('100x100bb', '600x600bb');
        }
      }
    } catch {
      // fall through to Deezer
    }

    // 2. Fallback: Deezer public Search API (high-res cover_xl)
    if (!remoteCover) {
      try {
        const dzRes = await fetch(
          `https://api.deezer.com/search?q=${encodeURIComponent(query)}&limit=5`,
          { signal: AbortSignal.timeout(5000) }
        );
        if (dzRes.ok) {
          const json: any = await dzRes.json();
          const hit = Array.isArray(json?.data)
            ? json.data.find((r: any) => r.album?.cover_xl || r.album?.cover_big || r.album?.cover_medium)
            : null;
          remoteCover = hit?.album?.cover_xl || hit?.album?.cover_big || hit?.album?.cover_medium || null;
        }
      } catch {
        // ignore offline
      }
    }

    if (!remoteCover) return;

    try {
      const imgRes = await fetch(remoteCover, { signal: AbortSignal.timeout(6000) });
      if (!imgRes.ok) return;
      const buf = Buffer.from(await imgRes.arrayBuffer());
      if (buf.length < 1000) return;
      const coverPath = path.join(this.coversDir, `${track.id}.jpg`);
      fs.writeFileSync(coverPath, buf);
      const localCoverUrl = this.audioServer.getLocalFileUrl(coverPath);
      this.db.updateTrackMetadata(track.id, {
        title: track.title,
        artist: track.artist,
        album: track.album,
        coverUrl: localCoverUrl
      });
      this.onLibraryChanged();
    } catch {
      // ignore network error
    }
  }

  async addFolder(folderPath: string): Promise<DbTrack[]> {
    this.db.addWatchedFolder(folderPath);
    const tracks = await this.scanFolder(folderPath);
    this.watchFolder(folderPath);
    this.onLibraryChanged();
    return tracks;
  }

  removeFolder(folderPath: string): void {
    this.db.removeWatchedFolder(folderPath);
    this.db.deleteTracksInFolder(folderPath);
    const watcher = this.watchers.get(folderPath);
    if (watcher) {
      watcher.close();
      this.watchers.delete(folderPath);
    }
    this.onLibraryChanged();
  }

  private watchFolder(folderPath: string): void {
    if (this.watchers.has(folderPath)) return;
    const watcher = chokidar.watch(folderPath, {
      ignoreInitial: true,
      depth: 6,
      awaitWriteFinish: { stabilityThreshold: 600, pollInterval: 150 }
    });

    watcher.on('add', async (filePath) => {
      if (LibraryService.isAudioFile(filePath)) {
        await this.importFile(filePath);
        this.onLibraryChanged();
      }
    });

    watcher.on('unlink', (filePath) => {
      if (LibraryService.isAudioFile(filePath)) {
        this.db.deleteTrackByLocalPath(filePath);
        this.onLibraryChanged();
      }
    });

    this.watchers.set(folderPath, watcher);
  }

  async scanFolder(folderPath: string): Promise<DbTrack[]> {
    const imported: DbTrack[] = [];
    const walk = async (dir: string) => {
      let entries: fs.Dirent[];
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          await walk(full);
        } else if (entry.isFile() && LibraryService.isAudioFile(full)) {
          const track = await this.importFile(full);
          if (track) imported.push(track);
        }
      }
    };
    await walk(folderPath);
    return imported;
  }

  async importFiles(filePaths: string[]): Promise<DbTrack[]> {
    const imported: DbTrack[] = [];
    for (const fp of filePaths) {
      if (!fs.existsSync(fp)) continue;
      const stat = fs.statSync(fp);
      if (stat.isDirectory()) {
        const folderTracks = await this.addFolder(fp);
        imported.push(...folderTracks);
      } else if (LibraryService.isAudioFile(fp)) {
        const t = await this.importFile(fp);
        if (t) imported.push(t);
      }
    }
    this.onLibraryChanged();
    return imported;
  }

  async importFile(filePath: string): Promise<DbTrack | null> {
    try {
      const existing = this.db.getTrackByLocalPath(filePath);
      if (existing) return existing;

      const id = `local_${crypto.createHash('sha1').update(filePath.toLowerCase()).digest('hex').slice(0, 14)}`;
      const fallbackTitle = path.basename(filePath, path.extname(filePath));

      let title = fallbackTitle;
      let artist = 'Unknown Artist';
      let album = 'Local Library';
      let duration = 0;
      let replayGainDb = 0;
      let coverUrl: string | null = null;
      let releaseDate: string | null = null;

      try {
        // Dynamic ESM import for music-metadata v10
        const mm = await (Function('return import("music-metadata")')() as Promise<any>);
        const meta = await mm.parseFile(filePath, { duration: true });
        if (meta.common.title) title = meta.common.title;
        if (meta.common.artist) artist = meta.common.artist;
        else if (meta.common.artists && meta.common.artists.length > 0) artist = meta.common.artists.join(', ');
        if (meta.common.album) album = meta.common.album;
        if (meta.format.duration) duration = meta.format.duration;
        if (meta.common.date) releaseDate = String(meta.common.date).slice(0, 10);
        else if (meta.common.year) releaseDate = String(meta.common.year);
        if (meta.common.replaygain_track_gain?.dB !== undefined) {
          replayGainDb = Number(meta.common.replaygain_track_gain.dB) || 0;
        }
        const pic = meta.common.picture?.[0];
        if (pic && pic.data) {
          const ext = pic.format?.includes('png') ? '.png' : '.jpg';
          const coverPath = path.join(this.coversDir, `${id}${ext}`);
          fs.writeFileSync(coverPath, Buffer.from(pic.data));
          coverUrl = this.audioServer.getLocalFileUrl(coverPath);
        }
      } catch {
        // fallback to filename parsing "Artist - Title"
        if (fallbackTitle.includes(' - ')) {
          const parts = fallbackTitle.split(' - ');
          artist = parts[0].trim();
          title = parts.slice(1).join(' - ').trim();
        }
      }

      // Also split "Artist - Title" if ID3 had no artist tag
      if (artist === 'Unknown Artist' && (title.includes(' - ') || title.includes(' — '))) {
        const sep = title.includes(' - ') ? ' - ' : ' — ';
        const parts = title.split(sep);
        if (parts.length >= 2 && parts[0].trim()) {
          artist = parts[0].trim();
          title = parts.slice(1).join(sep).trim();
        }
      }

      const saved = this.db.upsertTrack({
        id,
        title,
        artist,
        album,
        duration,
        source: 'local',
        sourceUrl: null,
        localPath: filePath,
        coverUrl,
        isOfflineReady: true,
        replayGainDb,
        releaseDate
      });

      // If local MP3/audio has no embedded cover art, auto-fetch cover by track title in background!
      if (!saved.coverUrl) {
        this.fetchAndSaveMissingCover(saved).catch(() => {});
      }

      return saved;
    } catch {
      return null;
    }
  }

  saveCustomCover(id: string, sourceImagePath: string): string {
    const ext = path.extname(sourceImagePath).toLowerCase() || '.jpg';
    const dest = path.join(this.coversDir, `${id}_${Date.now()}${ext}`);
    fs.copyFileSync(sourceImagePath, dest);
    return this.audioServer.getLocalFileUrl(dest);
  }

  dispose(): void {
    for (const watcher of this.watchers.values()) {
      watcher.close();
    }
    this.watchers.clear();
  }
}
