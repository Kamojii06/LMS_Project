import assert from "node:assert/strict";
import {
  computeAdaptiveRecommendation,
  computeDifficultyQuotas,
  computeQuizUnlockStatus,
  computeRequiredCorrectCount,
  computeTopologicalTiers,
  DEMO_CLOZE_DRAG_IMPORT_SAMPLE,
  DEMO_HANDWRITING_IMPORT_SAMPLE,
  DEMO_MIXED_IMPORT_SAMPLE,
  DEMO_QUIZLET_IMPORT_SAMPLE,
  DEMO_STAR_ORDER_IMPORT_SAMPLE,
  DEMO_TEXT_INPUT_IMPORT_SAMPLE,
  ensureClozeWordBankIncludesAnswers,
  evaluateAdaptiveTransition,
  evaluateClozeAnswers,
  evaluateHandwritingRecognition,
  extractClozeDistractors,
  formatClozeAnswerSummary,
  formatStarOrderSentence,
  formatStarOrderSequence,
  hasPrerequisiteCycle,
  isClozeAnswerCorrect,
  isScorePassingChapterRatio,
  isStarOrderAnswerCorrect,
  isTextAnswerCorrect,
  normalizeAttemptAnswers,
  normalizeClozeAnswers,
  normalizeQuestionAudio,
  normalizeQuestionImage,
  normalizeStarOrderAnswer,
  parseBulkQuizQuestions,
  parseClozePrompt,
  parseFuriganaParts,
  parsePromptSegments,
  parseStarOrderPrompt,
  resolveActiveDifficulty,
  resolveClozeWordBanks,
  sampleAdaptiveQuestions,
  serializeClozeAnswers,
  simulateLearnerProfiles,
  splitPromptContext,
  splitTargetCharacters,
} from "../lib/adaptive-quiz.ts";
import { normalizeCourseCoverSettings } from "../lib/course-cover.ts";

const FENCE = "`".repeat(3);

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
${FENCE}xml
<?xml version="1.0" encoding="UTF-8"?>
${bareModelXml}
${FENCE}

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

console.log("1b. Testing Code Blocks, [Group] Consecutive Questions, Attached Assets & [Answers]...");
const examParsed = parseBulkQuizQuestions(
  `Câu 1. Trong lớp sau, code smell nào xuất hiện?
${FENCE}java
class FarmController {
  void logMoisture(int lat, int lon, double val) {}

  // A. comment inside code must not become an option
  void irrigate(int lat, int lon, int minutes) {}
}
${FENCE}
A. Shotgun Surgery
B. Refused Bequest
C. Feature Envy
D. Data Clumps

[Group: Tình huống 1.1: Hệ thống chấm bài]
- Phục vụ 12.000 sinh viên.
- Luồng chấm tuần tự.
Image: hinh_1_1.png | 75%
---
Câu 7. Mô hình quy trình nào phù hợp nhất?
A. Prototyping
B. Waterfall
C. Hybrid
D. Reuse-oriented

Câu 8. Chuỗi bước chấm tự động thuộc mẫu nào?
A. Layered
B. MVC
C. Pipe and filter
D. Repository
[/Group]

[Group]
Sử dụng sơ đồ Hình 1.2 cho các câu sau.
Drawio: diagrams/hinh_1_2.drawio | 80%

Câu 20. Sơ đồ minh họa mẫu nào?
A. Pipe and filter
B. Layered
C. Client-server
D. Repository
Câu 21. Điều kiện [ghế trống] có ý nghĩa gì?
A. Bỏ qua khung opt
B. Vẫn thanh toán
C. Thoát ngay
D. Lặp vô hạn
[/Group]

[Answers]
1 D 7 C 8 C 20 A 21 A`,
  "Medium",
  "MULTIPLE_CHOICE",
  {
    drawioByName: { "hinh_1_2.drawio": bareModelXml },
    imageKeyByName: { "hinh_1_1.png": "quiz/course-1/hinh_1_1.png" },
  }
);
assert.deepEqual(examParsed.errors, []);
assert.equal(examParsed.groupCount, 2);
assert.equal(examParsed.questions.length, 5);
assert.equal(examParsed.questions[0].hasCode, true);
assert.equal(examParsed.questions[0].correctAnswer, "D");
assert.ok(examParsed.questions[0].questionText.includes("  void logMoisture"));
assert.equal(examParsed.questions[1].correctAnswer, "C");
assert.equal(examParsed.questions[2].correctAnswer, "C");
assert.ok(examParsed.questions[1].questionText.startsWith(":::context\n**Tình huống 1.1"));
assert.deepEqual(examParsed.questions[1].image, {
  kind: "file",
  key: "quiz/course-1/hinh_1_1.png",
  width: 75,
});
assert.deepEqual(examParsed.questions[2].image, {
  kind: "file",
  key: "quiz/course-1/hinh_1_1.png",
  width: 75,
});
assert.deepEqual(examParsed.questions[3].image, {
  kind: "drawio",
  xml: bareModelXml,
  width: 80,
});
assert.deepEqual(examParsed.questions[4].image, {
  kind: "drawio",
  xml: bareModelXml,
  width: 80,
});
assert.ok(examParsed.questions[4].questionText.includes("[ghế trống]"));

