import { parseFuriganaParts } from "@/lib/adaptive-quiz";
import type { JSONContent } from "@tiptap/react";

export interface FlashcardRubyPart {
  text: string;
  reading?: string;
}

export interface LessonFlashcard {
  id: string;
  term: string;
  reading: string;
  termParts: FlashcardRubyPart[];
  pos?: string;
  important?: boolean;
  meaning: string;
  example?: string;
  exampleParts?: FlashcardRubyPart[];
  section?: string;
}

const JAPANESE_CHAR_REGEX = /[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF\u3400-\u4DBF]/;
const SKIP_SECTION_REGEX = /(?:LƯU Ý|CHÚ Ý|MẸO|TÓM TẮT|VÍ DỤ|CÁCH DÙNG|PHÂN BIỆT|間違い)/i;
const POS_TAG_REGEX =
  /\[([A-Za-z0-9\u3040-\u309F\u30A0-\u30FF/\s]+)\]/;
const DIALOGUE_PREFIX_REGEX = /^[A-ZＡ-Ｚ][：:]\s*/;

function normalizeDoc(
  input: JSONContent | string | null | undefined
): JSONContent | null {
  if (!input) return null;
  if (typeof input === "object") return input;
  try {
    const parsed = JSON.parse(input);
    if (parsed && typeof parsed === "object" && parsed.type === "doc") {
      return parsed as JSONContent;
    }
  } catch {
    return null;
  }
  return null;
}

function getPlainText(node: JSONContent | undefined): string {
  if (!node) return "";
  if (node.type === "text") return node.text ?? "";
  if (node.type === "furigana") {
    const attrs = node.attrs as { kanji?: string } | undefined;
    return attrs?.kanji ?? "";
  }
  if (node.type === "hardBreak") return " ";
  if (Array.isArray(node.content)) {
    return node.content.map(getPlainText).join("");
  }
  return "";
}

function nodeContentToParts(nodes: JSONContent[] | undefined): FlashcardRubyPart[] {
  if (!Array.isArray(nodes)) return [];
  const rawParts: FlashcardRubyPart[] = [];
  for (const node of nodes) {
    if (node.type === "furigana") {
      const attrs = node.attrs as { kanji?: string; reading?: string } | undefined;
      const kanji = (attrs?.kanji ?? "").trim();
      const reading = (attrs?.reading ?? "").trim();
      if (kanji) {
        rawParts.push(reading ? { text: kanji, reading } : { text: kanji });
      }
    } else if (node.type === "text" && node.text) {
      const parsed = parseFuriganaParts(node.text);
      for (const p of parsed) {
        if (p.text) rawParts.push(p);
      }
    } else if (node.type === "hardBreak") {
      rawParts.push({ text: " " });
    }
  }
  return rawParts;
}

function sliceParts(
  parts: FlashcardRubyPart[],
  startChar: number,
  endChar: number
): FlashcardRubyPart[] {
  const out: FlashcardRubyPart[] = [];
  let cursor = 0;
  for (const part of parts) {
    const partLen = part.text.length;
    const partStart = cursor;
    const partEnd = cursor + partLen;
    cursor = partEnd;

    if (partEnd <= startChar || partStart >= endChar) continue;

    // For ruby parts, keep whole ruby unit when overlapping
    if (part.reading) {
      out.push({ text: part.text, reading: part.reading });
      continue;
    }

    const from = Math.max(0, startChar - partStart);
    const to = Math.min(partLen, endChar - partStart);
    const sliced = part.text.slice(from, to);
    if (sliced) out.push({ text: sliced });
  }
  return out;
}

function trimParts(parts: FlashcardRubyPart[]): FlashcardRubyPart[] {
  const out = parts.map((p) => ({ ...p }));
  while (out.length > 0 && !out[0].reading) {
    const trimmed = out[0].text.replace(/^\s+/, "");
    if (!trimmed) out.shift();
    else {
      out[0].text = trimmed;
      break;
    }
  }
  while (out.length > 0 && !out[out.length - 1].reading) {
    const trimmed = out[out.length - 1].text.replace(/\s+$/, "");
    if (!trimmed) out.pop();
    else {
      out[out.length - 1].text = trimmed;
      break;
    }
  }
  return out;
}

function partsToTermAndReading(parts: FlashcardRubyPart[]): {
  term: string;
  reading: string;
  hasRuby: boolean;
} {
  let term = "";
  let reading = "";
  let hasRuby = false;
  for (const p of parts) {
    term += p.text;
    if (p.reading) {
      hasRuby = true;
      reading += p.reading;
    } else {
      reading += p.text;
    }
  }
  return {
    term: term.trim(),
    reading: reading.trim(),
    hasRuby,
  };
}

