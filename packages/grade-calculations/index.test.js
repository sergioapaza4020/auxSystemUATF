const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  averageScores,
  criterionScore,
  totalScore,
  weightedScore,
} = require("./index");
const { normalizeEvaluationName } = require("./assistant-grade-items");

test("preserves decimals, missing grades and zero among weighted activities", () => {
  const selected = [
    { score: 85.5, counts: true },
    { score: null, counts: true },
    { score: 0, counts: true },
    { score: 99, counts: false },
  ].filter(({ counts }) => counts);
  const average = averageScores(selected.map(({ score }) => score));
  const practice = criterionScore({
    activityCount: selected.length,
    activityScore: average,
    directScore: null,
  });
  const result = totalScore([
    { score: practice, percentage: 60 },
    { score: 95, percentage: 40 },
  ]);
  assert.equal(practice, 28.5);
  assert.equal(result, 55.1);
  assert.equal(weightedScore(result, 20), 11.02);
  assert.equal(averageScores([]), null);
});

test("normalizes case, composition and spaces while preserving distinct accents", () => {
  assert.equal(normalizeEvaluationName(" DEFENSA   ORAL "), "defensa oral");
  assert.equal(
    normalizeEvaluationName("DIDÁCTICA"),
    normalizeEvaluationName("Dida\u0301ctica"),
  );
  assert.notEqual(
    normalizeEvaluationName("año"),
    normalizeEvaluationName("ano"),
  );
});
