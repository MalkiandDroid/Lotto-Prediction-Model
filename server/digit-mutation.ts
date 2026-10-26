/**
 * Digit mutation diagnostics preserve boundaries and provenance. The full
 * retrospective report is not fed directly into predictions; a compact
 * adjacent-transition summary is exposed for cutoff-safe supervised features.
 */

export type DigitOperator =
  | "digit-shift"
  | "substring-window"
  | "repeated-substring"
  | "alignment-shift"
  | "cross-number-boundary"
  | "cross-draw-boundary";

export type DigitDirection = "forward" | "backward" | "aligned" | "source-to-target";

export type DigitToken = {
  drawIndex: number;
  sourceNumberIndex: number;
  digitOffset: number;
  concatenatedOffset: number;
  digit: string;
  numberValue: number;
};

export type DigitStringRepresentation = {
  drawIndex: number;
  numbers: number[];
  variableWidth: string;
  fixedWidth: string;
  variableTokens: DigitToken[];
  fixedTokens: DigitToken[];
};

export type DigitCandidateFinding = {
  sourceDrawIndex: number;
  targetDrawIndex: number;
  sourceNumberIndices: number[];
  targetNumberIndices: number[];
  sourceDigitOffsets: number[];
  targetDigitOffsets: number[];
  operator: DigitOperator;
  direction: DigitDirection;
  sourceSubstring: string;
  targetSubstring: string;
  outputSubstring: string;
  transitionPair: string;
  shift: number | null;
  crossesNumberBoundary: boolean;
  crossesDrawBoundary: boolean;
};

export type DigitTransitionDiagnostic = {
  previousDrawIndex: number;
  nextDrawIndex: number;
  sourceConcatenated: string;
  targetConcatenated: string;
  sourceFixedWidth: string;
  targetFixedWidth: string;
  candidates: DigitCandidateFinding[];
};

export type DigitMutationCount = {
  transitionPair: string;
  operator: DigitOperator;
  direction: DigitDirection;
  outputSubstring: string;
  count: number;
};

export type DigitMutationOptions = {
  seed?: number;
  allowCrossDrawTransitions?: boolean;
  transitionLimit?: number;
  maxFindingsPerTransition?: number;
  maxCounts?: number;
};

export type DigitMutationDiagnostics = {
  seed: number;
  allowCrossDrawTransitions: boolean;
  analyzedDrawCount: number;
  analyzedTransitionCount: number;
  totalCandidateFindings: number;
  variableWidthRepresentation: "variable-width";
  fixedWidthRepresentation: "fixed-width-2-digit (explicit only)";
  representations: DigitStringRepresentation[];
  transitions: DigitTransitionDiagnostic[];
  counts: DigitMutationCount[];
};

const DEFAULT_SEED = 0;
const DEFAULT_MAX_FINDINGS = 120;
const DEFAULT_MAX_COUNTS = 80;
export const DIGIT_MUTATION_LAB_RECENT_TRANSITIONS = 12;
const DEFAULT_TRANSITION_LIMIT = DIGIT_MUTATION_LAB_RECENT_TRANSITIONS;
const MIN_WINDOW_LENGTH = 2;
const MAX_WINDOW_LENGTH = 4;

function uniqueNumbers(values: number[]): number[] {
  return [...new Set(values)];
}

function makeTokens(
  drawIndex: number,
  numbers: number[],
  encodedNumbers: string[],
): DigitToken[] {
  const tokens: DigitToken[] = [];
  let concatenatedOffset = 0;

  encodedNumbers.forEach((encodedNumber, sourceNumberIndex) => {
    [...encodedNumber].forEach((digit, digitOffset) => {
      tokens.push({
        drawIndex,
        sourceNumberIndex,
        digitOffset,
        concatenatedOffset: concatenatedOffset + digitOffset,
        digit,
        numberValue: numbers[sourceNumberIndex],
      });
    });
    concatenatedOffset += encodedNumber.length;
  });

  return tokens;
}

export function buildDigitRepresentation(
  numbers: number[],
  drawIndex = 0,
): DigitStringRepresentation {
  const variableNumbers = numbers.map((number) => String(number));
  const fixedNumbers = numbers.map((number) => String(number).padStart(2, "0"));

  return {
    drawIndex,
    numbers: [...numbers],
    variableWidth: variableNumbers.join(""),
    fixedWidth: fixedNumbers.join(""),
    variableTokens: makeTokens(drawIndex, numbers, variableNumbers),
    fixedTokens: makeTokens(drawIndex, numbers, fixedNumbers),
  };
}

