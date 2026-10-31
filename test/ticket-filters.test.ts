import assert from "node:assert/strict";
import test from "node:test";
import {
  evaluateTicketFilters,
  proposeTicket,
} from "../server/ensemble.ts";

type FilterId = ReturnType<typeof evaluateTicketFilters>[number]["id"];

function check(numbers: number[], id: FilterId) {
  const result = evaluateTicketFilters(numbers).find((item) => item.id === id);
  assert.ok(result, `missing filter ${id}`);
  return result;
}

test("all seven checks are stable and a four-pick band concentration passes", () => {
  const spreadOut = [56, 2, 45, 12, 34, 23];
  assert.equal(evaluateTicketFilters(spreadOut).length, 7);
  assert.ok(evaluateTicketFilters(spreadOut).every((item) => item.passed));
  assert.deepEqual(evaluateTicketFilters(spreadOut), evaluateTicketFilters([...spreadOut].reverse()));

  const fourInOneBand = [11, 13, 15, 17, 21, 31];
  assert.equal(check(fourInOneBand, "not-one-decade").passed, true);
  assert.match(check(fourInOneBand, "not-one-decade").measurement, /4\/6 in 11–20/);
});

test("consecutive-run boundaries and the overlapping rules are explicit", () => {
  const fiveRun = evaluateTicketFilters([1, 2, 3, 4, 5, 20]);
  const runFiveRule = fiveRun.find((item) => item.id === "run-under-five");
  const runFourRule = fiveRun.find((item) => item.id === "run-under-four");
  assert.equal(runFiveRule?.passed, false);
  assert.equal(runFourRule?.passed, false);
  assert.match(runFiveRule?.overlapNote ?? "", /rule 4/i);

  const fourRun = evaluateTicketFilters([1, 2, 3, 4, 15, 30]);
  assert.equal(fourRun.find((item) => item.id === "run-under-five")?.passed, true);
  assert.equal(fourRun.find((item) => item.id === "run-under-four")?.passed, false);
});

test("band and spread checks report their exact boundaries", () => {
  assert.equal(check([11, 12, 13, 14, 15, 16], "not-one-decade").passed, false);

  for (const spread of [7, 8, 9]) {
    assert.equal(
      check([11, 12, 13, 14, 15, 11 + spread], "exclude-spread-seven-to-nine").passed,
      false,
    );
  }
  const spreadNine = check([11, 13, 15, 17, 19, 20], "spread-over-nine");
  assert.equal(spreadNine.passed, false);
  assert.match(spreadNine.measurement, /Spread: 9/);

  const spreadTen = check([11, 13, 15, 17, 20, 21], "spread-over-nine");
  assert.equal(spreadTen.passed, true);

  const excludedSpread = check([14, 15, 16, 17, 18, 22], "exclude-spread-seven-to-nine");
  assert.equal(excludedSpread.passed, false);
  assert.match(excludedSpread.overlapNote ?? "", /rule 3/i);
});

test("repeated digit filters fail at five matching picks", () => {
  assert.equal(check([1, 11, 21, 31, 42, 53], "last-digit-count").passed, true);
  const repeatedLast = check([1, 11, 21, 31, 41, 53], "last-digit-count");
  assert.equal(repeatedLast.passed, false);
  assert.match(repeatedLast.measurement, /5\/6 end in 1/);

  assert.equal(check([10, 12, 14, 16, 25, 37], "first-digit-count").passed, true);
  const repeatedFirst = check([10, 12, 14, 16, 18, 25], "first-digit-count");
  assert.equal(repeatedFirst.passed, false);
  assert.match(repeatedFirst.measurement, /5\/6 start with 1/);
});

test("ticket search is deterministic for a fixed seed and fallback includes checks", () => {
  const scores = new Map(Array.from({ length: 59 }, (_, index) => [index + 1, 1 / (index + 1)]));
  assert.deepEqual(
    proposeTicket(scores, 1234, 250),
    proposeTicket(scores, 1234, 250),
  );

  const fallbackScores = new Map([10, 11, 12, 13, 14, 15].map((number, index) => [number, 6 - index]));
  const fallback = proposeTicket(fallbackScores, 1234, 0);
  assert.equal(fallback.passed, false);
  assert.deepEqual(fallback.numbers, [10, 11, 12, 13, 14, 15]);
  assert.equal(fallback.filterChecks.length, 7);
  assert.ok(fallback.filterChecks.some((item) => !item.passed));
});