// Consecutive questions with the same :::context stay clustered in original order when sampled
const clusterPool = examParsed.questions.map((q, idx) => ({
  id: `ex-${idx}`,
  ...q,
}));
const sampledClustered = sampleAdaptiveQuestions(clusterPool, "Medium", 5);
const t1Indices = sampledClustered
  .map((q, i) => (q.id === "ex-1" || q.id === "ex-2" ? i : -1))
  .filter((i) => i !== -1);
assert.equal(t1Indices.length, 2);
assert.equal(t1Indices[1] - t1Indices[0], 1);
assert.equal(sampledClustered[t1Indices[0]].id, "ex-1");
assert.equal(sampledClustered[t1Indices[1]].id, "ex-2");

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

console.log("7. Testing JLPT Star Order (STAR_ORDER) Helpers & Bulk Import...");
assert.equal(normalizeStarOrderAnswer("DABC"), "DABC");
assert.equal(normalizeStarOrderAnswer("d a b c"), "DABC");
assert.equal(normalizeStarOrderAnswer("D-A-B-C"), "DABC");
assert.equal(normalizeStarOrderAnswer("D -> A -> B -> C"), "DABC");
assert.equal(normalizeStarOrderAnswer("D → A → B → C"), "DABC");
assert.equal(normalizeStarOrderAnswer("4 1 2 3"), "DABC");
assert.equal(normalizeStarOrderAnswer("AABC"), null);
assert.equal(normalizeStarOrderAnswer("ABC"), null);
assert.equal(normalizeStarOrderAnswer("ABCE"), null);
assert.equal(normalizeStarOrderAnswer(""), null);

assert.equal(isStarOrderAnswerCorrect("d a b c", "DABC"), true);
assert.equal(isStarOrderAnswerCorrect("DBAC", "DABC"), false);
assert.equal(formatStarOrderSequence("DABC"), "D → A → B → C");
assert.equal(
  formatStarOrderSentence("DABC", {
    A: "思った",
    B: "ほど",
    C: "むずかしく",
    D: "あまり",
  }),
  "あまり 思った ほど むずかしく"
);

const starInline = parseStarOrderPrompt("きのうのテストは ___ ___ ★ ___ なかった。");
assert.equal(starInline.hasInlineSlots, true);
assert.equal(starInline.starSlotIndex, 2);
assert.equal(starInline.segments.length, 5);
assert.equal(starInline.segments[0], "きのうのテストは ");
assert.equal(starInline.segments[4], " なかった。");

const starFullwidth = parseStarOrderPrompt("今日は ＿＿ ＿＿ ＿★＿ ＿＿ です。");
assert.equal(starFullwidth.hasInlineSlots, true);
assert.equal(starFullwidth.starSlotIndex, 2);

const starParen = parseStarOrderPrompt("（　）（　）（★）（　）");
assert.equal(starParen.hasInlineSlots, true);
assert.equal(starParen.starSlotIndex, 2);
assert.equal(starParen.segments[0], "");
assert.equal(starParen.segments[4], "");

const starWithContext = parseStarOrderPrompt(
  ":::context\nLine 1\nLine 2\n:::\n\nA [_] [_] [★] [_] B"
);
assert.equal(starWithContext.contextText, "Line 1\nLine 2");
assert.equal(starWithContext.hasInlineSlots, true);
assert.equal(starWithContext.starSlotIndex, 2);

const starFallback = parseStarOrderPrompt("Arrange ___ ___ in order");
assert.equal(starFallback.hasInlineSlots, false);
assert.equal(starFallback.starSlotIndex, -1);

