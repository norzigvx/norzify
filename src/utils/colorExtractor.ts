export interface CoverPalette {
  primary: [number, number, number];
  secondary: [number, number, number];
  cssPrimary: string;
  cssSecondary: string;
}

const DEFAULT_PALETTE: CoverPalette = {
  primary: [124, 58, 237],
  secondary: [59, 130, 246],
  cssPrimary: 'rgb(124, 58, 237)',
  cssSecondary: 'rgb(59, 130, 246)'
};

function boostVibrance(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const avg = (r + g + b) / 3;
  // Slightly boost saturation & lift very dark colors so Glow always looks rich on OLED
  const satBoost = max - min < 35 ? 1.15 : 1.28;
  let nr = Math.round(avg + (r - avg) * satBoost);
  let ng = Math.round(avg + (g - avg) * satBoost);
  let nb = Math.round(avg + (b - avg) * satBoost);
  const peak = Math.max(nr, ng, nb);
  if (peak > 0 && peak < 130) {
    const lift = 135 / peak;
    nr = Math.round(nr * lift);
    ng = Math.round(ng * lift);
    nb = Math.round(nb * lift);
  }
  return [
    Math.max(0, Math.min(255, nr)),
    Math.max(0, Math.min(255, ng)),
    Math.max(0, Math.min(255, nb))
  ];
}

/**
 * Extracts a rich 2-tone vibrant RGB palette (primary + secondary) from an image URL
 * for the full-app Glow theme and Adaptive Ambient Bloom.
 */
export async function extractCoverPalette(imageUrl: string | null): Promise<CoverPalette> {
  if (!imageUrl) return DEFAULT_PALETTE;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const size = 28;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(DEFAULT_PALETTE);

        ctx.drawImage(img, 0, 0, size, size);
        const data = ctx.getImageData(0, 0, size, size).data;

        // Bucket pixels into 12 hue sectors + neutral bucket to find two distinct vibrant tones
        const buckets = Array.from({ length: 13 }, () => ({ r: 0, g: 0, b: 0, w: 0 }));

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          const delta = max - min;
          const sat = max === 0 ? 0 : delta / max;
          const lum = (r + g + b) / 3;
          if (lum < 18 || lum > 242) continue;

          let bucketIdx = 12;
          if (sat > 0.14 && delta > 12) {
            let hue = 0;
            if (max === r) hue = ((g - b) / delta) % 6;
            else if (max === g) hue = (b - r) / delta + 2;
            else hue = (r - g) / delta + 4;
            hue = (hue * 60 + 360) % 360;
            bucketIdx = Math.min(11, Math.floor(hue / 30));
          }

          const weight = (0.2 + sat * 2.8) * (1 - Math.abs(lum - 135) / 220);
          buckets[bucketIdx].r += r * weight;
          buckets[bucketIdx].g += g * weight;
          buckets[bucketIdx].b += b * weight;
          buckets[bucketIdx].w += weight;
        }

        const ranked = buckets
          .map((bk, idx) => ({ ...bk, idx }))
          .filter((bk) => bk.w > 0)
          .sort((a, b) => b.w - a.w);

        if (ranked.length === 0) return resolve(DEFAULT_PALETTE);

        const pRaw = ranked[0];
        const primary = boostVibrance(pRaw.r / pRaw.w, pRaw.g / pRaw.w, pRaw.b / pRaw.w);

        // Pick a secondary bucket that is distinct in hue from primary if possible
        const sRaw =
          ranked.find((bk) => bk.idx !== pRaw.idx && bk.idx < 12 && Math.abs(bk.idx - pRaw.idx) >= 2) ||
          ranked[1] ||
          pRaw;

        const secondary =
          sRaw === pRaw
            ? ([
                Math.max(0, Math.min(255, Math.round(primary[0] * 0.72 + 24))),
                Math.max(0, Math.min(255, Math.round(primary[1] * 0.72 + 16))),
                Math.max(0, Math.min(255, Math.round(primary[2] * 0.85 + 32)))
              ] as [number, number, number])
            : boostVibrance(sRaw.r / sRaw.w, sRaw.g / sRaw.w, sRaw.b / sRaw.w);

        resolve({
          primary,
          secondary,
          cssPrimary: `rgb(${primary[0]}, ${primary[1]}, ${primary[2]})`,
          cssSecondary: `rgb(${secondary[0]}, ${secondary[1]}, ${secondary[2]})`
        });
      } catch {
        resolve(DEFAULT_PALETTE);
      }
    };
    img.onerror = () => resolve(DEFAULT_PALETTE);
    img.src = imageUrl;
  });
}

export async function extractDominantColor(imageUrl: string | null): Promise<string> {
  const pal = await extractCoverPalette(imageUrl);
  return pal.cssPrimary;
}
