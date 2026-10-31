import assert from "node:assert/strict";
import test from "node:test";
import { api } from "../shared/routes.ts";
import type { Draw } from "../shared/schema.ts";
import {
  evaluateEnsembleWalkForward,
  jensenShannonDivergenceBits,
  scoreTicketHits,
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

test("Markov divergence compares equally weighted winner and bonus events", () => {
  const sameDistribution = Array(59).fill(0) as number[];
  for (let number = 1; number <= 7; number += 1) sameDistribution[number - 1] = 1 / 7;
  assert.ok(Math.abs(jensenShannonDivergenceBits(sameDistribution, [1, 2, 3, 4, 5, 6, 7])) < 1e-12);

  const disjointDistribution = Array(59).fill(0) as number[];
  for (let number = 1; number <= 7; number += 1) disjointDistribution[number - 1] = 1 / 7;
  assert.ok(Math.abs(jensenShannonDivergenceBits(disjointDistribution, [8, 9, 10, 11, 12, 13, 14]) - 1) < 1e-12);
});

test("a bonus match earns the same one-hit credit as any winning-number match", () => {
  assert.deepEqual(scoreTicketHits([51], [1, 2, 3, 4, 5, 6], 51), {
    winningNumberHits: 0,
    bonusHit: true,
    realizedHits: 1,
  });
  assert.deepEqual(scoreTicketHits([31], [31, 2, 3, 4, 5, 6], 51), {
    winningNumberHits: 1,
    bonusHit: false,
    realizedHits: 1,
  });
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
    assert.equal(fold.actualBonus, target.bonus);
    assert.equal(fold.actualTotalEventSum, fold.actualSum + (target.bonus ?? 0));
    assert.ok(fold.markovJensenShannonBits >= 0 && fold.markovJensenShannonBits <= 1);
    assert.equal(fold.hmmStateAgreed, fold.hmmPredictedState === fold.hmmRealizedState);
    assert.equal(fold.rfEventProbabilities.length, 59);
    assert.equal(fold.nnEventProbabilities.length, 59);
    assert.ok(Math.abs(fold.rfEventProbabilities.reduce((sum, value) => sum + value, 0) - 1) < 1e-8);
    assert.ok(Math.abs(fold.nnEventProbabilities.reduce((sum, value) => sum + value, 0) - 1) < 1e-8);
    const realizedEvents = [...fold.actualNumbers, ...(fold.actualBonus === null ? [] : [fold.actualBonus])];
    const realizedDistribution = Array(59).fill(0) as number[];
    for (const number of realizedEvents) realizedDistribution[number - 1] += 1 / realizedEvents.length;
    const expectedRfMae = fold.rfEventProbabilities.reduce(
      (sum, value, index) => sum + Math.abs(value - realizedDistribution[index]),
      0,
    ) / 59;
    assert.ok(Math.abs(fold.rfMeanAbsoluteError - expectedRfMae) < 1e-12);
    assert.equal(
      fold.selectedTicket.realizedHits,
      fold.selectedTicket.numbers.filter((number) =>
        fold.actualNumbers.includes(number) || number === fold.actualBonus,
      ).length,
    );
    assert.equal(fold.selectedTicket.bonusHit, fold.selectedTicket.numbers.includes(fold.actualBonus!));
    assert.equal(fold.selectedTicket.ticketKind, "ensemble");
    assert.equal(
      fold.selectedTicket.absoluteSumDifference,
      Math.abs(fold.selectedTicket.numbers.reduce((sum, number) => sum + number, 0) - fold.actualSum),
    );
    assert.ok(["passed", "fallback"].includes(fold.selectedTicket.filterStatus));
  }

  assert.equal(result.summary.deterministicRepeat.checkedFolds, 3);
  assert.equal(result.summary.deterministicRepeat.exactRepeatFolds, 3);
  assert.equal(result.summary.deterministicRepeat.agreementRate, 1);
  assert.equal(result.folds[0].tickets.length, 10);
  assert.equal(result.folds[0].tickets.filter((ticket) => ticket.ticketKind === "model").length, 7);
  assert.equal(result.folds[0].tickets.filter((ticket) => ticket.ticketKind === "ensemble").length, 3);
  assert.equal(result.summary.ticketHitComparisons.length, 8);
  assert.deepEqual(
    result.summary.ticketHitComparisons.map(({ modelKey }) => modelKey),
    ["markov", "hmm", "sum", "rf", "nn", "frequency", "digit-mutation", "random-baseline"],
  );
  assert.equal(result.summary.ticketHitComparisons.at(-1)?.foldCount, 3);
  for (const fold of result.folds) {
    assert.equal(fold.randomBaseline.numbers.length, 6);
    assert.equal(new Set(fold.randomBaseline.numbers).size, 6);
    assert.ok(fold.randomBaseline.numbers.every((number) => number >= 1 && number <= 59));
    assert.equal(fold.randomBaseline.filterStatus, "passed");
    assert.equal(
      fold.randomBaseline.realizedHits,
      fold.randomBaseline.numbers.filter((number) =>
        fold.actualNumbers.includes(number) || number === fold.actualBonus,
      ).length,
    );
  }
  assert.equal(result.summary.hitDistribution.reduce((sum, entry) => sum + entry.foldCount, 0), 3);
  assert.doesNotThrow(() => api.walkForwardEvaluation.run.responses[200].parse(result));
});

test("random baseline tickets and per-model hit summaries are reproducible", () => {
  const chronological = generatedDraws(16);
  const first = evaluateEnsembleWalkForward(chronological, { folds: 4, warmupDraws: 10 });
  const repeat = evaluateEnsembleWalkForward(chronological, { folds: 4, warmupDraws: 10 });
  assert.deepEqual(
    first.folds.map((fold) => fold.randomBaseline),
    repeat.folds.map((fold) => fold.randomBaseline),
  );
  assert.deepEqual(first.summary.ticketHitComparisons, repeat.summary.ticketHitComparisons);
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
