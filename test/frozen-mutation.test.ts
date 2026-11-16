import assert from "node:assert/strict";
import test from "node:test";
import { frozenMutationApi } from "../shared/frozen-mutation";
import {
  evaluateFrozenMutation, fingerprint, freezeMutationHypothesis, nextFutureDrawDate,
} from "../server/frozen-mutation";
import type { AuditDraw } from "../server/digit-predecessor-audit";

const history: AuditDraw[] = [
  { id: 1, drawDate: "2026-11-11", winningNumbers: [1, 2, 3, 4, 5, 6], bonus: 7 },
  { id: 2, drawDate: "2026-11-14", winningNumbers: [24, 23, 5, 6, 7, 8], bonus: 51 },
];
const now = new Date("2026-11-16T14:00:00Z");
const outcome: AuditDraw = {
  id: 3, drawDate: "2026-11-18", winningNumbers: [1, 2, 3, 4, 5, 6], bonus: 31,
};

test("freezes deterministic candidates and matched random sets using only the latest source", () => {
  const before = structuredClone(history);
  const frozen = freezeMutationHypothesis(history, 31, now, 123);
  assert.deepEqual(frozen, freezeMutationHypothesis(history, 31, now, 123));
  assert.deepEqual(history, before);
  assert.equal(frozen.targetDrawDate, "2026-11-18");
  assert.equal(frozen.cutoffDate, "2026-11-14");
  assert.ok(frozen.candidates.includes(31)); // 24|23 -> 42 -> 31
  assert.ok(frozen.candidates.includes(51)); // equal bonus source
  assert.equal(frozen.candidates.length, frozen.randomCandidates.length);
  assert.equal(new Set(frozen.randomCandidates).size, frozen.candidates.length);
  assert.notDeepEqual(frozen.randomCandidates, freezeMutationHypothesis(history, 31, now, 456).randomCandidates);
  assert.equal(frozen.historyCount, 2);
});

test("frozen evaluation stays pending until its exact future draw arrives", () => {
  const frozen = freezeMutationHypothesis(history, 31, now);
  assert.equal(evaluateFrozenMutation(frozen, history, now.toISOString()).status, "pending");
  const scored = evaluateFrozenMutation(frozen, [...history, outcome], now.toISOString());
  assert.equal(scored.status, "evaluated");
  if (scored.status !== "evaluated") return;
  assert.equal(scored.targetOccurred, true);
  assert.equal(scored.targetResult, "TP");
  assert.ok(scored.model.hits.includes(31), "bonus earns the same event credit");
  assert.equal(scored.model.truePositives + scored.model.falseNegatives, 7);
  assert.equal(scored.model.truePositives + scored.model.falsePositives, frozen.candidates.length);
  assert.deepEqual(scored, evaluateFrozenMutation(frozen, [
    ...history, outcome,
    { ...outcome, id: 4, drawDate: "2026-11-21", winningNumbers: [10, 11, 12, 13, 14, 15] },
  ], now.toISOString()), "later outcomes cannot change this result");
});

test("freezing rejects stale, future, reversed, duplicate and invalid-target inputs", () => {
  assert.throws(() => freezeMutationHypothesis(history.slice(0, 1), 31, now), /Sync/);
  assert.throws(() => freezeMutationHypothesis([...history].reverse(), 31, now), /chronological/);
  assert.throws(() => freezeMutationHypothesis([history[0], history[0]], 31, now), /chronological/);
  assert.throws(() => freezeMutationHypothesis([...history, outcome], 31, now), /Sync/);
  assert.throws(() => freezeMutationHypothesis(history, 60, now), /1–59/);
  assert.equal(nextFutureDrawDate(new Date("2026-11-18T01:00:00Z")), "2026-11-21", "no same-day registrations");
});

test("changed history, missing adjacent draws and late commitments are invalidated, not credited", () => {
  const frozen = freezeMutationHypothesis(history, 31, now);
  const corrected = structuredClone(history);
  corrected[0].bonus = 59;
  assert.equal(evaluateFrozenMutation(frozen, [...corrected, outcome], now.toISOString()).status, "invalidated");
  assert.equal(evaluateFrozenMutation(frozen, [...history, { ...outcome, drawDate: "2026-11-21" }], now.toISOString()).status, "invalidated");
  assert.equal(evaluateFrozenMutation(frozen, [...history, outcome], "2026-11-18T00:00:00Z").status, "invalidated");
});

test("canonical commitment hashes survive JSONB object-key reordering", () => {
  const frozen = freezeMutationHypothesis(history, 31, now);
  const reordered = Object.fromEntries(Object.entries(frozen).reverse());
  assert.equal(fingerprint(frozen), fingerprint(reordered));
  assert.equal(fingerprint(frozen), fingerprint(JSON.parse(JSON.stringify(frozen))));
  assert.notEqual(fingerprint(frozen), fingerprint({ ...frozen, targetNumber: 32 }));
});

test("API contract includes committed inputs, target-specific and random outcomes", () => {
  const payload = freezeMutationHypothesis(history, 31, now);
  const record = {
    id: 1, frozenAt: now.toISOString(), commitmentHash: fingerprint(payload), payload,
    outcome: evaluateFrozenMutation(payload, [...history, outcome], now.toISOString()),
  };
  assert.deepEqual(frozenMutationApi.record.parse(record), record);
  assert.equal(frozenMutationApi.input.safeParse({ targetNumber: 31, candidates: [31] }).success, false);
});