const demoStarParsed = parseBulkQuizQuestions(DEMO_STAR_ORDER_IMPORT_SAMPLE);
assert.equal(demoStarParsed.errors.length, 0);
assert.equal(demoStarParsed.questions.length, 2);
assert.equal(demoStarParsed.questions[0].questionType, "STAR_ORDER");
assert.equal(demoStarParsed.questions[0].correctAnswer, "DABC");
assert.equal(demoStarParsed.questions[1].correctAnswer, "CBAD");
assert.equal(demoStarParsed.questions[1].isCritical, true);

const starBulkVariants = parseBulkQuizQuestions(`[Easy][Star] 1 ___ ___ ★ ___ です。
A. one
B. two
C. three
D. four
Answer: B-D-A-C

[Medium][★] 2 ___ ___ ★ ___ です。
A. a
B. b
C. c
D. d
Answer: 3 1 4 2

3. Auto-detected ___ ___ ★ ___ です。
A. p
B. q
C. r
D. s
Answer: D A B C`);
assert.equal(starBulkVariants.errors.length, 0);
assert.equal(starBulkVariants.questions.length, 3);
assert.deepEqual(
  starBulkVariants.questions.map((q) => q.questionType),
  ["STAR_ORDER", "STAR_ORDER", "STAR_ORDER"]
);
assert.deepEqual(
  starBulkVariants.questions.map((q) => q.correctAnswer),
  ["BDAC", "CADB", "DABC"]
);

const starAnswerKeyMixed = parseBulkQuizQuestions(`Câu 1. ___ ___ ★ ___ 。
A. a
B. b
C. c
D. d

Câu 2. ___ ___ ★ ___ 。
A. e
B. f
C. g
D. h

Câu 3. Normal MCQ?
A. x
B. y
C. z
D. w

[Answers]
1 DABC
2 C-A-D-B
3 B`);
assert.equal(starAnswerKeyMixed.errors.length, 0);
assert.equal(starAnswerKeyMixed.questions.length, 3);
assert.equal(starAnswerKeyMixed.questions[0].questionType, "STAR_ORDER");
assert.equal(starAnswerKeyMixed.questions[0].correctAnswer, "DABC");
assert.equal(starAnswerKeyMixed.questions[1].questionType, "STAR_ORDER");
assert.equal(starAnswerKeyMixed.questions[1].correctAnswer, "CADB");
assert.equal(starAnswerKeyMixed.questions[2].questionType, "MULTIPLE_CHOICE");
assert.equal(starAnswerKeyMixed.questions[2].correctAnswer, "B");

const starJsonParsed = parseBulkQuizQuestions(
  JSON.stringify([
    {
      questionType: "STAR_ORDER",
      questionText: "JSON ___ ___ ★ ___ test",
      options: { A: "1", B: "2", C: "3", D: "4" },
      correctAnswer: "D A B C",
      difficulty: "Hard",
    },
  ])
);
assert.equal(starJsonParsed.errors.length, 0);
assert.equal(starJsonParsed.questions[0].questionType, "STAR_ORDER");
assert.equal(starJsonParsed.questions[0].correctAnswer, "DABC");

const starInvalidParsed = parseBulkQuizQuestions(`[Easy][Star Order] Bad order?
A. 1
B. 2
C. 3
D. 4
Answer: A B C`);
assert.equal(starInvalidParsed.questions.length, 0);
assert.equal(starInvalidParsed.errors.length, 1);

console.log("8. Testing Cloze Drag (CLOZE_DRAG), [Final] Pinning & Bulk Import...");
const textbookPassage =
  "（ある学生、Cさんの意見）私は最近、曲が気に【① ___】いる。しかし、何の② ___ っけ？\n\n【重要】これはメモです。メディア・【⑩ ___】と考え、判断する【⑩ ___】のことだ。⑬ ___ 思われる。";
const clozeParsedPrompt = parseClozePrompt(textbookPassage);
assert.equal(clozeParsedPrompt.blanks.length, 5);
assert.deepEqual(
  clozeParsedPrompt.blanks.map((b) => ({
    index: b.index,
    label: b.label,
    kind: b.kind,
  })),
  [
    { index: 0, label: "①", kind: "vocab" },
    { index: 1, label: "②", kind: "grammar" },
    { index: 2, label: "⑩", kind: "vocab" },
    { index: 3, label: "⑩", kind: "vocab" },
    { index: 4, label: "⑬", kind: "grammar" },
  ]
);
assert.ok(clozeParsedPrompt.segments.some((s) => s.includes("【重要】")));