function tokenSlice(tokens: DigitToken[], start: number, length: number): DigitToken[] {
  return tokens.slice(start, start + length);
}

function spansNumberBoundary(tokens: DigitToken[]): boolean {
  return new Set(tokens.map((token) => token.sourceNumberIndex)).size > 1;
}

function createFinding(
  sourceTokens: DigitToken[],
  targetTokens: DigitToken[],
  sourceStart: number,
  targetStart: number,
  length: number,
  operator: DigitOperator,
  direction: DigitDirection,
  shift: number | null,
  outputSubstring: string,
  crossesDrawBoundary = false,
): DigitCandidateFinding {
  const sourceSlice = tokenSlice(sourceTokens, sourceStart, length);
  const targetSlice = tokenSlice(targetTokens, targetStart, length);
  const sourceSubstring = sourceSlice.map((token) => token.digit).join("");
  const targetSubstring = targetSlice.map((token) => token.digit).join("");

  return {
    sourceDrawIndex: sourceSlice[0]?.drawIndex ?? -1,
    targetDrawIndex: targetSlice[0]?.drawIndex ?? -1,
    sourceNumberIndices: uniqueNumbers(sourceSlice.map((token) => token.sourceNumberIndex)),
    targetNumberIndices: uniqueNumbers(targetSlice.map((token) => token.sourceNumberIndex)),
    sourceDigitOffsets: sourceSlice.map((token) => token.digitOffset),
    targetDigitOffsets: targetSlice.map((token) => token.digitOffset),
    operator,
    direction,
    sourceSubstring,
    targetSubstring,
    outputSubstring,
    transitionPair: `${sourceSubstring}→${targetSubstring}`,
    shift,
    crossesNumberBoundary: spansNumberBoundary(sourceSlice) || spansNumberBoundary(targetSlice),
    crossesDrawBoundary,
  };
}

function findingKey(finding: DigitCandidateFinding): string {
  return [
    finding.operator,
    finding.direction,
    finding.sourceDrawIndex,
    finding.targetDrawIndex,
    finding.sourceNumberIndices.join(","),
    finding.targetNumberIndices.join(","),
    finding.sourceDigitOffsets.join(","),
    finding.targetDigitOffsets.join(","),
    finding.sourceSubstring,
    finding.targetSubstring,
    finding.shift ?? "",
  ].join("|");
}

function addFinding(
  findings: Map<string, DigitCandidateFinding>,
  finding: DigitCandidateFinding,
): void {
  const key = findingKey(finding);
  if (!findings.has(key)) findings.set(key, finding);
}

function digitShiftFindings(
  sourceTokens: DigitToken[],
  targetTokens: DigitToken[],
  findings: Map<string, DigitCandidateFinding>,
): void {
  const limit = Math.min(sourceTokens.length, targetTokens.length);

  for (let offset = 0; offset < limit; offset += 1) {
    const sourceDigit = Number(sourceTokens[offset].digit);
    const targetDigit = Number(targetTokens[offset].digit);
    const plusOne = (sourceDigit + 1) % 10;
    const minusOne = (sourceDigit + 9) % 10;

    if (targetDigit === plusOne) {
      addFinding(
        findings,
        createFinding(
          sourceTokens,
          targetTokens,
          offset,
          offset,
          1,
          "digit-shift",
          "source-to-target",
          1,
          String(targetDigit),
        ),
      );
    }
    if (targetDigit === minusOne) {
      addFinding(
        findings,
        createFinding(
          sourceTokens,
          targetTokens,
          offset,
          offset,
          1,
          "digit-shift",
          "source-to-target",
          -1,
          String(targetDigit),
        ),
      );
    }
  }
}

function substringOccurrences(value: string, substring: string): number[] {
  const occurrences: number[] = [];
  for (let index = 0; index <= value.length - substring.length; index += 1) {
    if (value.slice(index, index + substring.length) === substring) occurrences.push(index);
  }
  return occurrences;
}

