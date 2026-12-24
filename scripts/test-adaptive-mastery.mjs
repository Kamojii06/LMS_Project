import assert from "node:assert/strict";
import {
  computeAdaptiveRecommendation,
  computeDifficultyQuotas,
  computeQuizUnlockStatus,
  computeRequiredCorrectCount,
  computeTopologicalTiers,
  DEMO_HANDWRITING_IMPORT_SAMPLE,
  DEMO_MIXED_IMPORT_SAMPLE,
  DEMO_QUIZLET_IMPORT_SAMPLE,
  DEMO_TEXT_INPUT_IMPORT_SAMPLE,
  evaluateAdaptiveTransition,
  evaluateHandwritingRecognition,
  hasPrerequisiteCycle,
  isScorePassingChapterRatio,
  isTextAnswerCorrect,
  normalizeAttemptAnswers,
  normalizeQuestionImage,
  parseBulkQuizQuestions,
  parseFuriganaParts,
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

const mixedParsed = parseBulkQuizQuestions(DEMO_MIXED_IMPORT_SAMPLE, "Medium");
assert.equal(mixedParsed.errors.length, 0);
assert.equal(mixedParsed.questions.length, 6);
assert.equal(
  mixedParsed.questions.filter((q) => q.questionType === "MULTIPLE_CHOICE").length,
  2
);
assert.equal(
  mixedParsed.questions.filter((q) => q.questionType === "HANDWRITING").length,
  2
);
assert.equal(
  mixedParsed.questions.filter((q) => q.questionType === "TEXT_INPUT").length,
  2
);
assert.equal(mixedParsed.questions[3].isCritical, true);
assert.equal(mixedParsed.questions[3].correctAnswer, "先生");
assert.equal(mixedParsed.questions[4].correctAnswer, "101|0101");
assert.equal(mixedParsed.questions[5].isCritical, true);

const hwDefaultParsed = parseBulkQuizQuestions(
  DEMO_HANDWRITING_IMPORT_SAMPLE,
  "Medium",
  "HANDWRITING"
);
assert.equal(hwDefaultParsed.errors.length, 0);
assert.equal(hwDefaultParsed.questions.length, 4);
assert.equal(
  hwDefaultParsed.questions.every((q) => q.questionType === "HANDWRITING"),
  true
);
assert.equal(hwDefaultParsed.questions[1].isCritical, true);

const txtDefaultParsed = parseBulkQuizQuestions(
  DEMO_TEXT_INPUT_IMPORT_SAMPLE,
  "Medium",
  "TEXT_INPUT"
);
assert.equal(txtDefaultParsed.errors.length, 0);
assert.equal(txtDefaultParsed.questions.length, 4);
assert.equal(
  txtDefaultParsed.questions.every((q) => q.questionType === "TEXT_INPUT"),
  true
);
assert.equal(txtDefaultParsed.questions[1].correctAnswer, "Central Processing Unit|central processing unit");

const aliasAndAutoDetect = parseBulkQuizQuestions(
  `[Kanji] 「やま」を見る
Kanji: 山

[Handwritting] 「かわ」を泳ぐ
Target: 川

[Input] Capital of Japan?
Answer: Tokyo

No tag MCQ fallback?
A. Yes
*B. Auto-detected
C. No
D. Maybe`,
  "Medium",
  "HANDWRITING"
);
assert.equal(aliasAndAutoDetect.errors.length, 0);
assert.equal(aliasAndAutoDetect.questions.length, 4);
assert.equal(aliasAndAutoDetect.questions[0].questionType, "HANDWRITING");
assert.equal(aliasAndAutoDetect.questions[1].questionType, "HANDWRITING");
assert.equal(aliasAndAutoDetect.questions[2].questionType, "TEXT_INPUT");
assert.equal(aliasAndAutoDetect.questions[3].questionType, "MULTIPLE_CHOICE");
assert.equal(aliasAndAutoDetect.questions[3].correctAnswer, "B");

const jsonInheritType = parseBulkQuizQuestions(
  JSON.stringify([
    {
      questionText: "Type the greeting",
      correctAnswer: "こんにちは|konnichiwa",
      difficulty: "Easy",
    },
  ]),
  "Medium",
  "TEXT_INPUT"
);
assert.equal(jsonInheritType.errors.length, 0);
assert.equal(jsonInheritType.questions.length, 1);
assert.equal(jsonInheritType.questions[0].questionType, "TEXT_INPUT");

// 2026-12-24: Draw.io code in bulk import (multi-line XML, blank lines, fences).
const drawioXml = `<mxfile host="app.diagrams.net">
  <diagram name="Page-1">
    <mxGraphModel><root><mxCell id="0"/>

      <mxCell id="1" parent="0" value="A. not an option"/>
    </root></mxGraphModel>
  </diagram>
</mxfile>`;
const bareModelXml = "<mxGraphModel><root><mxCell id=\"0\"/></root></mxGraphModel>";
const drawioParsed = parseBulkQuizQuestions(
  `[Easy][Critical] Look at the diagram
Drawio: ${drawioXml}
A. One
*B. Two
C. Three
D. Four
Explanation: Because

[Hard][Text Input] Which node is the root?
Answer: A
\`\`\`xml
<?xml version="1.0" encoding="UTF-8"?>
${bareModelXml}
\`\`\`

[Easy][Text Input] Study this diagram
${bareModelXml}
Answer: C

[Easy][Text Input] No image here?
Answer: Yes`,
  "Medium"
);
assert.deepEqual(drawioParsed.errors, []);
assert.equal(drawioParsed.questions.length, 4);
assert.equal(drawioParsed.questions[0].questionText, "Look at the diagram");
assert.equal(drawioParsed.questions[0].options.A, "One");
assert.equal(drawioParsed.questions[0].explanation, "Because");
assert.deepEqual(drawioParsed.questions[0].image, {
  kind: "drawio",
  xml: drawioXml,
  width: 60,
});
assert.equal(drawioParsed.questions[1].image.xml, bareModelXml);
assert.equal(drawioParsed.questions[2].questionText, "Study this diagram");
assert.equal(drawioParsed.questions[2].image.xml, bareModelXml);
assert.equal(drawioParsed.questions[3].image, undefined);

for (const badInput of [
  "Q?\nDrawio:\nAnswer: A",
  "Q?\nDrawio: <mxfile><diagram>\nAnswer: A",
  `Q?\nDrawio: ${bareModelXml}\nDrawio: ${bareModelXml}\nAnswer: A`,
]) {
  const { errors } = parseBulkQuizQuestions(badInput, "Medium", "TEXT_INPUT");
  assert.equal(errors.length, 1, badInput);
}

const drawioJson = parseBulkQuizQuestions(
  JSON.stringify([
    { questionText: "Q?", correctAnswer: "A", drawio: bareModelXml },
  ]),
  "Medium",
  "TEXT_INPUT"
);
assert.equal(drawioJson.questions[0].image.xml, bareModelXml);

assert.equal(normalizeQuestionImage(null), null);
assert.equal(normalizeQuestionImage({ kind: "other", width: 50 }), null);
assert.deepEqual(
  normalizeQuestionImage({ kind: "file", key: "quiz/c/a.png", width: 999 }),
  { kind: "file", key: "quiz/c/a.png", width: 100 }
);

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
assert.equal(isTextAnswerCorrect("http", "HTTP"), true);
assert.equal(
  isTextAnswerCorrect("hypertext transfer protocol", "HyperText Transfer Protocol|HTTP"),
  true
);
assert.equal(
  isTextAnswerCorrect("hTtP", "HyperText Transfer Protocol|HTTP"),
  true
);
assert.equal(
  isTextAnswerCorrect("  hypertext   transfer   protocol  ", "HyperText Transfer Protocol|HTTP"),
  true
);
assert.equal(isTextAnswerCorrect("việt nam", "Việt Nam"), true);
assert.equal(isTextAnswerCorrect("đúng rồi", "ĐÚNG RỒI"), true);
assert.equal(
  isTextAnswerCorrect("https", "HyperText Transfer Protocol|HTTP"),
  false
);

const furi1 = parseFuriganaParts("待（ま）った");
assert.deepEqual(furi1, [
  { text: "待", reading: "ま" },
  { text: "った" },
]);

const furi2 = parseFuriganaParts(
  "日本（にほん）に来（き）たばかりで、まだ日本語（にほんご）がうまく話（はな）せない。"
);
assert.deepEqual(
  furi2.filter((p) => p.reading),
  [
    { text: "日本", reading: "にほん" },
    { text: "来", reading: "き" },
    { text: "日本語", reading: "にほんご" },
    { text: "話", reading: "はな" },
  ]
);

const furi3 = parseFuriganaParts(
  "山下（やました）さんには、生（う）まれたばかりの赤（あか）ちゃんがいる。"
);
assert.deepEqual(
  furi3.filter((p) => p.reading),
  [
    { text: "山下", reading: "やました" },
    { text: "生", reading: "う" },
    { text: "赤", reading: "あか" },
  ]
);

assert.deepEqual(parseFuriganaParts("日本語{にほんご}"), [
  { text: "日本語", reading: "にほんご" },
]);
assert.deepEqual(parseFuriganaParts("待 （ま）った"), [
  { text: "待", reading: "ま" },
  { text: "った" },
]);

for (const nonFuri of [
  "Cấu trúc (接続):",
  "Ví dụ (例文):",
  "(Vừa mới...)",
  "{-1, 0, 1}",
]) {
  const parts = parseFuriganaParts(nonFuri);
  assert.equal(
    parts.some((p) => Boolean(p.reading)),
    false,
    `Expected no furigana in: ${nonFuri}`
  );
}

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