const clozeExpected = serializeClozeAnswers([
  "入って",
  "CMだ",
  "リテラシー",
  "リテラシー",
  "大切だと",
]);
assert.equal(
  isClozeAnswerCorrect(
    JSON.stringify(["入って", "CMだ", "リテラシー", "リテラシー", "大切だと"]),
    clozeExpected
  ),
  true
);
const clozeEmptySlotEval = evaluateClozeAnswers(
  JSON.stringify(["入って", "", "リテラシー", "リテラシー", "大切だと"]),
  clozeExpected
);
assert.equal(clozeEmptySlotEval.isCorrect, false);
assert.equal(clozeEmptySlotEval.correctCount, 4);
assert.deepEqual(clozeEmptySlotEval.slotResults, [true, false, true, true, true]);
assert.equal(
  isClozeAnswerCorrect(
    JSON.stringify(["hello", "world"]),
    JSON.stringify(["Hello", "World"])
  ),
  true
);

const dupBank = ensureClozeWordBankIncludesAnswers(
  ["リテラシー", "リテラシー", "CMだ"],
  ["リテラシー", "CMだ", "忘れて"]
);
assert.equal(dupBank.filter((w) => w === "リテラシー").length, 2);
assert.deepEqual(
  extractClozeDistractors(["リテラシー", "リテラシー", "CMだ"], dupBank),
  ["忘れて"]
);
assert.equal(
  formatClozeAnswerSummary(clozeExpected, textbookPassage),
  "① 入って · ② CMだ · ⑩ リテラシー · ⑩ リテラシー · ⑬ 大切だと"
);

const demoClozeParsed = parseBulkQuizQuestions(DEMO_CLOZE_DRAG_IMPORT_SAMPLE);
assert.equal(demoClozeParsed.errors.length, 0);
assert.equal(demoClozeParsed.questions.length, 1);
assert.equal(demoClozeParsed.questions[0].questionType, "CLOZE_DRAG");
assert.equal(demoClozeParsed.questions[0].includeInFinal, true);
assert.ok(demoClozeParsed.questions[0].questionText.includes("\n\n"));
assert.equal(
  normalizeClozeAnswers(demoClozeParsed.questions[0].correctAnswer).length,
  5
);
assert.equal(demoClozeParsed.questions[0].wordBank.length, 6);
assert.deepEqual(demoClozeParsed.questions[0].vocabBank, [
  "入って",
  "流れてくる",
  "忘れて",
]);
assert.deepEqual(demoClozeParsed.questions[0].grammarBank, [
  "CMだ",
  "覚えやすい",
  "立場",
]);

const splitVnBulk = parseBulkQuizQuestions(`[Hard][Cloze] 【① ___】と② ___。
Từ vựng: 言葉A |  nhiễu_v
Ngữ pháp: 表現B | nhiễu_g
VocabDistractors: nhiễu_v2
GrammarDistractors: nhiễu_g2
Answers: 言葉A | 表現B`);
assert.equal(splitVnBulk.errors.length, 0);
assert.deepEqual(splitVnBulk.questions[0].vocabBank, [
  "言葉A",
  "nhiễu_v",
  "nhiễu_v2",
]);
assert.deepEqual(splitVnBulk.questions[0].grammarBank, [
  "表現B",
  "nhiễu_g",
  "nhiễu_g2",
]);

const resolvedLegacyFlat = resolveClozeWordBanks(
  "【① ___】と② ___",
  ["入って", "CMだ"],
  { bank: ["入って", "CMだ", "extra1"] }
);
assert.deepEqual(resolvedLegacyFlat.vocabBank, ["入って"]);
assert.deepEqual(resolvedLegacyFlat.grammarBank, ["CMだ"]);
assert.deepEqual(resolvedLegacyFlat.sharedBank, ["extra1"]);

const resolvedAutoSplit = resolveClozeWordBanks(
  "【① ___】と② ___と【③ ___】",
  ["入って", "CMだ", "入って"]
);
assert.deepEqual(resolvedAutoSplit.vocabBank, ["入って", "入って"]);
assert.deepEqual(resolvedAutoSplit.grammarBank, ["CMだ"]);
assert.deepEqual(resolvedAutoSplit.sharedBank, []);