function substringFindings(
  sourceTokens: DigitToken[],
  targetTokens: DigitToken[],
  findings: Map<string, DigitCandidateFinding>,
): void {
  const sourceString = sourceTokens.map((token) => token.digit).join("");
  const targetString = targetTokens.map((token) => token.digit).join("");

  for (let sourceStart = 0; sourceStart < sourceString.length; sourceStart += 1) {
    for (
      let length = MIN_WINDOW_LENGTH;
      length <= MAX_WINDOW_LENGTH && sourceStart + length <= sourceString.length;
      length += 1
    ) {
      const substring = sourceString.slice(sourceStart, sourceStart + length);
      const targetStarts = substringOccurrences(targetString, substring);
      const repeated =
        substringOccurrences(sourceString, substring).length > 1 ||
        targetStarts.length > 1;

      for (const targetStart of targetStarts) {
        const direction: DigitDirection =
          targetStart === sourceStart
            ? "aligned"
            : targetStart > sourceStart
              ? "forward"
              : "backward";
        addFinding(
          findings,
          createFinding(
            sourceTokens,
            targetTokens,
            sourceStart,
            targetStart,
            length,
            repeated ? "repeated-substring" : "substring-window",
            direction,
            targetStart - sourceStart,
            substring,
          ),
        );
      }
    }
  }
}

function alignmentShiftFindings(
  sourceTokens: DigitToken[],
  targetTokens: DigitToken[],
  findings: Map<string, DigitCandidateFinding>,
): void {
  const sourceString = sourceTokens.map((token) => token.digit).join("");
  const targetString = targetTokens.map((token) => token.digit).join("");
  const maxShift = Math.max(sourceString.length, targetString.length);

  for (let shift = -maxShift; shift <= maxShift; shift += 1) {
    if (shift === 0) continue;
    for (
      let sourceStart = Math.max(0, -shift);
      sourceStart < sourceString.length;
      sourceStart += 1
    ) {
      const targetStart = sourceStart + shift;
      if (targetStart < 0 || targetStart >= targetString.length) continue;

      for (
        let length = MIN_WINDOW_LENGTH;
        length <= MAX_WINDOW_LENGTH;
        length += 1
      ) {
        if (
          sourceStart + length > sourceString.length ||
          targetStart + length > targetString.length ||
          sourceString.slice(sourceStart, sourceStart + length) !==
            targetString.slice(targetStart, targetStart + length)
        ) {
          continue;
        }

        addFinding(
          findings,
          createFinding(
            sourceTokens,
            targetTokens,
            sourceStart,
            targetStart,
            length,
            "alignment-shift",
            shift > 0 ? "forward" : "backward",
            shift,
            sourceString.slice(sourceStart, sourceStart + length),
          ),
        );
      }
    }
  }
}

function crossNumberBoundaryFindings(
  sourceTokens: DigitToken[],
  targetTokens: DigitToken[],
  findings: Map<string, DigitCandidateFinding>,
): void {
  const sourceString = sourceTokens.map((token) => token.digit).join("");
  const targetString = targetTokens.map((token) => token.digit).join("");

  for (let sourceStart = 0; sourceStart < sourceString.length; sourceStart += 1) {
    for (
      let length = MIN_WINDOW_LENGTH;
      length <= MAX_WINDOW_LENGTH && sourceStart + length <= sourceString.length;
      length += 1
    ) {
      const sourceSlice = tokenSlice(sourceTokens, sourceStart, length);
      if (!spansNumberBoundary(sourceSlice)) continue;

      const substring = sourceString.slice(sourceStart, sourceStart + length);
      for (const targetStart of substringOccurrences(targetString, substring)) {
        addFinding(
          findings,
          createFinding(
            sourceTokens,
            targetTokens,
            sourceStart,
            targetStart,
            length,
            "cross-number-boundary",
            targetStart >= sourceStart ? "forward" : "backward",
            targetStart - sourceStart,
            substring,
          ),
        );
      }
    }
  }
}

