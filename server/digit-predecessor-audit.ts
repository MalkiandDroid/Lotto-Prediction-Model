/**
 * Exploratory target-number predecessor audit.
 *
 * This audit consumes raw chronological draw records and retains fixed-width
 * source positions without sorting the numbers within a draw. The retrospective
 * report remains diagnostic; the ensemble separately derives cutoff-safe
 * features from the same candidate rules.
 */

export type AuditDraw = {
  id: number;
  drawDate: string;
  winningNumbers: number[];
  bonus?: number | null;
};

export type AuditWindow = {
  value: string;
  startOffset: number;
  sourceNumberIndices: number[];
  sourceDigitOffsets: number[];
  kind: "whole-number" | "cross-number-window";
};

export type PredecessorFinding = {
  sourceDrawId: number;
  sourceDrawDate: string;
  sourceDrawIndex: number;
  targetDrawId: number;
  targetDrawDate: string;
  targetDrawIndex: number;
  targetNumber: number;
  targetNumberIndex: number;
  sourcePattern: string;
  targetPattern: string;
  operator: "digitwise-no-wrap-window";
  outputSubstring: string;
  temporalDirection: string;
  mutationDirection: string;
  temporalDigitDelta: number[];
  mutationDigitDelta: number[];
  absoluteResiduals: number[];
  totalAbsoluteResidual: number;
  patternKind: AuditWindow["kind"];
  sourceStartOffset: number;
  sourceEndOffset: number;
  sourceNumberIndices: number[];
  sourceDigitOffsets: number[];
  targetNumberIndexForDigits: number;
  targetDigitOffsets: number[];
};

export type OccurrenceAudit = {
  targetDrawId: number;
  targetDrawDate: string;
  targetDrawIndex: number;
  targetNumber: number;
  targetNumberIndex: number;
  predecessorDrawId: number;
  predecessorDrawDate: string;
  predecessorFixedWidth: string;
  findings: PredecessorFinding[];
};

export type ChainNode = {
  drawId: number;
  drawDate: string;
  drawIndex: number;
  value: string;
  kind: "target-number" | AuditWindow["kind"];
  numberIndices: number[];
  digitOffsets: number[];
};

export type ChainEdge = {
  sourceDrawId: number;
  targetDrawId: number;
  temporalDirection: string;
  sourcePattern: string;
  targetPattern: string;
  operator: "digitwise-no-wrap-window";
  outputSubstring: string;
  mutationDirection: string;
  temporalDigitDelta: number[];
  mutationDigitDelta: number[];
  absoluteResiduals: number[];
};

export type PredecessorChain = {
  targetDrawId: number;
  targetDrawDate: string;
  targetNumber: number;
  targetNumberIndex: number;
  nodes: ChainNode[];
  edges: ChainEdge[];
};

export type Counts = { truePositives: number; falsePositives: number; falseNegatives: number };
export type ScoredCounts = Counts & { precision: number; recall: number };

export type DigitPredecessorAudit = {
  protocol: {
    version: "target-predecessor-v1";
    label: "retrospective walk-forward; exploratory, not validated predictions";
    representation: "fixed-width-2-digit per winning number; boundaries retained";
    allowedDigitDelta: [-1, 0, 1];
    wraparound: false;
    targetNumber: number;
    chainDepth: number;
    randomSeed: number;
    ruleFreezeNote: string;
    bonusHandling: string;
  };
  analyzedDrawCount: number;
  chronologicalRange: { firstDate: string | null; lastDate: string | null };
  targetOccurrenceCount: number;
  eligibleOccurrenceCount: number;
  matchedOccurrenceCount: number;
  unmatchedOccurrenceCount: number;
  occurrenceMatchRate: number;
  patternRecurrence: Array<{
    sourcePattern: string;
    targetPattern: string;
    mutationDigitDelta: number[];
    patternKind: AuditWindow["kind"];
    occurrences: number;
    distinctSourceDraws: number;
  }>;
  recentOccurrences: OccurrenceAudit[];
  recentChains: PredecessorChain[];
  chainSummary: { rootOccurrences: number; returnedChains: number; truncatedRoots: number };
  walkForward: {
    folds: number;
    warmupDraws: number;
    candidateCountPerFoldMean: number;
    model: ScoredCounts;
    matchedRandomBaseline: ScoredCounts;
    targetSpecific: {
      targetNumber: number;
      model: ScoredCounts & { trueNegatives: number };
      matchedRandomBaseline: ScoredCounts & { trueNegatives: number };
    };
    regimes: Array<{
      regime: "low" | "middle" | "high";
      folds: number;
      model: ScoredCounts;
      matchedRandomBaseline: ScoredCounts;
    }>;
  };
  interpretationWarnings: string[];
};

