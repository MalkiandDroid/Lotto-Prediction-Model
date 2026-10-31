import assert from "node:assert/strict";
import test from "node:test";
import {
  analyzeTicketPatterns,
  calculateModelAgreement,
  randomBaselineTailProbability,
  scoreTicketOutcome,
} from "../server/ticket-flags";

const emptyHistory: number[][] = [];

test("flags repeated endings and preserves each selected value", () => {
  const result = analyzeTicketPatterns([5, 15, 25, 35, 45, 46], emptyHistory);
  const flag = result.structuralFlags.find((candidate) => candidate.id === "last-digit-count");
  assert.ok(flag);
  assert.deepEqual(flag.affectedNumbers, [5, 15, 25, 35, 45]);
  assert.match(flag.detail, /5 picks end in 5/);
});

test("flags a sliding ten-number window across legacy decade boundaries", () => {
  const result = analyzeTicketPatterns([12, 46, 48, 49, 52, 53], emptyHistory);
  const flag = result.structuralFlags.find(
    (candidate) => candidate.id === "five-in-sliding-ten-window",
  );
  assert.ok(flag);
  assert.deepEqual(flag.affectedNumbers, [46, 48, 49, 52, 53]);
});

test("flags four-number runs and distinguishes a five-number run", () => {
  const four = analyzeTicketPatterns([10, 11, 12, 13, 25, 35], emptyHistory);
  assert.ok(four.structuralFlags.some((flag) => flag.id === "run-under-four"));
  assert.ok(!four.structuralFlags.some((flag) => flag.id === "run-under-five"));

  const five = analyzeTicketPatterns([10, 11, 12, 13, 14, 35], emptyHistory);
  assert.ok(five.structuralFlags.some((flag) => flag.id === "run-under-five"));
  assert.ok(five.structuralFlags.some((flag) => flag.id === "run-under-four"));
});

test("counts repeated digits across six zero-padded two-digit picks", () => {
  const result = analyzeTicketPatterns([11, 12, 13, 14, 15, 26], emptyHistory);
  const flag = result.structuralFlags.find(
    (candidate) => candidate.id === "digit-repeats-six-of-twelve",
  );
  assert.ok(flag);
  assert.match(flag.detail, /appears 6 times across the six two-digit picks/);
  assert.deepEqual(flag.affectedNumbers, [11, 12, 13, 14, 15]);
});

test("historical rarity is descriptive and waits for the configured sample minimum", () => {
  const candidate = [1, 10, 20, 30, 40, 59];
  const recurringDraw = [1, 2, 3, 4, 5, 21];
  const shortHistory = Array.from({ length: 29 }, () => [...recurringDraw]);
  const at29 = analyzeTicketPatterns(candidate, shortHistory).historicalRarity
    .find((metric) => metric.id === "spread");
  assert.equal(at29?.sampleSize, 29);
  assert.equal(at29?.isRare, false);

  const at30 = analyzeTicketPatterns(candidate, [...shortHistory, [...recurringDraw]])
    .historicalRarity.find((metric) => metric.id === "spread");
  assert.equal(at30?.sampleSize, 30);
  assert.equal(at30?.occurrenceCount, 0);
  assert.equal(at30?.empiricalRate, 0);
  assert.equal(at30?.isRare, true);
  assert.equal(at30?.rareRateCutoff, 0.05);
});

test("history metrics count actual draws, not synthetic cross-draw sequences", () => {
  const candidate = [10, 11, 12, 13, 14, 59];
  const history = [
    [1, 10, 20, 30, 40, 50],
    [11, 12, 13, 14, 15, 59],
  ];
  const result = analyzeTicketPatterns(candidate, history);
  const longestRun = result.historicalRarity.find((metric) => metric.id === "longest-run");
  assert.equal(longestRun?.sampleSize, 2);
  assert.equal(longestRun?.occurrenceCount, 1);
});

test("three shared picks flag both model tickets and ensemble alignment", () => {
  const tickets = [
    {
      ticketKind: "model" as const,
      modelKey: "markov" as const,
      modelLabel: "Markov",
      numbers: [1, 2, 3, 4, 5, 6],
    },
    {
      ticketKind: "model" as const,
      modelKey: "rf" as const,
      modelLabel: "RF",
      numbers: [1, 2, 3, 20, 21, 22],
    },
    {
      ticketKind: "ensemble" as const,
      modelKey: "ensemble" as const,
      modelLabel: "Ensemble",
      numbers: [1, 2, 3, 30, 31, 32],
    },
  ];
  const first = calculateModelAgreement(tickets);
  const second = calculateModelAgreement(tickets);
  assert.deepEqual(first, second);
  assert.deepEqual(first[0][0].sharedNumbers, [1, 2, 3]);
  assert.equal(first[0][0].relation, "model-pair");
  assert.equal(first[1][0].relation, "model-pair");
  assert.equal(first[2][0].relation, "ensemble-alignment");
});

test("bonus is an equal additional hit and has a uniform-draw baseline", () => {
  const outcome = scoreTicketOutcome(
    [1, 2, 3, 4, 5, 6],
    [1, 2, 30, 31, 32, 33],
    3,
  );
  assert.equal(outcome.winningHits, 2);
  assert.equal(outcome.bonusHit, true);
  assert.equal(outcome.totalEventHits, 3);
  assert.ok(outcome.randomBaselineTailProbability > 0);
  assert.ok(outcome.randomBaselineTailProbability < 1);
  assert.equal(randomBaselineTailProbability(0), 1);
});

test("identical inputs produce identical structural and historical diagnostics", () => {
  const ticket = [5, 15, 25, 35, 45, 46];
  const history = [[1, 2, 3, 4, 5, 21], [3, 11, 19, 27, 35, 43]];
  assert.deepEqual(
    analyzeTicketPatterns(ticket, history),
    analyzeTicketPatterns(ticket, history),
  );
});