function crossDrawBoundaryFindings(
  source: DigitStringRepresentation,
  target: DigitStringRepresentation,
  findings: Map<string, DigitCandidateFinding>,
): void {
  const sourceTokens = source.variableTokens;
  const targetTokens = target.variableTokens;
  const sourceTail = sourceTokens.slice(-MAX_WINDOW_LENGTH);
  const targetHead = targetTokens.slice(0, MAX_WINDOW_LENGTH);
  const combinedTokens = [...sourceTail, ...targetHead];

  for (let start = 0; start < sourceTail.length; start += 1) {
    for (
      let length = MIN_WINDOW_LENGTH;
      length <= MAX_WINDOW_LENGTH && start + length <= combinedTokens.length;
      length += 1
    ) {
      const slice = combinedTokens.slice(start, start + length);
      const crossesDraw =
        slice.some((token) => token.drawIndex === source.drawIndex) &&
        slice.some((token) => token.drawIndex === target.drawIndex);
      if (!crossesDraw) continue;

      const sourcePart = slice.filter((token) => token.drawIndex === source.drawIndex);
      const targetPart = slice.filter((token) => token.drawIndex === target.drawIndex);
      const outputSubstring = slice.map((token) => token.digit).join("");
      const finding: DigitCandidateFinding = {
        sourceDrawIndex: source.drawIndex,
        targetDrawIndex: target.drawIndex,
        sourceNumberIndices: uniqueNumbers(sourcePart.map((token) => token.sourceNumberIndex)),
        targetNumberIndices: uniqueNumbers(targetPart.map((token) => token.sourceNumberIndex)),
        sourceDigitOffsets: sourcePart.map((token) => token.digitOffset),
        targetDigitOffsets: targetPart.map((token) => token.digitOffset),
        operator: "cross-draw-boundary",
        direction: "forward",
        sourceSubstring: sourcePart.map((token) => token.digit).join(""),
        targetSubstring: targetPart.map((token) => token.digit).join(""),
        outputSubstring,
        transitionPair: `${sourcePart.map((token) => token.digit).join("")}→${targetPart
          .map((token) => token.digit)
          .join("")}`,
        shift: null,
        crossesNumberBoundary: spansNumberBoundary(sourcePart) || spansNumberBoundary(targetPart),
        crossesDrawBoundary: true,
      };
      addFinding(findings, finding);
    }
  }
}

function collectCandidates(
  source: DigitStringRepresentation,
  target: DigitStringRepresentation,
  options: DigitMutationOptions,
): DigitCandidateFinding[] {
  const findings = new Map<string, DigitCandidateFinding>();
  digitShiftFindings(source.variableTokens, target.variableTokens, findings);
  substringFindings(source.variableTokens, target.variableTokens, findings);
  alignmentShiftFindings(source.variableTokens, target.variableTokens, findings);
  crossNumberBoundaryFindings(source.variableTokens, target.variableTokens, findings);

  if (options.allowCrossDrawTransitions) {
    crossDrawBoundaryFindings(source, target, findings);
  }

  return [...findings.values()]
    .sort(
      (a, b) =>
        a.sourceDrawIndex - b.sourceDrawIndex ||
        a.targetDrawIndex - b.targetDrawIndex ||
        a.operator.localeCompare(b.operator) ||
        a.sourceDigitOffsets[0] - b.sourceDigitOffsets[0] ||
        a.targetDigitOffsets[0] - b.targetDigitOffsets[0] ||
        a.outputSubstring.localeCompare(b.outputSubstring),
    )
    .slice(0, options.maxFindingsPerTransition ?? DEFAULT_MAX_FINDINGS);
}

export const DIGIT_MUTATION_LAB_FEATURE_KEYS = [
  "operator:digit-shift",
  "operator:substring-window",
  "operator:repeated-substring",
  "operator:alignment-shift",
  "operator:cross-number-boundary",
  "direction:forward",
  "direction:backward",
  "direction:aligned",
  "direction:source-to-target",
  "cross-number-boundary-fraction",
  "finding-density",
] as const;

