import assert from "node:assert/strict";
import test from "node:test";
import {
  buildDigitMutationFeatureRows,
} from "../server/digit-mutation-features.ts";
import { DIGIT_MUTATION_LAB_FEATURE_KEYS } from "../server/digit-mutation.ts";
import { generateEnsemblePredictions } from "../server/ensemble.ts";
import type { Draw } from "../shared/schema.ts";

const sourceDraw = [24, 23, 7, 12, 35, 48];
const repeatedPatternDraw = [24, 23, 31, 7, 12, 35];

function generatedDraw(index: number): number[] {
  return Array.from({ length: 6 }, (_, position) => ((index * 7 + position * 9) % 59) + 1);
}

test("mutation model features retain fixed-width cross-boundary source patterns", () => {
  const rows = buildDigitMutationFeatureRows([sourceDraw]);
  const targetIndex = 31 - 1;

  assert.ok(rows[0].currentWindowMatches[targetIndex] > 0);
  assert.ok(rows[0].candidateScores[targetIndex] > 0);
});

test("leading-zero windows remain eligible in the explicitly fixed-width feature stream", () => {
  const rows = buildDigitMutationFeatureRows([[1, 2, 5, 6, 7, 8]]);

  assert.ok(rows[0].currentWindowMatches[0] > 0);
});

test("recent target occurrence rates and exact pattern recurrence use only prior transitions", () => {
  const rows = buildDigitMutationFeatureRows([sourceDraw, repeatedPatternDraw]);
  const targetIndex = 31 - 1;

  assert.equal(rows[0].historicalMatchRates[targetIndex], 0.5);
  assert.equal(rows[1].historicalMatchRates[targetIndex], 2 / 3);
  assert.equal(rows[1].recentOccurrenceMatchRates[targetIndex], 2 / 3);
  assert.ok(rows[1].exactPatternRecurrenceCounts[targetIndex] > 0);
  assert.ok(rows[1].candidateScores[targetIndex] > 0);
  assert.equal(rows[1].mutationLabFeatures.length, DIGIT_MUTATION_LAB_FEATURE_KEYS.length);
  assert.ok(rows[1].mutationLabFeatures.some((value) => value > 0));
});

test("multi-draw chain recurrence raises support only after the chain is historically observed", () => {
  const oldestDraw = [53, 5, 6, 7, 8, 9];
  const middleDraw = [24, 23, 5, 6, 7, 8];
  const latestDraw = [24, 23, 31, 5, 6, 7];
  const rows = buildDigitMutationFeatureRows([oldestDraw, middleDraw, latestDraw]);

  assert.equal(rows[1].multiDrawChainRecurrenceCounts[30], 0);
  assert.ok(rows[2].multiDrawChainRecurrenceCounts[30] > 0);
});

test("walk-forward comparison features are expanding, deterministic, and exclude future draws", () => {
  const chronological = Array.from({ length: 36 }, (_, index) => generatedDraw(index));
  const changedFuture = chronological.map((draw) => [...draw]);
  for (let index = 32; index < changedFuture.length; index += 1) {
    changedFuture[index] = generatedDraw(index + 101);
  }

  const first = buildDigitMutationFeatureRows(chronological);
  const repeated = buildDigitMutationFeatureRows(chronological);
  const futureChanged = buildDigitMutationFeatureRows(changedFuture);

  assert.equal(first[30].walkForwardComparison.completedFolds, 0);
  assert.equal(first[31].walkForwardComparison.completedFolds, 1);
  assert.deepEqual(first, repeated);
  assert.deepEqual(first[31], futureChanged[31]);
});

test("historical sum regimes are cutoff-safe when later draw sums change", () => {
  const chronological = Array.from({ length: 24 }, (_, index) => generatedDraw(index));
  const changedFuture = chronological.map((draw) => [...draw]);
  for (let index = 14; index < changedFuture.length; index += 1) {
    changedFuture[index] = generatedDraw(index + 203);
  }

  const originalRows = buildDigitMutationFeatureRows(chronological);
  const changedRows = buildDigitMutationFeatureRows(changedFuture);

  assert.deepEqual(originalRows[13], changedRows[13]);
});

test("ensemble predictions expose and deterministically use a separate mutation vote", () => {
  const chronological = Array.from({ length: 36 }, (_, index) => generatedDraw(index));
  const newestFirst: Draw[] = chronological.map((winningNumbers, index) => ({
    id: index + 1,
    drawDate: new Date(Date.UTC(2025, 0, index + 1)).toISOString().slice(0, 10),
    winningNumbers,
    bonus: (index % 59) + 1,
    extra: ((index + 7) % 59) + 1,
    createdAt: new Date(Date.UTC(2025, 0, index + 1)),
  })).reverse();

  const first = generateEnsemblePredictions(newestFirst);
  const repeated = generateEnsemblePredictions(newestFirst);

  assert.equal(first.length, 10);
  const mutationTicket = first.find((prediction) => prediction.modelKey === "digit-mutation");
  assert.ok(mutationTicket);
  assert.match(mutationTicket.details.modelName, /mutation/i);
  assert.ok(mutationTicket.details.mutationTop.length > 0);
  assert.ok(mutationTicket.details.mutationTop.every((number) => number >= 1 && number <= 59));
  assert.ok(first.filter((prediction) => prediction.ticketKind === "model").length === 7);
  assert.ok(first.filter((prediction) => prediction.ticketKind === "ensemble").length === 3);
  assert.ok(first.every((prediction) => prediction.numbers.length === 6));
  assert.ok(first.some((prediction) => prediction.reasoning.some((reason) => reason.startsWith("Digit mutation lead:"))));
  assert.deepEqual(first, repeated);
});