function parseListItemToCard(
  li: JSONContent,
  index: number,
  section: string | undefined
): LessonFlashcard | null {
  const firstParagraph = (li.content ?? []).find((c) => c.type === "paragraph");
  if (!firstParagraph?.content?.length) return null;

  const fullParts = nodeContentToParts(firstParagraph.content);
  const fullPlain = fullParts.map((p) => p.text).join("");

  if (!fullPlain.trim()) return null;
  if (DIALOGUE_PREFIX_REGEX.test(fullPlain.trim())) return null;

  // Find first colon separating term and meaning
  const colonIdx = fullPlain.search(/[:：]/);
  if (colonIdx <= 0 || colonIdx > 65) return null;

  const rawLeftPlain = fullPlain.slice(0, colonIdx);
  const rawRightPlain = fullPlain.slice(colonIdx + 1);

  if (!JAPANESE_CHAR_REGEX.test(rawLeftPlain)) return null;

  const trimmedRight = rawRightPlain.trim();
  if (!trimmedRight) return null;

  // Detect optional ★ and [pos] inside the left segment
  const important = rawLeftPlain.includes("★");
  const posMatch = rawLeftPlain.match(POS_TAG_REGEX);
  const pos = posMatch ? posMatch[1].trim() : undefined;

  // Determine exact end character of the Japanese term before trailing metadata ([pos], ★, spaces)
  let termEnd = rawLeftPlain.length;
  if (posMatch && typeof posMatch.index === "number") {
    termEnd = Math.min(termEnd, posMatch.index);
  }
  const starIdx = rawLeftPlain.indexOf("★");
  if (starIdx >= 0) {
    termEnd = Math.min(termEnd, starIdx);
  }

  let termParts = trimParts(sliceParts(fullParts, 0, termEnd));
  // Remove trailing punctuation artifacts like "、" or stray spaces
  const { term, reading, hasRuby } = partsToTermAndReading(termParts);

  if (!term || term.length > 60 || !JAPANESE_CHAR_REGEX.test(term)) {
    return null;
  }

  // Fallback for inline readings like "職業（しょくぎょう）" if parsed without ruby
  if (!hasRuby) {
    termParts = parseFuriganaParts(term);
  }

  // Split right side on em-dash " — " (or "—") to separate meaning from Japanese example
  const rightStartOffset = colonIdx + 1;
  const dashRelIdx = rawRightPlain.search(/\s[—–]\s|\s—/);
  let meaning = trimmedRight;
  let example: string | undefined;
  let exampleParts: FlashcardRubyPart[] | undefined;

  if (dashRelIdx >= 0) {
    meaning = rawRightPlain.slice(0, dashRelIdx).trim();
    const afterDashMatch = rawRightPlain.slice(dashRelIdx).match(/^\s*[—–]\s*/);
    const exStartRel = dashRelIdx + (afterDashMatch ? afterDashMatch[0].length : 1);
    const exSlice = trimParts(
      sliceParts(fullParts, rightStartOffset + exStartRel, fullPlain.length)
    );
    const exPlain = exSlice.map((p) => p.text).join("").trim();
    if (exPlain && JAPANESE_CHAR_REGEX.test(exPlain)) {
      example = exPlain;
      exampleParts = exSlice;
    }
  }

  if (!meaning) return null;

  return {
    id: `fc-${index + 1}`,
    term,
    reading: hasRuby ? reading : "",
    termParts,
    ...(pos ? { pos } : {}),
    ...(important ? { important: true } : {}),
    meaning,
    ...(example ? { example, exampleParts } : {}),
    ...(section ? { section } : {}),
  };
}

export function extractLessonFlashcards(
  description: JSONContent | string | null | undefined
): LessonFlashcard[] {
  const doc = normalizeDoc(description);
  if (!doc || !Array.isArray(doc.content)) return [];

  const cards: LessonFlashcard[] = [];
  let currentSection: string | undefined;
  let skipSection = false;

  for (const node of doc.content) {
    if (node.type === "heading") {
      const level = (node.attrs as { level?: number } | undefined)?.level ?? 2;
      const title = getPlainText(node).trim();
      if (level <= 2) {
        currentSection = title || undefined;
        skipSection = SKIP_SECTION_REGEX.test(title);
      }
      continue;
    }

    if (skipSection) continue;

    if (node.type === "orderedList" && Array.isArray(node.content)) {
      for (const li of node.content) {
        const card = parseListItemToCard(li, cards.length, currentSection);
        if (card) cards.push(card);
      }
    }
  }

  // Strict activation threshold to avoid false positives on grammar/reading/other courses
  return cards.length >= 5 ? cards : [];
}
