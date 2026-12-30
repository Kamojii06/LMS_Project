import { validateCharacterStrokeCount } from "./kanji-strokes.ts";

export const QUIZ_DIFFICULTIES = ["Easy", "Medium", "Hard"] as const;
export type QuizDifficultyLevel = (typeof QUIZ_DIFFICULTIES)[number];

export const QUIZ_OPTION_KEYS = ["A", "B", "C", "D"] as const;
export type QuizOptionKey = (typeof QUIZ_OPTION_KEYS)[number];

export const QUESTION_TYPES = [
  "MULTIPLE_CHOICE",
  "HANDWRITING",
  "TEXT_INPUT",
  "STAR_ORDER",
  "CLOZE_DRAG",
] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

export type QuizOptionsMap = Record<QuizOptionKey, string>;

// 2026-12-24: Optional picture shown below a question. `width` is a percentage
// of the available width so the same size works in the editor and the player.
export type QuestionImage =
  | { kind: "file"; key: string; width: number }
  | { kind: "drawio"; xml: string; width: number };

export const QUIZ_IMAGE_KEY_PREFIX = "quiz/";
export const QUIZ_AUDIO_KEY_PREFIX = "quiz-audio/";
export const MAX_QUIZ_AUDIO_SIZE = 25 * 1024 * 1024; // 25MB
export const QUESTION_IMAGE_MIN_WIDTH = 15;
export const QUESTION_IMAGE_MAX_WIDTH = 100;
export const QUESTION_IMAGE_DEFAULT_WIDTH = 60;
export const DRAWIO_XML_MAX_LENGTH = 300_000;

export interface QuestionAudio {
  key: string;
  title?: string;
  maxPlays?: number | null;
  transcript?: string;
}

export function normalizeQuestionAudio(raw: unknown): QuestionAudio | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  const key = typeof rec.key === "string" ? rec.key.trim() : "";
  if (!key) return null;
  const title =
    typeof rec.title === "string" && rec.title.trim()
      ? rec.title.trim()
      : undefined;
  const rawMaxPlays = rec.maxPlays;
  let maxPlays: number | null | undefined = undefined;
  if (rawMaxPlays === null || rawMaxPlays === "") {
    maxPlays = null;
  } else if (rawMaxPlays !== undefined) {
    const parsed = Number(rawMaxPlays);
    if (Number.isFinite(parsed) && parsed >= 1) {
      maxPlays = Math.min(20, Math.floor(parsed));
    }
  }
  const transcript =
    typeof rec.transcript === "string" && rec.transcript.trim()
      ? rec.transcript.trim()
      : undefined;
  return {
    key,
    ...(title ? { title } : {}),
    ...(maxPlays !== undefined ? { maxPlays } : {}),
    ...(transcript ? { transcript } : {}),
  };
}

export function splitPromptContext(prompt: string): {
  contextText: string | null;
  mainText: string;
} {
  if (!prompt) return { contextText: null, mainText: "" };
  const ctxMatch = prompt.match(/^:::context\n([\s\S]*?)\n:::\s*/);
  if (!ctxMatch) {
    return { contextText: null, mainText: prompt };
  }
  return {
    contextText: ctxMatch[1].trim(),
    mainText: prompt.slice(ctxMatch[0].length),
  };
}

const CODE_FENCE = "`".repeat(3);

export function clampQuestionImageWidth(width: unknown): number {
  const value = Number(width);
  if (!Number.isFinite(value) || value <= 0) {
    return QUESTION_IMAGE_DEFAULT_WIDTH;
  }
  return Math.round(
    Math.min(
      QUESTION_IMAGE_MAX_WIDTH,
      Math.max(QUESTION_IMAGE_MIN_WIDTH, value)
    )
  );
}

// 2026-12-24: Reads the untyped JSON column (or saved attempt JSON) safely.
export function normalizeQuestionImage(raw: unknown): QuestionImage | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  const width = clampQuestionImageWidth(rec.width);
  if (rec.kind === "file" && typeof rec.key === "string" && rec.key) {
    return { kind: "file", key: rec.key, width };
  }
  if (rec.kind === "drawio" && typeof rec.xml === "string" && rec.xml) {
    return { kind: "drawio", xml: rec.xml, width };
  }
  return null;
}

const DRAWIO_XML_SOURCE =
  "<mxfile\\b[\\s\\S]*?<\\/mxfile\\s*>|<mxGraphModel\\b[\\s\\S]*?<\\/mxGraphModel\\s*>";

// 2026-12-24: Pulls the draw.io document out of pasted code, ignoring Markdown
// fences and the XML declaration. Returns null when there is no complete one.
export function extractDrawioXml(code: string): string | null {
  return code.match(new RegExp(DRAWIO_XML_SOURCE, "i"))?.[0] ?? null;
}

// 2026-12-24: draw.io XML spans many lines, which the line-based bulk parser
// would split apart. Each diagram is swapped for a one-line "Drawio: #n" marker
// before parsing and looked up again once its question is known.
function extractBulkDiagrams(text: string): {
  text: string;
  diagrams: string[];
} {
  const diagrams: string[] = [];
  const pattern = new RegExp(
    "(?:^[ \\t]*\\[?(?:Drawio|Draw\\.io|Diagram)\\]?[ \\t]*[:=]?\\s*)?" +
      "(?:\\x60{3}[a-z]*\\s*)?(?:<\\?xml[^>]*\\?>\\s*)?" +
      `(${DRAWIO_XML_SOURCE})` +
      "(?:\\s*\\x60{3})?(?:[ \\t]*\\|[ \\t]*(\\d+)%?)?",
    "gim"
  );
  const replaced = text.replace(
    pattern,
    (_match, xml: string, widthRaw?: string) => {
      diagrams.push(xml);
      const widthSuffix = widthRaw ? ` | ${widthRaw}` : "";
      return `\nDrawio: #${diagrams.length}${widthSuffix}\n`;
    }
  );
  return { text: replaced, diagrams };
}

export interface PromptSegment {
  text: string;
  highlighted: boolean;
}

export function parsePromptSegments(prompt: string): PromptSegment[] {
  if (!prompt) return [];
  const hasSquareBrackets = /\[[^\]]+\]|［[^］]+］/.test(prompt);
  const regex = hasSquareBrackets
    ? /\[([^\]]+)\]|［([^］]+)］/g
    : /「([^」]+)」/g;

  const segments: PromptSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(prompt)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        text: prompt.slice(lastIndex, match.index),
        highlighted: false,
      });
    }
    const inner = match[1] ?? match[2] ?? "";
    segments.push({
      text: inner,
      highlighted: true,
    });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < prompt.length) {
    segments.push({
      text: prompt.slice(lastIndex),
      highlighted: false,
    });
  }

  return segments.length > 0 ? segments : [{ text: prompt, highlighted: false }];
}

export interface FuriganaPart {
  text: string;
  reading?: string;
}

export const FURIGANA_PATTERN =
  /([\u4E00-\u9FFF\u3400-\u4DBF々ヶ]+)(?:[ \u3000]?[（(]([\u3040-\u309F\u30A0-\u30FFー・]+)[）)]|\{([^\{\}\r\n]{1,30})\})/g;

export function parseFuriganaParts(text: string): FuriganaPart[] {
  if (!text) return [];
  const regex = new RegExp(FURIGANA_PATTERN.source, "g");
  const parts: FuriganaPart[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ text: text.slice(lastIndex, match.index) });
    }
    const base = match[1];
    const reading = (match[2] ?? match[3] ?? "").trim();
    if (reading) {
      parts.push({ text: base, reading });
    } else {
      parts.push({ text: match[0] });
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push({ text: text.slice(lastIndex) });
  }

  return parts.length > 0 ? parts : [{ text }];
}

export function splitTargetCharacters(answer: string): string[] {
  return Array.from(answer.normalize("NFKC").replace(/\s+/g, ""));
}

export function normalizeTextAnswer(text: string): string {
  return text.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

export function isTextAnswerCorrect(
  submitted: string,
  expected: string
): boolean {
  const normSub = normalizeTextAnswer(submitted);
  if (!normSub || !expected) return false;

  const variants = expected
    .split(/[|｜]/)
    .map((v) => normalizeTextAnswer(v))
    .filter(Boolean);

  if (variants.length === 0) return false;

  const compactSub = normSub.replace(/\s+/g, "");
  return variants.some((normExp) => {
    if (normSub === normExp) return true;
    // For CJK / Kana strings, ignore spaces between characters
    const compactExp = normExp.replace(/\s+/g, "");
    return compactSub === compactExp && /[^\x00-\x7F]/.test(compactExp);
  });
}

const DIGIT_TO_OPTION_KEY: Record<string, QuizOptionKey> = {
  "1": "A",
  "2": "B",
  "3": "C",
  "4": "D",
};

export function normalizeStarOrderAnswer(raw: string): string | null {
  if (!raw) return null;
  const cleaned = raw
    .normalize("NFKC")
    .trim()
    .toUpperCase()
    .replace(/[\s,;\-/→>⇒・、。.]+/g, "")
    .replace(/[1-4]/g, (d) => DIGIT_TO_OPTION_KEY[d] ?? d);

  if (!/^[ABCD]{4}$/.test(cleaned)) return null;
  if (new Set(cleaned.split("")).size !== 4) return null;
  return cleaned;
}

export function isStarOrderAnswerCorrect(
  submitted: string,
  expected: string
): boolean {
  const normSub = normalizeStarOrderAnswer(submitted);
  const normExp = normalizeStarOrderAnswer(expected);
  return Boolean(normSub && normExp && normSub === normExp);
}

export function formatStarOrderSequence(order: string): string {
  const norm = normalizeStarOrderAnswer(order);
  if (!norm) return order.trim();
  return norm.split("").join(" → ");
}

export function formatStarOrderSentence(
  order: string,
  options: QuizOptionsMap
): string {
  const norm = normalizeStarOrderAnswer(order);
  if (!norm) return "";
  return norm
    .split("")
    .map((key) => options[key as QuizOptionKey]?.trim() || key)
    .filter(Boolean)
    .join(" ");
}

export interface ParsedStarOrderPrompt {
  contextText: string | null;
  hasInlineSlots: boolean;
  segments: string[];
  starSlotIndex: number;
  mainText: string;
}

const STAR_SLOT_TOKEN_REGEX =
  /(?:\[[★☆]\]|（[★☆]）|\([★☆]\)|\[[ \u3000_＿—─]*\]|\([ \u3000_＿—─]*\)|（[ \u3000_＿—─]*）|[_＿—─]*[★☆][_＿—─]*|_{2,}|＿+|[—─]{2,}|[□⬜☐]|(?<![A-Za-z0-9_])_(?![A-Za-z0-9_]))/g;

export function parseStarOrderPrompt(prompt: string): ParsedStarOrderPrompt {
  if (!prompt) {
    return {
      contextText: null,
      hasInlineSlots: false,
      segments: [""],
      starSlotIndex: -1,
      mainText: "",
    };
  }

  let contextText: string | null = null;
  let mainText = prompt;
  const ctxMatch = prompt.match(/^:::context\n([\s\S]*?)\n:::\s*/);
  if (ctxMatch) {
    contextText = ctxMatch[1];
    mainText = prompt.slice(ctxMatch[0].length);
  }

  const regex = new RegExp(STAR_SLOT_TOKEN_REGEX.source, "g");
  const matches: Array<{ index: number; end: number; token: string }> = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(mainText)) !== null) {
    matches.push({
      index: match.index,
      end: match.index + match[0].length,
      token: match[0],
    });
  }

  if (matches.length !== 4) {
    return {
      contextText,
      hasInlineSlots: false,
      segments: [mainText],
      starSlotIndex: -1,
      mainText,
    };
  }

  const segments: string[] = [];
  let cursor = 0;
  let starSlotIndex = -1;
  matches.forEach((m, idx) => {
    segments.push(mainText.slice(cursor, m.index));
    if (starSlotIndex === -1 && /[★☆]/.test(m.token)) {
      starSlotIndex = idx;
    }
    cursor = m.end;
  });
  segments.push(mainText.slice(cursor));

  return {
    contextText,
    hasInlineSlots: true,
    segments,
    starSlotIndex,
    mainText,
  };
}

export interface ClozeBlankToken {
  index: number;
  label: string;
  kind: "vocab" | "grammar";
  raw: string;
}

export interface ParsedClozePrompt {
  contextText: string | null;
  mainText: string;
  segments: string[];
  blanks: ClozeBlankToken[];
}

// Matches bracketed vocab blanks (【① ___】, 【1】, 【___】) and plain grammar
// blanks (② ___, (2) ___, {{1}}, ___). Deliberately never matches plain words
// inside 【...】 like 【重要】.
const CLOZE_BLANK_TOKEN_REGEX =
  /【\s*([①-⑳]|\d{1,2})\s*[_＿—─…\s]*】|【\s*[_＿—─]{1,}\s*】|([①-⑳])\s*[_＿—─]{1,}|[（(]\s*(\d{1,2})\s*[）)]\s*[_＿—─]{1,}|\{\{\s*([①-⑳]|\d{1,2})?\s*\}\}|(?<![A-Za-z0-9_])(?:_{2,}|＿{2,}|[—─]{2,})(?![A-Za-z0-9_])/g;

export function parseClozePrompt(prompt: string): ParsedClozePrompt {
  if (!prompt) {
    return {
      contextText: null,
      mainText: "",
      segments: [""],
      blanks: [],
    };
  }

  let contextText: string | null = null;
  let mainText = prompt;
  const ctxMatch = prompt.match(/^:::context\n([\s\S]*?)\n:::\s*/);
  if (ctxMatch) {
    contextText = ctxMatch[1];
    mainText = prompt.slice(ctxMatch[0].length);
  }

  const regex = new RegExp(CLOZE_BLANK_TOKEN_REGEX.source, "g");
  const segments: string[] = [];
  const blanks: ClozeBlankToken[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(mainText)) !== null) {
    const raw = match[0];
    const isVocabBracket = raw.startsWith("【");
    const explicitLabel = match[1] ?? match[2] ?? match[3] ?? match[4] ?? "";
    const index = blanks.length;

    segments.push(mainText.slice(cursor, match.index));
    blanks.push({
      index,
      label: explicitLabel || String(index + 1),
      kind: isVocabBracket ? "vocab" : "grammar",
      raw,
    });
    cursor = regex.lastIndex;
  }

  segments.push(mainText.slice(cursor));

  return {
    contextText,
    mainText,
    segments,
    blanks,
  };
}

export function stripClozeAnswerPrefix(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const stripped = trimmed.replace(
    /^(?:【\s*(?:[①-⑳]|\d{1,2})\s*】\s*[:.)\-]?\s*|[①-⑳]\s*[:.)\-]?\s*|\(\s*\d{1,2}\s*\)\s*[:.)\-]?\s*|（\s*\d{1,2}\s*）\s*[:.)\-]?\s*|\d{1,2}\s*[:.)\-]\s+)/,
    ""
  );
  return stripped.trim() || trimmed;
}

function parseRawClozeListPreserveEmpty(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((item) => String(item ?? "").trim());
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed.map((item) => String(item ?? "").trim());
        }
      } catch {
        // Fall through to pipe-delimited parsing
      }
    }
    return trimmed
      .split(/[|｜]/)
      .map((part) => stripClozeAnswerPrefix(part));
  }
  return [];
}

export function normalizeClozeAnswers(raw: unknown): string[] {
  return parseRawClozeListPreserveEmpty(raw).filter((item) => item.length > 0);
}

export function serializeClozeAnswers(answers: string[]): string {
  return JSON.stringify(answers.map((a) => a.trim()));
}

function getPrimaryClozeChipLabel(answer: string): string {
  const trimmed = answer.trim();
  if (!trimmed) return "";
  const firstVariant = trimmed
    .split(/[|｜]/)
    .map((v) => v.trim())
    .find(Boolean);
  return firstVariant ?? trimmed;
}

