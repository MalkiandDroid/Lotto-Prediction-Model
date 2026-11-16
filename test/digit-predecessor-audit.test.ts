import assert from "node:assert/strict";
import test from "node:test";
import {
  analyzeDigitPredecessors,
  compareDigitPatterns,
  getFixedWidthWindows,
  type AuditDraw,
} from "../server/digit-predecessor-audit.ts";

function draw(id: number, numbers: number[], date = new Date(Date.UTC(2025, 0, id)).toISOString().slice(0, 10)): AuditDraw {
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
  assert.equal(compareDigitPatterns("90", "01"), null);
  const result = analyzeDigitPredecessors([
    draw(1, [59, 2, 3, 4, 5, 6]),
    draw(2, [50, 2, 3, 4, 5, 6]),
  ], { targetNumber: 50 });
  const findings = result.recentOccurrences[0].findings;
  assert.equal(findings.some((finding) => finding.sourcePattern === "59"), false);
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

test("retains signed residuals and recurrence counts with distinct source draws", () => {
  const result = analyzeDigitPredecessors([
    draw(1, [24, 23, ...fillers]),
    draw(2, [31, 4, ...fillers]),
    draw(3, [24, 23, ...fillers]),
    draw(4, [31, 4, ...fillers]),
  ], { targetNumber: 31 });
  const row = result.patternRecurrence.find((pattern) => pattern.sourcePattern === "42");
  assert.ok(row);
  assert.equal(row.occurrences, 2);
  assert.equal(row.distinctSourceDraws, 2);
  const finding = result.recentOccurrences[0].findings.find((item) => item.sourcePattern === "42")!;
  assert.deepEqual(finding.absoluteResiduals, [1, 1]);
  assert.equal(finding.totalAbsoluteResidual, 2);
  assert.deepEqual(finding.temporalDigitDelta, [-1, -1]);
});

test("selected-target confusion counts include absent targets and equal bonus hits", () => {
  const draws: AuditDraw[] = [
    draw(1, [59, 58, 57, 56, 55, 54]),
    draw(2, [24, 23, 5, 6, 7, 8]),
    { ...draw(3, [1, 2, 3, 4, 5, 6]), bonus: 31 },
    draw(4, [59, 58, 57, 56, 55, 54]),
  ];
  const result = analyzeDigitPredecessors(draws, { targetNumber: 31, warmupDraws: 1 });
  assert.equal(result.targetOccurrenceCount, 1);
  assert.equal(result.recentOccurrences[0].targetNumberIndex, 6);
  assert.ok(result.recentOccurrences[0].findings.some((finding) => finding.sourcePattern === "42"));
  const { model, matchedRandomBaseline } = result.walkForward.targetSpecific;
  assert.equal(model.truePositives, 1);
  for (const counts of [model, matchedRandomBaseline]) {
    assert.equal(counts.truePositives + counts.falsePositives + counts.falseNegatives + counts.trueNegatives, 2);
  }
  assert.equal(result.walkForward.model.truePositives + result.walkForward.model.falseNegatives, 13);
});

test("audit rejects reversed/duplicate chronology and invalid targets", () => {
  const draws = [draw(1, [24, 23, ...fillers]), draw(2, [31, 4, ...fillers])];
  assert.throws(() => analyzeDigitPredecessors([...draws].reverse()), /chronological/);
  assert.throws(() => analyzeDigitPredecessors([draws[0], draws[0]]), /unique/);
  assert.throws(() => analyzeDigitPredecessors(draws, { targetNumber: 0 }), /1–59/);
});

test("bounded chain search reports truncation and preserves shorter maximal paths", () => {
  const capped = analyzeDigitPredecessors([
    draw(1, [11, 11, 11, 11, 11, 11]),
    draw(2, [11, 11, 11, 11, 11, 11]),
    draw(3, [11, 11, 11, 11, 11, 11]),
  ], { targetNumber: 11, chainDepth: 2 });
  assert.ok(capped.chainSummary.truncatedRoots > 0);
  const shorter = analyzeDigitPredecessors([
    draw(1, [59, 59, 59, 59, 59, 59]),
    draw(2, [24, 23, 5, 6, 7, 8]),
    draw(3, [31, 4, 5, 6, 7, 8]),
  ], { targetNumber: 31, chainDepth: 3 });
  assert.ok(shorter.recentChains.some((chain) => chain.nodes.map((node) => node.value).join("→") === "42→31"));
});
