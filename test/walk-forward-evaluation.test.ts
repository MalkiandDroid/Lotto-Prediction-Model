import assert from "node:assert/strict";
import test from "node:test";
import { api } from "../shared/routes.ts";
import type { Draw } from "../shared/schema.ts";
import {
  evaluateEnsembleWalkForward,
  jensenShannonDivergenceBits,
} from "../server/walk-forward-evaluation.ts";

function generatedNumbers(index: number): number[] {
  return Array.from({ length: 6 }, (_, position) => ((index * 7 + position * 9) % 59) + 1);
}

function generatedDraws(count: number, offset = 0): Draw[] {
  return Array.from({ length: count }, (_, index) => ({
    id: index + 1 + offset,
    drawDate: new Date(Date.UTC(2025, 0, 1 + (index + offset) * 3)).toISOString().slice(0, 10),
    winningNumbers: generatedNumbers(index + offset),
    bonus: ((index + offset) % 59) + 1,
    extra: ((index + offset + 7) % 59) + 1,
    createdAt: new Date(Date.UTC(2025, 0, 1 + (index + offset) * 3)),
  }));
}

test("Markov divergence is zero for the same distribution and one bit for disjoint six-number sets", () => {
  const sameDistribution = Array(59).fill(0) as number[];
  for (let number = 1; number <= 6; number += 1) sameDistribution[number - 1] = 1 / 6;
  assert.ok(Math.abs(jensenShannonDivergenceBits(sameDistribution, [1, 2, 3, 4, 5, 6])) < 1e-12);

  const disjointDistribution = Array(59).fill(0) as number[];
  for (let number = 1; number <= 6; number += 1) disjointDistribution[number - 1] = 1 / 6;
  assert.ok(Math.abs(jensenShannonDivergenceBits(disjointDistribution, [7, 8, 9, 10, 11, 12]) - 1) < 1e-12);
});

test("walk-forward metrics train only through each cutoff and score the next realized draw", () => {
  const chronological = generatedDraws(16);
  const result = evaluateEnsembleWalkForward(chronological, { folds: 3, warmupDraws: 10 });

  assert.equal(result.status, "complete");
  assert.equal(result.summary.folds, 3);
  assert.deepEqual(result.folds.map((fold) => fold.trainingDrawCount), [13, 14, 15]);
  assert.deepEqual(result.folds.map((fold) => fold.targetDrawDate), chronological.slice(-3).map((draw) => draw.drawDate));

  for (const fold of result.folds) {
    const targetIndex = chronological.findIndex((draw) => draw.drawDate === fold.targetDrawDate);
    const target = chronological[targetIndex];
    assert.equal(fold.trainingCutoffDate, chronological[targetIndex - 1].drawDate);
    assert.deepEqual(fold.actualNumbers, [...target.winningNumbers].sort((a, b) => a - b));
    assert.equal(fold.actualSum, target.winningNumbers.reduce((sum, number) => sum + number, 0));
    assert.ok(fold.markovJensenShannonBits >= 0 && fold.markovJensenShannonBits <= 1);
    assert.equal(fold.hmmStateAgreed, fold.hmmPredictedState === fold.hmmRealizedState);
    assert.ok(fold.rfContinuousPrediction.every((value) => Number.isFinite(value) && value >= 1 && value <= 59));
    assert.ok(fold.nnContinuousPrediction.every((value) => Number.isFinite(value) && value >= 1 && value <= 59));
    assert.equal(
      fold.rfMeanAbsoluteError,
      fold.rfContinuousPrediction.reduce(
        (sum, value, index) => sum + Math.abs(value - fold.actualNumbers[index]),
        0,
      ) / 6,
    );
    assert.equal(
      fold.nnMeanAbsoluteError,
      fold.nnContinuousPrediction.reduce(
        (sum, value, index) => sum + Math.abs(value - fold.actualNumbers[index]),
        0,
      ) / 6,
    );
    assert.equal(
      fold.selectedTicket.realizedHits,
      fold.selectedTicket.numbers.filter((number) => fold.actualNumbers.includes(number)).length,
    );
    assert.equal(
      fold.selectedTicket.absoluteSumDifference,
      Math.abs(fold.selectedTicket.numbers.reduce((sum, number) => sum + number, 0) - fold.actualSum),
    );
    assert.ok(["passed", "fallback"].includes(fold.selectedTicket.filterStatus));
  }

  assert.equal(result.summary.deterministicRepeat.checkedFolds, 3);
  assert.equal(result.summary.deterministicRepeat.exactRepeatFolds, 3);
  assert.equal(result.summary.deterministicRepeat.agreementRate, 1);
  assert.equal(result.summary.hitDistribution.reduce((sum, entry) => sum + entry.foldCount, 0), 3);
  assert.doesNotThrow(() => api.walkForwardEvaluation.run.responses[200].parse(result));
});

test("future draws cannot alter forecasts for already evaluated cutoffs", () => {
  const chronological = generatedDraws(16);
  const baseline = evaluateEnsembleWalkForward(chronological, { folds: 4, warmupDraws: 10 });
  const changedFutureDraw = generatedDraws(1, 16)[0];
  changedFutureDraw.winningNumbers = [1, 8, 15, 22, 29, 36];
  const extended = evaluateEnsembleWalkForward(
    [...chronological, changedFutureDraw],
    { folds: 5, warmupDraws: 10 },
  );

  for (const earlierFold of baseline.folds) {
    const extendedFold = extended.folds.find((fold) => fold.targetDrawDate === earlierFold.targetDrawDate);
    assert.ok(extendedFold);
    assert.deepEqual(extendedFold, earlierFold);
  }
});

test("insufficient history returns a clear empty result and nonchronological input is rejected", () => {
  const insufficient = evaluateEnsembleWalkForward(generatedDraws(10), { folds: 4, warmupDraws: 10 });
  assert.equal(insufficient.status, "insufficient-history");
  assert.equal(insufficient.summary.folds, 0);
  assert.equal(insufficient.summary.rfMeanAbsoluteError, null);
  assert.ok(insufficient.reason);

  const reversed = generatedDraws(12).reverse();
  assert.throws(
    () => evaluateEnsembleWalkForward(reversed, { folds: 1, warmupDraws: 10 }),
    /oldest-to-newest/,
  );
});
