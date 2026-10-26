import assert from "node:assert/strict";
import test from "node:test";
import {
  analyzeDigitPredecessors,
  getFixedWidthWindows,
  type AuditDraw,
} from "../server/digit-predecessor-audit.ts";

function draw(id: number, numbers: number[], date = `2025-01-${String(id).padStart(2, "0")}`): AuditDraw {
  return { id, drawDate: date, winningNumbers: numbers };
}

const fillers = [5, 6, 7, 8];

test("fixed-width windows preserve source number order, boundaries, and digit offsets", () => {
  const windows = getFixedWidthWindows([24, 23, ...fillers]);
  assert.equal(windows.length, 11);
  assert.equal(windows[0].value, "24");
  assert.equal(windows[1].value, "42");
  assert.deepEqual(windows[1].sourceNumberIndices, [0, 1]);
  assert.deepEqual(windows[1].sourceDigitOffsets, [1, 0]);
  assert.equal(windows[1].kind, "cross-number-window");
  assert.equal(windows[2].value, "23");
  assert.equal(windows[2].kind, "whole-number");
});

test("explicit fixed-width representation preserves leading zeroes", () => {
  const windows = getFixedWidthWindows([1, 2, ...fillers]);
  assert.equal(windows[0].value, "01");
  assert.equal(windows[1].value, "10");
  assert.equal(windows[2].value, "02");
});

test("repeated digits retain repeated overlapping windows", () => {
  const windows = getFixedWidthWindows([11, 11, ...fillers]);
  assert.deepEqual(
    windows.slice(0, 3).map(({ value, startOffset }) => [value, startOffset]),
    [["11", 0], ["11", 1], ["11", 2]],
  );
});

test("finds the 42 cross-boundary predecessor of target 31 with both directions and provenance", () => {
  const result = analyzeDigitPredecessors([
    draw(1, [24, 23, ...fillers]),
    draw(2, [31, 4, ...fillers]),
  ], { targetNumber: 31 });
  const finding = result.recentOccurrences[0].findings.find(
    (candidate) => candidate.sourcePattern === "42",
  );

  assert.ok(finding);
  assert.equal(finding.patternKind, "cross-number-window");
  assert.equal(finding.temporalDirection, "42→31 (previous draw → target draw)");
  assert.equal(finding.mutationDirection, "31→42 (target digits → predecessor pattern)");
  assert.equal(finding.operator, "digitwise-no-wrap-window");
  assert.equal(finding.outputSubstring, "42");
  assert.deepEqual(finding.temporalDigitDelta, [-1, -1]);
  assert.deepEqual(finding.mutationDigitDelta, [1, 1]);
  assert.deepEqual(finding.absoluteResiduals, [1, 1]);
  assert.equal(finding.sourceDrawId, 1);
  assert.equal(finding.targetDrawId, 2);
  assert.deepEqual(finding.sourceNumberIndices, [0, 1]);
  assert.deepEqual(finding.sourceDigitOffsets, [1, 0]);
  assert.equal(finding.sourceStartOffset, 1);
});

test("does not treat decimal wraparound as a no-wrap mutation", () => {
  const result = analyzeDigitPredecessors([
    draw(1, [90, 2, 3, 4, 5, 6]),
    draw(2, [1, 2, 3, 4, 5, 6]),
  ], { targetNumber: 1 });
  const findings = result.recentOccurrences[0].findings;
  assert.equal(findings.some((finding) => finding.sourcePattern === "90"), false);
});

test("analyzes only the immediately preceding draw and preserves temporal direction", () => {
  const result = analyzeDigitPredecessors([
    draw(1, [24, 23, ...fillers]),
    draw(2, [50, 51, ...fillers]),
    draw(3, [31, 4, ...fillers]),
  ], { targetNumber: 31 });

  const occurrence = result.recentOccurrences[0];
  assert.equal(occurrence.predecessorDrawId, 2);
  assert.equal(occurrence.findings.some((finding) => finding.sourcePattern === "42"), false);
  assert.equal(occurrence.findings.every((finding) => finding.sourceDrawId === 2), true);
});

test("builds multi-draw chains only across adjacent chronological draws", () => {
  const result = analyzeDigitPredecessors([
    draw(1, [53, ...fillers]),
    draw(2, [24, 23, ...fillers]),
    draw(3, [31, 4, ...fillers]),
  ], { targetNumber: 31, chainDepth: 2 });
  const chain = result.recentChains.find((candidate) =>
    candidate.nodes.map((node) => node.value).join("→") === "53→42→31",
  );

  assert.ok(chain);
  assert.deepEqual(chain.nodes.map((node) => node.drawId), [1, 2, 3]);
  assert.deepEqual(chain.edges.map((edge) => [edge.sourceDrawId, edge.targetDrawId]), [[1, 2], [2, 3]]);
  assert.deepEqual(chain.edges.map((edge) => edge.temporalDigitDelta), [[-1, -1], [-1, -1]]);
});

test("is deterministic for identical data and seed; evaluation is chronological", () => {
  const draws = Array.from({ length: 36 }, (_, index) => draw(
    index + 1,
    [((index * 3) % 59) + 1, ((index * 5 + 2) % 59) + 1, ...fillers],
  ));
  const first = analyzeDigitPredecessors(draws, { targetNumber: 31, randomSeed: 123, warmupDraws: 5 });
  const second = analyzeDigitPredecessors(draws, { targetNumber: 31, randomSeed: 123, warmupDraws: 5 });

  assert.deepEqual(first, second);
  assert.equal(first.walkForward.folds, draws.length - 6);
  assert.equal(first.walkForward.regimes.reduce((sum, item) => sum + item.folds, 0), first.walkForward.folds);
  assert.equal(first.protocol.randomSeed, 123);
  assert.equal(
    first.walkForward.model.truePositives + first.walkForward.model.falsePositives,
    first.walkForward.matchedRandomBaseline.truePositives + first.walkForward.matchedRandomBaseline.falsePositives,
    "the random baseline uses the same candidate-set size in every fold",
  );
  for (const regime of first.walkForward.regimes) {
    assert.equal(
      regime.model.truePositives + regime.model.falsePositives,
      regime.matchedRandomBaseline.truePositives + regime.matchedRandomBaseline.falsePositives,
      `${regime.regime} regime candidate totals must remain matched`,
    );
  }
});

test("reports an explicit no-fold state when history is shorter than warmup", () => {
  const result = analyzeDigitPredecessors([
    draw(1, [1, 2, 3, 4, 5, 6]),
    draw(2, [2, 3, 4, 5, 6, 7]),
  ], { warmupDraws: 30 });
  assert.equal(result.walkForward.folds, 0);
  assert.equal(result.walkForward.model.precision, 0);
  assert.equal(result.walkForward.matchedRandomBaseline.recall, 0);
});