export function ensureClozeWordBankIncludesAnswers(
  answers: string[],
  rawBank: string[]
): string[] {
  const cleanedBank = rawBank.map((w) => w.trim()).filter(Boolean);
  const availableCounts = new Map<string, number>();

  for (const word of cleanedBank) {
    const key = normalizeTextAnswer(word);
    availableCounts.set(key, (availableCounts.get(key) ?? 0) + 1);
  }

  const missing: string[] = [];
  for (const ans of answers) {
    const chip = getPrimaryClozeChipLabel(ans);
    if (!chip) continue;
    const key = normalizeTextAnswer(chip);
    const remaining = availableCounts.get(key) ?? 0;
    if (remaining > 0) {
      availableCounts.set(key, remaining - 1);
    } else {
      missing.push(chip);
    }
  }

  return [...cleanedBank, ...missing];
}

export function normalizeClozeWordBank(
  rawOptions: unknown,
  fallbackCorrectAnswer?: string
): string[] {
  let bank: string[] = [];
  if (rawOptions && typeof rawOptions === "object" && !Array.isArray(rawOptions)) {
    const obj = rawOptions as Record<string, unknown>;
    if (Array.isArray(obj.bank)) {
      bank = obj.bank.map((item) => String(item ?? "").trim()).filter(Boolean);
    }
  } else if (Array.isArray(rawOptions)) {
    bank = rawOptions.map((item) => String(item ?? "").trim()).filter(Boolean);
  }

  if (fallbackCorrectAnswer !== undefined) {
    return ensureClozeWordBankIncludesAnswers(
      normalizeClozeAnswers(fallbackCorrectAnswer),
      bank
    );
  }
  return bank;
}

export function extractClozeDistractors(
  answers: string[],
  wordBank: string[]
): string[] {
  const needed = new Map<string, number>();
  for (const ans of answers) {
    const chip = getPrimaryClozeChipLabel(ans);
    if (!chip) continue;
    const key = normalizeTextAnswer(chip);
    needed.set(key, (needed.get(key) ?? 0) + 1);
  }

  const distractors: string[] = [];
  for (const word of wordBank) {
    const trimmed = word.trim();
    if (!trimmed) continue;
    const key = normalizeTextAnswer(trimmed);
    const count = needed.get(key) ?? 0;
    if (count > 0) {
      needed.set(key, count - 1);
    } else {
      distractors.push(trimmed);
    }
  }
  return distractors;
}

export interface ClozeCategorizedBanks {
  vocabBank: string[];
  grammarBank: string[];
  sharedBank: string[];
}

export function resolveClozeWordBanks(
  questionText: string,
  correctAnswer: unknown,
  rawOptions?: unknown
): ClozeCategorizedBanks {
  const blanks = parseClozePrompt(questionText).blanks;
  const answers = normalizeClozeAnswers(correctAnswer);
  const vocabAnswers: string[] = [];
  const grammarAnswers: string[] = [];

  answers.forEach((ans, idx) => {
    if (blanks[idx]?.kind === "vocab") {
      vocabAnswers.push(ans);
    } else {
      grammarAnswers.push(ans);
    }
  });

  if (
    rawOptions &&
    typeof rawOptions === "object" &&
    !Array.isArray(rawOptions)
  ) {
    const obj = rawOptions as Record<string, unknown>;
    const hasExplicitSplit =
      Array.isArray(obj.vocabBank) || Array.isArray(obj.grammarBank);

    if (hasExplicitSplit) {
      const explicitVocab = Array.isArray(obj.vocabBank)
        ? obj.vocabBank.map((w) => String(w ?? "").trim()).filter(Boolean)
        : [];
      const explicitGrammar = Array.isArray(obj.grammarBank)
        ? obj.grammarBank.map((w) => String(w ?? "").trim()).filter(Boolean)
        : [];

      return {
        vocabBank: ensureClozeWordBankIncludesAnswers(
          vocabAnswers,
          explicitVocab
        ),
        grammarBank: ensureClozeWordBankIncludesAnswers(
          grammarAnswers,
          explicitGrammar
        ),
        sharedBank: [],
      };
    }
  }

  const flatBank = normalizeClozeWordBank(rawOptions);
  const extraDistractors = extractClozeDistractors(answers, flatBank);
  const vocabBank = ensureClozeWordBankIncludesAnswers(vocabAnswers, []);
  const grammarBank = ensureClozeWordBankIncludesAnswers(grammarAnswers, []);

  if (extraDistractors.length === 0) {
    return { vocabBank, grammarBank, sharedBank: [] };
  }
  if (grammarAnswers.length === 0) {
    return {
      vocabBank: [...vocabBank, ...extraDistractors],
      grammarBank: [],
      sharedBank: [],
    };
  }
  if (vocabAnswers.length === 0) {
    return {
      vocabBank: [],
      grammarBank: [...grammarBank, ...extraDistractors],
      sharedBank: [],
    };
  }

  return {
    vocabBank,
    grammarBank,
    sharedBank: extraDistractors,
  };
}

export function evaluateClozeAnswers(
  submittedRaw: unknown,
  expectedRaw: unknown
): {
  isCorrect: boolean;
  correctCount: number;
  totalBlanks: number;
  slotResults: boolean[];
  submitted: string[];
  expected: string[];
} {
  const expected = normalizeClozeAnswers(expectedRaw);
  const rawSubmitted = parseRawClozeListPreserveEmpty(submittedRaw);
  const submitted = expected.map((_, idx) => rawSubmitted[idx] ?? "");

  const slotResults = expected.map((exp, idx) => {
    const sub = submitted[idx] ?? "";
    if (!sub.trim()) return false;
    return isTextAnswerCorrect(sub, exp);
  });

  const correctCount = slotResults.filter(Boolean).length;
  const isCorrect =
    expected.length > 0 &&
    rawSubmitted.length === expected.length &&
    slotResults.every(Boolean);

  return {
    isCorrect,
    correctCount,
    totalBlanks: expected.length,
    slotResults,
    submitted,
    expected,
  };
}

export function isClozeAnswerCorrect(
  submittedRaw: unknown,
  expectedRaw: unknown
): boolean {
  return evaluateClozeAnswers(submittedRaw, expectedRaw).isCorrect;
}

export function formatClozeAnswerSummary(
  answersRaw: unknown,
  prompt?: string
): string {
  const answers = normalizeClozeAnswers(answersRaw);
  if (answers.length === 0) return "";
  const blanks = prompt ? parseClozePrompt(prompt).blanks : [];
  return answers
    .map((ans, idx) => `${blanks[idx]?.label ?? String(idx + 1)} ${ans}`)
    .join(" · ");
}

const LOOKALIKE_CHAR_GROUPS: string[][] = [
  ["日", "曰"],
  ["口", "ロ", "囗"],
  ["力", "カ"],
  ["夕", "タ"],
  ["工", "エ"],
  ["一", "ー", "−", "-"],
  ["二", "ニ"],
  ["八", "ハ"],
  ["十", "＋", "+"],
  ["ト", "卜"],
  ["ノ", "丿"],
  ["へ", "ヘ"],
  ["べ", "ベ"],
  ["ぺ", "ペ"],
  ["り", "リ"],
];

export function areLookalikeChars(a: string, b: string): boolean {
  const na = a.normalize("NFKC");
  const nb = b.normalize("NFKC");
  if (na === nb) return true;
  return LOOKALIKE_CHAR_GROUPS.some(
    (group) => group.includes(na) && group.includes(nb)
  );
}

function cleanCandidateToken(raw: string): string {
  return raw.normalize("NFKC").replace(/[、。，．・\s]/g, "");
}

export function isCharacterCandidateMatch(
  candidates: string[],
  targetChar: string
): { matched: boolean; recognized: string } {
  const cleaned = candidates
    .map(cleanCandidateToken)
    .filter((c) => c.length > 0);

  if (cleaned.length === 0) {
    return { matched: false, recognized: "" };
  }

  // Primary rank #0 or #1 (allowing rank #1 if rank #0 is ASCII/symbol or multi-char)
  const topSingle = cleaned.filter((c) => Array.from(c).length === 1);
  const bestGuess = topSingle[0] ?? Array.from(cleaned[0])[0] ?? "";

  for (let i = 0; i < Math.min(2, topSingle.length); i++) {
    const cand = topSingle[i];
    if (i === 0 && areLookalikeChars(cand, targetChar)) {
      return { matched: true, recognized: targetChar };
    }
    if (
      i === 1 &&
      areLookalikeChars(cand, targetChar) &&
      /^[\x00-\x7F]$/.test(topSingle[0])
    ) {
      return { matched: true, recognized: targetChar };
    }
  }

  return { matched: false, recognized: bestGuess };
}

export function evaluateHandwritingRecognition(params: {
  boxCandidates: string[][];
  wordCandidates: string[];
  targetAnswer: string;
  boxStrokeCounts?: number[];
}): {
  isCorrect: boolean;
  recognizedText: string;
  boxResults: {
    targetChar: string;
    recognizedChar: string;
    matched: boolean;
    strokeWarning?: string;
  }[];
} {
  const targetChars = splitTargetCharacters(params.targetAnswer);
  if (targetChars.length === 0 || params.boxCandidates.length === 0) {
    return { isCorrect: false, recognizedText: "", boxResults: [] };
  }

  const sameLength = params.boxCandidates.length === targetChars.length;

  const cleanedWords = params.wordCandidates
    .map(cleanCandidateToken)
    .filter((w) => w.length > 0);

  const allBoxesPassStrokeCount =
    !params.boxStrokeCounts ||
    (params.boxStrokeCounts.length === targetChars.length &&
      targetChars.every((ch, idx) =>
        validateCharacterStrokeCount(ch, params.boxStrokeCounts![idx] ?? 0).valid
      ));

  const wordTopMatch =
    sameLength &&
    allBoxesPassStrokeCount &&
    cleanedWords.slice(0, 1).some((word) => {
      const wordChars = Array.from(word);
      if (wordChars.length !== targetChars.length) return false;
      return wordChars.every((ch, idx) =>
        areLookalikeChars(ch, targetChars[idx])
      );
    });

  const allBoxesHaveCandidates =
    sameLength && params.boxCandidates.every((cands) => cands.length > 0);

  if (wordTopMatch && allBoxesHaveCandidates) {
    return {
      isCorrect: true,
      recognizedText: targetChars.join(""),
      boxResults: targetChars.map((ch) => ({
        targetChar: ch,
        recognizedChar: ch,
        matched: true,
      })),
    };
  }

  const boxResults = params.boxCandidates.map((cands, idx) => {
    const targetChar = targetChars[idx] ?? "";
    if (!targetChar) {
      const cleaned = cands.map(cleanCandidateToken).filter(Boolean);
      const topChar =
        cleaned.find((c) => Array.from(c).length === 1) ??
        (cleaned[0] ? Array.from(cleaned[0])[0] : "?");
      return {
        targetChar: "",
        recognizedChar: topChar || "?",
        matched: false,
      };
    }

    const { matched, recognized } = isCharacterCandidateMatch(
      cands,
      targetChar
    );

    const drawnCount = params.boxStrokeCounts?.[idx];
    const strokeCheck =
      typeof drawnCount === "number"
        ? validateCharacterStrokeCount(targetChar, drawnCount)
        : { valid: true as const };

    if (!strokeCheck.valid) {
      return {
        targetChar,
        recognizedChar: recognized || "?",
        matched: false,
        strokeWarning: strokeCheck.reason,
      };
    }

    return {
      targetChar,
      recognizedChar: recognized || "?",
      matched: sameLength && matched,
    };
  });

  const isCorrect = sameLength && boxResults.every((b) => b.matched);
  const recognizedText = isCorrect
    ? targetChars.join("")
    : boxResults.map((b) => b.recognizedChar).join("");

  return {
    isCorrect,
    recognizedText,
    boxResults,
  };
}

export const TARGET_QUESTIONS_PER_ATTEMPT = 10;
export const CHAPTER_QUIZ_PASS_SCORE = 7;
export const LESSON_QUIZ_PASS_SCORE = 5;

export function computeRequiredCorrectCount(
  passCount: number,
  configuredTotal: number,
  actualTotal: number
): number {
  const safeConfigured = Math.max(1, Math.floor(configuredTotal));
  const safePass = Math.min(safeConfigured, Math.max(1, Math.floor(passCount)));
  const safeActual = Math.max(1, Math.floor(actualTotal));

  if (safeActual === safeConfigured) {
    return safePass;
  }

  return Math.min(
    safeActual,
    Math.max(1, Math.ceil((safePass / safeConfigured) * safeActual - 1e-9))
  );
}

export function isScorePassingChapterRatio(
  scoreOutOf10: number,
  passCount: number,
  questionCount: number
): boolean {
  const safeTotal = Math.max(1, questionCount);
  const safePass = Math.min(safeTotal, Math.max(1, passCount));
  const requiredScore = Math.round((safePass / safeTotal) * 100) / 10;
  return scoreOutOf10 + 1e-9 >= requiredScore;
}

export const DIFFICULTY_PERCENTAGE_WEIGHTS: Record<
  QuizDifficultyLevel,
  Record<QuizDifficultyLevel, number>
> = {
  Easy: { Easy: 0.6, Medium: 0.3, Hard: 0.1 },
  Medium: { Easy: 0.4, Medium: 0.4, Hard: 0.2 },
  Hard: { Easy: 0.2, Medium: 0.4, Hard: 0.4 },
};

export function computeDifficultyQuotas(
  totalCount: number,
  targetDifficulty: QuizDifficultyLevel
): Record<QuizDifficultyLevel, number> {
  const safeTotal = Math.max(1, Math.floor(totalCount));
  const weights = DIFFICULTY_PERCENTAGE_WEIGHTS[targetDifficulty];

  const exact = QUIZ_DIFFICULTIES.map((level) => ({
    level,
    raw: safeTotal * weights[level],
    floored: Math.floor(safeTotal * weights[level]),
    remainder: (safeTotal * weights[level]) % 1,
  }));

  let remaining =
    safeTotal - exact.reduce((sum, item) => sum + item.floored, 0);

  exact.sort((a, b) => b.remainder - a.remainder);
  for (let i = 0; i < exact.length && remaining > 0; i++) {
    exact[i].floored += 1;
    remaining -= 1;
  }

  const result: Record<QuizDifficultyLevel, number> = {
    Easy: 0,
    Medium: 0,
    Hard: 0,
  };
  for (const item of exact) {
    result[item.level] = item.floored;
  }
  return result;
}

export interface SavedAttemptAnswerItem {
  questionId: string;
  questionType: QuestionType;
  questionText: string;
  options: QuizOptionsMap;
  wordBank?: string[];
  selectedOption?: QuizOptionKey;
  textAnswer?: string;
  correctAnswer: string;
  isCritical?: boolean;
  difficulty?: QuizDifficultyLevel;
  explanation?: string | null;
  image?: QuestionImage | null;
  audio?: QuestionAudio | null;
  isCorrect: boolean;
}

export function normalizeAttemptAnswers(
  raw: unknown
): SavedAttemptAnswerItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item) => item && typeof item === "object")
    .map((item) => {
      const rec = item as Record<string, unknown>;
      const rawDiff = String(rec.difficulty ?? "");
      const difficulty = QUIZ_DIFFICULTIES.includes(
        rawDiff as QuizDifficultyLevel
      )
        ? (rawDiff as QuizDifficultyLevel)
        : undefined;

      const rawType = String(rec.questionType ?? "MULTIPLE_CHOICE");
      const questionType: QuestionType = QUESTION_TYPES.includes(
        rawType as QuestionType
      )
        ? (rawType as QuestionType)
        : "MULTIPLE_CHOICE";

      const correctAnswerStr = String(rec.correctAnswer ?? "A");

      return {
        questionId: String(rec.questionId ?? ""),
        questionType,
        questionText: String(rec.questionText ?? ""),
        options: normalizeQuizOptions(rec.options),
        wordBank:
          questionType === "CLOZE_DRAG"
            ? normalizeClozeWordBank(
                rec.wordBank ?? rec.options,
                correctAnswerStr
              )
            : undefined,
        selectedOption: rec.selectedOption
          ? (String(rec.selectedOption) as QuizOptionKey)
          : questionType === "MULTIPLE_CHOICE"
          ? "A"
          : undefined,
        textAnswer:
          rec.textAnswer !== undefined && rec.textAnswer !== null
            ? String(rec.textAnswer)
            : undefined,
        correctAnswer: correctAnswerStr,
        isCritical: Boolean(rec.isCritical),
        difficulty,
        explanation: rec.explanation ? String(rec.explanation) : null,
        image: normalizeQuestionImage(rec.image),
        audio: normalizeQuestionAudio(rec.audio),
        isCorrect: Boolean(rec.isCorrect),
      };
    })
    .filter((item) => item.questionText.length > 0);
}