const ALLOWED_DELTAS = [-1, 0, 1] as const;
export const MUTATION_WALK_FORWARD_WARMUP = 30;
export const MUTATION_AUDIT_RANDOM_SEED = 20261026;
const MAX_CHAIN_DEPTH = 4;
const MAX_CHAIN_PATHS_PER_ROOT = 5;
const MAX_CHAIN_EXPANSIONS_PER_ROOT = 500;
const RECENT_OCCURRENCES = 20;
const RECENT_CHAIN_ROOTS = 8;

function encode(numbers: number[]): string {
  return numbers.map((number) => String(number).padStart(2, "0")).join("");
}

/** Every overlapping two-digit window is retained, including cross-boundary windows. */
export function getFixedWidthWindows(numbers: number[]): AuditWindow[] {
  const encoded = encode(numbers);
  return Array.from({ length: Math.max(0, encoded.length - 1) }, (_, startOffset) => {
    const firstNumberIndex = Math.floor(startOffset / 2);
    const lastNumberIndex = Math.floor((startOffset + 1) / 2);
    return {
      value: encoded.slice(startOffset, startOffset + 2),
      startOffset,
      sourceNumberIndices: firstNumberIndex === lastNumberIndex
        ? [firstNumberIndex]
        : [firstNumberIndex, lastNumberIndex],
      sourceDigitOffsets: [startOffset % 2, (startOffset + 1) % 2],
      kind: startOffset % 2 === 0 ? "whole-number" as const : "cross-number-window" as const,
    };
  });
}

/** Bonus has a known distinct role; do not invent adjacency to the last winner. */
function drawWindows(draw: AuditDraw): AuditWindow[] {
  const windows = getFixedWidthWindows(draw.winningNumbers);
  if (draw.bonus != null) windows.push({
    value: String(draw.bonus).padStart(2, "0"),
    startOffset: draw.winningNumbers.length * 2,
    sourceNumberIndices: [draw.winningNumbers.length],
    sourceDigitOffsets: [0, 1], kind: "whole-number",
  });
  return windows;
}

function drawEvents(draw: AuditDraw): number[] {
  return [...draw.winningNumbers, ...(draw.bonus != null ? [draw.bonus] : [])];
}

export function compareDigitPatterns(source: string, target: string) {
  const temporalDigitDelta = [...target].map((digit, index) => Number(digit) - Number(source[index]));
  if (temporalDigitDelta.some((delta) => !ALLOWED_DELTAS.includes(delta as -1 | 0 | 1))) return null;
  return {
    temporalDigitDelta,
    mutationDigitDelta: temporalDigitDelta.map((delta) => -delta),
    absoluteResiduals: temporalDigitDelta.map(Math.abs),
  };
}

function makeFinding(
  sourceDraw: AuditDraw,
  targetDraw: AuditDraw,
  sourceDrawIndex: number,
  targetDrawIndex: number,
  targetNumber: number,
  targetNumberIndex: number,
  window: AuditWindow,
): PredecessorFinding | null {
  const targetPattern = String(targetNumber).padStart(2, "0");
  const deltas = compareDigitPatterns(window.value, targetPattern);
  if (!deltas) return null;
  return {
    sourceDrawId: sourceDraw.id,
    sourceDrawDate: sourceDraw.drawDate,
    sourceDrawIndex,
    targetDrawId: targetDraw.id,
    targetDrawDate: targetDraw.drawDate,
    targetDrawIndex,
    targetNumber,
    targetNumberIndex,
    sourcePattern: window.value,
    targetPattern,
    operator: "digitwise-no-wrap-window",
    outputSubstring: window.value,
    temporalDirection: `${window.value}→${targetPattern} (previous draw → target draw)`,
    mutationDirection: `${targetPattern}→${window.value} (target digits → predecessor pattern)`,
    temporalDigitDelta: deltas.temporalDigitDelta,
    mutationDigitDelta: deltas.mutationDigitDelta,
    absoluteResiduals: deltas.absoluteResiduals,
    totalAbsoluteResidual: deltas.absoluteResiduals.reduce((sum, value) => sum + value, 0),
    patternKind: window.kind,
    sourceStartOffset: window.startOffset,
    sourceEndOffset: window.startOffset + 1,
    sourceNumberIndices: [...window.sourceNumberIndices],
    sourceDigitOffsets: [...window.sourceDigitOffsets],
    targetNumberIndexForDigits: targetNumberIndex,
    targetDigitOffsets: [0, 1],
  };
}

