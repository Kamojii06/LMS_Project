import assert from "node:assert/strict";
import {
  computeAdaptiveRecommendation,
  computeDifficultyQuotas,
  computeQuizUnlockStatus,
  computeRequiredCorrectCount,
  computeTopologicalTiers,
  DEMO_QUIZLET_IMPORT_SAMPLE,
  evaluateAdaptiveTransition,
  evaluateHandwritingRecognition,
  hasPrerequisiteCycle,
  isScorePassingChapterRatio,
  isTextAnswerCorrect,
  normalizeAttemptAnswers,
  parseBulkQuizQuestions,
  parsePromptSegments,
  resolveActiveDifficulty,
  sampleAdaptiveQuestions,
  simulateLearnerProfiles,
  splitTargetCharacters,
} from "../lib/adaptive-quiz.ts";

console.log("1. Testing Bulk Text & JSON Quiz Parser (including [Handwriting], [Input], [Critical])...");
const parsed = parseBulkQuizQuestions(DEMO_QUIZLET_IMPORT_SAMPLE, "Medium");
assert.equal(parsed.errors.length, 0);
assert.equal(parsed.questions.length, 14);
assert.equal(parsed.questions.filter((q) => q.difficulty === "Easy").length, 6);
assert.equal(parsed.questions.filter((q) => q.difficulty === "Medium").length, 4);
assert.equal(parsed.questions.filter((q) => q.difficulty === "Hard").length, 4);

const jsonCriticalInput = JSON.stringify([
  {
    questionType: "MULTIPLE_CHOICE",
    questionText: "Critical Kanji test",
    options: { A: "日", B: "月", C: "火", D: "水" },
    correctAnswer: "A",
    isCritical: true,
    difficulty: "Medium",
  },
  {
    questionType: "HANDWRITING",
    questionText: "「にほんご」がすきです。",
    correctAnswer: "日本語",
    isCritical: true,
    difficulty: "Hard",
  },
]);
const jsonParsed = parseBulkQuizQuestions(jsonCriticalInput, "Medium");
assert.equal(jsonParsed.errors.length, 0);
assert.equal(jsonParsed.questions.length, 2);
assert.equal(jsonParsed.questions[0].isCritical, true);
assert.equal(jsonParsed.questions[1].questionType, "HANDWRITING");
assert.equal(jsonParsed.questions[1].isCritical, true);

console.log("2. Testing Adaptive Percentage Quotas & Question Sampling...");
const pool = parsed.questions.map((q, idx) => ({ id: `q-${idx}`, ...q }));
const easySet = sampleAdaptiveQuestions(pool, "Easy", 10);
assert.equal(easySet.length, 10);
assert.equal(easySet.filter((q) => q.difficulty === "Easy").length, 6);
assert.equal(easySet.filter((q) => q.difficulty === "Medium").length, 3);
assert.equal(easySet.filter((q) => q.difficulty === "Hard").length, 1);

const medQuota = computeDifficultyQuotas(10, "Medium");
assert.deepEqual(medQuota, { Easy: 4, Medium: 4, Hard: 2 });

const hardQuota = computeDifficultyQuotas(10, "Hard");
assert.deepEqual(hardQuota, { Easy: 2, Medium: 4, Hard: 4 });

console.log("3. Testing Adaptive Transition (bestHardScore, Fast-Track, Remediation Scaffolding)...");
// Profile B: Passes first attempt on Medium with 9.5/10 -> bestHardScore must be recorded (9.5) and fast-track downstream
const stepB1 = evaluateAdaptiveTransition({
  attemptedDifficulty: "Medium",
  score: 9.5,
  passedOverride: true,
  prevMastery: null,
});
assert.equal(stepB1.hardPassed, true);
assert.equal(stepB1.nextDifficulty, "Hard");
assert.equal(stepB1.bestHardScore, 9.5);