export function normalizeQuizOptions(raw: unknown): QuizOptionsMap {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const obj = raw as Record<string, unknown>;
    return {
      A: String(obj.A ?? ""),
      B: String(obj.B ?? ""),
      C: String(obj.C ?? ""),
      D: String(obj.D ?? ""),
    };
  }
  if (Array.isArray(raw)) {
    return {
      A: String(raw[0] ?? ""),
      B: String(raw[1] ?? ""),
      C: String(raw[2] ?? ""),
      D: String(raw[3] ?? ""),
    };
  }
  return { A: "", B: "", C: "", D: "" };
}

export interface MasterySnapshot {
  currentDifficulty: QuizDifficultyLevel;
  easyPassed: boolean;
  mediumPassed: boolean;
  hardPassed: boolean;
  bestHardScore: number | null;
}

export interface UnlockStatus {
  unlocked: boolean;
  missingPrerequisites: { id: string; title: string }[];
}

export function computeQuizUnlockStatus(
  prerequisiteIds: string[],
  masteryByQuizId: Map<string, MasterySnapshot>,
  quizTitleById: Map<string, string>
): UnlockStatus {
  if (prerequisiteIds.length === 0) {
    return { unlocked: true, missingPrerequisites: [] };
  }

  const missingPrerequisites = prerequisiteIds
    .filter((prereqId) => masteryByQuizId.get(prereqId)?.hardPassed !== true)
    .map((prereqId) => ({
      id: prereqId,
      title: quizTitleById.get(prereqId) ?? "Prerequisite Quiz",
    }));

  return {
    unlocked: missingPrerequisites.length === 0,
    missingPrerequisites,
  };
}

export function resolveActiveDifficulty(
  prerequisiteIds: string[],
  existingMastery: MasterySnapshot | undefined,
  masteryByQuizId: Map<string, MasterySnapshot>
): {
  difficulty: QuizDifficultyLevel;
  fastTrackedToHard: boolean;
  remediatedToEasy: boolean;
} {
  if (existingMastery) {
    return {
      difficulty: existingMastery.currentDifficulty,
      fastTrackedToHard: false,
      remediatedToEasy: false,
    };
  }

  if (prerequisiteIds.length > 0) {
    const allPrereqsHighHard = prerequisiteIds.every((prereqId) => {
      const m = masteryByQuizId.get(prereqId);
      return m?.hardPassed === true && (m.bestHardScore ?? 0) >= 8;
    });

    if (allPrereqsHighHard) {
      return {
        difficulty: "Hard",
        fastTrackedToHard: true,
        remediatedToEasy: false,
      };
    }

    const recorded = prerequisiteIds
      .map((prereqId) => masteryByQuizId.get(prereqId))
      .filter((m): m is MasterySnapshot => Boolean(m));

    if (
      recorded.length > 0 &&
      (recorded.some((m) => m.currentDifficulty === "Easy" && !m.hardPassed) ||
        recorded.every((m) => (m.bestHardScore ?? 10) < 6.5))
    ) {
      return {
        difficulty: "Easy",
        fastTrackedToHard: false,
        remediatedToEasy: true,
      };
    }
  }

  return {
    difficulty: "Medium",
    fastTrackedToHard: false,
    remediatedToEasy: false,
  };
}

export interface AdaptiveTransitionResult {
  passedLevel: boolean;
  previousDifficulty: QuizDifficultyLevel;
  nextDifficulty: QuizDifficultyLevel;
  easyPassed: boolean;
  mediumPassed: boolean;
  hardPassed: boolean;
  bestHardScore: number | null;
}

export function evaluateAdaptiveTransition(params: {
  attemptedDifficulty: QuizDifficultyLevel;
  score: number;
  isChapterQuiz?: boolean;
  passedOverride?: boolean;
  prevMastery?: Omit<MasterySnapshot, "currentDifficulty"> | null;
}): AdaptiveTransitionResult {
  const {
    attemptedDifficulty,
    score,
    isChapterQuiz = false,
    passedOverride,
    prevMastery,
  } = params;

  if (isChapterQuiz) {
    const passedChapter =
      typeof passedOverride === "boolean"
        ? passedOverride
        : score >= CHAPTER_QUIZ_PASS_SCORE;
    const prevHardPassed = prevMastery?.hardPassed ?? false;
    const prevBest = prevMastery?.bestHardScore ?? null;
    const bestHardScore =
      prevBest === null ? score : Math.round(Math.max(prevBest, score) * 10) / 10;

    let nextDifficulty: QuizDifficultyLevel = attemptedDifficulty;
    if (passedChapter) {
      nextDifficulty = attemptedDifficulty === "Easy" ? "Medium" : "Hard";
    } else if (attemptedDifficulty === "Hard") {
      nextDifficulty = "Medium";
    } else if (attemptedDifficulty === "Medium" && score <= 4) {
      nextDifficulty = "Easy";
    }

    return {
      passedLevel: passedChapter,
      previousDifficulty: attemptedDifficulty,
      nextDifficulty,
      easyPassed: prevMastery?.easyPassed || passedChapter,
      mediumPassed: prevMastery?.mediumPassed || passedChapter,
      hardPassed: prevHardPassed || passedChapter,
      bestHardScore,
    };
  }

  const passedLevel =
    typeof passedOverride === "boolean"
      ? passedOverride
      : score > LESSON_QUIZ_PASS_SCORE;

  let easyPassed = prevMastery?.easyPassed ?? false;
  let mediumPassed = prevMastery?.mediumPassed ?? false;
  let hardPassed = (prevMastery?.hardPassed ?? false) || passedLevel;
  let bestHardScore = prevMastery?.bestHardScore ?? null;
  let nextDifficulty: QuizDifficultyLevel = attemptedDifficulty;

  if (passedLevel || attemptedDifficulty === "Hard") {
    bestHardScore =
      bestHardScore === null
        ? score
        : Math.round(Math.max(bestHardScore, score) * 10) / 10;
  }

  if (attemptedDifficulty === "Easy") {
    if (passedLevel) {
      easyPassed = true;
      nextDifficulty = "Medium";
    } else {
      nextDifficulty = "Easy";
    }
  } else if (attemptedDifficulty === "Medium") {
    if (passedLevel) {
      mediumPassed = true;
      nextDifficulty = "Hard";
    } else {
      nextDifficulty = !easyPassed || score <= 4 ? "Easy" : "Medium";
    }
  } else {
    if (passedLevel) {
      hardPassed = true;
      nextDifficulty = "Hard";
    } else {
      nextDifficulty = mediumPassed ? "Hard" : "Medium";
    }
  }

  return {
    passedLevel,
    previousDifficulty: attemptedDifficulty,
    nextDifficulty,
    easyPassed,
    mediumPassed,
    hardPassed,
    bestHardScore,
  };
}

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function getSharedContextKey(item: unknown): string | null {
  if (!item || typeof item !== "object") return null;
  const rec = item as { questionText?: unknown; audio?: unknown };
  if (typeof rec.questionText === "string") {
    const { contextText } = splitPromptContext(rec.questionText);
    if (contextText) return `ctx:${contextText}`;
  }
  const audio = normalizeQuestionAudio(rec.audio);
  if (audio?.key) {
    return `audio:${audio.key}`;
  }
  return null;
}

export function sampleAdaptiveQuestions<
  T extends {
    id: string;
    difficulty: QuizDifficultyLevel;
    includeInFinal?: boolean;
  }
>(
  allQuestions: T[],
  targetDifficulty: QuizDifficultyLevel,
  maxTotal: number = TARGET_QUESTIONS_PER_ATTEMPT,
  options?: { prioritizeFinalPinned?: boolean }
): T[] {
  if (allQuestions.length === 0) return [];

  const originalIndexById = new Map(allQuestions.map((q, idx) => [q.id, idx]));

  const prioritizeFinalPinned = Boolean(options?.prioritizeFinalPinned);
  const pinned = prioritizeFinalPinned
    ? allQuestions.filter((q) => Boolean(q.includeInFinal))
    : [];
  const pool = prioritizeFinalPinned
    ? allQuestions.filter((q) => !q.includeInFinal)
    : allQuestions;

  const buckets: Record<QuizDifficultyLevel, T[]> = {
    Easy: shuffleArray(pool.filter((q) => q.difficulty === "Easy")),
    Medium: shuffleArray(pool.filter((q) => q.difficulty === "Medium")),
    Hard: shuffleArray(pool.filter((q) => q.difficulty === "Hard")),
  };

  const selectedIds = new Set<string>();
  const selected: T[] = [];
  const pinnedCounts: Record<QuizDifficultyLevel, number> = {
    Easy: 0,
    Medium: 0,
    Hard: 0,
  };

  for (const q of pinned) {
    if (!selectedIds.has(q.id)) {
      selected.push(q);
      selectedIds.add(q.id);
      pinnedCounts[q.difficulty] += 1;
    }
  }

  const desiredTotal = Math.min(
    allQuestions.length,
    Math.max(maxTotal, selected.length)
  );
  const quota = computeDifficultyQuotas(desiredTotal, targetDifficulty);

  for (const level of QUIZ_DIFFICULTIES) {
    const remainingForLevel = Math.max(0, quota[level] - pinnedCounts[level]);
    const takeCount = Math.min(remainingForLevel, buckets[level].length);
    for (let i = 0; i < takeCount; i++) {
      if (selected.length >= desiredTotal) break;
      const q = buckets[level][i];
      if (!selectedIds.has(q.id)) {
        selected.push(q);
        selectedIds.add(q.id);
      }
    }
  }

  if (selected.length < desiredTotal) {
    const fallbackOrder: QuizDifficultyLevel[] =
      targetDifficulty === "Easy"
        ? ["Easy", "Medium", "Hard"]
        : targetDifficulty === "Hard"
        ? ["Hard", "Medium", "Easy"]
        : ["Medium", "Easy", "Hard"];

    for (const level of fallbackOrder) {
      for (const q of buckets[level]) {
        if (selected.length >= desiredTotal) break;
        if (!selectedIds.has(q.id)) {
          selected.push(q);
          selectedIds.add(q.id);
        }
      }
      if (selected.length >= desiredTotal) break;
    }
  }

  // Keep consecutive questions from the same shared context block clustered
  // together in their original order when shuffling.
  const clusterMap = new Map<string, T[]>();
  const clusters: T[][] = [];
  for (const q of selected) {
    const ctxKey = getSharedContextKey(q);
    if (!ctxKey) {
      clusters.push([q]);
      continue;
    }
    const existing = clusterMap.get(ctxKey);
    if (existing) {
      existing.push(q);
    } else {
      const group = [q];
      clusterMap.set(ctxKey, group);
      clusters.push(group);
    }
  }

  for (const cluster of clusters) {
    if (cluster.length > 1) {
      cluster.sort(
        (a, b) =>
          (originalIndexById.get(a.id) ?? 0) -
          (originalIndexById.get(b.id) ?? 0)
      );
    }
  }

  return shuffleArray(clusters).flat();
}

export function hasPrerequisiteCycle(
  quizId: string,
  candidatePrerequisiteIds: string[],
  existingEdges: { quizId: string; prerequisiteQuizId: string }[]
): boolean {
  if (candidatePrerequisiteIds.includes(quizId)) {
    return true;
  }

  const prereqMap = new Map<string, string[]>();
  for (const edge of existingEdges) {
    if (edge.quizId === quizId) continue;
    const list = prereqMap.get(edge.quizId) ?? [];
    list.push(edge.prerequisiteQuizId);
    prereqMap.set(edge.quizId, list);
  }
  prereqMap.set(quizId, [...candidatePrerequisiteIds]);

  const visited = new Set<string>();
  const stack = [...candidatePrerequisiteIds];

  while (stack.length > 0) {
    const current = stack.pop()!;
    if (current === quizId) return true;
    if (visited.has(current)) continue;
    visited.add(current);

    const nextPrereqs = prereqMap.get(current) ?? [];
    for (const next of nextPrereqs) {
      stack.push(next);
    }
  }

  return false;
}

export function computeTopologicalTiers<
  T extends { id: string; prerequisiteIds: string[] }
>(quizzes: T[]): T[][] {
  if (quizzes.length === 0) return [];

  const byId = new Map(quizzes.map((q) => [q.id, q]));
  const memo = new Map<string, number>();
  const visiting = new Set<string>();

  function getTier(id: string): number {
    if (memo.has(id)) return memo.get(id)!;
    if (visiting.has(id)) return 0;

    visiting.add(id);
    const item = byId.get(id);
    let maxParentTier = -1;

    if (item) {
      for (const prereqId of item.prerequisiteIds) {
        if (byId.has(prereqId)) {
          maxParentTier = Math.max(maxParentTier, getTier(prereqId));
        }
      }
    }

    visiting.delete(id);
    const tier = maxParentTier + 1;
    memo.set(id, tier);
    return tier;
  }

  let maxTier = 0;
  for (const q of quizzes) {
    maxTier = Math.max(maxTier, getTier(q.id));
  }

  const tiers: T[][] = Array.from({ length: maxTier + 1 }, () => []);
  for (const q of quizzes) {
    const t = getTier(q.id);
    tiers[t].push(q);
  }

  return tiers.filter((tier) => tier.length > 0);
}

export interface BulkImportAssets {
  /** Map basename (lowercase) -> extracted draw.io XML */
  drawioByName?: Record<string, string>;
  /** Map basename (lowercase) -> uploaded S3 key */
  imageKeyByName?: Record<string, string>;
  /** Map basename (lowercase) -> uploaded audio S3 key */
  audioKeyByName?: Record<string, string>;
}

export interface ParsedBulkQuestion {
  questionType: QuestionType;
  questionText: string;
  options?: QuizOptionsMap;
  wordBank?: string[];
  vocabBank?: string[];
  grammarBank?: string[];
  correctAnswer: string;
  isCritical?: boolean;
  includeInFinal?: boolean;
  explanation?: string;
  difficulty: QuizDifficultyLevel;
  image?: QuestionImage;
  audio?: QuestionAudio;
  groupId?: string;
  groupTitle?: string;
  hasCode?: boolean;
}

function toDrawioImage(
  xml: string,
  width: number = QUESTION_IMAGE_DEFAULT_WIDTH
): QuestionImage {
  return { kind: "drawio", xml, width: clampQuestionImageWidth(width) };
}

function toFileImage(
  key: string,
  width: number = QUESTION_IMAGE_DEFAULT_WIDTH
): QuestionImage {
  return { kind: "file", key, width: clampQuestionImageWidth(width) };
}