function scoreCounts(counts: Counts): ScoredCounts {
  const precisionDenominator = counts.truePositives + counts.falsePositives;
  const recallDenominator = counts.truePositives + counts.falseNegatives;
  return {
    ...counts,
    precision: precisionDenominator ? counts.truePositives / precisionDenominator : 0,
    recall: recallDenominator ? counts.truePositives / recallDenominator : 0,
  };
}

export function seededRandomGenerator(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

export function matchedRandomCandidateSet(size: number, random: () => number): Set<number> {
  const pool = Array.from({ length: 59 }, (_, index) => index + 1);
  for (let index = pool.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [pool[index], pool[swap]] = [pool[swap], pool[index]];
  }
  return new Set(pool.slice(0, Math.min(size, pool.length)));
}

export function generateMutationCandidates(sourceDraw: number[]): Set<number> {
  const candidates = new Set<number>();
  for (const window of getFixedWidthWindows(sourceDraw)) {
    const sourceDigits = [...window.value].map(Number);
    for (const firstDelta of ALLOWED_DELTAS) {
      for (const secondDelta of ALLOWED_DELTAS) {
        const firstDigit = sourceDigits[0] + firstDelta;
        const secondDigit = sourceDigits[1] + secondDelta;
        if (firstDigit < 0 || firstDigit > 9 || secondDigit < 0 || secondDigit > 9) continue;
        const candidate = Number(`${firstDigit}${secondDigit}`);
        if (candidate >= 1 && candidate <= 59) candidates.add(candidate);
      }
    }
  }
  return candidates;
}

export type SumRegime = "low" | "middle" | "high";

/** Expanding sum regimes use order-statistic cutoffs from draws strictly before each draw. */
export function classifyHistoricalSumRegimes(rawChronologicalDraws: number[][]): SumRegime[] {
  const sums = rawChronologicalDraws.map((draw) => draw.reduce((sum, number) => sum + number, 0));
  const maxSum = Math.max(6 * 59, ...sums);
  const frequency = Array(maxSum + 1).fill(0) as number[];
  let historyCount = 0;
  const quantileFromFrequency = (fraction: number): number => {
    if (!historyCount) return 0;
    const targetRank = Math.floor((historyCount - 1) * fraction);
    let cumulative = 0;
    for (let sum = 0; sum < frequency.length; sum += 1) {
      cumulative += frequency[sum];
      if (cumulative > targetRank) return sum;
    }
    return maxSum;
  };

  return sums.map((sum) => {
    const lowCutoff = quantileFromFrequency(1 / 3);
    const highCutoff = quantileFromFrequency(2 / 3);
    const regime: SumRegime = sum <= lowCutoff ? "low" : sum > highCutoff ? "high" : "middle";
    frequency[sum] = (frequency[sum] ?? 0) + 1;
    historyCount += 1;
    return regime;
  });
}

function evaluateWalkForward(
  draws: AuditDraw[],
  seed: number,
  warmup: number,
  targetNumber: number,
): DigitPredecessorAudit["walkForward"] {
  const model = { truePositives: 0, falsePositives: 0, falseNegatives: 0 };
  const baseline = { truePositives: 0, falsePositives: 0, falseNegatives: 0 };
  const random = seededRandomGenerator(seed);
  const targetModel = { truePositives: 0, falsePositives: 0, falseNegatives: 0, trueNegatives: 0 };
  const targetRandom = { ...targetModel };
  const regimeTotals = {
    low: { folds: 0, model: { truePositives: 0, falsePositives: 0, falseNegatives: 0 }, random: { truePositives: 0, falsePositives: 0, falseNegatives: 0 } },
    middle: { folds: 0, model: { truePositives: 0, falsePositives: 0, falseNegatives: 0 }, random: { truePositives: 0, falsePositives: 0, falseNegatives: 0 } },
    high: { folds: 0, model: { truePositives: 0, falsePositives: 0, falseNegatives: 0 }, random: { truePositives: 0, falsePositives: 0, falseNegatives: 0 } },
  };
  const regimes = classifyHistoricalSumRegimes(draws.map(drawEvents));
  let folds = 0;
  let totalCandidates = 0;

  // At target index t, only draw t-1 and earlier data are available.
  for (let targetIndex = warmup + 1; targetIndex < draws.length; targetIndex += 1) {
    const sourceIndex = targetIndex - 1;
    const candidates = generateMutationCandidates(draws[sourceIndex].winningNumbers);
    if (draws[sourceIndex].bonus != null) {
      for (const candidate of generateMutationCandidates([draws[sourceIndex].bonus!])) candidates.add(candidate);
    }
    const randomSet = matchedRandomCandidateSet(candidates.size, random);
    const actual = new Set(drawEvents(draws[targetIndex]));
    const modelHits = [...candidates].filter((number) => actual.has(number)).length;
    const randomHits = [...randomSet].filter((number) => actual.has(number)).length;
    const countTarget = (set: Set<number>, counts: typeof targetModel) => {
      if (set.has(targetNumber)) {
        if (actual.has(targetNumber)) counts.truePositives += 1;
        else counts.falsePositives += 1;
      } else if (actual.has(targetNumber)) counts.falseNegatives += 1;
      else counts.trueNegatives += 1;
    };
    countTarget(candidates, targetModel);
    countTarget(randomSet, targetRandom);

    model.truePositives += modelHits;
    model.falsePositives += candidates.size - modelHits;
    model.falseNegatives += actual.size - modelHits;
    baseline.truePositives += randomHits;
    baseline.falsePositives += randomSet.size - randomHits;
    baseline.falseNegatives += actual.size - randomHits;
    totalCandidates += candidates.size;
    folds += 1;

    // The regime thresholds are computed strictly before the source draw.
    const regime = regimes[sourceIndex];
    regimeTotals[regime].folds += 1;
    regimeTotals[regime].model.truePositives += modelHits;
    regimeTotals[regime].model.falsePositives += candidates.size - modelHits;
    regimeTotals[regime].model.falseNegatives += actual.size - modelHits;
    regimeTotals[regime].random.truePositives += randomHits;
    regimeTotals[regime].random.falsePositives += randomSet.size - randomHits;
    regimeTotals[regime].random.falseNegatives += actual.size - randomHits;
  }

  return {
    folds,
    warmupDraws: warmup,
    candidateCountPerFoldMean: folds ? totalCandidates / folds : 0,
    model: scoreCounts(model),
    matchedRandomBaseline: scoreCounts(baseline),
    targetSpecific: {
      targetNumber,
      model: { ...scoreCounts(targetModel), trueNegatives: targetModel.trueNegatives },
      matchedRandomBaseline: { ...scoreCounts(targetRandom), trueNegatives: targetRandom.trueNegatives },
    },
    regimes: (["low", "middle", "high"] as const).map((regime) => ({
      regime,
      folds: regimeTotals[regime].folds,
      model: scoreCounts(regimeTotals[regime].model),
      matchedRandomBaseline: scoreCounts(regimeTotals[regime].random),
    })),
  };
}

function buildChains(
  draws: AuditDraw[],
  occurrence: OccurrenceAudit,
  depthLimit: number,
): { chains: PredecessorChain[]; truncated: boolean } {
  const root: ChainNode = {
    drawId: occurrence.targetDrawId,
    drawDate: occurrence.targetDrawDate,
    drawIndex: occurrence.targetDrawIndex,
    value: String(occurrence.targetNumber).padStart(2, "0"),
    kind: "target-number",
    numberIndices: [occurrence.targetNumberIndex],
    digitOffsets: [0, 1],
  };
  const chains: PredecessorChain[] = [];
  let expansions = 0;
  let truncated = false;

  const visit = (current: ChainNode, reverseNodes: ChainNode[], reverseEdges: ChainEdge[]) => {
    if (chains.length >= MAX_CHAIN_PATHS_PER_ROOT) {
      truncated = true;
      return;
    }
    if (reverseEdges.length >= depthLimit || current.drawIndex <= 0) {
      if (reverseEdges.length) {
        chains.push({
          targetDrawId: occurrence.targetDrawId,
          targetDrawDate: occurrence.targetDrawDate,
          targetNumber: occurrence.targetNumber,
          targetNumberIndex: occurrence.targetNumberIndex,
          nodes: [...reverseNodes].reverse(),
          edges: [...reverseEdges].reverse(),
        });
      }
      return;
    }

    const previousIndex = current.drawIndex - 1;
    const previousDraw = draws[previousIndex];
    let extended = false;
    for (const window of drawWindows(previousDraw)) {
      expansions += 1;
      if (expansions > MAX_CHAIN_EXPANSIONS_PER_ROOT) {
        truncated = true;
        return;
      }
      const deltas = compareDigitPatterns(window.value, current.value);
      if (!deltas) continue;
      extended = true;
      const previousNode: ChainNode = {
        drawId: previousDraw.id,
        drawDate: previousDraw.drawDate,
        drawIndex: previousIndex,
        value: window.value,
        kind: window.kind,
        numberIndices: [...window.sourceNumberIndices],
        digitOffsets: [...window.sourceDigitOffsets],
      };
      const edge: ChainEdge = {
        sourceDrawId: previousDraw.id,
        targetDrawId: draws[current.drawIndex].id,
        temporalDirection: `${window.value}→${current.value} (previous draw → next draw)`,
        sourcePattern: window.value,
        targetPattern: current.value,
        operator: "digitwise-no-wrap-window",
        outputSubstring: window.value,
        mutationDirection: `${current.value}→${window.value} (target digits → predecessor pattern)`,
        temporalDigitDelta: deltas.temporalDigitDelta,
        mutationDigitDelta: deltas.mutationDigitDelta,
        absoluteResiduals: deltas.absoluteResiduals,
      };
      visit(previousNode, [...reverseNodes, previousNode], [...reverseEdges, edge]);
      if (chains.length >= MAX_CHAIN_PATHS_PER_ROOT || expansions > MAX_CHAIN_EXPANSIONS_PER_ROOT) {
        truncated = true;
        return;
      }
    }
    if (!extended && reverseEdges.length) {
      chains.push({
        targetDrawId: occurrence.targetDrawId,
        targetDrawDate: occurrence.targetDrawDate,
        targetNumber: occurrence.targetNumber,
        targetNumberIndex: occurrence.targetNumberIndex,
        nodes: [...reverseNodes].reverse(),
        edges: [...reverseEdges].reverse(),
      });
    }
  };
  visit(root, [root], []);
  return { chains, truncated };
}

export function analyzeDigitPredecessors(
  rawChronologicalDraws: AuditDraw[],
  options: { targetNumber?: number; chainDepth?: number; randomSeed?: number; warmupDraws?: number } = {},
): DigitPredecessorAudit {
  const targetNumber = options.targetNumber ?? 31;
  if (!Number.isInteger(targetNumber) || targetNumber < 1 || targetNumber > 59) {
    throw new Error("Target number must be an integer from 1–59.");
  }
  const ids = new Set<number>();
  for (let i = 0; i < rawChronologicalDraws.length; i++) {
    const draw = rawChronologicalDraws[i];
    if (!Number.isFinite(Date.parse(draw.drawDate)) ||
        (i > 0 && draw.drawDate <= rawChronologicalDraws[i - 1].drawDate) || ids.has(draw.id)) {
      throw new Error("Audit draws must have unique IDs and strictly chronological dates.");
    }
    if (drawEvents(draw).some((number) => !Number.isInteger(number) || number < 1 || number > 59)) {
      throw new Error("Audit draw events must be integers from 1–59.");
    }
    ids.add(draw.id);
  }
  const chainDepth = Math.max(1, Math.min(MAX_CHAIN_DEPTH, Math.floor(options.chainDepth ?? 3)));
  const randomSeed = options.randomSeed ?? MUTATION_AUDIT_RANDOM_SEED;
  const warmup = Math.max(1, Math.floor(options.warmupDraws ?? MUTATION_WALK_FORWARD_WARMUP));
  // Copy arrays but preserve original source order.
  const draws = rawChronologicalDraws.map((draw) => ({ ...draw, winningNumbers: [...draw.winningNumbers] }));
  const occurrences: OccurrenceAudit[] = [];
  const recurrence = new Map<string, {
    sourcePattern: string;
    targetPattern: string;
    mutationDigitDelta: number[];
    patternKind: AuditWindow["kind"];
    occurrences: number;
    sourceDrawIds: Set<number>;
  }>();
  let targetOccurrenceCount = 0;
  let eligibleOccurrenceCount = 0;
  let matchedOccurrenceCount = 0;

  draws.forEach((targetDraw, targetDrawIndex) => {
    drawEvents(targetDraw).forEach((number, targetNumberIndex) => {
      if (number !== targetNumber) return;
      targetOccurrenceCount += 1;
      if (targetDrawIndex === 0) return;
      eligibleOccurrenceCount += 1;
      const sourceDraw = draws[targetDrawIndex - 1];
      const findings = drawWindows(sourceDraw)
        .map((window) => makeFinding(
          sourceDraw, targetDraw, targetDrawIndex - 1, targetDrawIndex,
          number, targetNumberIndex, window,
        ))
        .filter((finding): finding is PredecessorFinding => finding !== null);
      if (findings.length) matchedOccurrenceCount += 1;
      for (const finding of findings) {
        const key = [
          finding.sourcePattern, finding.targetPattern,
          finding.mutationDigitDelta.join(","), finding.patternKind,
        ].join("|");
        const current = recurrence.get(key) ?? {
          sourcePattern: finding.sourcePattern,
          targetPattern: finding.targetPattern,
          mutationDigitDelta: finding.mutationDigitDelta,
          patternKind: finding.patternKind,
          occurrences: 0,
          sourceDrawIds: new Set<number>(),
        };
        current.occurrences += 1;
        current.sourceDrawIds.add(finding.sourceDrawId);
        recurrence.set(key, current);
      }
      occurrences.push({
        targetDrawId: targetDraw.id,
        targetDrawDate: targetDraw.drawDate,
        targetDrawIndex,
        targetNumber: number,
        targetNumberIndex,
        predecessorDrawId: sourceDraw.id,
        predecessorDrawDate: sourceDraw.drawDate,
        predecessorFixedWidth: encode(sourceDraw.winningNumbers),
        findings,
      });
    });
  });

  const chainRoots = occurrences.slice(-RECENT_CHAIN_ROOTS);
  const chains: PredecessorChain[] = [];
  let truncatedRoots = 0;
  for (const occurrence of chainRoots) {
    const result = buildChains(draws, occurrence, chainDepth);
    chains.push(...result.chains);
    if (result.truncated) truncatedRoots += 1;
  }

  return {
    protocol: {
      version: "target-predecessor-v1",
      label: "retrospective walk-forward; exploratory, not validated predictions",
      representation: "fixed-width-2-digit per winning number; boundaries retained",
      allowedDigitDelta: [-1, 0, 1],
      wraparound: false,
      targetNumber,
      chainDepth,
      randomSeed,
      ruleFreezeNote: "This analyzer version fixes the hypothesis rules and applies them unchanged at each historical cutoff; the rules were not prospectively preregistered before these outcomes.",
      bonusHandling: "Bonus is an equal target event and a separate whole-number source window at index 6; no winner-to-bonus cross-boundary window is inferred.",
    },
    analyzedDrawCount: draws.length,
    chronologicalRange: {
      firstDate: draws[0]?.drawDate ?? null,
      lastDate: draws[draws.length - 1]?.drawDate ?? null,
    },
    targetOccurrenceCount,
    eligibleOccurrenceCount,
    matchedOccurrenceCount,
    unmatchedOccurrenceCount: eligibleOccurrenceCount - matchedOccurrenceCount,
    occurrenceMatchRate: eligibleOccurrenceCount ? matchedOccurrenceCount / eligibleOccurrenceCount : 0,
    patternRecurrence: [...recurrence.values()]
      .map(({ sourceDrawIds, ...row }) => ({ ...row, distinctSourceDraws: sourceDrawIds.size }))
      .sort((a, b) => b.occurrences - a.occurrences || a.sourcePattern.localeCompare(b.sourcePattern)),
    recentOccurrences: occurrences.slice(-RECENT_OCCURRENCES).reverse(),
    recentChains: chains.slice(0, RECENT_CHAIN_ROOTS * MAX_CHAIN_PATHS_PER_ROOT),
    chainSummary: {
      rootOccurrences: chainRoots.length,
      returnedChains: chains.length,
      truncatedRoots,
    },
    walkForward: evaluateWalkForward(draws, randomSeed, warmup, targetNumber),
    interpretationWarnings: [
      "These are exploratory historical matches, not validated predictions or evidence of a causal lottery mechanism.",
      "Recurrence is descriptive across supplied history; chronological performance is summarized separately below.",
      "The rules are fixed in code but were not prospectively preregistered before the historical outcomes.",
      "The random baseline samples the same candidate-set size in each fold; it is not a significance test.",
      "The final retrospective report is not injected into predictions; separate cutoff-specific occurrence, recurrence, and prior walk-forward features contribute to the Digit Mutation ensemble component.",
    ],
  };
}