const masteryMapB = new Map([
  ["quiz-1", { currentDifficulty: stepB1.nextDifficulty, ...stepB1 }],
]);
const resolvedB = resolveActiveDifficulty(["quiz-1"], undefined, masteryMapB);
assert.equal(resolvedB.difficulty, "Hard");
assert.equal(resolvedB.fastTrackedToHard, true);
assert.equal(resolvedB.remediatedToEasy, false);

// Profile A: Fails Medium with 3.5 -> drops to Easy -> passes Easy with 6.0 -> downstream auto-scaffolds to Easy
const stepA1 = evaluateAdaptiveTransition({
  attemptedDifficulty: "Medium",
  score: 3.5,
  passedOverride: false,
  prevMastery: null,
});
assert.equal(stepA1.nextDifficulty, "Easy");
assert.equal(stepA1.hardPassed, false);

const stepA2 = evaluateAdaptiveTransition({
  attemptedDifficulty: "Easy",
  score: 6.0,
  passedOverride: true,
  prevMastery: stepA1,
});
assert.equal(stepA2.easyPassed, true);
assert.equal(stepA2.hardPassed, true);
assert.equal(stepA2.bestHardScore, 6.0);

const masteryMapA = new Map([
  ["quiz-1", { currentDifficulty: stepA2.nextDifficulty, ...stepA2 }],
]);
const resolvedA = resolveActiveDifficulty(["quiz-1"], undefined, masteryMapA);
assert.equal(resolvedA.difficulty, "Easy");
assert.equal(resolvedA.fastTrackedToHard, false);
assert.equal(resolvedA.remediatedToEasy, true);

console.log("4. Testing Adaptive Next-Step Recommendation Engine...");
const recFail = computeAdaptiveRecommendation([
  {
    id: "q1",
    title: "Quiz 1",
    isChapterQuiz: false,
    chapterTitle: "Ch 1",
    lessonId: "l1",
    fallbackLessonId: "l1",
    lessonTitle: "Lesson 1",
    unlocked: true,
    hardPassed: false,
    bestHardScore: null,
    fastTrackedToHard: false,
    questionCounts: { total: 5, Easy: 2, Medium: 2, Hard: 1 },
    attempts: [{ id: "a1", score: 3.0, passed: false }],
  },
  {
    id: "q2",
    title: "Quiz 2",
    isChapterQuiz: false,
    chapterTitle: "Ch 1",
    lessonId: "l2",
    fallbackLessonId: "l2",
    lessonTitle: "Lesson 2",
    unlocked: true,
    hardPassed: false,
    bestHardScore: null,
    fastTrackedToHard: false,
    questionCounts: { total: 5, Easy: 2, Medium: 2, Hard: 1 },
    attempts: [],
  },
]);
assert.equal(recFail.type, "remediation");
assert.equal(recFail.quizId, "q1");
assert.equal(recFail.lessonId, "l1");

const recChapter = computeAdaptiveRecommendation([
  {
    id: "q1",
    title: "Quiz 1",
    isChapterQuiz: false,
    chapterTitle: "Ch 1",
    lessonId: "l1",
    fallbackLessonId: "l1",
    lessonTitle: "Lesson 1",
    unlocked: true,
    hardPassed: true,
    bestHardScore: 9.0,
    fastTrackedToHard: false,
    questionCounts: { total: 5, Easy: 2, Medium: 2, Hard: 1 },
    attempts: [{ id: "a1", score: 9.0, passed: true }],
  },
  {
    id: "cq1",
    title: "Chapter 1 Final",
    isChapterQuiz: true,
    chapterTitle: "Ch 1",
    lessonId: null,
    fallbackLessonId: "l1",
    lessonTitle: "Ch 1 Final",
    unlocked: true,
    hardPassed: false,
    bestHardScore: null,
    fastTrackedToHard: true,
    questionCounts: { total: 5, Easy: 2, Medium: 2, Hard: 1 },
    attempts: [],
  },
]);
assert.equal(recChapter.type, "chapter_final");
assert.equal(recChapter.quizId, "cq1");