function normalizeAssetName(raw: string): string {
  const cleaned = raw.trim().replace(/^["']|["']$/g, "");
  const parts = cleaned.split(/[\\/]/);
  return (parts[parts.length - 1] ?? cleaned).toLowerCase();
}

function normalizeBulkQuestionType(
  raw: unknown,
  fallback: QuestionType = "MULTIPLE_CHOICE"
): QuestionType {
  const normalized = String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, "_");
  if (!normalized) return fallback;
  if (
    normalized === "handwriting" ||
    normalized === "handwritting" ||
    normalized === "write" ||
    normalized === "kanji"
  ) {
    return "HANDWRITING";
  }
  if (
    normalized === "text_input" ||
    normalized === "textinput" ||
    normalized === "input" ||
    normalized === "text"
  ) {
    return "TEXT_INPUT";
  }
  if (
    normalized === "multiple_choice" ||
    normalized === "multiplechoice" ||
    normalized === "mcq" ||
    normalized === "choice"
  ) {
    return "MULTIPLE_CHOICE";
  }
  if (
    normalized === "star_order" ||
    normalized === "starorder" ||
    normalized === "star" ||
    normalized === "★" ||
    normalized === "☆" ||
    normalized === "order" ||
    normalized === "reorder" ||
    normalized === "arrange"
  ) {
    return "STAR_ORDER";
  }
  if (
    normalized === "cloze" ||
    normalized === "cloze_drag" ||
    normalized === "clozedrag" ||
    normalized === "word_bank" ||
    normalized === "wordbank" ||
    normalized === "fill" ||
    normalized === "fill_blank" ||
    normalized === "fillblank" ||
    normalized === "passage" ||
    normalized === "matome"
  ) {
    return "CLOZE_DRAG";
  }
  return fallback;
}

const BULK_DRAWIO_META_REGEX =
  /^(?:Drawio|Draw\.io|Diagram)\s*[:=]\s*(.*?)(?:\s*\|\s*(\d+)%?)?$/i;
const BULK_IMAGE_META_REGEX =
  /^(?:Image|Img)\s*[:=]\s*(.*?)(?:\s*\|\s*(\d+)%?)?$/i;
const BULK_WIDTH_META_REGEX = /^(?:ImageWidth|Width)\s*[:=]\s*(\d+)%?$/i;
const BULK_AUDIO_META_REGEX =
  /^(?:Audio|Sound|Track|Nghe)\s*[:=]\s*(.*?)(?:\s*\|\s*(\d+)\s*(?:plays?|lần)?)?$/i;
const BULK_AUDIO_PLAYS_REGEX =
  /^(?:AudioPlays|MaxPlays|Plays|Số\s*lần\s*nghe)\s*[:=]\s*(\d+|unlimited)$/i;
const BULK_TRANSCRIPT_META_REGEX =
  /^(?:Transcript|Script|Lời\s*thoại)\s*[:=]\s*(.*)$/i;
const BULK_OPTION_LINE_REGEX = /^(\*)?\s*\(?([ABCD])\)?(\*)?\s*[.):\-]\s*(.+)$/i;
const BULK_PAREN_OPTION_REGEX = /^(\*)?\s*\(([ABCD])\)\s+(.+)$/i;
const BULK_BANK_META_REGEX =
  /^(?:Bank|Word\s*Bank|Words|Khung\s*từ)\s*[:=]\s*(.+)$/i;
const BULK_VOCAB_BANK_REGEX =
  /^(?:Vocab(?:ulary)?(?:\s*Bank)?|Từ\s*vựng)\s*[:=]\s*(.+)$/i;
const BULK_GRAMMAR_BANK_REGEX =
  /^(?:Grammar(?:\s*Bank)?|Ngữ\s*pháp)\s*[:=]\s*(.+)$/i;
const BULK_DISTRACTORS_META_REGEX =
  /^(?:Distractors?|Extra(?:\s*Words?)?|Nhiễu)\s*[:=]\s*(.+)$/i;
const BULK_VOCAB_DISTRACTORS_REGEX =
  /^(?:Vocab(?:ulary)?\s*Distractors?|Nhiễu\s*từ\s*vựng)\s*[:=]\s*(.+)$/i;
const BULK_GRAMMAR_DISTRACTORS_REGEX =
  /^(?:Grammar\s*Distractors?|Nhiễu\s*ngữ\s*pháp)\s*[:=]\s*(.+)$/i;
const BULK_ANSWER_META_REGEX =
  /^(?:Answers?|Correct(?:\s+Answers?)?|Target|Kanji|Đáp\s*án)\s*[:=]\s*(.*)$/i;
const BULK_EXPLANATION_META_REGEX =
  /^(?:Explanation|Explain|Note|Giải\s*thích)\s*[:=]\s*(.+)$/i;
const BULK_EXPLICIT_Q_HEADER_REGEX =
  /^(?:\[(?:Easy|Medium|Hard|Handwriting|Handwritting|Write|Kanji|Text[\s_-]?Input|Input|Text|Multiple[\s_-]?Choice|MCQ|Choice|Star(?:[\s_-]?Order)?|★|Order|Reorder|Arrange|Cloze(?:[\s_-]?Drag)?|Word[\s_-]?Bank|Fill(?:[\s_-]?Blank)?|Passage|Matome|Critical|Knockout|Final(?:[\s_-]?Quiz)?|Must[\s_-]?Final|Include[\s_-]?In[\s_-]?Final|Required[\s_-]?Final)\]|(?:Q|Question|Câu|Bài)\s*\d+\s*[:.)]|\d+\s*[:.)]\s+)/i;

function isBulkImageMetaLine(trimmed: string): boolean {
  return (
    BULK_DRAWIO_META_REGEX.test(trimmed) ||
    BULK_IMAGE_META_REGEX.test(trimmed) ||
    BULK_WIDTH_META_REGEX.test(trimmed) ||
    BULK_AUDIO_META_REGEX.test(trimmed) ||
    BULK_AUDIO_PLAYS_REGEX.test(trimmed) ||
    BULK_TRANSCRIPT_META_REGEX.test(trimmed)
  );
}

function isBulkAnswerOrOptionLine(trimmed: string): boolean {
  return (
    BULK_OPTION_LINE_REGEX.test(trimmed) ||
    BULK_PAREN_OPTION_REGEX.test(trimmed) ||
    BULK_BANK_META_REGEX.test(trimmed) ||
    BULK_VOCAB_BANK_REGEX.test(trimmed) ||
    BULK_GRAMMAR_BANK_REGEX.test(trimmed) ||
    BULK_DISTRACTORS_META_REGEX.test(trimmed) ||
    BULK_VOCAB_DISTRACTORS_REGEX.test(trimmed) ||
    BULK_GRAMMAR_DISTRACTORS_REGEX.test(trimmed) ||
    BULK_ANSWER_META_REGEX.test(trimmed) ||
    BULK_EXPLANATION_META_REGEX.test(trimmed)
  );
}

function isAnswerKeyPairLine(text: string): boolean {
  const cleaned = text.trim();
  if (!cleaned || /[|｜]/.test(cleaned)) return false;
  return /^\d+\s*[:.)\-]?\s*(?:[A-Da-d](?:[ \t,\-→>]+[A-Da-d]){3}|[A-Da-d]{4}|[A-Da-d])(?:\s+\d+\s*[:.)\-]?\s*(?:[A-Da-d](?:[ \t,\-→>]+[A-Da-d]){3}|[A-Da-d]{4}|[A-Da-d]))*\s*$/.test(
    cleaned
  );
}

function extractAnswerKeyBlock(input: string): {
  cleanedText: string;
  answerMap: Map<number, string>;
} {
  const answerMap = new Map<number, string>();
  const lines = input.split("\n");
  const keptLines: string[] = [];

  let inCode = false;
  let inAnswers = false;
  const answerLines: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!inAnswers && trimmed.startsWith(CODE_FENCE)) {
      inCode = !inCode;
      keptLines.push(line);
      continue;
    }

    if (!inCode) {
      const bracketStartMatch = trimmed.match(
        /^(?:\[Answers\]|Bảng\s*đáp\s*án\s*[:=]?)(.*)$/i
      );
      if (bracketStartMatch) {
        inAnswers = true;
        if (bracketStartMatch[1]?.trim()) {
          answerLines.push(bracketStartMatch[1].trim());
        }
        continue;
      }

      const plainAnswersMatch = trimmed.match(/^Answers\s*[:=](.*)$/i);
      if (plainAnswersMatch) {
        const trailing = (plainAnswersMatch[1] ?? "").trim();
        let looksLikeAnswerKey = false;
        if (trailing) {
          looksLikeAnswerKey = isAnswerKeyPairLine(trailing);
        } else {
          for (let j = i + 1; j < lines.length; j++) {
            const nextTrimmed = lines[j].trim();
            if (!nextTrimmed) continue;
            looksLikeAnswerKey = isAnswerKeyPairLine(nextTrimmed);
            break;
          }
        }
        if (looksLikeAnswerKey) {
          inAnswers = true;
          if (trailing) answerLines.push(trailing);
          continue;
        }
      }

      if (inAnswers && /^\[\/Answers\]$/i.test(trimmed)) {
        inAnswers = false;
        continue;
      }
    }

    if (inAnswers) {
      answerLines.push(line);
    } else {
      keptLines.push(line);
    }
  }

  const answerText = answerLines.join(" ");
  const pairRegex =
    /(\d+)\s*[:.)\-]?\s*([A-Da-d](?:[ \t,\-→>]+[A-Da-d]){3}|[A-Da-d]{4}|[A-Da-d])\b/g;
  let match: RegExpExecArray | null;
  while ((match = pairRegex.exec(answerText)) !== null) {
    const num = Number(match[1]);
    const rawAns = match[2].trim();
    if (num > 0) {
      const starNorm = normalizeStarOrderAnswer(rawAns);
      answerMap.set(num, starNorm ?? rawAns.toUpperCase());
    }
  }

  return { cleanedText: keptLines.join("\n"), answerMap };
}

function resolveDirectiveImage(params: {
  trimmed: string;
  diagrams: string[];
  assets: BulkImportAssets;
  pendingWidth?: number;
  label: string;
}): {
  matched: boolean;
  image?: QuestionImage;
  widthOnly?: number;
  error?: string;
} {
  const { trimmed, diagrams, assets, pendingWidth, label } = params;

  const widthMatch = trimmed.match(BULK_WIDTH_META_REGEX);
  if (widthMatch) {
    return {
      matched: true,
      widthOnly: clampQuestionImageWidth(Number(widthMatch[1])),
    };
  }

  const drawioMatch = trimmed.match(BULK_DRAWIO_META_REGEX);
  if (drawioMatch) {
    const target = drawioMatch[1].trim();
    if (!target) {
      return { matched: true, error: `${label} has no code after "Drawio:".` };
    }
    const width = drawioMatch[2]
      ? clampQuestionImageWidth(Number(drawioMatch[2]))
      : pendingWidth ?? QUESTION_IMAGE_DEFAULT_WIDTH;

    const markerMatch = target.match(/^#(\d+)$/);
    if (markerMatch) {
      const xml = diagrams[Number(markerMatch[1]) - 1];
      if (!xml) {
        return { matched: true, error: `${label} has no code after "Drawio:".` };
      }
      if (xml.length > DRAWIO_XML_MAX_LENGTH) {
        return {
          matched: true,
          error: `${label} has drawio code that is too large.`,
        };
      }
      return { matched: true, image: toDrawioImage(xml, width) };
    }

    const xmlFromFile = assets.drawioByName?.[normalizeAssetName(target)];
    if (!xmlFromFile) {
      return {
        matched: true,
        error: `${label}: Missing attached .drawio file "${target}".`,
      };
    }
    if (xmlFromFile.length > DRAWIO_XML_MAX_LENGTH) {
      return {
        matched: true,
        error: `${label}: Attached "${target}" is too large.`,
      };
    }
    return { matched: true, image: toDrawioImage(xmlFromFile, width) };
  }

  const imgMatch = trimmed.match(BULK_IMAGE_META_REGEX);
  if (imgMatch) {
    const target = imgMatch[1].trim();
    if (!target) {
      return { matched: true, error: `${label} has no file after "Image:".` };
    }
    const width = imgMatch[2]
      ? clampQuestionImageWidth(Number(imgMatch[2]))
      : pendingWidth ?? QUESTION_IMAGE_DEFAULT_WIDTH;

    if (target.toLowerCase().startsWith("key:")) {
      const key = target.slice(4).trim();
      if (!key) {
        return { matched: true, error: `${label}: Empty image key.` };
      }
      return { matched: true, image: toFileImage(key, width) };
    }

    const key = assets.imageKeyByName?.[normalizeAssetName(target)];
    if (!key) {
      return {
        matched: true,
        error: `${label}: Missing attached image "${target}".`,
      };
    }
    return { matched: true, image: toFileImage(key, width) };
  }

  return { matched: false };
}

function splitQuestionBlocks(text: string): {
  blocks: string[][];
  errors: string[];
} {
  const blocks: string[][] = [];
  const errors: string[] = [];
  let currentLines: string[] = [];
  let hasSeenAnswerOrOption = false;
  let hasSeenImageMeta = false;
  let seenOptionKeys = new Set<string>();
  let hasSeenTerminalMeta = false;
  let hadBlankLineBefore = false;
  let inCode = false;

  const resetBlockState = () => {
    hasSeenAnswerOrOption = false;
    hasSeenImageMeta = false;
    seenOptionKeys = new Set<string>();
    hasSeenTerminalMeta = false;
    hadBlankLineBefore = false;
  };

  for (const rawLine of text.split("\n")) {
    const trimmed = rawLine.trim();

    if (trimmed.startsWith(CODE_FENCE)) {
      if (
        !inCode &&
        currentLines.length > 0 &&
        hasSeenAnswerOrOption &&
        hadBlankLineBefore
      ) {
        blocks.push(currentLines);
        currentLines = [];
        resetBlockState();
      }
      inCode = !inCode;
      currentLines.push(rawLine);
      hadBlankLineBefore = false;
      continue;
    }

    if (inCode) {
      currentLines.push(rawLine);
      continue;
    }

    if (!trimmed || /^[-=]{3,}$/.test(trimmed)) {
      if (currentLines.length > 0) {
        hadBlankLineBefore = true;
      }
      continue;
    }

    const isImgMeta = isBulkImageMetaLine(trimmed);
    const isAnsOrOpt = isBulkAnswerOrOptionLine(trimmed);
    const isMetaOrOption = isImgMeta || isAnsOrOpt;
    const hasAllMcqOptions = seenOptionKeys.size >= 4;
    const isExplicitHeader = BULK_EXPLICIT_Q_HEADER_REGEX.test(trimmed);

    const startsNewQuestion =
      currentLines.length > 0 &&
      !isMetaOrOption &&
      ((hasSeenAnswerOrOption &&
        (hadBlankLineBefore ||
          isExplicitHeader ||
          hasAllMcqOptions ||
          hasSeenTerminalMeta)) ||
        (hasSeenImageMeta && isExplicitHeader) ||
        (hadBlankLineBefore && isExplicitHeader));

    if (startsNewQuestion) {
      blocks.push(currentLines);
      currentLines = [rawLine];
      resetBlockState();
      continue;
    }

    if (
      hadBlankLineBefore &&
      !isMetaOrOption &&
      !hasSeenAnswerOrOption &&
      !hasSeenImageMeta &&
      currentLines.length > 0
    ) {
      currentLines.push("");
    }

    currentLines.push(rawLine);

    if (isImgMeta) {
      hasSeenImageMeta = true;
    }
    if (isAnsOrOpt) {
      hasSeenAnswerOrOption = true;
      const optMatch =
        trimmed.match(BULK_OPTION_LINE_REGEX) ??
        trimmed.match(BULK_PAREN_OPTION_REGEX);
      if (optMatch) {
        seenOptionKeys.add(optMatch[2].toUpperCase());
      } else if (
        BULK_ANSWER_META_REGEX.test(trimmed) ||
        BULK_EXPLANATION_META_REGEX.test(trimmed)
      ) {
        hasSeenTerminalMeta = true;
      }
    }

    hadBlankLineBefore = false;
  }

  if (currentLines.length > 0) {
    blocks.push(currentLines);
  }
  if (inCode) {
    errors.push("Unclosed code block.");
  }

  return { blocks, errors };
}

function blockHasQuestionBody(lines: string[]): boolean {
  let inCode = false;
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (trimmed.startsWith(CODE_FENCE)) {
      inCode = !inCode;
      continue;
    }
    if (inCode) continue;
    if (
      BULK_OPTION_LINE_REGEX.test(trimmed) ||
      BULK_PAREN_OPTION_REGEX.test(trimmed) ||
      BULK_BANK_META_REGEX.test(trimmed) ||
      BULK_VOCAB_BANK_REGEX.test(trimmed) ||
      BULK_GRAMMAR_BANK_REGEX.test(trimmed) ||
      BULK_DISTRACTORS_META_REGEX.test(trimmed) ||
      BULK_VOCAB_DISTRACTORS_REGEX.test(trimmed) ||
      BULK_GRAMMAR_DISTRACTORS_REGEX.test(trimmed) ||
      BULK_ANSWER_META_REGEX.test(trimmed)
    ) {
      return true;
    }
  }
  return false;
}

