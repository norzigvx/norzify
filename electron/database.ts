import initSqlJs, { Database as SqlJsDatabase } from 'sql.js';
import path from 'path';
import fs from 'fs';

export type TrackSource = 'local' | 'youtube' | 'soundcloud';

export const MY_LIKES_PLAYLIST_ID = 'my-likes';

export interface DbTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  duration: number;
  source: TrackSource;
  sourceUrl: string | null;
  localPath: string | null;
  coverUrl: string | null;
  isOfflineReady: boolean;
  isLiked: boolean;
  replayGainDb: number;
  addedAt: number;
  lastPlayedAt: number | null;
  playCount: number;
  playbackCount?: number;
  popularity?: number;
  isExplicit?: boolean;
  releaseDate?: string | null;
}

export interface DbPlaylist {
  id: string;
  name: string;
  description: string;
  coverUrl: string | null;
  createdAt: number;
  trackCount: number;
  isSystem?: boolean;
}

export interface DbEqPreset {
  id: string;
  name: string;
  bands: number[];
  isCustom: boolean;
}

export interface AccountStatsSnapshot {
  listeningSeconds: number;
  updatedAt: number;
  tracks: Array<{
    id: string;
    title: string;
    artist: string;
    album: string;
    duration: number;
    source: TrackSource;
    sourceUrl: string | null;
    coverUrl: string | null;
    playCount: number;
    lastPlayedAt: number;
  }>;
}

export class NorziDatabase {
  private db!: SqlJsDatabase;
  private dbPath: string;
  private persistTimer: NodeJS.Timeout | null = null;
  private dirty = false;

  constructor(userDataDir: string) {
    fs.mkdirSync(userDataDir, { recursive: true });
    this.dbPath = path.join(userDataDir, 'norziplayer.db');
  }

  async init(): Promise<void> {
    const wasmPath = require.resolve('sql.js/dist/sql-wasm.wasm').replace('app.asar', 'app.asar.unpacked');
    const SQL = await initSqlJs({
      locateFile: () => (fs.existsSync(wasmPath) ? wasmPath : require.resolve('sql.js/dist/sql-wasm.wasm'))
    });
    if (fs.existsSync(this.dbPath)) {
      const fileBuf = fs.readFileSync(this.dbPath);
      this.db = new SQL.Database(fileBuf);
    } else {
      this.db = new SQL.Database();
    }
    this.db.run('PRAGMA foreign_keys = ON;');
    this.initSchema();
    this.seedDefaults();
    this.flush();
  }

  private persist(): void {
    this.dirty = true;
    if (this.persistTimer) return;
    this.persistTimer = setTimeout(() => {
      this.persistTimer = null;
      this.flush();
    }, 1500);
  }

  flush(): void {
    if (this.persistTimer) {
      clearTimeout(this.persistTimer);
      this.persistTimer = null;
    }
    if (!this.db) return;
    if (!this.dirty && fs.existsSync(this.dbPath)) return;
    this.dirty = false;
    try {
      const data = this.db.export();
      fs.writeFileSync(this.dbPath, Buffer.from(data));
    } catch {
      // ignore write error
    }
  }

  private queryAll(sql: string, params: any[] = []): any[] {
    const stmt = this.db.prepare(sql);
    stmt.bind(params);
    const rows: any[] = [];
    while (stmt.step()) {
      rows.push(stmt.getAsObject());
    }
    stmt.free();
    return rows;
  }

  private queryOne(sql: string, params: any[] = []): any | null {
    const rows = this.queryAll(sql, params);
    return rows.length > 0 ? rows[0] : null;
  }

  private exec(sql: string, params: any[] = [], save = true): void {
    this.db.run(sql, params);
    if (save) this.persist();
  }

  private initSchema(): void {
    this.db.run(`
      CREATE TABLE IF NOT EXISTS tracks (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        artist TEXT NOT NULL,
        album TEXT DEFAULT '',
        duration REAL DEFAULT 0,
        source TEXT NOT NULL CHECK (source IN ('local', 'youtube', 'soundcloud')),
        source_url TEXT,
        local_path TEXT UNIQUE,
        cover_url TEXT,
        is_offline_ready INTEGER DEFAULT 0,
        is_liked INTEGER DEFAULT 0,
        replay_gain_db REAL DEFAULT 0,
        added_at INTEGER NOT NULL,
        last_played_at INTEGER,
        play_count INTEGER DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS playlists (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT DEFAULT '',
        cover_url TEXT,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS playlist_tracks (
        playlist_id TEXT NOT NULL,
        track_id TEXT NOT NULL,
        position INTEGER NOT NULL,
        added_at INTEGER NOT NULL,
        PRIMARY KEY (playlist_id, track_id),
        FOREIGN KEY (playlist_id) REFERENCES playlists(id) ON DELETE CASCADE,
        FOREIGN KEY (track_id) REFERENCES tracks(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        track_id TEXT NOT NULL,
        played_at INTEGER NOT NULL,
        FOREIGN KEY (track_id) REFERENCES tracks(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS skips (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        track_id TEXT NOT NULL,
        artist TEXT NOT NULL,
        skipped_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS dislikes (
        track_id TEXT PRIMARY KEY,
        artist TEXT NOT NULL,
        title TEXT DEFAULT '',
        tokens TEXT DEFAULT '',
        disliked_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS search_cache (
        cache_key TEXT PRIMARY KEY,
        payload TEXT NOT NULL,
        cached_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS watched_folders (
        folder_path TEXT PRIMARY KEY,
        added_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS eq_presets (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        bands_json TEXT NOT NULL,
        is_custom INTEGER DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS app_stats (
        key TEXT PRIMARY KEY,
        value REAL NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS account_stats (
        account_id TEXT PRIMARY KEY,
        listening_seconds REAL NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS account_track_plays (
        account_id TEXT NOT NULL,
        track_id TEXT NOT NULL,
        title TEXT NOT NULL,
        artist TEXT NOT NULL,
        album TEXT DEFAULT '',
        duration REAL DEFAULT 0,
        source TEXT DEFAULT 'soundcloud',
        source_url TEXT,
        cover_url TEXT,
        play_count INTEGER DEFAULT 0,
        last_played_at INTEGER DEFAULT 0,
        PRIMARY KEY (account_id, track_id)
      );

      CREATE INDEX IF NOT EXISTS idx_tracks_source ON tracks(source);
      CREATE INDEX IF NOT EXISTS idx_tracks_offline ON tracks(is_offline_ready);
      CREATE INDEX IF NOT EXISTS idx_playlist_pos ON playlist_tracks(playlist_id, position);
      CREATE INDEX IF NOT EXISTS idx_history_played ON history(played_at DESC);
      CREATE INDEX IF NOT EXISTS idx_skips_at ON skips(skipped_at DESC);
    `);

    try {
      this.db.run('ALTER TABLE tracks ADD COLUMN release_date TEXT;');
    } catch {
      // already exists
    }

    try {
      this.db.run('ALTER TABLE tracks ADD COLUMN playback_count INTEGER DEFAULT 0;');
    } catch {
      // already exists
    }

    try {
      this.db.run("ALTER TABLE playlists ADD COLUMN owner_id TEXT DEFAULT 'legacy';");
      this.db.run("UPDATE playlists SET owner_id = 'system' WHERE id = 'my-likes';");
    } catch {
      // already exists
    }
  }

