/**
 * Splits a collaborative / featured artist string (e.g. "Villian, OG Buda",
 * "FRIENDLY THUG 52 NGG feat. ALBLAK 52", "A x B", "A & B") into individual artist names.
 * Also optionally extracts featured artists from the track title like "(feat. OG Buda)".
 */
export function splitArtists(artistStr: string | null | undefined, trackTitle?: string | null): string[] {
  const raw = (artistStr || '').trim();
  const result: string[] = [];
  const seen = new Set<string>();

  const pushName = (candidate: string) => {
    const cleaned = candidate
      .replace(/^[\s,;&•|/+–—-]+|[\s,;&•|/+–—-]+$/g, '')
      .replace(/^\((.+)\)$/, '$1')
      .replace(/^\[(.+)\]$/, '$1')
      .replace(/^(?:feat\.?|ft\.?|featuring|with|prod\.?\s*by|при\s+уч\.?)\s+/i, '')
      .trim();
    if (!cleaned || cleaned.length < 1) return;
    if (/^(?:various artists|unknown artist|неизвестный исполнитель)$/i.test(cleaned)) return;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    result.push(cleaned);
  };

  if (raw) {
    // Split on comma, semicolon, ampersand, slash, feat/ft/featuring, " x ", " × ", " при уч. "
    const parts = raw.split(
      /\s*(?:,|;|&|\s+feat\.?\s+|\s+ft\.?\s+|\s+featuring\s+|\s+with\s+|\s+[x×х]\s+|\s+при\s+уч\.?\s+|\s+\+\s+)\s*/i
    );
    for (const part of parts) {
      pushName(part);
    }
  }

  // Also detect "(feat. X, Y)" or "feat. X" in track title if present
  if (trackTitle) {
    const featMatches = trackTitle.matchAll(/(?:\(|\[|\s)(?:feat\.?|ft\.?|featuring|при\s+уч\.?)\s+([^)\]]+?)(?:\)|\]|$)/gi);
    for (const m of featMatches) {
      if (!m[1]) continue;
      const featParts = m[1].split(/\s*(?:,|;|&|\s+[x×]\s+|\s+and\s+|\s+и\s+)\s*/i);
      for (const fp of featParts) {
        pushName(fp);
      }
    }
  }

  if (result.length === 0 && raw) {
    return [raw];
  }
  return result;
}