function resolveDirectiveAudio(params: {
  trimmed: string;
  assets: BulkImportAssets;
  pendingMaxPlays?: number | null;
  pendingTranscript?: string;
  label: string;
}): {
  matched: boolean;
  audio?: QuestionAudio;
  maxPlaysOnly?: number | null;
  transcriptStart?: string;
  error?: string;
} {
  const { trimmed, assets, pendingMaxPlays, pendingTranscript, label } = params;

  const playsMatch = trimmed.match(BULK_AUDIO_PLAYS_REGEX);
  if (playsMatch) {
    const val = playsMatch[1].toLowerCase();
    return {
      matched: true,
      maxPlaysOnly:
        val === "unlimited" ? null : Math.min(20, Math.max(1, Number(val))),
    };
  }

  const transcriptMatch = trimmed.match(BULK_TRANSCRIPT_META_REGEX);
  if (transcriptMatch) {
    return {
      matched: true,
      transcriptStart: transcriptMatch[1].trim(),
    };
  }

  const audioMatch = trimmed.match(BULK_AUDIO_META_REGEX);
  if (audioMatch) {
    const target = audioMatch[1].trim();
    if (!target) {
      return { matched: true, error: `${label} has no file after "Audio:".` };
    }
    const inlinePlays = audioMatch[2]
      ? Math.min(20, Math.max(1, Number(audioMatch[2])))
      : pendingMaxPlays;

    let key: string | undefined;
    let title: string | undefined;
    if (target.toLowerCase().startsWith("key:")) {
      key = target.slice(4).trim();
      title = key?.split("/").pop()?.replace(/^[0-9a-f-]{36}-/i, "") || undefined;
    } else {
      key = assets.audioKeyByName?.[normalizeAssetName(target)];
      title = target;
    }

    if (!key) {
      return {
        matched: true,
        error: `${label}: Missing attached audio "${target}".`,
      };
    }

    return {
      matched: true,
      audio: {
        key,
        ...(title ? { title } : {}),
        ...(inlinePlays !== undefined ? { maxPlays: inlinePlays } : {}),
        ...(pendingTranscript ? { transcript: pendingTranscript } : {}),
      },
    };
  }

  return { matched: false };
}

function parseGroupHeader(
  headerLines: string[],
  groupTitle: string,
  diagrams: string[],
  assets: BulkImportAssets,
  label: string
): {
  contextText: string;
  sharedImage?: QuestionImage;
  sharedAudio?: QuestionAudio;
  errors: string[];
} {
  const errors: string[] = [];
  const textLines: string[] = [];
  let sharedImage: QuestionImage | undefined;
  let sharedAudio: QuestionAudio | undefined;
  let pendingWidth: number | undefined;
  let pendingMaxPlays: number | null | undefined;
  const transcriptLines: string[] = [];
  let inTranscript = false;
  let inCode = false;

  for (const rawLine of headerLines) {
    const trimmed = rawLine.trim();
    if (trimmed.startsWith(CODE_FENCE)) {
      inTranscript = false;
      inCode = !inCode;
      textLines.push(rawLine);
      continue;
    }
    if (inCode) {
      textLines.push(rawLine);
      continue;
    }

    const res = resolveDirectiveImage({
      trimmed,
      diagrams,
      assets,
      pendingWidth,
      label,
    });
    if (res.matched) {
      inTranscript = false;
      if (res.error) errors.push(res.error);
      if (res.widthOnly !== undefined) {
        pendingWidth = res.widthOnly;
        if (sharedImage) sharedImage = { ...sharedImage, width: res.widthOnly };
      }
      if (res.image) {
        if (sharedImage) {
          errors.push(`${label} can only have one shared image/diagram.`);
        } else {
          sharedImage = res.image;
        }
      }
      continue;
    }

    const audioRes = resolveDirectiveAudio({
      trimmed,
      assets,
      pendingMaxPlays,
      pendingTranscript: transcriptLines.join("\n").trim() || undefined,
      label,
    });
    if (audioRes.matched) {
      if (audioRes.error) errors.push(audioRes.error);
      if (audioRes.maxPlaysOnly !== undefined) {
        inTranscript = false;
        pendingMaxPlays = audioRes.maxPlaysOnly;
        if (sharedAudio) {
          sharedAudio = { ...sharedAudio, maxPlays: audioRes.maxPlaysOnly };
        }
      }
      if (audioRes.transcriptStart !== undefined) {
        inTranscript = true;
        if (audioRes.transcriptStart) {
          transcriptLines.push(audioRes.transcriptStart);
        }
      }
      if (audioRes.audio) {
        inTranscript = false;
        if (sharedAudio) {
          errors.push(`${label} can only have one shared audio file.`);
        } else {
          sharedAudio = audioRes.audio;
        }
      }
      continue;
    }

    if (inTranscript) {
      transcriptLines.push(rawLine);
      continue;
    }

    textLines.push(rawLine);
  }

  const finalTranscript = transcriptLines.join("\n").trim();
  if (sharedAudio && finalTranscript) {
    sharedAudio = { ...sharedAudio, transcript: finalTranscript };
  }

  const body = textLines.join("\n").trim();
  const contextText =
    groupTitle && body
      ? `**${groupTitle}**\n${body}`
      : groupTitle
      ? `**${groupTitle}**`
      : body;

  return { contextText, sharedImage, sharedAudio, errors };
}