  private seedDefaults(): void {
    // Ensure default "My Likes" playlist always exists
    this.exec(
      'INSERT OR IGNORE INTO playlists (id, name, description, cover_url, created_at) VALUES (?, ?, ?, ?, ?)',
      [MY_LIKES_PLAYLIST_ID, 'My Likes', 'Ваши любимые треки', null, 1],
      false
    );

    const defaults: DbEqPreset[] = [
      { id: 'flat', name: 'Flat', bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], isCustom: false },
      { id: 'bass-boost', name: 'Bass Boost', bands: [7, 6, 4.5, 2, 0, 0, 0, 1, 2, 2.5], isCustom: false },
      { id: 'electronic', name: 'Electronic', bands: [5, 4, 1.5, -1, -1.5, 1, 2.5, 4, 5, 4.5], isCustom: false },
      { id: 'rock', name: 'Rock', bands: [4.5, 3, 1.5, -1, -2, 0.5, 2.5, 4, 4.5, 3.5], isCustom: false },
      { id: 'vocal', name: 'Vocal', bands: [-2, -1.5, 0, 2.5, 4.5, 4.5, 3, 1.5, 0, -1], isCustom: false },
      { id: 'oled-night', name: 'Mono Studio', bands: [4, 3, 1.5, 0, -1, 0.5, 2, 3.5, 4.5, 5], isCustom: false }
    ];

