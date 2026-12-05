// Keep complete graphemes (including emoji sequences) while bounding Zalgo marks.
const segmenter = new Intl.Segmenter("uk", { granularity: "grapheme" });

export function safeText(value: string | null, fallback: string, max: number): string {
  try {
    const normalized = (value ?? "").replace(/[\u0000-\u001f\u007f]/g, "").trim().normalize("NFC");
    const graphemes = [...segmenter.segment(normalized || fallback)].slice(0, max);
    return graphemes.map(({ segment }) => {
      let marks = 0;
      return [...segment].filter((char) => {
        if (/\p{M}/u.test(char) && !/[\uFE0E\uFE0F]/u.test(char)) return ++marks <= 3;
        return true;
      }).join("");
    }).join("") || fallback;
  } catch {
    return fallback;
  }
}

export function shortenText(value: string, max: number): string {
  const parts = [...segmenter.segment(value)].map(({ segment }) => segment);
  return parts.length > max ? parts.slice(0, max - 1).join("") + "…" : value;
}

export function firstGrapheme(value: string): string {
  return segmenter.segment(value)[Symbol.iterator]().next().value?.segment.toUpperCase() || "?";
}