function parseSingleBulkQuestion(params: {
  lines: string[];
  seqIndex: number;
  defaultDifficulty: QuizDifficultyLevel;
  defaultQuestionType: QuestionType;
  diagrams: string[];
  assets: BulkImportAssets;
  answerMap: Map<number, string>;
  groupContext?: {
    groupId: string;
    groupTitle: string;
    contextText: string;
    sharedImage?: QuestionImage;
    sharedAudio?: QuestionAudio;
  };
}): { question: ParsedBulkQuestion | null; errors: string[] } {
  const {
    lines,
    seqIndex,
    defaultDifficulty,
    defaultQuestionType,
    diagrams,
    assets,
    answerMap,
    groupContext,
  } = params;

  const errors: string[] = [];
  if (lines.length < 2) {
    return {
      question: null,
      errors: [`Block #${seqIndex} is incomplete.`],
    };
  }

  let bodyStartIndex = -1;
  {
    let inCode = false;
    for (let i = 0; i < lines.length; i++) {
      const trimmed = lines[i].trim();
      if (trimmed.startsWith(CODE_FENCE)) {
        inCode = !inCode;
        continue;
      }
      if (inCode) continue;
      if (i > 0 && isBulkAnswerOrOptionLine(trimmed)) {
        bodyStartIndex = i;
        break;
      }
    }
  }

  if (bodyStartIndex === -1) {
    return {
      question: null,
      errors: [`Block #${seqIndex} is incomplete.`],
    };
  }

  const promptLinesRaw: string[] = [];
  const bodyLinesRaw: string[] = [];
  let image: QuestionImage | undefined;
  let audio: QuestionAudio | undefined;
  let pendingWidth: number | undefined;
  let pendingMaxPlays: number | null | undefined;
  const transcriptLines: string[] = [];
  let inTranscript = false;
  let hasCode = false;
  const label = `Block #${seqIndex}`;

  {
    let inCode = false;
    for (let i = 0; i < lines.length; i++) {
      const rawLine = lines[i];
      const trimmed = rawLine.trim();

      if (trimmed.startsWith(CODE_FENCE)) {
        inTranscript = false;
        inCode = !inCode;
        hasCode = true;
        if (i < bodyStartIndex) promptLinesRaw.push(rawLine);
        else bodyLinesRaw.push(rawLine);
        continue;
      }

      if (!inCode) {
        const res = resolveDirectiveImage({
          trimmed,
          diagrams,
          assets,
          pendingWidth,
          label,
        });
        if (res.matched) {
          inTranscript = false;
          if (res.error) errors.push(res.error);
          if (res.widthOnly !== undefined) {
            pendingWidth = res.widthOnly;
            if (image) image = { ...image, width: res.widthOnly };
          }
          if (res.image) {
            if (image) {
              errors.push(`${label} can only have one image/diagram.`);
            } else {
              image = res.image;
            }
          }
          continue;
        }

        const audioRes = resolveDirectiveAudio({
          trimmed,
          assets,
          pendingMaxPlays,
          pendingTranscript: transcriptLines.join("\n").trim() || undefined,
          label,
        });
        if (audioRes.matched) {
          if (audioRes.error) errors.push(audioRes.error);
          if (audioRes.maxPlaysOnly !== undefined) {
            inTranscript = false;
            pendingMaxPlays = audioRes.maxPlaysOnly;
            if (audio) audio = { ...audio, maxPlays: audioRes.maxPlaysOnly };
          }
          if (audioRes.transcriptStart !== undefined) {
            inTranscript = true;
            if (audioRes.transcriptStart) {
              transcriptLines.push(audioRes.transcriptStart);
            }
          }
          if (audioRes.audio) {
            inTranscript = false;
            if (audio) {
              errors.push(`${label} can only have one audio file.`);
            } else {
              audio = audioRes.audio;
            }
          }
          continue;
        }

        if (inTranscript) {
          if (isBulkAnswerOrOptionLine(trimmed)) {
            inTranscript = false;
          } else {
            transcriptLines.push(rawLine);
            continue;
          }
        }
      }

      if (i < bodyStartIndex) promptLinesRaw.push(rawLine);
      else bodyLinesRaw.push(rawLine);
    }
  }

  const singleTranscript = transcriptLines.join("\n").trim();
  if (audio && singleTranscript) {
    audio = { ...audio, transcript: singleTranscript };
  }

  if (errors.length > 0) {
    return { question: null, errors };
  }

  let questionLine = promptLinesRaw.join("\n").trim();
  let difficulty: QuizDifficultyLevel = defaultDifficulty;
  let questionType: QuestionType = defaultQuestionType;
  let hasExplicitTypeTag = false;
  let isCritical = false;
  let includeInFinal = false;

  let tagMatched = true;
  while (tagMatched) {
    tagMatched = false;
    const diffMatch = questionLine.match(/^\[(Easy|Medium|Hard)\]\s*([\s\S]+)$/i);
    if (diffMatch) {
      const matchedLevel =
        diffMatch[1].charAt(0).toUpperCase() +
        diffMatch[1].slice(1).toLowerCase();
      if (QUIZ_DIFFICULTIES.includes(matchedLevel as QuizDifficultyLevel)) {
        difficulty = matchedLevel as QuizDifficultyLevel;
      }
      questionLine = diffMatch[2].trim();
      tagMatched = true;
      continue;
    }

    const typeMatch = questionLine.match(
      /^\[(Handwriting|Handwritting|Write|Kanji|Text[\s_-]?Input|Input|Text|Multiple[\s_-]?Choice|MCQ|Choice|Star(?:[\s_-]?Order)?|★|Order|Reorder|Arrange|Cloze(?:[\s_-]?Drag)?|Word[\s_-]?Bank|Fill(?:[\s_-]?Blank)?|Passage|Matome)\]\s*([\s\S]+)$/i
    );
    if (typeMatch) {
      questionType = normalizeBulkQuestionType(typeMatch[1], defaultQuestionType);
      hasExplicitTypeTag = true;
      questionLine = typeMatch[2].trim();
      tagMatched = true;
      continue;
    }

    const critMatch = questionLine.match(/^\[(Critical|Knockout)\]\s*([\s\S]+)$/i);
    if (critMatch) {
      isCritical = true;
      questionLine = critMatch[2].trim();
      tagMatched = true;
      continue;
    }

    const finalMatch = questionLine.match(
      /^\[(Final(?:[\s_-]?Quiz)?|Must[\s_-]?Final|Include[\s_-]?In[\s_-]?Final|Required[\s_-]?Final)\]\s*([\s\S]+)$/i
    );
    if (finalMatch) {
      includeInFinal = true;
      questionLine = finalMatch[2].trim();
      tagMatched = true;
    }
  }

  let sourceNumber: number | null = null;
  const numberedPrefixMatch = questionLine.match(
    /^(?:(?:Q|Question|Câu|Bài)\s*(\d+)\s*[:.)]\s*|(\d+)\s*[:.)]\s+)/i
  );
  if (numberedPrefixMatch) {
    const parsedNum = Number(numberedPrefixMatch[1] ?? numberedPrefixMatch[2]);
    if (parsedNum > 0) sourceNumber = parsedNum;
    questionLine = questionLine.slice(numberedPrefixMatch[0].length).trim();
  } else {
    questionLine = questionLine
      .replace(/^(?:Q|Question|Câu|Bài)\s*[:.)]\s*/i, "")
      .trim();
  }

  const displayLabel = sourceNumber ? `Câu ${sourceNumber}` : label;

  const hasMcqOptions = bodyLinesRaw.some((raw) => {
    const t = raw.trim();
    return BULK_OPTION_LINE_REGEX.test(t) || BULK_PAREN_OPTION_REGEX.test(t);
  });

  const hasClozeMeta = bodyLinesRaw.some((raw) => {
    const t = raw.trim();
    return (
      BULK_BANK_META_REGEX.test(t) ||
      BULK_VOCAB_BANK_REGEX.test(t) ||
      BULK_GRAMMAR_BANK_REGEX.test(t) ||
      BULK_DISTRACTORS_META_REGEX.test(t) ||
      BULK_VOCAB_DISTRACTORS_REGEX.test(t) ||
      BULK_GRAMMAR_DISTRACTORS_REGEX.test(t)
    );
  });

  if (!hasExplicitTypeTag && !hasMcqOptions && hasClozeMeta) {
    questionType = "CLOZE_DRAG";
  }

  if (!hasExplicitTypeTag && hasMcqOptions) {
    if (questionType !== "MULTIPLE_CHOICE" && questionType !== "STAR_ORDER") {
      questionType = "MULTIPLE_CHOICE";
    }
    if (questionType === "MULTIPLE_CHOICE") {
      const hasInlineStarOrder = bodyLinesRaw.some((raw) => {
        const m = raw.trim().match(BULK_ANSWER_META_REGEX);
        return Boolean(m && m[1]?.trim() && normalizeStarOrderAnswer(m[1]));
      });
      const mappedRaw =
        (sourceNumber !== null ? answerMap.get(sourceNumber) : undefined) ??
        answerMap.get(seqIndex);
      if (
        hasInlineStarOrder ||
        (mappedRaw && normalizeStarOrderAnswer(mappedRaw) !== null)
      ) {
        questionType = "STAR_ORDER";
      }
    }
  }

  const finalQuestionText = groupContext?.contextText
    ? `:::context\n${groupContext.contextText}\n:::\n\n${questionLine}`
    : questionLine;

  const finalImage =
    image ??
    (groupContext?.sharedImage ? { ...groupContext.sharedImage } : undefined);
  const finalAudio =
    audio ??
    (groupContext?.sharedAudio ? { ...groupContext.sharedAudio } : undefined);

  if (questionType === "CLOZE_DRAG") {
    const bankLines: string[] = [];
    const vocabBankLines: string[] = [];
    const grammarBankLines: string[] = [];
    const distractorLines: string[] = [];
    const vocabDistLines: string[] = [];
    const grammarDistLines: string[] = [];
    const answerRawLines: string[] = [];
    const explanationLines: string[] = [];
    let activeSection:
      | "bank"
      | "vocabBank"
      | "grammarBank"
      | "distractors"
      | "vocabDist"
      | "grammarDist"
      | "answer"
      | "explanation"
      | null = null;

    for (const raw of bodyLinesRaw) {
      const line = raw.trim();
      if (!line) continue;

      const vocabDistMatch = line.match(BULK_VOCAB_DISTRACTORS_REGEX);
      if (vocabDistMatch) {
        vocabDistLines.push(vocabDistMatch[1].trim());
        activeSection = "vocabDist";
        continue;
      }

      const grammarDistMatch = line.match(BULK_GRAMMAR_DISTRACTORS_REGEX);
      if (grammarDistMatch) {
        grammarDistLines.push(grammarDistMatch[1].trim());
        activeSection = "grammarDist";
        continue;
      }

      const vocabBankMatch = line.match(BULK_VOCAB_BANK_REGEX);
      if (vocabBankMatch) {
        vocabBankLines.push(vocabBankMatch[1].trim());
        activeSection = "vocabBank";
        continue;
      }

      const grammarBankMatch = line.match(BULK_GRAMMAR_BANK_REGEX);
      if (grammarBankMatch) {
        grammarBankLines.push(grammarBankMatch[1].trim());
        activeSection = "grammarBank";
        continue;
      }

      const bankMatch = line.match(BULK_BANK_META_REGEX);
      if (bankMatch) {
        bankLines.push(bankMatch[1].trim());
        activeSection = "bank";
        continue;
      }

      const distMatch = line.match(BULK_DISTRACTORS_META_REGEX);
      if (distMatch) {
        distractorLines.push(distMatch[1].trim());
        activeSection = "distractors";
        continue;
      }

      const ansMatch = line.match(BULK_ANSWER_META_REGEX);
      if (ansMatch) {
        if (ansMatch[1]?.trim()) {
          answerRawLines.push(ansMatch[1].trim());
        }
        activeSection = "answer";
        continue;
      }

      const expMatch = line.match(BULK_EXPLANATION_META_REGEX);
      if (expMatch) {
        explanationLines.push(expMatch[1].trim());
        activeSection = "explanation";
        continue;
      }

      if (activeSection === "bank") bankLines.push(line);
      else if (activeSection === "vocabBank") vocabBankLines.push(line);
      else if (activeSection === "grammarBank") grammarBankLines.push(line);
      else if (activeSection === "distractors") distractorLines.push(line);
      else if (activeSection === "vocabDist") vocabDistLines.push(line);
      else if (activeSection === "grammarDist") grammarDistLines.push(line);
      else if (activeSection === "answer") answerRawLines.push(line);
      else if (activeSection === "explanation") explanationLines.push(line);
    }

    const parsedCloze = parseClozePrompt(questionLine);
    if (!questionLine || parsedCloze.blanks.length === 0) {
      return {
        question: null,
        errors: [
          `${displayLabel} (Cloze) must contain at least one blank such as 【① ___】 or ② ___.`,
        ],
      };
    }

    const parsedAnswers = answerRawLines
      .flatMap((line) => line.split(/[|｜]/))
      .map((part) => stripClozeAnswerPrefix(part))
      .filter(Boolean);

    if (parsedAnswers.length !== parsedCloze.blanks.length) {
      return {
        question: null,
        errors: [
          `${displayLabel} (Cloze) has ${parsedCloze.blanks.length} blank(s) in passage but ${parsedAnswers.length} answer(s) in "Answer: ...".`,
        ],
      };
    }

    const splitPipe = (lines: string[]) =>
      lines
        .flatMap((line) => line.split(/[|｜]/))
        .map((w) => w.trim())
        .filter(Boolean);

    const bankFromLine = splitPipe(bankLines);
    const distractorsFromLine = splitPipe(distractorLines);
    const vocabBankFromLine = splitPipe(vocabBankLines);
    const grammarBankFromLine = splitPipe(grammarBankLines);
    const vocabDistFromLine = splitPipe(vocabDistLines);
    const grammarDistFromLine = splitPipe(grammarDistLines);

    const hasCategorizedLines =
      vocabBankFromLine.length > 0 ||
      grammarBankFromLine.length > 0 ||
      vocabDistFromLine.length > 0 ||
      grammarDistFromLine.length > 0;

    const vocabAnswers: string[] = [];
    const grammarAnswers: string[] = [];
    parsedAnswers.forEach((ans, idx) => {
      if (parsedCloze.blanks[idx]?.kind === "vocab") vocabAnswers.push(ans);
      else grammarAnswers.push(ans);
    });

    let vocabBank: string[] | undefined;
    let grammarBank: string[] | undefined;
    let wordBank: string[];

    if (
      hasCategorizedLines ||
      (bankFromLine.length === 0 && distractorsFromLine.length === 0)
    ) {
      vocabBank = ensureClozeWordBankIncludesAnswers(vocabAnswers, [
        ...vocabBankFromLine,
        ...vocabDistFromLine,
      ]);
      grammarBank = ensureClozeWordBankIncludesAnswers(grammarAnswers, [
        ...grammarBankFromLine,
        ...grammarDistFromLine,
      ]);
      wordBank = [...vocabBank, ...grammarBank];
    } else {
      const resolved = resolveClozeWordBanks(questionLine, parsedAnswers, {
        bank: [...bankFromLine, ...distractorsFromLine],
      });
      wordBank = [
        ...resolved.vocabBank,
        ...resolved.grammarBank,
        ...resolved.sharedBank,
      ];
      if (resolved.sharedBank.length === 0) {
        vocabBank = resolved.vocabBank;
        grammarBank = resolved.grammarBank;
      }
    }

    return {
      question: {
        questionType: "CLOZE_DRAG",
        questionText: finalQuestionText,
        wordBank,
        vocabBank,
        grammarBank,
        correctAnswer: serializeClozeAnswers(parsedAnswers),
        isCritical,
        includeInFinal,
        explanation: explanationLines.join("\n").trim() || undefined,
        difficulty,
        image: finalImage,
        audio: finalAudio,
        groupId: groupContext?.groupId,
        groupTitle: groupContext?.groupTitle,
        hasCode,
      },
      errors: [],
    };
  }

  if (questionType === "STAR_ORDER") {
    const options: Partial<QuizOptionsMap> = {};
    let rawOrderAnswer = "";
    const explanationLines: string[] = [];
    let lastSection: "option" | "explanation" | null = null;
    let lastOptionKey: QuizOptionKey | null = null;

    for (const raw of bodyLinesRaw) {
      const line = raw.trim();

      const answerLineMatch = line.match(BULK_ANSWER_META_REGEX);
      if (answerLineMatch && answerLineMatch[1]?.trim()) {
        rawOrderAnswer = answerLineMatch[1].trim();
        lastSection = null;
        continue;
      }

      const explanationMatch = line.match(BULK_EXPLANATION_META_REGEX);
      if (explanationMatch) {
        explanationLines.push(explanationMatch[1].trim());
        lastSection = "explanation";
        continue;
      }

      const optMatch = line.match(BULK_OPTION_LINE_REGEX);
      if (optMatch) {
        const key = optMatch[2].toUpperCase() as QuizOptionKey;
        options[key] = optMatch[4].trim();
        lastSection = "option";
        lastOptionKey = key;
        continue;
      }

      const parenOptMatch = line.match(BULK_PAREN_OPTION_REGEX);
      if (parenOptMatch) {
        const key = parenOptMatch[2].toUpperCase() as QuizOptionKey;
        options[key] = parenOptMatch[3].trim();
        lastSection = "option";
        lastOptionKey = key;
        continue;
      }

      if (lastSection === "option" && lastOptionKey && line) {
        options[lastOptionKey] = `${options[lastOptionKey] ?? ""} ${line}`.trim();
      } else if (lastSection === "explanation" && line) {
        explanationLines.push(line);
      }
    }

    if (!rawOrderAnswer) {
      rawOrderAnswer =
        (sourceNumber !== null ? answerMap.get(sourceNumber) : undefined) ??
        answerMap.get(seqIndex) ??
        "";
    }

    const normalizedOrder = normalizeStarOrderAnswer(rawOrderAnswer);
    if (
      !questionLine ||
      !options.A ||
      !options.B ||
      !options.C ||
      !options.D ||
      !normalizedOrder
    ) {
      return {
        question: null,
        errors: [
          `${displayLabel} must include options A-D and a 4-letter order in "Answer: ..." (e.g. Answer: B A D C).`,
        ],
      };
    }

    return {
      question: {
        questionType: "STAR_ORDER",
        questionText: finalQuestionText,
        options: options as QuizOptionsMap,
        correctAnswer: normalizedOrder,
        isCritical,
        includeInFinal,
        explanation: explanationLines.join("\n").trim() || undefined,
        difficulty,
        image: finalImage,
        audio: finalAudio,
        groupId: groupContext?.groupId,
        groupTitle: groupContext?.groupTitle,
        hasCode,
      },
      errors: [],
    };
  }

  if (questionType !== "MULTIPLE_CHOICE") {
    let targetAnswer = "";
    const explanationLines: string[] = [];
    let inExplanation = false;

    for (const raw of bodyLinesRaw) {
      const line = raw.trim();
      const ansMatch = line.match(BULK_ANSWER_META_REGEX);
      if (ansMatch && ansMatch[1]?.trim()) {
        inExplanation = false;
        targetAnswer = ansMatch[1].trim();
        continue;
      }
      const expMatch = line.match(BULK_EXPLANATION_META_REGEX);
      if (expMatch) {
        inExplanation = true;
        explanationLines.push(expMatch[1].trim());
        continue;
      }
      if (inExplanation && line) {
        explanationLines.push(line);
      }
    }

    if (!questionLine || !targetAnswer) {
      return {
        question: null,
        errors: [
          `${displayLabel} requires a question line and "Answer: ...".`,
        ],
      };
    }

    return {
      question: {
        questionType,
        questionText: finalQuestionText,
        correctAnswer: targetAnswer,
        isCritical,
        includeInFinal,
        explanation: explanationLines.join("\n").trim() || undefined,
        difficulty,
        image: finalImage,
        audio: finalAudio,
        groupId: groupContext?.groupId,
        groupTitle: groupContext?.groupTitle,
        hasCode,
      },
      errors: [],
    };
  }

  const options: Partial<QuizOptionsMap> = {};
  let correctAnswer: QuizOptionKey | null = null;
  const explanationLines: string[] = [];
  let lastSection: "option" | "explanation" | null = null;
  let lastOptionKey: QuizOptionKey | null = null;

  for (const raw of bodyLinesRaw) {
    const line = raw.trim();

    const answerLineMatch = line.match(
      /^(?:Answer|Correct(?:\s+Answer)?|Đáp\s*án)\s*[:=]\s*([ABCD])\b/i
    );
    if (answerLineMatch) {
      correctAnswer = answerLineMatch[1].toUpperCase() as QuizOptionKey;
      lastSection = null;
      continue;
    }

    const explanationMatch = line.match(BULK_EXPLANATION_META_REGEX);
    if (explanationMatch) {
      explanationLines.push(explanationMatch[1].trim());
      lastSection = "explanation";
      continue;
    }

    const optMatch = line.match(BULK_OPTION_LINE_REGEX);
    if (optMatch) {
      const isStarred = Boolean(optMatch[1] || optMatch[3]);
      const key = optMatch[2].toUpperCase() as QuizOptionKey;
      options[key] = optMatch[4].trim();
      if (isStarred) correctAnswer = key;
      lastSection = "option";
      lastOptionKey = key;
      continue;
    }

    const parenOptMatch = line.match(BULK_PAREN_OPTION_REGEX);
    if (parenOptMatch) {
      const isStarred = Boolean(parenOptMatch[1]);
      const key = parenOptMatch[2].toUpperCase() as QuizOptionKey;
      options[key] = parenOptMatch[3].trim();
      if (isStarred) correctAnswer = key;
      lastSection = "option";
      lastOptionKey = key;
      continue;
    }

    if (lastSection === "option" && lastOptionKey && line) {
      options[lastOptionKey] = `${options[lastOptionKey] ?? ""} ${line}`.trim();
    } else if (lastSection === "explanation" && line) {
      explanationLines.push(line);
    }
  }

  if (!correctAnswer) {
    const mappedAns =
      (sourceNumber !== null ? answerMap.get(sourceNumber) : undefined) ??
      answerMap.get(seqIndex);
    if (mappedAns && /^[ABCD]$/.test(mappedAns)) {
      correctAnswer = mappedAns as QuizOptionKey;
    }
  }

  if (
    !questionLine ||
    !options.A ||
    !options.B ||
    !options.C ||
    !options.D ||
    !correctAnswer
  ) {
    return {
      question: null,
      errors: [
        `${displayLabel} must include options A-D and mark the correct option with * (e.g. *B. ...) or in [Answers].`,
      ],
    };
  }

  return {
    question: {
      questionType: "MULTIPLE_CHOICE",
      questionText: finalQuestionText,
      options: options as QuizOptionsMap,
      correctAnswer,
      isCritical,
      includeInFinal,
      explanation: explanationLines.join("\n").trim() || undefined,
      difficulty,
      image: finalImage,
      audio: finalAudio,
      groupId: groupContext?.groupId,
      groupTitle: groupContext?.groupTitle,
      hasCode,
    },
    errors: [],
  };
}