    for (const p of defaults) {
      this.exec(
        'INSERT OR IGNORE INTO eq_presets (id, name, bands_json, is_custom) VALUES (?, ?, ?, ?)',
        [p.id, p.name, JSON.stringify(p.bands), p.isCustom ? 1 : 0],
        false
      );
    }
  }

  private mapTrack(row: any): DbTrack {
    return {
      id: String(row.id),
      title: String(row.title),
      artist: String(row.artist),
      album: String(row.album || ''),
      duration: Number(row.duration) || 0,
      source: row.source as TrackSource,
      sourceUrl: row.source_url ? String(row.source_url) : null,
      localPath: row.local_path ? String(row.local_path) : null,
      coverUrl: row.cover_url ? String(row.cover_url) : null,
      isOfflineReady: Boolean(row.is_offline_ready),
      isLiked: Boolean(row.is_liked),
      replayGainDb: Number(row.replay_gain_db) || 0,
      addedAt: Number(row.added_at),
      lastPlayedAt: row.last_played_at ? Number(row.last_played_at) : null,
      playCount: Number(row.play_count) || 0,
      playbackCount: Number(row.playback_count) || 0,
      releaseDate: row.release_date ? String(row.release_date) : null
    };
  }

  upsertTrack(track: Partial<DbTrack> & { id: string; title: string; artist: string; source: TrackSource }): DbTrack {
    const existing = this.getTrackById(track.id);
    const now = Date.now();
    const mergedPlaybackCount = Math.max(Number(existing?.playbackCount) || 0, Number(track.playbackCount) || 0);
    if (existing) {
      this.exec(
        `UPDATE tracks SET
          title = ?, artist = ?, album = ?, duration = ?, source = ?,
          source_url = COALESCE(?, source_url),
          local_path = COALESCE(?, local_path),
          cover_url = COALESCE(?, cover_url),
          is_offline_ready = ?,
          replay_gain_db = ?,
          release_date = COALESCE(?, release_date),
          playback_count = ?
        WHERE id = ?`,
        [
          track.title,
          track.artist,
          track.album ?? existing.album,
          track.duration ?? existing.duration,
          track.source,
          track.sourceUrl ?? null,
          track.localPath ?? null,
          track.coverUrl ?? null,
          track.isOfflineReady ?? existing.isOfflineReady ? 1 : 0,
          track.replayGainDb ?? existing.replayGainDb,
          track.releaseDate ?? null,
          mergedPlaybackCount,
          track.id
        ]
      );
    } else {
      this.exec(
        `INSERT INTO tracks (
          id, title, artist, album, duration, source, source_url, local_path,
          cover_url, is_offline_ready, is_liked, replay_gain_db, added_at, release_date, playback_count
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          track.id,
          track.title,
          track.artist,
          track.album ?? '',
          track.duration ?? 0,
          track.source,
          track.sourceUrl ?? null,
          track.localPath ?? null,
          track.coverUrl ?? null,
          track.isOfflineReady ? 1 : 0,
          track.isLiked ? 1 : 0,
          track.replayGainDb ?? 0,
          track.addedAt ?? now,
          track.releaseDate ?? null,
          mergedPlaybackCount
        ]
      );
    }
    return this.getTrackById(track.id)!;
  }

  getTrackById(id: string): DbTrack | null {
    const row = this.queryOne('SELECT * FROM tracks WHERE id = ?', [id]);
    return row ? this.mapTrack(row) : null;
  }

  updateTrackPlaybackCount(id: string, playbackCount: number): void {
    const count = Math.floor(Number(playbackCount) || 0);
    if (!id || count <= 0) return;
    this.exec(
      'UPDATE tracks SET playback_count = ? WHERE id = ? AND (playback_count IS NULL OR playback_count < ?)',
      [count, id, count]
    );
  }

  getTrackByLocalPath(localPath: string): DbTrack | null {
    const row = this.queryOne('SELECT * FROM tracks WHERE local_path = ?', [localPath]);
    return row ? this.mapTrack(row) : null;
  }

  getAllTracks(): DbTrack[] {
    return this.queryAll("SELECT * FROM tracks WHERE source = 'local' ORDER BY added_at DESC").map((r) =>
      this.mapTrack(r)
    );
  }

  getLikedTracks(): DbTrack[] {
    return this.getPlaylistTracks(MY_LIKES_PLAYLIST_ID);
  }

  getOfflineTracks(): DbTrack[] {
    return this.queryAll(
      "SELECT * FROM tracks WHERE is_offline_ready = 1 AND source != 'local' ORDER BY added_at DESC"
    ).map((r) => this.mapTrack(r));
  }

  getRecentTracks(limit = 20): DbTrack[] {
    return this.queryAll(
      `SELECT t.* FROM tracks t
       INNER JOIN (
         SELECT track_id, MAX(played_at) as last_ts FROM history GROUP BY track_id
       ) h ON h.track_id = t.id
       ORDER BY h.last_ts DESC LIMIT ?`,
      [limit]
    ).map((r) => this.mapTrack(r));
  }

  searchLocalTracks(query: string): DbTrack[] {
    const like = `%${query.trim()}%`;
    return this.queryAll(
      `SELECT * FROM tracks
       WHERE title LIKE ? COLLATE NOCASE OR artist LIKE ? COLLATE NOCASE OR album LIKE ? COLLATE NOCASE
       ORDER BY play_count DESC, added_at DESC LIMIT 100`,
      [like, like, like]
    ).map((r) => this.mapTrack(r));
  }

  toggleLikeTrack(track: DbTrack): boolean {
    const stored = this.upsertTrack(track);
    const next = !stored.isLiked;
    this.exec('UPDATE tracks SET is_liked = ? WHERE id = ?', [next ? 1 : 0, stored.id], false);
    if (next) {
      this.addTrackToPlaylist(MY_LIKES_PLAYLIST_ID, stored.id);
    } else {
      this.removeTrackFromPlaylist(MY_LIKES_PLAYLIST_ID, stored.id);
    }
    return next;
  }

  recordSkip(trackId: string, artist: string): void {
    this.exec('INSERT INTO skips (track_id, artist, skipped_at) VALUES (?, ?, ?)', [
      trackId,
      artist,
      Date.now()
    ]);
  }

  recordDislike(track: DbTrack): void {
    const rawTokens = `${track.title || ''} ${track.album || ''}`
      .toLowerCase()
      .replace(/[^a-zа-яё0-9\s]/gi, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !['feat', 'prod', 'official', 'audio', 'music', 'remix', 'track', 'soundcloud', 'youtube'].includes(w));
    const tokens = Array.from(new Set(rawTokens)).slice(0, 6).join(' ');
    this.exec(
      'INSERT OR REPLACE INTO dislikes (track_id, artist, title, tokens, disliked_at) VALUES (?, ?, ?, ?, ?)',
      [track.id, (track.artist || '').trim(), track.title || '', tokens, Date.now()]
    );
    // Also remove from My Likes if it was liked
    this.exec('UPDATE tracks SET is_liked = 0 WHERE id = ?', [track.id]);
    this.removeTrackFromPlaylist(MY_LIKES_PLAYLIST_ID, track.id);
  }

  getDislikedTrackIds(): Set<string> {
    const rows = this.queryAll('SELECT track_id FROM dislikes');
    return new Set(rows.map((r) => String(r.track_id)));
  }

  getDislikedArtists(): Set<string> {
    const rows = this.queryAll('SELECT artist FROM dislikes');
    const out = new Set<string>();
    for (const r of rows) {
      const a = String(r.artist || '').trim().toLowerCase();
      if (a && a !== 'unknown artist') out.add(a);
    }
    return out;
  }

  getDislikedTokens(): Set<string> {
    const rows = this.queryAll('SELECT tokens FROM dislikes');
    const freq = new Map<string, number>();
    for (const r of rows) {
      for (const tok of String(r.tokens || '').split(/\s+/).filter(Boolean)) {
        freq.set(tok, (freq.get(tok) || 0) + 1);
      }
    }
    // Style/keyword tokens repeated across 2+ disliked tracks indicate a disliked sub-style
    const out = new Set<string>();
    for (const [tok, count] of freq.entries()) {
      if (count >= 2) out.add(tok);
    }
    return out;
  }

  getAllDislikes(): Array<{ trackId: string; artist: string; title: string; tokens: string; dislikedAt: number }> {
    return this.queryAll('SELECT * FROM dislikes ORDER BY disliked_at DESC LIMIT 300').map((r) => ({
      trackId: String(r.track_id),
      artist: String(r.artist || ''),
      title: String(r.title || ''),
      tokens: String(r.tokens || ''),
      dislikedAt: Number(r.disliked_at) || Date.now()
    }));
  }

  replaceDislikes(
    items: Array<{ trackId: string; artist: string; title?: string; tokens?: string; dislikedAt?: number }>
  ): void {
    this.exec('DELETE FROM dislikes', [], false);
    for (const it of items) {
      if (!it?.trackId) continue;
      this.exec(
        'INSERT OR REPLACE INTO dislikes (track_id, artist, title, tokens, disliked_at) VALUES (?, ?, ?, ?, ?)',
        [it.trackId, it.artist || '', it.title || '', it.tokens || '', Number(it.dislikedAt) || Date.now()],
        false
      );
    }
    this.persist();
  }

  replaceLikedTracks(tracks: DbTrack[]): void {
    this.exec('UPDATE tracks SET is_liked = 0', [], false);
    this.exec('DELETE FROM playlist_tracks WHERE playlist_id = ?', [MY_LIKES_PLAYLIST_ID], false);
    const baseTs = Date.now();
    // Cloud likes are ordered newest-first; store descending added_at so ORDER BY pt.added_at DESC preserves exact order
    const seen = new Set<string>();
    let idx = 0;
    for (const t of tracks) {
      if (!t?.id || !t?.title || seen.has(t.id)) continue;
      seen.add(t.id);
      this.upsertTrack({
        ...t,
        artist: t.artist || 'Unknown Artist',
        source: t.source || 'soundcloud',
        isLiked: true
      });
      this.exec('UPDATE tracks SET is_liked = 1 WHERE id = ?', [t.id], false);
      this.exec(
        'INSERT OR IGNORE INTO playlist_tracks (playlist_id, track_id, position, added_at) VALUES (?, ?, ?, ?)',
        [MY_LIKES_PLAYLIST_ID, t.id, idx, baseTs - idx * 10],
        false
      );
      idx++;
    }
    this.persist();
  }

  getHistoryWithTimestamps(limit = 150): Array<{ track: DbTrack; playedAt: number }> {
    return this.queryAll(
      `SELECT t.*, h.last_ts as played_at FROM tracks t
       INNER JOIN (
         SELECT track_id, MAX(played_at) as last_ts FROM history GROUP BY track_id
       ) h ON h.track_id = t.id
       ORDER BY h.last_ts DESC LIMIT ?`,
      [limit]
    ).map((r) => ({
      track: this.mapTrack(r),
      playedAt: Number(r.played_at) || Date.now()
    }));
  }

  replaceHistory(entries: Array<{ track: DbTrack; playedAt: number }>): void {
    this.exec('DELETE FROM history', [], false);
    const seen = new Set<string>();
    for (const entry of entries) {
      const t = entry?.track;
      if (!t?.id || !t?.title || seen.has(t.id)) continue;
      seen.add(t.id);
      this.upsertTrack({
        ...t,
        artist: t.artist || 'Unknown Artist',
        source: t.source || 'soundcloud'
      });
      const ts = Number(entry.playedAt) || Date.now();
      this.exec('INSERT INTO history (track_id, played_at) VALUES (?, ?)', [t.id, ts], false);
      this.exec('UPDATE tracks SET last_played_at = COALESCE(last_played_at, ?) WHERE id = ?', [ts, t.id], false);
    }
    this.persist();
  }

  clearAccountLocalState(): void {
    // Reset ALL personal account state (likes, play counts, playlists, history, dislikes, skips, cached remote tracks)
    // while strictly preserving the user's local music library files (source='local') & offline vault downloads!
    this.exec('UPDATE tracks SET is_liked = 0, play_count = 0, last_played_at = NULL', [], false);
    this.exec('DELETE FROM playlist_tracks', [], false);
    this.exec('DELETE FROM playlists WHERE id != ?', [MY_LIKES_PLAYLIST_ID], false);
    this.exec('DELETE FROM history', [], false);
    this.exec('DELETE FROM dislikes', [], false);
    this.exec('DELETE FROM skips', [], false);
    this.exec("DELETE FROM tracks WHERE source != 'local' AND is_offline_ready = 0", [], false);
    this.persist();
  }

  getPlayedTrackIdsSince(sinceMs: number): Set<string> {
    const rows = this.queryAll('SELECT DISTINCT track_id FROM history WHERE played_at >= ?', [sinceMs]);
    return new Set(rows.map((r) => String(r.track_id)));
  }

  getRecentSkippedIds(limit = 60): Set<string> {
    const rows = this.queryAll('SELECT track_id FROM skips ORDER BY skipped_at DESC LIMIT ?', [limit]);
    return new Set(rows.map((r) => String(r.track_id)));
  }

  getRecentSkippedArtists(limit = 40): Map<string, number> {
    const rows = this.queryAll('SELECT artist FROM skips ORDER BY skipped_at DESC LIMIT ?', [limit]);
    const counts = new Map<string, number>();
    for (const r of rows) {
      const key = String(r.artist || '').toLowerCase();
      if (!key) continue;
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    return counts;
  }

  markOfflineReady(trackId: string, localPath: string, coverUrl?: string | null): DbTrack | null {
    this.exec(
      'UPDATE tracks SET is_offline_ready = 1, local_path = ?, cover_url = COALESCE(?, cover_url) WHERE id = ?',
      [localPath, coverUrl ?? null, trackId]
    );
    return this.getTrackById(trackId);
  }

  updateTrackMetadata(
    trackId: string,
    data: { title: string; artist: string; album: string; coverUrl?: string | null }
  ): DbTrack | null {
    this.exec(
      'UPDATE tracks SET title = ?, artist = ?, album = ?, cover_url = COALESCE(?, cover_url) WHERE id = ?',
      [data.title, data.artist, data.album, data.coverUrl ?? null, trackId]
    );
    return this.getTrackById(trackId);
  }

  recordPlay(track: DbTrack, accountId = 'guest'): void {
    this.upsertTrack(track);
    const now = Date.now();
    this.exec('INSERT INTO history (track_id, played_at) VALUES (?, ?)', [track.id, now], false);
    this.exec('UPDATE tracks SET last_played_at = ?, play_count = play_count + 1 WHERE id = ?', [now, track.id], false);
    this.exec(
      `INSERT INTO account_track_plays (
         account_id, track_id, title, artist, album, duration, source, source_url, cover_url, play_count, last_played_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
       ON CONFLICT(account_id, track_id) DO UPDATE SET
         title = excluded.title,
         artist = excluded.artist,
         album = excluded.album,
         duration = CASE WHEN excluded.duration > 0 THEN excluded.duration ELSE account_track_plays.duration END,
         cover_url = COALESCE(excluded.cover_url, account_track_plays.cover_url),
         play_count = account_track_plays.play_count + 1,
         last_played_at = excluded.last_played_at`,
      [
        accountId,
        track.id,
        track.title,
        track.artist,
        track.album || '',
        track.duration || 0,
        track.source || 'soundcloud',
        track.sourceUrl || null,
        track.coverUrl || null,
        now
      ],
      true
    );
  }

  deleteTrackByLocalPath(localPath: string): void {
    this.exec("DELETE FROM tracks WHERE local_path = ? AND source = 'local'", [localPath]);
  }

  deleteTrackById(trackId: string): void {
    this.exec('DELETE FROM tracks WHERE id = ?', [trackId]);
  }

  deleteTracksInFolder(folderPath: string): void {
    const normalized = path.resolve(folderPath).toLowerCase();
    const withSep = normalized.endsWith(path.sep) ? normalized : normalized + path.sep;
    const allLocal = this.queryAll("SELECT id, local_path FROM tracks WHERE source = 'local'");
    let deleted = false;
    for (const row of allLocal) {
      if (!row.local_path) continue;
      const lp = path.resolve(String(row.local_path)).toLowerCase();
      if (lp.startsWith(withSep) || lp === normalized) {
        this.exec('DELETE FROM tracks WHERE id = ?', [String(row.id)], false);
        deleted = true;
      }
    }
    if (deleted) this.persist();
  }

  addListeningSeconds(seconds: number, accountId = 'guest'): void {
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    const now = Date.now();
    const row = this.queryOne('SELECT listening_seconds FROM account_stats WHERE account_id = ?', [accountId]);
    const next = (Number(row?.listening_seconds) || 0) + seconds;
    this.exec(
      'INSERT OR REPLACE INTO account_stats (account_id, listening_seconds, updated_at) VALUES (?, ?, ?)',
      [accountId, next, now]
    );
  }

  clearSearchCache(): void {
    this.exec('DELETE FROM search_cache');
  }

  getListeningStats(accountId = 'guest'): {
    totalSeconds: number;
    totalPlays: number;
    favoriteTrack: DbTrack | null;
    topTracks: DbTrack[];
    topArtists: Array<{ artist: string; plays: number; coverUrl: string | null }>;
    uniqueTracks: number;
    uniqueArtists: number;
    playsToday: number;
    playsThisWeek: number;
    streakDays: number;
    peakHour: number;
    hourlyPlays: number[];
    dailyPlays: Array<{ label: string; count: number }>;
  } {
    const secRow = this.queryOne('SELECT listening_seconds FROM account_stats WHERE account_id = ?', [accountId]);
    const totalSeconds = Number(secRow?.listening_seconds) || 0;

    const playsRow = this.queryOne(
      'SELECT COALESCE(SUM(play_count), 0) as cnt, COUNT(*) as uniq FROM account_track_plays WHERE account_id = ? AND play_count > 0',
      [accountId]
    );
    const totalPlays = Number(playsRow?.cnt) || 0;
    const uniqueTracks = Number(playsRow?.uniq) || 0;

    const mapTrackRow = (r: any): DbTrack => ({
      id: String(r.track_id),
      title: String(r.title),
      artist: String(r.artist),
      album: String(r.album || ''),
      duration: Number(r.duration) || 0,
      source: (r.source as TrackSource) || 'soundcloud',
      sourceUrl: r.source_url ? String(r.source_url) : null,
      localPath: null,
      coverUrl: r.cover_url ? String(r.cover_url) : null,
      isOfflineReady: false,
      isLiked: false,
      replayGainDb: 0,
      addedAt: Number(r.last_played_at) || Date.now(),
      lastPlayedAt: Number(r.last_played_at) || null,
      playCount: Number(r.play_count) || 0
    });

    // Top 20 tracks merged cleanly by normalized (artist + title) so SC/YT duplicates combine play counts!
    const allTrackRows = this.queryAll(
      'SELECT * FROM account_track_plays WHERE account_id = ? AND play_count > 0 ORDER BY play_count DESC, last_played_at DESC LIMIT 250',
      [accountId]
    );
    const mergedMap = new Map<string, DbTrack>();
    for (const r of allTrackRows) {
      const t = mapTrackRow(r);
      const normKey = `${t.artist.toLowerCase().replace(/[^a-zа-яё0-9]+/gi, '')}::${t.title
        .toLowerCase()
        .replace(/\(.*?\)|\[.*?\]/g, '')
        .replace(/[^a-zа-яё0-9]+/gi, '')}`;
      const existing = mergedMap.get(normKey);
      if (existing) {
        existing.playCount += t.playCount;
        if (!existing.coverUrl && t.coverUrl) existing.coverUrl = t.coverUrl;
        if ((t.lastPlayedAt || 0) > (existing.lastPlayedAt || 0)) existing.lastPlayedAt = t.lastPlayedAt;
      } else {
        mergedMap.set(normKey, t);
      }
    }
    const topTracks = Array.from(mergedMap.values())
      .sort((a, b) => b.playCount - a.playCount || (b.lastPlayedAt || 0) - (a.lastPlayedAt || 0))
      .slice(0, 15);
    const favoriteTrack: DbTrack | null = topTracks[0] || null;

    const artistRows = this.queryAll(
      `SELECT artist, SUM(play_count) as plays,
              (SELECT cover_url FROM account_track_plays t2
               WHERE t2.account_id = account_track_plays.account_id
                 AND t2.artist = account_track_plays.artist
                 AND t2.cover_url IS NOT NULL
               ORDER BY t2.play_count DESC LIMIT 1) as cover_url
       FROM account_track_plays
       WHERE account_id = ? AND play_count > 0 AND artist != '' AND LOWER(artist) != 'unknown artist'
       GROUP BY artist
       ORDER BY plays DESC
       LIMIT 12`,
      [accountId]
    );
    const topArtists = artistRows.map((r) => ({
      artist: String(r.artist),
      plays: Number(r.plays) || 0,
      coverUrl: r.cover_url ? String(r.cover_url) : null
    }));

    const uniqArtistRow = this.queryOne(
      "SELECT COUNT(DISTINCT LOWER(TRIM(artist))) as cnt FROM account_track_plays WHERE account_id = ? AND play_count > 0 AND artist != '' AND LOWER(artist) != 'unknown artist'",
      [accountId]
    );
    const uniqueArtists = Number(uniqArtistRow?.cnt) || topArtists.length;

    // Rich time-based analytics from history table
    const histRows = this.queryAll('SELECT played_at FROM history ORDER BY played_at DESC LIMIT 2000');
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const sevenDaysAgo = startOfToday - 6 * 86400_000;

    let playsToday = 0;
    let playsThisWeek = 0;
    const hourlyPlays = new Array<number>(24).fill(0);
    const activeDayKeys = new Set<string>();
    const dayBuckets = new Map<string, number>();

    const dayNames = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
    const orderedDays: Array<{ key: string; label: string }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(startOfToday - i * 86400_000);
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      orderedDays.push({ key, label: i === 0 ? 'Сег' : dayNames[d.getDay()] });
      dayBuckets.set(key, 0);
    }

    for (const hr of histRows) {
      const ts = Number(hr.played_at) || 0;
      if (!ts) continue;
      const d = new Date(ts);
      hourlyPlays[d.getHours()]++;
      const dk = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      activeDayKeys.add(dk);
      if (ts >= startOfToday) playsToday++;
      if (ts >= sevenDaysAgo) {
        playsThisWeek++;
        if (dayBuckets.has(dk)) {
          dayBuckets.set(dk, (dayBuckets.get(dk) || 0) + 1);
        }
      }
    }

    // Compute listening streak (consecutive days ending today or yesterday)
    let streakDays = 0;
    for (let offset = 0; offset < 365; offset++) {
      const d = new Date(startOfToday - offset * 86400_000);
      const dk = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      if (activeDayKeys.has(dk)) {
        streakDays++;
      } else if (offset === 0) {
        continue; // allow streak to still count if user hasn't played yet today
      } else {
        break;
      }
    }

    let peakHour = 21;
    let maxH = -1;
    for (let h = 0; h < 24; h++) {
      if (hourlyPlays[h] > maxH) {
        maxH = hourlyPlays[h];
        peakHour = h;
      }
    }

    const dailyPlays = orderedDays.map((od) => ({
      label: od.label,
      count: dayBuckets.get(od.key) || 0
    }));

    return {
      totalSeconds,
      totalPlays,
      favoriteTrack,
      topTracks,
      topArtists,
      uniqueTracks,
      uniqueArtists,
      playsToday,
      playsThisWeek,
      streakDays,
      peakHour,
      hourlyPlays,
      dailyPlays
    };
  }

  exportAccountStatsSnapshot(accountId: string): AccountStatsSnapshot {
    const secRow = this.queryOne('SELECT listening_seconds, updated_at FROM account_stats WHERE account_id = ?', [
      accountId
    ]);
    const rows = this.queryAll(
      'SELECT * FROM account_track_plays WHERE account_id = ? ORDER BY play_count DESC LIMIT 500',
      [accountId]
    );
    return {
      listeningSeconds: Number(secRow?.listening_seconds) || 0,
      updatedAt: Number(secRow?.updated_at) || Date.now(),
      tracks: rows.map((r) => ({
        id: String(r.track_id),
        title: String(r.title),
        artist: String(r.artist),
        album: String(r.album || ''),
        duration: Number(r.duration) || 0,
        source: (r.source as TrackSource) || 'soundcloud',
        sourceUrl: r.source_url ? String(r.source_url) : null,
        coverUrl: r.cover_url ? String(r.cover_url) : null,
        playCount: Number(r.play_count) || 0,
        lastPlayedAt: Number(r.last_played_at) || 0
      }))
    };
  }

  mergeAccountStatsSnapshot(accountId: string, snapshot: AccountStatsSnapshot | null | undefined): void {
    if (!snapshot) return;
    const secRow = this.queryOne('SELECT listening_seconds FROM account_stats WHERE account_id = ?', [accountId]);
    const mergedSec = Math.max(Number(secRow?.listening_seconds) || 0, Number(snapshot.listeningSeconds) || 0);
    this.exec(
      'INSERT OR REPLACE INTO account_stats (account_id, listening_seconds, updated_at) VALUES (?, ?, ?)',
      [accountId, mergedSec, Date.now()],
      false
    );

    if (Array.isArray(snapshot.tracks)) {
      for (const t of snapshot.tracks) {
        if (!t?.id || !t?.title) continue;
        this.exec(
          `INSERT INTO account_track_plays (
             account_id, track_id, title, artist, album, duration, source, source_url, cover_url, play_count, last_played_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(account_id, track_id) DO UPDATE SET
             play_count = MAX(account_track_plays.play_count, excluded.play_count),
             last_played_at = MAX(account_track_plays.last_played_at, excluded.last_played_at),
             cover_url = COALESCE(account_track_plays.cover_url, excluded.cover_url)`,
          [
            accountId,
            t.id,
            t.title,
            t.artist || 'Unknown Artist',
            t.album || '',
            Number(t.duration) || 0,
            t.source || 'soundcloud',
            t.sourceUrl || null,
            t.coverUrl || null,
            Number(t.playCount) || 0,
            Number(t.lastPlayedAt) || Date.now()
          ],
          false
        );
      }
    }
    this.persist();
  }

  // ==================== PLAYLISTS ====================
  getPlaylists(accountId = 'guest'): DbPlaylist[] {
    const owner = accountId || 'guest';
    return this.queryAll(
      `SELECT p.*, COUNT(pt.track_id) as track_count
       FROM playlists p
       LEFT JOIN playlist_tracks pt ON pt.playlist_id = p.id
       WHERE p.id = '${MY_LIKES_PLAYLIST_ID}' OR p.owner_id = ?
       GROUP BY p.id
       ORDER BY CASE WHEN p.id = '${MY_LIKES_PLAYLIST_ID}' THEN 0 ELSE 1 END, p.created_at DESC`,
      [owner]
    ).map((r: any) => ({
      id: String(r.id),
      name: String(r.name),
      description: String(r.description || ''),
      coverUrl: r.cover_url ? String(r.cover_url) : null,
      createdAt: Number(r.created_at),
      trackCount: Number(r.track_count) || 0,
      isSystem: String(r.id) === MY_LIKES_PLAYLIST_ID
    }));
  }

  createPlaylist(
    id: string,
    name: string,
    description = '',
    coverUrl: string | null = null,
    accountId = 'guest'
  ): DbPlaylist {
    const now = Date.now();
    const owner = accountId || 'guest';
    this.exec(
      'INSERT INTO playlists (id, name, description, cover_url, created_at, owner_id) VALUES (?, ?, ?, ?, ?, ?)',
      [id, name, description, coverUrl, now, owner]
    );
    return { id, name, description, coverUrl, createdAt: now, trackCount: 0, isSystem: false };
  }

  clearGuestPlaylists(): void {
    this.exec("DELETE FROM playlists WHERE owner_id = 'guest' AND id != ?", [MY_LIKES_PLAYLIST_ID]);
  }

  claimLegacyPlaylists(accountId: string): Array<{ playlist: DbPlaylist; tracks: DbTrack[] }> {
    if (!accountId || accountId === 'guest') return [];
    const legacyRows = this.queryAll(
      "SELECT * FROM playlists WHERE owner_id = 'legacy' AND id != ?",
      [MY_LIKES_PLAYLIST_ID]
    );
    if (legacyRows.length === 0) return [];
    this.exec(
      "UPDATE playlists SET owner_id = ? WHERE owner_id = 'legacy' AND id != ?",
      [accountId, MY_LIKES_PLAYLIST_ID]
    );
    return legacyRows.map((r: any) => {
      const id = String(r.id);
      const tracks = this.getPlaylistTracks(id);
      return {
        playlist: {
          id,
          name: String(r.name),
          description: String(r.description || ''),
          coverUrl: r.cover_url ? String(r.cover_url) : null,
          createdAt: Number(r.created_at) || Date.now(),
          trackCount: tracks.length,
          isSystem: false
        },
        tracks
      };
    });
  }

  replaceAccountPlaylists(
    accountId: string,
    cloudPlaylists: Array<{
      id: string;
      name: string;
      description?: string;
      coverUrl?: string | null;
      updatedAt?: number;
      tracks: DbTrack[];
    }>
  ): void {
    if (!accountId || accountId === 'guest') return;
    const remoteIds = new Set(cloudPlaylists.map((p) => p.id));
    const localRows = this.queryAll(
      'SELECT id FROM playlists WHERE owner_id = ? AND id != ?',
      [accountId, MY_LIKES_PLAYLIST_ID]
    );
    for (const row of localRows) {
      const lid = String(row.id);
      if (!remoteIds.has(lid)) {
        this.exec('DELETE FROM playlists WHERE id = ?', [lid], false);
      }
    }

    for (const pl of cloudPlaylists) {
      if (!pl.id || pl.id === MY_LIKES_PLAYLIST_ID) continue;
      const tracks = Array.isArray(pl.tracks) ? pl.tracks : [];
      const fallbackCover =
        pl.coverUrl ||
        [...tracks].reverse().find((t) => Boolean(t?.coverUrl))?.coverUrl ||
        null;
      const ts = pl.updatedAt || Date.now();
      this.exec(
        `INSERT INTO playlists (id, name, description, cover_url, created_at, owner_id)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           name = excluded.name,
           description = excluded.description,
           cover_url = COALESCE(excluded.cover_url, playlists.cover_url),
           owner_id = excluded.owner_id`,
        [pl.id, pl.name, pl.description || '', fallbackCover, ts, accountId],
        false
      );
      this.exec('DELETE FROM playlist_tracks WHERE playlist_id = ?', [pl.id], false);
      let pos = 0;
      const seen = new Set<string>();
      for (const t of tracks) {
        if (!t?.id || !t?.title || seen.has(t.id)) continue;
        seen.add(t.id);
        this.upsertTrack({
          ...t,
          artist: t.artist || 'Unknown Artist',
          source: t.source || 'soundcloud'
        });
        this.exec(
          'INSERT OR IGNORE INTO playlist_tracks (playlist_id, track_id, position, added_at) VALUES (?, ?, ?, ?)',
          [pl.id, t.id, pos++, Date.now()],
          false
        );
      }
    }
    this.persist();
  }

  updatePlaylist(id: string, name: string, description: string, coverUrl: string | null): void {
    if (id === MY_LIKES_PLAYLIST_ID) return;
    this.exec(
      'UPDATE playlists SET name = ?, description = ?, cover_url = COALESCE(?, cover_url) WHERE id = ?',
      [name, description, coverUrl, id]
    );
  }

  setPlaylistCover(id: string, coverUrl: string): void {
    this.exec('UPDATE playlists SET cover_url = ? WHERE id = ?', [coverUrl, id]);
  }

  getTracksByArtist(artistName: string): DbTrack[] {
    const like = `%${artistName.trim()}%`;
    return this.queryAll(
      'SELECT * FROM tracks WHERE artist LIKE ? COLLATE NOCASE OR title LIKE ? COLLATE NOCASE ORDER BY play_count DESC, added_at DESC LIMIT 100',
      [like, like]
    ).map((r) => this.mapTrack(r));
  }

  deletePlaylist(id: string): void {
    if (id === MY_LIKES_PLAYLIST_ID) return;
    this.exec('DELETE FROM playlists WHERE id = ?', [id]);
  }

  getPlaylistTracks(playlistId: string): DbTrack[] {
    const orderClause =
      playlistId === MY_LIKES_PLAYLIST_ID
        ? 'ORDER BY pt.added_at DESC, pt.rowid DESC'
        : 'ORDER BY pt.position ASC';
    return this.queryAll(
      `SELECT t.* FROM tracks t
       INNER JOIN playlist_tracks pt ON pt.track_id = t.id
       WHERE pt.playlist_id = ?
       ${orderClause}`,
      [playlistId]
    ).map((r) => this.mapTrack(r));
  }

  addTrackToPlaylist(playlistId: string, trackId: string): void {
    const maxRow = this.queryOne(
      'SELECT COALESCE(MAX(position), -1) as max_pos FROM playlist_tracks WHERE playlist_id = ?',
      [playlistId]
    );
    const nextPos = (Number(maxRow?.max_pos) ?? -1) + 1;
    this.exec(
      'INSERT OR IGNORE INTO playlist_tracks (playlist_id, track_id, position, added_at) VALUES (?, ?, ?, ?)',
      [playlistId, trackId, nextPos, Date.now()]
    );
  }

  removeTrackFromPlaylist(playlistId: string, trackId: string): void {
    this.exec('DELETE FROM playlist_tracks WHERE playlist_id = ? AND track_id = ?', [playlistId, trackId]);
  }

  reorderPlaylistTracks(playlistId: string, orderedTrackIds: string[]): void {
    orderedTrackIds.forEach((tid, idx) => {
      this.exec(
        'UPDATE playlist_tracks SET position = ? WHERE playlist_id = ? AND track_id = ?',
        [idx, playlistId, tid],
        false
      );
    });
    this.persist();
  }

  // ==================== WATCHED FOLDERS ====================
  getWatchedFolders(): string[] {
    return this.queryAll('SELECT folder_path FROM watched_folders ORDER BY added_at DESC').map((r) =>
      String(r.folder_path)
    );
  }

  addWatchedFolder(folderPath: string): void {
    this.exec('INSERT OR IGNORE INTO watched_folders (folder_path, added_at) VALUES (?, ?)', [folderPath, Date.now()]);
  }

  removeWatchedFolder(folderPath: string): void {
    this.exec('DELETE FROM watched_folders WHERE folder_path = ?', [folderPath]);
  }

  // ==================== SEARCH CACHE ====================
  getCachedSearch(cacheKey: string, maxAgeMs = 15 * 60 * 1000): any | null {
    const row = this.queryOne('SELECT payload, cached_at FROM search_cache WHERE cache_key = ?', [cacheKey]);
    if (!row) return null;
    if (Date.now() - Number(row.cached_at) > maxAgeMs) return null;
    try {
      return JSON.parse(String(row.payload));
    } catch {
      return null;
    }
  }

  setCachedSearch(cacheKey: string, payload: unknown): void {
    this.exec('INSERT OR REPLACE INTO search_cache (cache_key, payload, cached_at) VALUES (?, ?, ?)', [
      cacheKey,
      JSON.stringify(payload),
      Date.now()
    ]);
  }

  // ==================== EQ PRESETS ====================
  getEqPresets(): DbEqPreset[] {
    return this.queryAll('SELECT * FROM eq_presets ORDER BY is_custom ASC, name ASC').map((r) => ({
      id: String(r.id),
      name: String(r.name),
      bands: JSON.parse(String(r.bands_json)) as number[],
      isCustom: Boolean(r.is_custom)
    }));
  }

  saveEqPreset(id: string, name: string, bands: number[]): DbEqPreset {
    this.exec('INSERT OR REPLACE INTO eq_presets (id, name, bands_json, is_custom) VALUES (?, ?, ?, 1)', [
      id,
      name,
      JSON.stringify(bands)
    ]);
    return { id, name, bands, isCustom: true };
  }

  deleteEqPreset(id: string): void {
    this.exec('DELETE FROM eq_presets WHERE id = ? AND is_custom = 1', [id]);
  }
}