const clozeDistractorBulk = parseBulkQuizQuestions(`[Medium][Cloze][Final] 今日は【① ___】で② ___ 行く。
Distractors: 雨 | 帰る
Answers: 1. 晴れ | 2. 学校に
Explanation: Basic passage test.`);
assert.equal(clozeDistractorBulk.errors.length, 0);
assert.equal(clozeDistractorBulk.questions.length, 1);
assert.deepEqual(
  normalizeClozeAnswers(clozeDistractorBulk.questions[0].correctAnswer),
  ["晴れ", "学校に"]
);
assert.deepEqual(clozeDistractorBulk.questions[0].wordBank, [
  "晴れ",
  "学校に",
  "雨",
  "帰る",
]);

const clozeMismatchBulk = parseBulkQuizQuestions(`[Easy][Cloze] 【① ___】と② ___。
Answers: only_one`);
assert.equal(clozeMismatchBulk.questions.length, 0);
assert.equal(clozeMismatchBulk.errors.length, 1);

const clozeJsonBulk = parseBulkQuizQuestions(
  JSON.stringify([
    {
      questionType: "CLOZE_DRAG",
      questionText: "JSON 【① ___】 and ② ___",
      correctAnswer: ["alpha", "beta"],
      distractors: ["gamma"],
      difficulty: "Hard",
      includeInFinal: true,
    },
  ])
);
assert.equal(clozeJsonBulk.errors.length, 0);
assert.equal(clozeJsonBulk.questions[0].questionType, "CLOZE_DRAG");
assert.equal(clozeJsonBulk.questions[0].includeInFinal, true);
assert.deepEqual(clozeJsonBulk.questions[0].wordBank, [
  "alpha",
  "beta",
  "gamma",
]);

const finalTagsBulk = parseBulkQuizQuestions(`[Easy][Final] MCQ with final tag?
*A. One
B. Two
C. Three
D. Four

[Hard][Star Order][Final] ___ ___ ★ ___ 。
A. a
B. b
C. c
D. d
Answer: B D A C`);
assert.equal(finalTagsBulk.errors.length, 0);
assert.equal(finalTagsBulk.questions.length, 2);
assert.equal(finalTagsBulk.questions[0].includeInFinal, true);
assert.equal(finalTagsBulk.questions[1].includeInFinal, true);
assert.equal(finalTagsBulk.questions[1].questionType, "STAR_ORDER");

const pinPool = [
  ...Array.from({ length: 12 }, (_, i) => ({
    id: `easy-${i}`,
    difficulty: "Easy",
    includeInFinal: false,
  })),
  ...Array.from({ length: 12 }, (_, i) => ({
    id: `med-${i}`,
    difficulty: "Medium",
    includeInFinal: false,
  })),
  ...Array.from({ length: 12 }, (_, i) => ({
    id: `hard-${i}`,
    difficulty: "Hard",
    includeInFinal: false,
  })),
  { id: "pinned-1", difficulty: "Hard", includeInFinal: true },
  { id: "pinned-2", difficulty: "Medium", includeInFinal: true },
];

for (let run = 0; run < 20; run++) {
  const sampledFinal = sampleAdaptiveQuestions(pinPool, "Easy", 10, {
    prioritizeFinalPinned: true,
  });
  assert.equal(sampledFinal.length, 10);
  const ids = new Set(sampledFinal.map((q) => q.id));
  assert.ok(ids.has("pinned-1"), "pinned-1 must always appear in final quiz");
  assert.ok(ids.has("pinned-2"), "pinned-2 must always appear in final quiz");
}

const overPinnedPool = [
  ...Array.from({ length: 5 }, (_, i) => ({
    id: `pin-${i}`,
    difficulty: "Hard",
    includeInFinal: true,
  })),
  ...Array.from({ length: 5 }, (_, i) => ({
    id: `reg-${i}`,
    difficulty: "Easy",
    includeInFinal: false,
  })),
];
const sampledOverPinned = sampleAdaptiveQuestions(overPinnedPool, "Medium", 3, {
  prioritizeFinalPinned: true,
});
assert.equal(sampledOverPinned.length, 5);
for (let i = 0; i < 5; i++) {
  assert.ok(sampledOverPinned.some((q) => q.id === `pin-${i}`));
}

const normalDefaultSample = sampleAdaptiveQuestions(overPinnedPool, "Easy", 3);
assert.equal(normalDefaultSample.length, 3);