export function parseBulkQuizQuestions(
  rawText: string,
  defaultDifficulty: QuizDifficultyLevel = "Medium",
  defaultQuestionType: QuestionType = "MULTIPLE_CHOICE",
  assets: BulkImportAssets = {}
): { questions: ParsedBulkQuestion[]; errors: string[]; groupCount: number } {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { questions: [], errors: ["Input is empty."], groupCount: 0 };
  }

  if (/^\[\s*(\{|\])/.test(trimmed)) {
    try {
      const parsed = JSON.parse(trimmed);
      if (!Array.isArray(parsed)) {
        return {
          questions: [],
          errors: ["JSON input must be an array."],
          groupCount: 0,
        };
      }
      const questions: ParsedBulkQuestion[] = [];
      const errors: string[] = [];

      parsed.forEach((item, idx) => {
        const qText = String(item?.questionText ?? "").trim();
        const qType = normalizeBulkQuestionType(
          item?.questionType,
          defaultQuestionType
        );
        const opts = normalizeQuizOptions(item?.options);
        const rawAnsField = item?.correctAnswer;
        const ansRaw = String(rawAnsField ?? "").trim();
        const isCritical = Boolean(item?.isCritical);
        const includeInFinal = Boolean(item?.includeInFinal);
        const explanation = item?.explanation
          ? String(item.explanation).trim()
          : undefined;
        const diffRaw = String(item?.difficulty ?? defaultDifficulty).trim();
        const diff: QuizDifficultyLevel = QUIZ_DIFFICULTIES.includes(
          diffRaw as QuizDifficultyLevel
        )
          ? (diffRaw as QuizDifficultyLevel)
          : defaultDifficulty;
        const drawioRaw = String(item?.drawio ?? "").trim();
        const imageWidth = clampQuestionImageWidth(item?.imageWidth);
        let image: QuestionImage | undefined =
          normalizeQuestionImage(item?.image) ?? undefined;
        let audio: QuestionAudio | undefined =
          normalizeQuestionAudio(item?.audio) ?? undefined;
        if (!audio && typeof item?.audio === "string" && item.audio.trim()) {
          const refKey =
            assets.audioKeyByName?.[normalizeAssetName(item.audio)] ??
            undefined;
          if (refKey) audio = { key: refKey, title: item.audio.trim() };
        }
        if (!image && drawioRaw) {
          const drawioXml =
            extractDrawioXml(drawioRaw) ??
            assets.drawioByName?.[normalizeAssetName(drawioRaw)] ??
            null;
          if (!drawioXml) {
            errors.push(`JSON item #${idx + 1} has invalid drawio code.`);
            return;
          }
          if (drawioXml.length > DRAWIO_XML_MAX_LENGTH) {
            errors.push(
              `JSON item #${idx + 1} has drawio code that is too large.`
            );
            return;
          }
          image = toDrawioImage(drawioXml, imageWidth);
        }

        const hasCode = qText.includes(CODE_FENCE);

        if (qType === "MULTIPLE_CHOICE") {
          const ansKey = ansRaw.toUpperCase() as QuizOptionKey;
          if (
            !qText ||
            !opts.A ||
            !opts.B ||
            !opts.C ||
            !opts.D ||
            !QUIZ_OPTION_KEYS.includes(ansKey)
          ) {
            errors.push(
              `JSON item #${idx + 1} is missing question text, options A-D, or valid correctAnswer.`
            );
          } else {
            questions.push({
              questionType: "MULTIPLE_CHOICE",
              questionText: qText,
              options: opts,
              correctAnswer: ansKey,
              isCritical,
              includeInFinal,
              explanation: explanation || undefined,
              difficulty: diff,
              image,
              audio,
              hasCode,
            });
          }
        } else if (qType === "STAR_ORDER") {
          const normOrder = normalizeStarOrderAnswer(ansRaw);
          if (
            !qText ||
            !opts.A ||
            !opts.B ||
            !opts.C ||
            !opts.D ||
            !normOrder
          ) {
            errors.push(
              `JSON item #${idx + 1} (STAR_ORDER) requires questionText, options A-D, and a 4-letter correctAnswer (e.g. "DABC").`
            );
          } else {
            questions.push({
              questionType: "STAR_ORDER",
              questionText: qText,
              options: opts,
              correctAnswer: normOrder,
              isCritical,
              includeInFinal,
              explanation: explanation || undefined,
              difficulty: diff,
              image,
              audio,
              hasCode,
            });
          }
        } else if (qType === "CLOZE_DRAG") {
          const parsedCloze = parseClozePrompt(qText);
          const clozeAns = normalizeClozeAnswers(rawAnsField);
          const toCleanList = (v: unknown) =>
            Array.isArray(v)
              ? v.map((w: unknown) => String(w ?? "").trim()).filter(Boolean)
              : [];

          const rawBank = toCleanList(item?.wordBank).length
            ? toCleanList(item?.wordBank)
            : toCleanList(item?.options?.bank);
          const rawDistractors = toCleanList(item?.distractors);
          const rawVocabBank = toCleanList(item?.vocabBank).length
            ? toCleanList(item?.vocabBank)
            : toCleanList(item?.options?.vocabBank);
          const rawGrammarBank = toCleanList(item?.grammarBank).length
            ? toCleanList(item?.grammarBank)
            : toCleanList(item?.options?.grammarBank);
          const rawVocabDist = toCleanList(item?.vocabDistractors);
          const rawGrammarDist = toCleanList(item?.grammarDistractors);
          const hasSplitJson =
            Array.isArray(item?.vocabBank) ||
            Array.isArray(item?.grammarBank) ||
            Array.isArray(item?.options?.vocabBank) ||
            Array.isArray(item?.options?.grammarBank) ||
            rawVocabDist.length > 0 ||
            rawGrammarDist.length > 0;

          if (
            !qText ||
            parsedCloze.blanks.length === 0 ||
            clozeAns.length !== parsedCloze.blanks.length
          ) {
            errors.push(
              `JSON item #${idx + 1} (CLOZE_DRAG) requires passage blanks matching correctAnswer length.`
            );
          } else {
            const resolved = hasSplitJson
              ? resolveClozeWordBanks(qText, clozeAns, {
                  vocabBank: [...rawVocabBank, ...rawVocabDist],
                  grammarBank: [...rawGrammarBank, ...rawGrammarDist],
                })
              : resolveClozeWordBanks(qText, clozeAns, {
                  bank:
                    rawBank.length > 0
                      ? [...rawBank, ...rawDistractors]
                      : [...clozeAns, ...rawDistractors],
                });

            questions.push({
              questionType: "CLOZE_DRAG",
              questionText: qText,
              wordBank: [
                ...resolved.vocabBank,
                ...resolved.grammarBank,
                ...resolved.sharedBank,
              ],
              ...(resolved.sharedBank.length === 0
                ? {
                    vocabBank: resolved.vocabBank,
                    grammarBank: resolved.grammarBank,
                  }
                : {}),
              correctAnswer: serializeClozeAnswers(clozeAns),
              isCritical,
              includeInFinal,
              explanation: explanation || undefined,
              difficulty: diff,
              image,
              audio,
              hasCode,
            });
          }
        } else {
          if (!qText || !ansRaw) {
            errors.push(
              `JSON item #${idx + 1} is missing questionText or correctAnswer.`
            );
          } else {
            questions.push({
              questionType: qType,
              questionText: qText,
              correctAnswer: ansRaw,
              isCritical,
              includeInFinal,
              explanation: explanation || undefined,
              difficulty: diff,
              image,
              audio,
              hasCode,
            });
          }
        }
      });

      return { questions, errors, groupCount: 0 };
    } catch {
      return { questions: [], errors: ["Invalid JSON format."], groupCount: 0 };
    }
  }

  const normalized = trimmed.replace(/\r\n?/g, "\n");
  const { text: withoutXml, diagrams } = extractBulkDiagrams(normalized);
  if (/<\/?(?:mxfile|mxGraphModel|mxCell)\b/i.test(withoutXml)) {
    return {
      questions: [],
      errors: [
        "Drawio code is incomplete. Paste everything from <mxfile> to </mxfile> (or <mxGraphModel> to </mxGraphModel>).",
      ],
      groupCount: 0,
    };
  }

  const { cleanedText, answerMap } = extractAnswerKeyBlock(withoutXml);

  const segments: Array<
    | { kind: "plain"; text: string }
    | {
        kind: "group";
        title: string;
        difficulty: QuizDifficultyLevel;
        text: string;
      }
  > = [];
  const errors: string[] = [];

  {
    const lines = cleanedText.split("\n");
    let buffer: string[] = [];
    let inGroup = false;
    let groupTitle = "";
    let groupDifficulty: QuizDifficultyLevel = defaultDifficulty;
    let inCode = false;

    const flushPlain = () => {
      const joined = buffer.join("\n").trim();
      if (joined) segments.push({ kind: "plain", text: joined });
      buffer = [];
    };

    for (const line of lines) {
      const lineTrimmed = line.trim();

      if (lineTrimmed.startsWith(CODE_FENCE)) {
        inCode = !inCode;
        buffer.push(line);
        continue;
      }

      if (!inCode) {
        const groupOpen = lineTrimmed.match(
          /^\[(Group|Reading|Listening)(?:\s*:\s*([^\]]+))?\](?:\[(Easy|Medium|Hard)\])?$/i
        );
        if (groupOpen) {
          if (inGroup) {
            errors.push("Nested [Group]/[Reading]/[Listening] blocks are not supported.");
            continue;
          }
          flushPlain();
          inGroup = true;
          const kindLabel = groupOpen[1];
          groupTitle =
            (groupOpen[2] ?? "").trim() ||
            (/^reading$/i.test(kindLabel)
              ? "Reading Passage"
              : /^listening$/i.test(kindLabel)
              ? "Listening Section"
              : "");
          const diffTag = groupOpen[3];
          groupDifficulty = diffTag
            ? ((diffTag.charAt(0).toUpperCase() +
                diffTag.slice(1).toLowerCase()) as QuizDifficultyLevel)
            : defaultDifficulty;
          continue;
        }

        if (/^\[\/(?:Group|Reading|Listening)\]$/i.test(lineTrimmed)) {
          if (!inGroup) {
            errors.push("Found closing group tag without matching [Group]/[Reading]/[Listening].");
            continue;
          }
          segments.push({
            kind: "group",
            title: groupTitle,
            difficulty: groupDifficulty,
            text: buffer.join("\n").trim(),
          });
          buffer = [];
          inGroup = false;
          groupTitle = "";
          groupDifficulty = defaultDifficulty;
          continue;
        }
      }

      buffer.push(line);
    }

    if (inGroup) {
      errors.push("Unclosed [Group] block (missing [/Group]).");
    } else {
      flushPlain();
    }
  }

  const questions: ParsedBulkQuestion[] = [];
  let groupCount = 0;
  let seqIndex = 0;

  for (const seg of segments) {
    if (seg.kind === "plain") {
      const { blocks, errors: splitErrs } = splitQuestionBlocks(seg.text);
      errors.push(...splitErrs);
      for (const blockLines of blocks) {
        seqIndex++;
        const { question, errors: qErrs } = parseSingleBulkQuestion({
          lines: blockLines,
          seqIndex,
          defaultDifficulty,
          defaultQuestionType,
          diagrams,
          assets,
          answerMap,
        });
        errors.push(...qErrs);
        if (question) questions.push(question);
      }
      continue;
    }

    groupCount++;
    const groupId = `group-${groupCount}`;
    const groupLabel = seg.title ? `Group "${seg.title}"` : `Group #${groupCount}`;

    const segLines = seg.text.split("\n");
    let sepIndex = -1;
    {
      let inCode = false;
      for (let i = 0; i < segLines.length; i++) {
        const t = segLines[i].trim();
        if (t.startsWith(CODE_FENCE)) {
          inCode = !inCode;
          continue;
        }
        if (!inCode && /^[-=]{3,}$/.test(t)) {
          sepIndex = i;
          break;
        }
      }
    }

    let headerLines: string[] = [];
    let questionBlocks: string[][] = [];

    if (sepIndex !== -1) {
      headerLines = segLines.slice(0, sepIndex);
      const bodyText = segLines.slice(sepIndex + 1).join("\n").trim();
      const { blocks, errors: splitErrs } = splitQuestionBlocks(bodyText);
      errors.push(...splitErrs);
      questionBlocks = blocks;
    } else {
      const { blocks, errors: splitErrs } = splitQuestionBlocks(seg.text);
      errors.push(...splitErrs);
      let foundFirstQuestion = false;
      for (const blockLines of blocks) {
        if (!foundFirstQuestion && !blockHasQuestionBody(blockLines)) {
          if (headerLines.length > 0) headerLines.push("");
          headerLines.push(...blockLines);
        } else {
          foundFirstQuestion = true;
          questionBlocks.push(blockLines);
        }
      }
    }

    if (questionBlocks.length === 0) {
      errors.push(`${groupLabel} has no questions inside.`);
      continue;
    }

    const {
      contextText,
      sharedImage,
      sharedAudio,
      errors: headerErrs,
    } = parseGroupHeader(headerLines, seg.title, diagrams, assets, groupLabel);
    errors.push(...headerErrs);

    for (const blockLines of questionBlocks) {
      seqIndex++;
      const { question, errors: qErrs } = parseSingleBulkQuestion({
        lines: blockLines,
        seqIndex,
        defaultDifficulty: seg.difficulty,
        defaultQuestionType,
        diagrams,
        assets,
        answerMap,
        groupContext: {
          groupId,
          groupTitle: seg.title,
          contextText,
          sharedImage,
          sharedAudio,
        },
      });
      errors.push(...qErrs);
      if (question) questions.push(question);
    }
  }

  return { questions, errors, groupCount };
}

export const DEMO_QUIZLET_IMPORT_SAMPLE = `[Easy] Which principle does a Stack data structure follow?
*A. LIFO (Last In, First Out)
B. FIFO (First In, First Out)
C. Random index access
D. Priority-based ordering
Explanation: A Stack inserts and removes elements from the top, meaning the last pushed item is popped first (LIFO).

[Easy] What is the time complexity of accessing an element by index in an Array?
A. O(n)
*B. O(1)
C. O(log n)
D. O(n log n)
Explanation: Arrays store elements in contiguous memory, so calculating an element's address by index takes constant time O(1).

[Easy] Which principle does a Queue data structure follow?
A. LIFO
*B. FIFO (First In, First Out)
C. Divide and Conquer
D. Depth-first traversal
Explanation: Elements enter at the rear and leave from the front in the exact order they arrived (FIFO).

[Easy] What precondition is required before running Binary Search on an array?
*A. The array must be sorted
B. The array size must be a power of 2
C. All elements must be positive
D. The array must be stored as a linked list
Explanation: Binary Search halves the search space by comparing with the middle element, which only works when elements are sorted.

[Easy] Which operation adds a new element to the top of a Stack?
A. Pop
B. Peek
*C. Push
D. Dequeue
Explanation: Push inserts an item onto the top of the stack, whereas Pop removes the top item.

[Easy] At most how many direct children can a node in a Binary Tree have?
A. 1
*B. 2
C. 3
D. Unlimited
Explanation: By definition, every node in a binary tree has at most two children: a left child and a right child.

[Medium] What is the average time complexity of Merge Sort?
A. O(n)
B. O(n^2)
*C. O(n log n)
D. O(2^n)
Explanation: Merge Sort recursively divides the array into log(n) levels and merges n elements per level, giving O(n log n).

[Medium] Which auxiliary data structure is standardly used in Breadth-First Search (BFS)?
A. Stack
*B. Queue
C. Binary Search Tree
D. Disjoint Set
Explanation: BFS explores vertices level by level using a FIFO Queue so closer nodes are visited before deeper ones.

[Medium] What occurs in a Hash Table when two distinct keys hash to the same bucket index?
A. Deadlock
B. Stack overflow
*C. Collision
D. Starvation
Explanation: Two unequal keys mapping to the same hash index is called a hash collision, resolved via chaining or open addressing.

[Medium] What does an In-order traversal of a Binary Search Tree (BST) produce?
*A. Keys in non-decreasing sorted order
B. Keys in reverse sorted order
C. Level-by-level keys from root
D. Leaf nodes before internal nodes
Explanation: Visiting Left -> Node -> Right in a BST visits all smaller keys before the node and all larger keys after it.

[Hard] What is the worst-case time complexity of QuickSort when the smallest element is always chosen as pivot on a sorted array?
A. O(n log n)
B. O(n)
*C. O(n^2)
D. O(log n)
Explanation: Unbalanced partitions of size 0 and n-1 create n recursive levels each scanning O(n) items, resulting in O(n^2).

[Hard] Under which condition can Dijkstra's shortest-path algorithm fail to produce correct distances?
A. When the graph contains cycles
*B. When the graph contains negative-weight edges
C. When the graph is directed
D. When the graph is disconnected
Explanation: Dijkstra greedily finalizes the minimum-distance vertex assuming future edge weights cannot reduce an already-settled path.

[Hard] In an AVL tree, the balance factor (height(left) - height(right)) of every node must remain in which set?
*A. {-1, 0, 1}
B. {0, 1, 2}
C. {-2, -1, 0, 1, 2}
D. {0}
Explanation: AVL trees enforce strict height balance where left and right subtree heights differ by at most 1, triggering rotations otherwise.

[Hard] What is the standard auxiliary space complexity of top-down Merge Sort on an array of n elements?
A. O(1)
B. O(log n)
*C. O(n)
D. O(n^2)
Explanation: Merging two sorted halves requires a temporary buffer proportional to n elements (plus O(log n) recursion stack), totaling O(n).`;

export const DEMO_HANDWRITING_IMPORT_SAMPLE = `[Easy] 「にほん」がすきです。
Answer: 日本
Explanation: 「にほん」 means Japan and is written in Kanji as 日本.

[Easy][Critical] 「みず」をのみます。
Answer: 水
Explanation: 「みず」 (water) corresponds to the Kanji 水.

[Medium] まいにち「がっこう」へいきます。
Answer: 学校
Explanation: 「がっこう」 (school) is written as 学校.

[Hard] 「としょかん」でほんをよみます。
Answer: 図書館
Explanation: 「としょかん」 (library) consists of three Kanji: 図書館.`;

export const DEMO_TEXT_INPUT_IMPORT_SAMPLE = `[Easy] What is the HTTP status code for "Not Found"?
Answer: 404
Explanation: Status code 404 indicates that the requested resource could not be found on the server.

[Easy][Critical] What does the acronym CPU stand for?
Answer: Central Processing Unit|central processing unit
Explanation: Multiple accepted variants can be separated by "|".

[Medium] Which command initializes a new Git repository in the current folder?
Answer: git init
Explanation: "git init" creates a new .git directory in the working tree.

[Hard] In Big-O notation, what is the average lookup time complexity in a Hash Table?
Answer: O(1)|O(1) time
Explanation: Direct bucket hashing gives constant O(1) expected lookup time.`;

