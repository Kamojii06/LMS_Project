export const QUIZ_DIFFICULTIES = ["Easy", "Medium", "Hard"] as const;
export type QuizDifficultyLevel = (typeof QUIZ_DIFFICULTIES)[number];

export const QUIZ_OPTION_KEYS = ["A", "B", "C", "D"] as const;
export type QuizOptionKey = (typeof QUIZ_OPTION_KEYS)[number];

export type QuizOptionsMap = Record<QuizOptionKey, string>;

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
  questionText: string;
  options: QuizOptionsMap;
  selectedOption: QuizOptionKey;
  correctAnswer: QuizOptionKey;
  difficulty?: QuizDifficultyLevel;
  explanation?: string | null;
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

      return {
        questionId: String(rec.questionId ?? ""),
        questionText: String(rec.questionText ?? ""),
        options: normalizeQuizOptions(rec.options),
        selectedOption: (rec.selectedOption as QuizOptionKey) || "A",
        correctAnswer: (rec.correctAnswer as QuizOptionKey) || "A",
        difficulty,
        explanation: rec.explanation ? String(rec.explanation) : null,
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
} {
  if (existingMastery) {
    return {
      difficulty: existingMastery.currentDifficulty,
      fastTrackedToHard: false,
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
      };
    }
  }

  return {
    difficulty: "Medium",
    fastTrackedToHard: false,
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
      nextDifficulty = easyPassed ? "Medium" : "Easy";
    }
  } else {
    bestHardScore =
      bestHardScore === null
        ? score
        : Math.round(Math.max(bestHardScore, score) * 10) / 10;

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
  questionText: string;
  options: QuizOptionsMap;
  correctAnswer: QuizOptionKey;
  explanation?: string;
  difficulty: QuizDifficultyLevel;
}

export function parseBulkQuizQuestions(
  rawText: string,
  defaultDifficulty: QuizDifficultyLevel = "Medium"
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
        const opts = normalizeQuizOptions(item?.options);
        const ans = String(item?.correctAnswer ?? "")
          .trim()
          .toUpperCase() as QuizOptionKey;
        const explanation = item?.explanation
          ? String(item.explanation).trim()
          : undefined;
        const diffRaw = String(item?.difficulty ?? defaultDifficulty).trim();
        const diff: QuizDifficultyLevel = QUIZ_DIFFICULTIES.includes(
          diffRaw as QuizDifficultyLevel
        )
          ? (diffRaw as QuizDifficultyLevel)
          : defaultDifficulty;

        if (
          !qText ||
          !opts.A ||
          !opts.B ||
          !opts.C ||
          !opts.D ||
          !QUIZ_OPTION_KEYS.includes(ans)
        ) {
          errors.push(
            `JSON item #${idx + 1} is missing question text, options A-D, or valid correctAnswer.`
          );
        } else {
          questions.push({
            questionText: qText,
            options: opts,
            correctAnswer: ans,
            explanation: explanation || undefined,
            difficulty: diff,
          });
        }
      });

      return { questions, errors };
    } catch {
      return { questions: [], errors: ["Invalid JSON format."] };
    }
  }

  const blocks = trimmed
    .split(/\r?\n\s*\r?\n+/)
    .map((b) => b.trim())
    .filter(Boolean);

  const questions: ParsedBulkQuestion[] = [];
  const errors: string[] = [];

  blocks.forEach((block, idx) => {
    const lines = block
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length < 5) {
      errors.push(
        `Block #${idx + 1} needs at least 5 lines (1 question + 4 options A-D).`
      );
      return;
    }

    let questionLine = lines[0];
    let difficulty: QuizDifficultyLevel = defaultDifficulty;

    const diffMatch = questionLine.match(/^\[(Easy|Medium|Hard)\]\s*(.+)$/i);
    if (diffMatch) {
      const matchedLevel =
        diffMatch[1].charAt(0).toUpperCase() +
        diffMatch[1].slice(1).toLowerCase();
      if (QUIZ_DIFFICULTIES.includes(matchedLevel as QuizDifficultyLevel)) {
        difficulty = matchedLevel as QuizDifficultyLevel;
      }
      questionLine = diffMatch[2].trim();
    }

    questionLine = questionLine.replace(/^(Q\d*[:.)]\s*|\d+[:.)]\s*)/i, "").trim();

    const options: Partial<QuizOptionsMap> = {};
    let correctAnswer: QuizOptionKey | null = null;
    let explanation: string | undefined;

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i];

      const answerLineMatch = line.match(/^(?:Answer|Correct)\s*[:=]\s*([ABCD])\b/i);
      if (answerLineMatch) {
        correctAnswer = answerLineMatch[1].toUpperCase() as QuizOptionKey;
        continue;
      }

      const explanationMatch = line.match(/^(?:Explanation|Explain|Note)\s*[:=]\s*(.+)$/i);
      if (explanationMatch) {
        explanation = explanationMatch[1].trim();
        continue;
      }

      const optMatch = line.match(/^(\*)?\s*([ABCD])[.):\-]\s*(.+)$/i);
      if (optMatch) {
        const isStarred = Boolean(optMatch[1]);
        const key = optMatch[2].toUpperCase() as QuizOptionKey;
        const text = optMatch[3].trim();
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
      questionText: questionLine,
      options: options as QuizOptionsMap,
      correctAnswer,
      explanation,
      difficulty,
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
