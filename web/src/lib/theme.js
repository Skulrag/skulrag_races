// Builds the accent palette (50 → 950) from a single color so the whole UI can be re-themed from config.

export const SHADES = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];

// Lightness targets per shade, mirroring Tailwind's green scale.
const LIGHTNESS = { 50: 97, 100: 93, 200: 86, 300: 76, 400: 62, 500: null, 600: 36, 700: 29, 800: 23, 900: 19, 950: 10 };

export function hexToRgb(hex) {
  if (typeof hex !== 'string') return null;
  let h = hex.trim().replace(/^#/, '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (!/^[0-9a-f]{6}$/i.test(h)) return null;
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l * 100];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s * 100, l * 100];
}

export function hslToRgb([h, s, l]) {
  s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
}

/** Returns { 50: [r,g,b], ..., 950: [r,g,b] }, or null for an invalid color. Shade 500 is the color itself. */
export function buildPalette(hex) {
  const rgb = hexToRgb(hex);
  if (!rgb) return null;
  const [h, s] = rgbToHsl(rgb);
  const palette = {};
  for (const shade of SHADES) {
    const l = LIGHTNESS[shade];
    palette[shade] = l === null ? rgb : hslToRgb([h, shade < 500 ? Math.min(s, 95) : s, l]);
  }
  return palette;
}

/** Applies the palette as CSS variables (--accent-500: "34 197 94"), usable with rgb(var(--accent-500) / .5). */
export function applyAccent(hex, root = document.documentElement) {
  const palette = buildPalette(hex);
  if (!palette) return false;
  for (const shade of SHADES) root.style.setProperty(`--accent-${shade}`, palette[shade].join(' '));
  return true;
}
