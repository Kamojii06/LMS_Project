import { validateCharacterStrokeCount } from "./kanji-strokes.ts";

export const QUIZ_DIFFICULTIES = ["Easy", "Medium", "Hard"] as const;
export type QuizDifficultyLevel = (typeof QUIZ_DIFFICULTIES)[number];

export const QUIZ_OPTION_KEYS = ["A", "B", "C", "D"] as const;
export type QuizOptionKey = (typeof QUIZ_OPTION_KEYS)[number];

export const QUESTION_TYPES = [
  "MULTIPLE_CHOICE",
  "HANDWRITING",
  "TEXT_INPUT",
] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

export type QuizOptionsMap = Record<QuizOptionKey, string>;

// 2026-12-24: Optional picture shown below a question. `width` is a percentage
// of the available width so the same size works in the editor and the player.
export type QuestionImage =
  | { kind: "file"; key: string; width: number }
  | { kind: "drawio"; xml: string; width: number };

export const QUIZ_IMAGE_KEY_PREFIX = "quiz/";
export const QUESTION_IMAGE_MIN_WIDTH = 15;
export const QUESTION_IMAGE_MAX_WIDTH = 100;
export const QUESTION_IMAGE_DEFAULT_WIDTH = 60;
export const DRAWIO_XML_MAX_LENGTH = 300_000;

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
      "(?:```[a-z]*\\s*)?(?:<\\?xml[^>]*\\?>\\s*)?" +
      `(${DRAWIO_XML_SOURCE})` +
      "(?:\\s*```)?",
    "gim"
  );
  const replaced = text.replace(pattern, (_match, xml: string) => {
    diagrams.push(xml);
    return `\nDrawio: #${diagrams.length}\n`;
  });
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
  selectedOption?: QuizOptionKey;
  textAnswer?: string;
  correctAnswer: string;
  isCritical?: boolean;
  difficulty?: QuizDifficultyLevel;
  explanation?: string | null;
  image?: QuestionImage | null;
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

      return {
        questionId: String(rec.questionId ?? ""),
        questionType,
        questionText: String(rec.questionText ?? ""),
        options: normalizeQuizOptions(rec.options),
        selectedOption: rec.selectedOption
          ? (String(rec.selectedOption) as QuizOptionKey)
          : questionType === "MULTIPLE_CHOICE"
          ? "A"
          : undefined,
        textAnswer:
          rec.textAnswer !== undefined && rec.textAnswer !== null
            ? String(rec.textAnswer)
            : undefined,
        correctAnswer: String(rec.correctAnswer ?? "A"),
        isCritical: Boolean(rec.isCritical),
        difficulty,
        explanation: rec.explanation ? String(rec.explanation) : null,
        image: normalizeQuestionImage(rec.image),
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

export function sampleAdaptiveQuestions<
  T extends { id: string; difficulty: QuizDifficultyLevel }
>(
  allQuestions: T[],
  targetDifficulty: QuizDifficultyLevel,
  maxTotal: number = TARGET_QUESTIONS_PER_ATTEMPT
): T[] {
  if (allQuestions.length === 0) return [];

  const buckets: Record<QuizDifficultyLevel, T[]> = {
    Easy: shuffleArray(allQuestions.filter((q) => q.difficulty === "Easy")),
    Medium: shuffleArray(allQuestions.filter((q) => q.difficulty === "Medium")),
    Hard: shuffleArray(allQuestions.filter((q) => q.difficulty === "Hard")),
  };

  const quota = computeDifficultyQuotas(maxTotal, targetDifficulty);
  const selectedIds = new Set<string>();
  const selected: T[] = [];

  for (const level of QUIZ_DIFFICULTIES) {
    const takeCount = Math.min(quota[level], buckets[level].length);
    for (let i = 0; i < takeCount; i++) {
      const q = buckets[level][i];
      selected.push(q);
      selectedIds.add(q.id);
    }
  }

  const desiredTotal = Math.min(maxTotal, allQuestions.length);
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

  return shuffleArray(selected);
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

export interface ParsedBulkQuestion {
  questionType: QuestionType;
  questionText: string;
  options?: QuizOptionsMap;
  correctAnswer: string;
  isCritical?: boolean;
  explanation?: string;
  difficulty: QuizDifficultyLevel;
  image?: QuestionImage;
}

function toDrawioImage(xml: string): QuestionImage {
  return { kind: "drawio", xml, width: QUESTION_IMAGE_DEFAULT_WIDTH };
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
  return fallback;
}

export function parseBulkQuizQuestions(
  rawText: string,
  defaultDifficulty: QuizDifficultyLevel = "Medium",
  defaultQuestionType: QuestionType = "MULTIPLE_CHOICE"
): { questions: ParsedBulkQuestion[]; errors: string[] } {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { questions: [], errors: ["Input is empty."] };
  }

  if (/^\[\s*(\{|\])/.test(trimmed)) {
    try {
      const parsed = JSON.parse(trimmed);
      if (!Array.isArray(parsed)) {
        return { questions: [], errors: ["JSON input must be an array."] };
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
        const ansRaw = String(item?.correctAnswer ?? "").trim();
        const isCritical = Boolean(item?.isCritical);
        const explanation = item?.explanation
          ? String(item.explanation).trim()
          : undefined;
        const diffRaw = String(item?.difficulty ?? defaultDifficulty).trim();
        const diff: QuizDifficultyLevel = QUIZ_DIFFICULTIES.includes(
          diffRaw as QuizDifficultyLevel
        )
          ? (diffRaw as QuizDifficultyLevel)
          : defaultDifficulty;
        // 2026-12-24: Optional draw.io code in the JSON format.
        const drawioRaw = String(item?.drawio ?? "").trim();
        const drawioXml = drawioRaw ? extractDrawioXml(drawioRaw) : null;
        if (drawioRaw && !drawioXml) {
          errors.push(`JSON item #${idx + 1} has invalid drawio code.`);
          return;
        }
        if (drawioXml && drawioXml.length > DRAWIO_XML_MAX_LENGTH) {
          errors.push(`JSON item #${idx + 1} has drawio code that is too large.`);
          return;
        }
        const image = drawioXml ? toDrawioImage(drawioXml) : undefined;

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
              explanation: explanation || undefined,
              difficulty: diff,
              image,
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
              explanation: explanation || undefined,
              difficulty: diff,
              image,
            });
          }
        }
      });

      return { questions, errors };
    } catch {
      return { questions: [], errors: ["Invalid JSON format."] };
    }
  }

  const { text: bulkText, diagrams } = extractBulkDiagrams(trimmed);
  if (/<\/?(?:mxfile|mxGraphModel|mxCell)\b/i.test(bulkText)) {
    return {
      questions: [],
      errors: [
        "Drawio code is incomplete. Paste everything from <mxfile> to </mxfile> (or <mxGraphModel> to </mxGraphModel>).",
      ],
    };
  }

  const drawioMetaRegex = /^Drawio:\s*(?:#(\d+))?$/i;
  const optionLineRegex = /^(\*)?\s*\(?([ABCD])\)?(\*)?\s*[.):\-]\s*(.+)$/i;
  const parenOptionLineRegex = /^(\*)?\s*\(([ABCD])\)\s+(.+)$/i;
  const answerMetaRegex =
    /^(?:Answer|Correct(?:\s+Answer)?|Target|Kanji|Đáp\s*án)\s*[:=]\s*(.+)$/i;
  const explanationMetaRegex = /^(?:Explanation|Explain|Note|Giải\s*thích)\s*[:=]\s*(.+)$/i;
  const explicitQuestionHeaderRegex =
    /^(?:\[(?:Easy|Medium|Hard|Handwriting|Handwritting|Write|Kanji|Text[\s_-]?Input|Input|Text|Multiple[\s_-]?Choice|MCQ|Choice|Critical|Knockout)\]|(?:Q|Question|Câu|Bài)\s*\d*\s*[:.)]|\d+\s*[:.)])/i;

  const isOptionOrMetaLine = (line: string) =>
    optionLineRegex.test(line) ||
    parenOptionLineRegex.test(line) ||
    answerMetaRegex.test(line) ||
    explanationMetaRegex.test(line) ||
    drawioMetaRegex.test(line);

  const blocks: string[][] = [];
  let currentLines: string[] = [];
  let hasSeenBodyLines = false;
  let hadBlankLineBefore = false;

  for (const rawLine of bulkText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || /^[-=]{3,}$/.test(line)) {
      if (currentLines.length > 0) {
        hadBlankLineBefore = true;
      }
      continue;
    }

    const isMetaOrOption = isOptionOrMetaLine(line);
    const startsNewQuestion =
      currentLines.length > 0 &&
      !isMetaOrOption &&
      (hasSeenBodyLines ||
        (hadBlankLineBefore && explicitQuestionHeaderRegex.test(line)));

    if (startsNewQuestion) {
      blocks.push(currentLines);
      currentLines = [line];
      hasSeenBodyLines = false;
      hadBlankLineBefore = false;
      continue;
    }

    currentLines.push(line);
    if (isMetaOrOption) {
      hasSeenBodyLines = true;
    }
    hadBlankLineBefore = false;
  }

  if (currentLines.length > 0) {
    blocks.push(currentLines);
  }

  const questions: ParsedBulkQuestion[] = [];
  const errors: string[] = [];

  blocks.forEach((lines, idx) => {
    if (lines.length < 2) {
      errors.push(`Block #${idx + 1} is incomplete.`);
      return;
    }

    const bodyStartIndex = lines.findIndex((line, i) => i > 0 && isOptionOrMetaLine(line));
    if (bodyStartIndex === -1) {
      errors.push(`Block #${idx + 1} is incomplete.`);
      return;
    }

    // 2026-12-24: Swap "Drawio: #n" markers back for the diagram they stand for.
    const drawioMatches = lines
      .map((line) => line.match(drawioMetaRegex))
      .filter((match) => match !== null);
    if (drawioMatches.length > 1) {
      errors.push(`Block #${idx + 1} can only have one drawio image.`);
      return;
    }
    let image: QuestionImage | undefined;
    if (drawioMatches.length === 1) {
      const xml = diagrams[Number(drawioMatches[0][1]) - 1];
      if (!xml) {
        errors.push(`Block #${idx + 1} has no code after "Drawio:".`);
        return;
      }
      if (xml.length > DRAWIO_XML_MAX_LENGTH) {
        errors.push(`Block #${idx + 1} has drawio code that is too large.`);
        return;
      }
      image = toDrawioImage(xml);
    }

    let questionLine = lines.slice(0, bodyStartIndex).join("\n").trim();
    let difficulty: QuizDifficultyLevel = defaultDifficulty;
    let questionType: QuestionType = defaultQuestionType;
    let hasExplicitTypeTag = false;
    let isCritical = false;

    // Parse leading tags like [Easy], [Handwriting], [Text Input], [MCQ], [Critical]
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
        /^\[(Handwriting|Handwritting|Write|Kanji|Text[\s_-]?Input|Input|Text|Multiple[\s_-]?Choice|MCQ|Choice)\]\s*([\s\S]+)$/i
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
      }
    }

    questionLine = questionLine
      .replace(/^((?:Q|Question|Câu|Bài)\s*\d*[:.)]\s*|\d+[:.)]\s*)/i, "")
      .trim();

    if (!hasExplicitTypeTag && questionType !== "MULTIPLE_CHOICE") {
      const hasMcqOptions = lines
        .slice(bodyStartIndex)
        .some((line) => optionLineRegex.test(line) || parenOptionLineRegex.test(line));
      if (hasMcqOptions) {
        questionType = "MULTIPLE_CHOICE";
      }
    }

    if (questionType !== "MULTIPLE_CHOICE") {
      let targetAnswer = "";
      let explanation: string | undefined;

      for (let i = bodyStartIndex; i < lines.length; i++) {
        const line = lines[i];
        const ansMatch = line.match(answerMetaRegex);
        if (ansMatch) {
          targetAnswer = ansMatch[1].trim();
          continue;
        }
        const expMatch = line.match(explanationMetaRegex);
        if (expMatch) {
          explanation = expMatch[1].trim();
        }
      }

      if (!questionLine || !targetAnswer) {
        errors.push(
          `Block #${idx + 1} requires a question line and "Answer: ...".`
        );
        return;
      }

      questions.push({
        questionType,
        questionText: questionLine,
        correctAnswer: targetAnswer,
        isCritical,
        explanation,
        difficulty,
        image,
      });
      return;
    }

    const options: Partial<QuizOptionsMap> = {};
    let correctAnswer: QuizOptionKey | null = null;
    let explanation: string | undefined;

    for (let i = bodyStartIndex; i < lines.length; i++) {
      const line = lines[i];

      const answerLineMatch = line.match(
        /^(?:Answer|Correct(?:\s+Answer)?|Đáp\s*án)\s*[:=]\s*([ABCD])\b/i
      );
      if (answerLineMatch) {
        correctAnswer = answerLineMatch[1].toUpperCase() as QuizOptionKey;
        continue;
      }

      const explanationMatch = line.match(explanationMetaRegex);
      if (explanationMatch) {
        explanation = explanationMatch[1].trim();
        continue;
      }

      const optMatch = line.match(optionLineRegex);
      if (optMatch) {
        const isStarred = Boolean(optMatch[1] || optMatch[3]);
        const key = optMatch[2].toUpperCase() as QuizOptionKey;
        const text = optMatch[4].trim();
        options[key] = text;
        if (isStarred) {
          correctAnswer = key;
        }
        continue;
      }

      const parenOptMatch = line.match(parenOptionLineRegex);
      if (parenOptMatch) {
        const isStarred = Boolean(parenOptMatch[1]);
        const key = parenOptMatch[2].toUpperCase() as QuizOptionKey;
        const text = parenOptMatch[3].trim();
        options[key] = text;
        if (isStarred) {
          correctAnswer = key;
        }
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
      errors.push(
        `Block #${idx + 1} must include options A-D and mark the correct option with * (e.g. *B. ...).`
      );
      return;
    }

    questions.push({
      questionType: "MULTIPLE_CHOICE",
      questionText: questionLine,
      options: options as QuizOptionsMap,
      correctAnswer,
      isCritical,
      explanation,
      difficulty,
      image,
    });
  });

  return { questions, errors };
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

  // 1. Static Baseline (non-adaptive linear Medium delivery)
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

  // 2. Profile A — Developing Learner (Scaffolding & Remediation)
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

  // 3. Profile B — High-Mastery Learner (Fast-Track to Hard)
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
