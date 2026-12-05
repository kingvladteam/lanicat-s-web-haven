type CardFont = { name: string; data: ArrayBuffer; weight: 400 | 700 | 800; style: "normal" };

// Separate fallback families avoid relying on the renderer's external glyph lookup.
export const CARD_FONT_FAMILY = "Montserrat, Noto Sans, Noto Symbols";
const descriptors = [
  ...([400, 700, 800] as const).flatMap((weight) =>
    ["latin", "latin-ext", "cyrillic"].map((subset) => ({
      name: "Montserrat", weight,
      url: `https://cdn.jsdelivr.net/npm/@fontsource/montserrat@5.2.6/files/montserrat-${subset}-${weight}-normal.woff`,
    }))),
  { name: "Noto Sans", weight: 400 as const, url: "https://cdn.jsdelivr.net/npm/@fontsource/noto-sans@5.2.8/files/noto-sans-latin-ext-400-normal.woff" },
  { name: "Noto Symbols", weight: 400 as const, url: "https://cdn.jsdelivr.net/npm/@fontsource/noto-sans-symbols-2@5.2.8/files/noto-sans-symbols-2-symbols-400-normal.woff" },
];

let fontsPromise: Promise<CardFont[]> | null = null;
export function loadFonts(): Promise<CardFont[]> {
  if (!fontsPromise) {
    fontsPromise = Promise.all(descriptors.map(async ({ url, name, weight }) => {
      const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
      if (!response.ok) throw new Error(`Font download failed: ${name}`);
      const data = await response.arrayBuffer();
      if (new TextDecoder().decode(data.slice(0, 4)) !== "wOFF") throw new Error(`Invalid font: ${name}`);
      return { name, data, weight, style: "normal" as const };
    })).catch((error) => { fontsPromise = null; throw error; });
  }
  return fontsPromise;
}