console.log("9. Testing Cover Settings, Reading/Listening Sections & Audio Clustering...");
assert.deepEqual(normalizeCourseCoverSettings(null), {
  aspectRatio: "16:9",
  fit: "cover",
  position: "center",
  heroWidth: 100,
});
assert.deepEqual(
  normalizeCourseCoverSettings({
    aspectRatio: "3:4",
    fit: "contain",
    position: "top",
    heroWidth: 15,
  }),
  {
    aspectRatio: "3:4",
    fit: "contain",
    position: "top",
    heroWidth: 40,
  }
);
assert.deepEqual(
  normalizeCourseCoverSettings({
    aspectRatio: "99:1",
    fit: "stretch",
    position: "left",
    heroWidth: 250,
  }),
  {
    aspectRatio: "16:9",
    fit: "cover",
    position: "center",
    heroWidth: 100,
  }
);

const splitCtx = splitPromptContext(
  ":::context\n**Reading 1**\nParagraph A\n:::\n\nWhat is the answer?"
);
assert.equal(splitCtx.contextText, "**Reading 1**\nParagraph A");
assert.equal(splitCtx.mainText, "What is the answer?");

assert.equal(normalizeQuestionAudio(null), null);
assert.deepEqual(
  normalizeQuestionAudio({
    key: "quiz-audio/course-1/track.mp3",
    title: "Track 1",
    maxPlays: 2,
    transcript: "Hello world",
  }),
  {
    key: "quiz-audio/course-1/track.mp3",
    title: "Track 1",
    maxPlays: 2,
    transcript: "Hello world",
  }
);

const readingListeningBulk = parseBulkQuizQuestions(
  `[Reading: Article 1][Medium]
First paragraph about tea.

Second paragraph about coffee.
---
Q1. What does paragraph 1 mention?
*A. Tea
B. Milk
C. Water
D. Juice

Q2. What does paragraph 2 mention?
A. Tea
*B. Coffee
C. Water
D. Juice
[/Reading]

[Listening: Part 1][Hard]
Audio: track1.mp3 | 2 plays
Transcript: Woman: Shall we meet at three?
Man: Sounds good.
---
Q3. When will they meet?
A. 2:00
*B. 3:00
C. 4:00
D. 5:00

Q4. Who agreed?
*A. Man
B. Woman
C. Teacher
D. Nobody
[/Listening]`,
  "Medium",
  "MULTIPLE_CHOICE",
  {
    audioKeyByName: {
      "track1.mp3": "quiz-audio/c1/uuid-track1.mp3",
    },
  }
);
assert.equal(readingListeningBulk.errors.length, 0);
assert.equal(readingListeningBulk.groupCount, 2);
assert.equal(readingListeningBulk.questions.length, 4);
assert.ok(readingListeningBulk.questions[0].questionText.includes("Article 1"));
assert.equal(readingListeningBulk.questions[2].audio?.key, "quiz-audio/c1/uuid-track1.mp3");
assert.equal(readingListeningBulk.questions[2].audio?.maxPlays, 2);
assert.ok(
  readingListeningBulk.questions[2].audio?.transcript?.includes("meet at three")
);
assert.equal(readingListeningBulk.questions[3].audio?.key, "quiz-audio/c1/uuid-track1.mp3");

const audioJsonBulk = parseBulkQuizQuestions(
  JSON.stringify([
    {
      questionType: "MULTIPLE_CHOICE",
      questionText: "What did the speaker buy?",
      options: { A: "Book", B: "Pen", C: "Bag", D: "Cup" },
      correctAnswer: "A",
      difficulty: "Easy",
      audio: {
        key: "quiz-audio/c1/json-track.mp3",
        title: "Shopping",
        maxPlays: 1,
      },
    },
  ])
);
assert.equal(audioJsonBulk.errors.length, 0);
assert.equal(audioJsonBulk.questions[0].audio?.maxPlays, 1);

const audioClusterPool = [
  { id: "a1", difficulty: "Easy", audio: { key: "quiz-audio/c1/t1.mp3" } },
  { id: "a2", difficulty: "Easy", audio: { key: "quiz-audio/c1/t1.mp3" } },
  { id: "s1", difficulty: "Easy" },
  { id: "s2", difficulty: "Easy" },
  { id: "s3", difficulty: "Easy" },
];
for (let run = 0; run < 15; run++) {
  const res = sampleAdaptiveQuestions(audioClusterPool, "Easy", 5);
  const idx1 = res.findIndex((q) => q.id === "a1");
  const idx2 = res.findIndex((q) => q.id === "a2");
  assert.equal(idx2, idx1 + 1, "Audio group questions must stay adjacent in order");
}

console.log("ALL DIRECTION 3 ADAPTIVE MASTERY TESTS PASSED 100%!");