console.log("5. Testing Two-Profile Simulator vs Static Baseline...");
const sim = simulateLearnerProfiles([
  {
    id: "q1",
    title: "Lesson 1 Quiz",
    isChapterQuiz: false,
    prerequisiteIds: [],
    questionCount: 10,
    questionCounts: { total: 10, Easy: 4, Medium: 4, Hard: 2 },
  },
  {
    id: "q2",
    title: "Lesson 2 Quiz",
    isChapterQuiz: false,
    prerequisiteIds: ["q1"],
    questionCount: 10,
    questionCounts: { total: 10, Easy: 4, Medium: 4, Hard: 2 },
  },
  {
    id: "cq1",
    title: "Chapter 1 Final",
    isChapterQuiz: true,
    prerequisiteIds: ["q1", "q2"],
    questionCount: 10,
    questionCounts: { total: 10, Easy: 4, Medium: 4, Hard: 2 },
  },
]);
assert.equal(sim.isFallbackDemo, false);
assert.equal(sim.profiles.baseline.summary.remediationCount, 0);
assert.equal(sim.profiles.baseline.summary.fastTrackCount, 0);
assert.ok(sim.profiles.struggling.summary.remediationCount >= 2);
assert.ok(sim.profiles.advanced.summary.fastTrackCount >= 1);
assert.ok(
  sim.profiles.advanced.summary.hardRatioPct >
    sim.profiles.struggling.summary.hardRatioPct
);
assert.ok(
  sim.profiles.struggling.summary.easyQuestions >
    sim.profiles.baseline.summary.easyQuestions
);

console.log("6. Testing Unlock Graph, Cycle Check, Chapter Ratios & Handwriting Helpers...");
assert.equal(
  computeQuizUnlockStatus(["quiz-1"], masteryMapB, new Map([["quiz-1", "Quiz 1"]])).unlocked,
  true
);
assert.equal(computeRequiredCorrectCount(7, 10, 10), 7);
assert.equal(isScorePassingChapterRatio(7.0, 7, 10), true);
assert.equal(hasPrerequisiteCycle("q1", ["q2"], [{ quizId: "q2", prerequisiteQuizId: "q1" }]), true);
assert.equal(computeTopologicalTiers([{ id: "q2", prerequisiteIds: ["q1"] }, { id: "q1", prerequisiteIds: [] }]).length, 2);
assert.equal(normalizeAttemptAnswers([]).length, 0);
assert.deepEqual(splitTargetCharacters("日本語"), ["日", "本", "語"]);
assert.equal(isTextAnswerCorrect(" にほんご ", "にほんご"), true);

const segs = parsePromptSegments("「にほんご」がすきです。");
assert.equal(segs[0].highlighted, true);
assert.equal(segs[0].text, "にほんご");

const hwPass = evaluateHandwritingRecognition({
  boxCandidates: [["曰", "日"], ["本"], ["語"]],
  wordCandidates: ["日本語"],
  targetAnswer: "日本語",
});
assert.equal(hwPass.isCorrect, true);

const hwShort = evaluateHandwritingRecognition({
  boxCandidates: [["日"], ["本"]],
  wordCandidates: ["日本"],
  targetAnswer: "日本語",
});
assert.equal(hwShort.isCorrect, false);

const hwIncompleteStrokes = evaluateHandwritingRecognition({
  boxCandidates: [["職"]],
  wordCandidates: ["職"],
  targetAnswer: "職",
  boxStrokeCounts: [12],
});
assert.equal(hwIncompleteStrokes.isCorrect, false);
assert.equal(
  hwIncompleteStrokes.boxResults[0]?.strokeWarning,
  "Incomplete strokes (12/18)"
);

const hwValidStrokes = evaluateHandwritingRecognition({
  boxCandidates: [["職"]],
  wordCandidates: ["職"],
  targetAnswer: "職",
  boxStrokeCounts: [17],
});
assert.equal(hwValidStrokes.isCorrect, true);

console.log("ALL DIRECTION 3 ADAPTIVE MASTERY TESTS PASSED 100%!");