export const DEMO_MIXED_IMPORT_SAMPLE = `[Easy][MCQ] Which keyword declares a block-scoped constant in JavaScript?
A. var
B. let
*C. const
D. static
Explanation: "const" declares a block-scoped read-only reference.

[Medium][MCQ] Which data structure operates in FIFO order?
A. Stack
*B. Queue
C. Binary Heap
D. Trie
Explanation: A Queue removes elements in the order they were added (First In, First Out).

[Easy][Handwriting] 「やま」にのぼります。
Answer: 山
Explanation: 「やま」 (mountain) is written as 山.

[Hard][Handwriting][Critical] 「せんせい」にしつもんします。
Answer: 先生
Explanation: 「せんせい」 (teacher) is written in Kanji as 先生.

[Easy][Text Input] What is the binary representation of decimal 5?
Answer: 101|0101
Explanation: 5 = 4 + 1 = 101 in base 2.

[Medium][Text Input][Critical] Which SQL clause filters grouped aggregate results?
Answer: HAVING|having
Explanation: HAVING filters groups created by GROUP BY, whereas WHERE filters individual rows.`;

export const DEMO_STAR_ORDER_IMPORT_SAMPLE = `[Easy][Star Order] きのうのテストは ___ ___ ★ ___ なかった。
A. 思った
B. ほど
C. むずかしく
D. あまり
Answer: D A B C
Explanation: あまり + 思った + ほど + むずかしくなかった = It was not as difficult as I thought.

[Medium][Star Order][Critical] この本は ___ ___ ★ ___ います。
A. 書いて
B. で
C. 日本語
D. あり
Answer: C B A D
Explanation: 日本語 + で + 書いて + あります = It is written in Japanese.`;

export const DEMO_CLOZE_DRAG_IMPORT_SAMPLE = `[Hard][Cloze][Final] 私は最近、CMとか町でよく流れている曲が気に【① ___】いる。しかし、あのCMは何の② ___ っけ？メロディーが③ ___ からか、聞くたびにいっしょに歌いたくなる。

現在の情報化社会では、メディアから【④ ___】情報を、さまざまな⑤ ___ から分析することが大切だ。
Vocab: 入って | 流れてくる | 忘れて
Grammar: CMだ | 覚えやすい | 立場
Answers: 入って | CMだ | 覚えやすい | 流れてくる | 立場
Explanation: Key vocabulary blanks 【①】【④】 and grammar blanks ② ③ ⑤.`;

export interface AdaptiveQuizNode {
  id: string;
  title: string;
  isChapterQuiz: boolean;
  chapterTitle: string;
  lessonId: string | null;
  fallbackLessonId: string | null;
  lessonTitle: string;
  unlocked: boolean;
  hardPassed: boolean;
  bestHardScore: number | null;
  fastTrackedToHard: boolean;
  remediatedToEasy?: boolean;
  prerequisiteIds?: string[];
  questionCount?: number;
  questionCounts: {
    total: number;
    Easy: number;
    Medium: number;
    Hard: number;
  };
  attempts: {
    id: string;
    score: number;
    passed: boolean;
  }[];
}

export interface AdaptiveRecommendation {
  type: "remediation" | "continue" | "chapter_final" | "reinforce" | "completed";
  quizId: string | null;
  quizTitle: string | null;
  lessonId: string | null;
  lessonTitle: string | null;
  reason: string;
}

export function computeAdaptiveRecommendation(
  quizzes: AdaptiveQuizNode[]
): AdaptiveRecommendation {
  const playable = quizzes.filter((q) => q.questionCounts.total > 0);
  if (playable.length === 0) {
    return {
      type: "completed",
      quizId: null,
      quizTitle: null,
      lessonId: null,
      lessonTitle: null,
      reason: "No active quizzes in this course yet",
    };
  }

  const failedQuiz = playable.find(
    (q) =>
      q.unlocked &&
      !q.hardPassed &&
      q.attempts.length > 0 &&
      !q.attempts[0].passed
  );
  if (failedQuiz) {
    return {
      type: "remediation",
      quizId: failedQuiz.id,
      quizTitle: failedQuiz.title,
      lessonId: failedQuiz.lessonId ?? failedQuiz.fallbackLessonId,
      lessonTitle: failedQuiz.lessonTitle,
      reason:
        "Recent attempt missed target — review lesson material before retrying",
    };
  }

  const nextLessonQuiz = playable.find(
    (q) => q.unlocked && !q.hardPassed && !q.isChapterQuiz
  );
  if (nextLessonQuiz) {
    return {
      type: "continue",
      quizId: nextLessonQuiz.id,
      quizTitle: nextLessonQuiz.title,
      lessonId: nextLessonQuiz.lessonId ?? nextLessonQuiz.fallbackLessonId,
      lessonTitle: nextLessonQuiz.lessonTitle,
      reason: nextLessonQuiz.fastTrackedToHard
        ? "High prerequisite mastery — fast-tracked challenge ready"
        : nextLessonQuiz.remediatedToEasy
        ? "Adaptive scaffolding enabled from prior results"
        : "Next unlocked skill in your mastery path",
    };
  }

  const nextChapterQuiz = playable.find(
    (q) => q.unlocked && !q.hardPassed && q.isChapterQuiz
  );
  if (nextChapterQuiz) {
    return {
      type: "chapter_final",
      quizId: nextChapterQuiz.id,
      quizTitle: nextChapterQuiz.title,
      lessonId: nextChapterQuiz.fallbackLessonId,
      lessonTitle: nextChapterQuiz.chapterTitle,
      reason:
        "All chapter skills mastered — take the Chapter Final Quiz to unlock next chapter",
    };
  }

  const reinforceCandidate = playable
    .filter((q) => q.hardPassed && (q.bestHardScore ?? 10) < 8.5)
    .sort((a, b) => (a.bestHardScore ?? 10) - (b.bestHardScore ?? 10))[0];

  if (reinforceCandidate) {
    return {
      type: "reinforce",
      quizId: reinforceCandidate.id,
      quizTitle: reinforceCandidate.title,
      lessonId:
        reinforceCandidate.lessonId ?? reinforceCandidate.fallbackLessonId,
      lessonTitle: reinforceCandidate.lessonTitle,
      reason: "All skills passed — optional practice to raise mastery score",
    };
  }

  return {
    type: "completed",
    quizId: null,
    quizTitle: null,
    lessonId: null,
    lessonTitle: null,
    reason: "All course skills mastered at high proficiency",
  };
}

export interface SimQuizDescriptor {
  id: string;
  title: string;
  isChapterQuiz: boolean;
  prerequisiteIds: string[];
  questionCount?: number;
  questionCounts: {
    total: number;
    Easy: number;
    Medium: number;
    Hard: number;
  };
}

export interface ProfileStepTrace {
  stepNumber: number;
  quizId: string;
  quizTitle: string;
  isChapterQuiz: boolean;
  attemptNumber: number;
  difficultyUsed: QuizDifficultyLevel;
  quotas: Record<QuizDifficultyLevel, number>;
  simulatedScore: number;
  passed: boolean;
  action: string;
}

export interface ProfileSimulationSummary {
  totalAttempts: number;
  totalQuestions: number;
  easyQuestions: number;
  mediumQuestions: number;
  hardQuestions: number;
  hardRatioPct: number;
  remediationCount: number;
  fastTrackCount: number;
}

export interface LearnerProfileSimulationResult {
  key: "baseline" | "struggling" | "advanced";
  label: string;
  summary: ProfileSimulationSummary;
  steps: ProfileStepTrace[];
}

export interface CourseProfileSimulation {
  isFallbackDemo: boolean;
  profiles: {
    baseline: LearnerProfileSimulationResult;
    struggling: LearnerProfileSimulationResult;
    advanced: LearnerProfileSimulationResult;
  };
}

const FALLBACK_SIM_QUIZZES: SimQuizDescriptor[] = [
  {
    id: "demo-skill-1",
    title: "Skill 1: Core Foundations",
    isChapterQuiz: false,
    prerequisiteIds: [],
    questionCount: 10,
    questionCounts: { total: 10, Easy: 4, Medium: 4, Hard: 2 },
  },
  {
    id: "demo-skill-2",
    title: "Skill 2: Applied Practice",
    isChapterQuiz: false,
    prerequisiteIds: ["demo-skill-1"],
    questionCount: 10,
    questionCounts: { total: 10, Easy: 4, Medium: 4, Hard: 2 },
  },
  {
    id: "demo-chapter-final",
    title: "Chapter Final Assessment",
    isChapterQuiz: true,
    prerequisiteIds: ["demo-skill-1", "demo-skill-2"],
    questionCount: 10,
    questionCounts: { total: 10, Easy: 4, Medium: 4, Hard: 2 },
  },
];

function summarizeProfileSteps(
  key: "baseline" | "struggling" | "advanced",
  label: string,
  steps: ProfileStepTrace[],
  remediationCount: number,
  fastTrackCount: number
): LearnerProfileSimulationResult {
  let totalQuestions = 0;
  let easyQuestions = 0;
  let mediumQuestions = 0;
  let hardQuestions = 0;

  for (const s of steps) {
    easyQuestions += s.quotas.Easy;
    mediumQuestions += s.quotas.Medium;
    hardQuestions += s.quotas.Hard;
    totalQuestions += s.quotas.Easy + s.quotas.Medium + s.quotas.Hard;
  }

  return {
    key,
    label,
    summary: {
      totalAttempts: steps.length,
      totalQuestions,
      easyQuestions,
      mediumQuestions,
      hardQuestions,
      hardRatioPct:
        totalQuestions > 0 ? Math.round((hardQuestions / totalQuestions) * 100) : 0,
      remediationCount,
      fastTrackCount,
    },
    steps,
  };
}

export function simulateLearnerProfiles(
  quizzes: SimQuizDescriptor[]
): CourseProfileSimulation {
  const playable = quizzes.filter((q) => q.questionCounts.total > 0);
  const isFallbackDemo = playable.length === 0;
  const sourceQuizzes = isFallbackDemo ? FALLBACK_SIM_QUIZZES : playable;
  const orderedQuizzes = computeTopologicalTiers(sourceQuizzes).flat();

  const baselineSteps: ProfileStepTrace[] = orderedQuizzes.map((q, idx) => {
    const qTotal = Math.max(
      1,
      Math.min(q.questionCount ?? 10, q.questionCounts.total)
    );
    const quotas = computeDifficultyQuotas(qTotal, "Medium");
    return {
      stepNumber: idx + 1,
      quizId: q.id,
      quizTitle: q.title,
      isChapterQuiz: q.isChapterQuiz,
      attemptNumber: 1,
      difficultyUsed: "Medium",
      quotas,
      simulatedScore: 7.0,
      passed: true,
      action: "Fixed Medium Mix",
    };
  });

  const strugglingMastery = new Map<string, MasterySnapshot>();
  const strugglingSteps: ProfileStepTrace[] = [];
  let remediationCount = 0;

  for (const q of orderedQuizzes) {
    const qTotal = Math.max(
      1,
      Math.min(q.questionCount ?? 10, q.questionCounts.total)
    );
    const resolved = resolveActiveDifficulty(
      q.prerequisiteIds,
      strugglingMastery.get(q.id),
      strugglingMastery
    );

    if (resolved.remediatedToEasy) {
      remediationCount += 1;
      const easyQuotas = computeDifficultyQuotas(qTotal, "Easy");
      const score = q.isChapterQuiz ? 7.2 : 6.8;
      const transition = evaluateAdaptiveTransition({
        attemptedDifficulty: "Easy",
        score,
        isChapterQuiz: q.isChapterQuiz,
        passedOverride: true,
        prevMastery: null,
      });
      strugglingMastery.set(q.id, {
        currentDifficulty: transition.nextDifficulty,
        easyPassed: transition.easyPassed,
        mediumPassed: transition.mediumPassed,
        hardPassed: transition.hardPassed,
        bestHardScore: transition.bestHardScore,
      });
      strugglingSteps.push({
        stepNumber: strugglingSteps.length + 1,
        quizId: q.id,
        quizTitle: q.title,
        isChapterQuiz: q.isChapterQuiz,
        attemptNumber: 1,
        difficultyUsed: "Easy",
        quotas: easyQuotas,
        simulatedScore: score,
        passed: true,
        action: "Auto-Scaffolded -> Easy Mix",
      });
    } else {
      const initialQuotas = computeDifficultyQuotas(qTotal, resolved.difficulty);
      const failScore = 3.5;
      const failTransition = evaluateAdaptiveTransition({
        attemptedDifficulty: resolved.difficulty,
        score: failScore,
        isChapterQuiz: q.isChapterQuiz,
        passedOverride: false,
        prevMastery: null,
      });
      remediationCount += 1;
      strugglingSteps.push({
        stepNumber: strugglingSteps.length + 1,
        quizId: q.id,
        quizTitle: q.title,
        isChapterQuiz: q.isChapterQuiz,
        attemptNumber: 1,
        difficultyUsed: resolved.difficulty,
        quotas: initialQuotas,
        simulatedScore: failScore,
        passed: false,
        action: "Lesson Review -> Drop to Easy",
      });

      const retryDifficulty = failTransition.nextDifficulty;
      const retryQuotas = computeDifficultyQuotas(qTotal, retryDifficulty);
      const retryScore = q.isChapterQuiz ? 7.0 : 6.0;
      const passTransition = evaluateAdaptiveTransition({
        attemptedDifficulty: retryDifficulty,
        score: retryScore,
        isChapterQuiz: q.isChapterQuiz,
        passedOverride: true,
        prevMastery: failTransition,
      });
      strugglingMastery.set(q.id, {
        currentDifficulty: passTransition.nextDifficulty,
        easyPassed: passTransition.easyPassed,
        mediumPassed: passTransition.mediumPassed,
        hardPassed: passTransition.hardPassed,
        bestHardScore: passTransition.bestHardScore,
      });
      strugglingSteps.push({
        stepNumber: strugglingSteps.length + 1,
        quizId: q.id,
        quizTitle: q.title,
        isChapterQuiz: q.isChapterQuiz,
        attemptNumber: 2,
        difficultyUsed: retryDifficulty,
        quotas: retryQuotas,
        simulatedScore: retryScore,
        passed: true,
        action: "Passed Scaffolded Attempt",
      });
    }
  }

  const advancedMastery = new Map<string, MasterySnapshot>();
  const advancedSteps: ProfileStepTrace[] = [];
  let fastTrackCount = 0;

  for (const q of orderedQuizzes) {
    const qTotal = Math.max(
      1,
      Math.min(q.questionCount ?? 10, q.questionCounts.total)
    );
    const resolved = resolveActiveDifficulty(
      q.prerequisiteIds,
      advancedMastery.get(q.id),
      advancedMastery
    );

    if (resolved.fastTrackedToHard) {
      fastTrackCount += 1;
    }

    const quotas = computeDifficultyQuotas(qTotal, resolved.difficulty);
    const score = resolved.fastTrackedToHard ? 9.2 : 9.5;
    const transition = evaluateAdaptiveTransition({
      attemptedDifficulty: resolved.difficulty,
      score,
      isChapterQuiz: q.isChapterQuiz,
      passedOverride: true,
      prevMastery: null,
    });
    advancedMastery.set(q.id, {
      currentDifficulty: transition.nextDifficulty,
      easyPassed: transition.easyPassed,
      mediumPassed: transition.mediumPassed,
      hardPassed: transition.hardPassed,
      bestHardScore: transition.bestHardScore,
    });

    advancedSteps.push({
      stepNumber: advancedSteps.length + 1,
      quizId: q.id,
      quizTitle: q.title,
      isChapterQuiz: q.isChapterQuiz,
      attemptNumber: 1,
      difficultyUsed: resolved.difficulty,
      quotas,
      simulatedScore: score,
      passed: true,
      action: resolved.fastTrackedToHard
        ? "Fast-Tracked -> Hard Mix"
        : "High Mastery -> Unlock Hard Next",
    });
  }

  return {
    isFallbackDemo,
    profiles: {
      baseline: summarizeProfileSteps(
        "baseline",
        "Static Baseline",
        baselineSteps,
        0,
        0
      ),
      struggling: summarizeProfileSteps(
        "struggling",
        "Profile A — Developing Learner",
        strugglingSteps,
        remediationCount,
        0
      ),
      advanced: summarizeProfileSteps(
        "advanced",
        "Profile B — High-Mastery Learner",
        advancedSteps,
        0,
        fastTrackCount
      ),
    },
  };
}