/** Compact summary of one completed lab transition using the lab's own findings. */
export function summarizeDigitMutationTransition(
  rawSourceDraw: number[],
  rawTargetDraw: number[],
): number[] {
  const source = buildDigitRepresentation(rawSourceDraw, 0);
  const target = buildDigitRepresentation(rawTargetDraw, 1);
  const findings = collectCandidates(source, target, {
    seed: DEFAULT_SEED,
    allowCrossDrawTransitions: false,
    maxFindingsPerTransition: DEFAULT_MAX_FINDINGS,
  });
  const total = findings.length;
  if (!total) return Array(DIGIT_MUTATION_LAB_FEATURE_KEYS.length).fill(0);

  const operators = [
    "digit-shift",
    "substring-window",
    "repeated-substring",
    "alignment-shift",
    "cross-number-boundary",
  ] as const;
  const directions = ["forward", "backward", "aligned", "source-to-target"] as const;
  return [
    ...operators.map((operator) => findings.filter((finding) => finding.operator === operator).length / total),
    ...directions.map((direction) => findings.filter((finding) => finding.direction === direction).length / total),
    findings.filter((finding) => finding.crossesNumberBoundary).length / total,
    total / DEFAULT_MAX_FINDINGS,
  ];
}

function countFindings(findings: DigitCandidateFinding[]): DigitMutationCount[] {
  const counts = new Map<string, DigitMutationCount>();
  for (const finding of findings) {
    const key = [
      finding.transitionPair,
      finding.operator,
      finding.direction,
      finding.outputSubstring,
    ].join("|");
    const current = counts.get(key);
    if (current) {
      current.count += 1;
    } else {
      counts.set(key, {
        transitionPair: finding.transitionPair,
        operator: finding.operator,
        direction: finding.direction,
        outputSubstring: finding.outputSubstring,
        count: 1,
      });
    }
  }
  return [...counts.values()];
}

export function analyzeDigitMutations(
  rawChronologicalDraws: number[][],
  options: DigitMutationOptions = {},
): DigitMutationDiagnostics {
  const normalizedOptions = {
    seed: options.seed ?? DEFAULT_SEED,
    allowCrossDrawTransitions: options.allowCrossDrawTransitions ?? false,
    transitionLimit: Math.max(0, options.transitionLimit ?? DEFAULT_TRANSITION_LIMIT),
    maxFindingsPerTransition: Math.max(
      1,
      options.maxFindingsPerTransition ?? DEFAULT_MAX_FINDINGS,
    ),
    maxCounts: Math.max(1, options.maxCounts ?? DEFAULT_MAX_COUNTS),
  };
  const representations = rawChronologicalDraws.map((draw, index) =>
    buildDigitRepresentation(draw, index),
  );
  const allCounts: DigitMutationCount[] = [];
  const transitions: DigitTransitionDiagnostic[] = [];
  const transitionStart = Math.max(
    0,
    representations.length - 1 - normalizedOptions.transitionLimit,
  );

  for (let index = 0; index < representations.length - 1; index += 1) {
    const source = representations[index];
    const target = representations[index + 1];
    const candidates = collectCandidates(source, target, normalizedOptions);
    allCounts.push(...countFindings(candidates));

    if (index >= transitionStart) {
      transitions.push({
        previousDrawIndex: source.drawIndex,
        nextDrawIndex: target.drawIndex,
        sourceConcatenated: source.variableWidth,
        targetConcatenated: target.variableWidth,
        sourceFixedWidth: source.fixedWidth,
        targetFixedWidth: target.fixedWidth,
        candidates,
      });
    }
  }

  const mergedCounts = new Map<string, DigitMutationCount>();
  for (const count of allCounts) {
    const key = [
      count.transitionPair,
      count.operator,
      count.direction,
      count.outputSubstring,
    ].join("|");
    const current = mergedCounts.get(key);
    if (current) current.count += count.count;
    else mergedCounts.set(key, { ...count });
  }

  const counts = [...mergedCounts.values()]
    .sort(
      (a, b) =>
        b.count - a.count ||
        a.operator.localeCompare(b.operator) ||
        a.transitionPair.localeCompare(b.transitionPair) ||
        a.outputSubstring.localeCompare(b.outputSubstring),
    )
    .slice(0, normalizedOptions.maxCounts);

  return {
    seed: normalizedOptions.seed,
    allowCrossDrawTransitions: normalizedOptions.allowCrossDrawTransitions,
    analyzedDrawCount: representations.length,
    analyzedTransitionCount: Math.max(0, representations.length - 1),
    totalCandidateFindings: allCounts.reduce((sum, item) => sum + item.count, 0),
    variableWidthRepresentation: "variable-width",
    fixedWidthRepresentation: "fixed-width-2-digit (explicit only)",
    representations,
    transitions,
    counts,
  };
}
