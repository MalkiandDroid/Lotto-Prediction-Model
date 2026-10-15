import assert from "node:assert/strict";
import test from "node:test";
import {
  analyzeDigitMutations,
  buildDigitRepresentation,
} from "../server/digit-mutation.ts";

test("preserves original source order, number boundaries, and digit positions", () => {
  const representation = buildDigitRepresentation([12, 3, 45], 7);

  assert.equal(representation.drawIndex, 7);
  assert.deepEqual(representation.numbers, [12, 3, 45]);
  assert.equal(representation.variableWidth, "12345");
  assert.deepEqual(
    representation.variableTokens.map((token) => ({
      numberIndex: token.sourceNumberIndex,
      digitOffset: token.digitOffset,
      concatenatedOffset: token.concatenatedOffset,
    })),
    [
      { numberIndex: 0, digitOffset: 0, concatenatedOffset: 0 },
      { numberIndex: 0, digitOffset: 1, concatenatedOffset: 1 },
      { numberIndex: 1, digitOffset: 0, concatenatedOffset: 2 },
      { numberIndex: 2, digitOffset: 0, concatenatedOffset: 3 },
      { numberIndex: 2, digitOffset: 1, concatenatedOffset: 4 },
    ],
  );
});

test("keeps variable-width strings and exposes leading zeros only in the explicit fixed-width form", () => {
  const representation = buildDigitRepresentation([1, 2, 10]);

  assert.equal(representation.variableWidth, "1210");
  assert.equal(representation.fixedWidth, "010210");
  assert.equal(representation.variableTokens[0].digit, "1");
  assert.equal(representation.fixedTokens[0].digit, "0");
  assert.equal(representation.fixedTokens[1].digit, "1");
});

test("finds repeated and overlapping digit substrings", () => {
  const diagnostics = analyzeDigitMutations([[11, 11], [11, 11]], {
    maxFindingsPerTransition: 200,
  });

  assert.ok(
    diagnostics.transitions[0].candidates.some(
      (candidate) =>
        candidate.operator === "repeated-substring" &&
        candidate.transitionPair === "11→11",
    ),
  );
});

test("evaluates modulo-10 plus and minus digit shifts independently", () => {
  const diagnostics = analyzeDigitMutations([[9, 0], [0, 9]], {
    maxFindingsPerTransition: 200,
  });
  const shifts = diagnostics.transitions[0].candidates.filter(
    (candidate) => candidate.operator === "digit-shift",
  );

  assert.ok(shifts.some((candidate) => candidate.shift === 1 && candidate.transitionPair === "9→0"));
  assert.ok(shifts.some((candidate) => candidate.shift === -1 && candidate.transitionPair === "0→9"));
});

test("keeps reverse transition direction separate from forward direction", () => {
  const diagnostics = analyzeDigitMutations([[12], [23], [12]], {
    maxFindingsPerTransition: 200,
  });
  const forwardPairs = new Set(
    diagnostics.transitions[0].candidates.map((candidate) => candidate.transitionPair),
  );
  const reversePairs = new Set(
    diagnostics.transitions[1].candidates.map((candidate) => candidate.transitionPair),
  );

  assert.ok(forwardPairs.has("1→2"));
  assert.ok(reversePairs.has("2→1"));
  assert.notEqual("1→2", "2→1");
});

test("retains cross-number-boundary provenance", () => {
  const diagnostics = analyzeDigitMutations([[12, 34], [12, 34]], {
    maxFindingsPerTransition: 200,
  });
  const boundaryFinding = diagnostics.transitions[0].candidates.find(
    (candidate) => candidate.operator === "cross-number-boundary",
  );

  assert.ok(boundaryFinding);
  assert.ok((boundaryFinding?.sourceNumberIndices.length ?? 0) > 1);
  assert.equal(boundaryFinding?.crossesNumberBoundary, true);
});

test("is deterministic for identical inputs and seed", () => {
  const input = [[1, 11, 29], [2, 12, 39], [9, 19, 49]];
  const first = analyzeDigitMutations(input, { seed: 17, maxFindingsPerTransition: 100 });
  const second = analyzeDigitMutations(input, { seed: 17, maxFindingsPerTransition: 100 });

  assert.deepEqual(first, second);
});

test("does not create cross-draw windows unless explicitly enabled", () => {
  const withoutCrossDraw = analyzeDigitMutations([[12], [34]], {
    maxFindingsPerTransition: 200,
  });
  const withCrossDraw = analyzeDigitMutations([[12], [34]], {
    allowCrossDrawTransitions: true,
    maxFindingsPerTransition: 200,
  });

  assert.equal(
    withoutCrossDraw.transitions[0].candidates.some(
      (candidate) => candidate.crossesDrawBoundary,
    ),
    false,
  );
  assert.ok(
    withCrossDraw.transitions[0].candidates.some(
      (candidate) =>
        candidate.operator === "cross-draw-boundary" &&
        candidate.crossesDrawBoundary,
    ),
  );
});
