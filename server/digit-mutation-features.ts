import {
  compareDigitPatterns,
  generateMutationCandidates,
  getFixedWidthWindows,
  matchedRandomCandidateSet,
  MUTATION_AUDIT_RANDOM_SEED,
  MUTATION_WALK_FORWARD_WARMUP,
  seededRandomGenerator,
  type AuditWindow,
} from "./digit-predecessor-audit";
import {
  DIGIT_MUTATION_LAB_FEATURE_KEYS,
  DIGIT_MUTATION_LAB_RECENT_TRANSITIONS,
  summarizeDigitMutationTransition,
} from "./digit-mutation";

const NUMBER_LIMIT = 59;
const RECENT_OCCURRENCE_WINDOW = 20;
const DIGIT_DELTAS = [-1, 0, 1] as const;

type ConfusionCounts = { truePositives: number; falsePositives: number; falseNegatives: number };
type Regime = "low" | "middle" | "high";

export type MutationDrawInput = number[] | {
  winningNumbers: number[];
  bonus?: number | null;
};

type NormalizedMutationDraw = {
  winningNumbers: number[];
  bonus: number | null;
};

type RoleAwareWindow = AuditWindow & { sourceRole: "winning" | "bonus" };

export type DigitMutationFeatureRow = {
  /** Candidate support after historical, recurrence, and past-only backtest calibration. */
  candidateScores: number[];
  /** Raw current draw window counts for each target number. */
  currentWindowMatches: number[];
  /** Current source-window matches attributable only to the separately tracked bonus. */
  bonusSourceWindowMatches: number[];
  /** Smoothed full-history and recent-occurrence match rates by target number. */
  historicalMatchRates: number[];
  recentOccurrenceMatchRates: number[];
  /** Bonus-only outcome rates and predecessor match rates. */
  bonusOccurrenceRates: number[];
  bonusPredecessorMatchRates: number[];
  /** Exact recurring source-window counts from earlier matched target occurrences. */
  exactPatternRecurrenceCounts: number[];
  /** Historical two-transition chains ending in the same target/window pattern. */
  multiDrawChainRecurrenceCounts: number[];
  /** Rolling, normalized operator/direction findings from completed Mutation Lab transitions. */
  mutationLabFeatures: number[];
  /** The bonus-only sequence has separate transition features; no winner ordering is assumed. */
  bonusMutationLabFeatures: number[];
  /** Summary comparison metrics available strictly before predicting the next draw. */
  walkForwardComparison: {
    precisionDifference: number;
    recallDifference: number;
    regimePrecisionDifference: number;
    regimeRecallDifference: number;
    completedFolds: number;
  };
  /** Numeric features appended to supervised RF/NN examples. */
  modelFeatures: number[];
};

function emptyCounts(): ConfusionCounts {
  return { truePositives: 0, falsePositives: 0, falseNegatives: 0 };
}

function scoreCounts(counts: ConfusionCounts) {
  const precisionDenominator = counts.truePositives + counts.falsePositives;
  const recallDenominator = counts.truePositives + counts.falseNegatives;
  return {
    precision: precisionDenominator ? counts.truePositives / precisionDenominator : 0,
    recall: recallDenominator ? counts.truePositives / recallDenominator : 0,
  };
}

function patternKey(target: number, window: AuditWindow): string {
  const sourceRole = "sourceRole" in window ? window.sourceRole : "winning";
  return `${target}|${sourceRole}|${window.kind}|${window.value}`;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function normalizeDraws(draws: MutationDrawInput[]): NormalizedMutationDraw[] {
  return draws.map((draw) => Array.isArray(draw)
    ? { winningNumbers: [...draw], bonus: null }
    : { winningNumbers: [...draw.winningNumbers], bonus: draw.bonus ?? null });
}

function drawOutcomeValues(draw: NormalizedMutationDraw): number[] {
  return [...new Set([
    ...draw.winningNumbers,
    ...(draw.bonus !== null && draw.bonus >= 1 && draw.bonus <= NUMBER_LIMIT ? [draw.bonus] : []),
  ])];
}

function drawWindows(draw: NormalizedMutationDraw): RoleAwareWindow[] {
  const winningWindows: RoleAwareWindow[] = getFixedWidthWindows(draw.winningNumbers)
    .map((window) => ({ ...window, sourceRole: "winning" }));
  if (draw.bonus === null || draw.bonus < 1 || draw.bonus > NUMBER_LIMIT) return winningWindows;

  // Keep the known bonus position as its own section. Do not invent a boundary
  // window between it and whichever unordered winning number happened to be last.
  const bonusWindow = getFixedWidthWindows([draw.bonus])[0];
  return [
    ...winningWindows,
    {
      ...bonusWindow,
      sourceNumberIndices: [draw.winningNumbers.length],
      sourceRole: "bonus",
    },
  ];
}

function expandingSumRegimes(draws: NormalizedMutationDraw[]): Regime[] {
  // A sum is a draw-level aggregate, not an assertion about within-draw order.
  const sums = draws.map((draw) =>
    draw.winningNumbers.reduce((total, number) => total + number, 0) + (draw.bonus ?? 0),
  );
  return sums.map((sum, index) => {
    const historical = sums.slice(0, index).sort((a, b) => a - b);
    if (historical.length < 6) return "middle";
    const lower = historical[Math.floor((historical.length - 1) / 3)];
    const upper = historical[Math.floor(((historical.length - 1) * 2) / 3)];
    if (sum < lower) return "low";
    if (sum > upper) return "high";
    return "middle";
  });
}

/** Build audit-derived features using only observations known at each row's cutoff. */
export function buildDigitMutationFeatureRows(
  rawChronologicalDraws: MutationDrawInput[],
): DigitMutationFeatureRow[] {
  const draws = normalizeDraws(rawChronologicalDraws);
  const occurrences = Array(NUMBER_LIMIT).fill(0) as number[];
  const matchedOccurrences = Array(NUMBER_LIMIT).fill(0) as number[];
  const recentOutcomes = Array.from({ length: NUMBER_LIMIT }, () => [] as boolean[]);
  const bonusOccurrences = Array(NUMBER_LIMIT).fill(0) as number[];
  const bonusMatchedOccurrences = Array(NUMBER_LIMIT).fill(0) as number[];
  const recentBonusOutcomes = Array.from({ length: NUMBER_LIMIT }, () => [] as boolean[]);
  const exactPatternRecurrences = new Map<string, number>();
  const chainPatternRecurrences = new Map<string, number>();
  const modelTotals = emptyCounts();
  const baselineTotals = emptyCounts();
  const regimeModel: Record<Regime, ConfusionCounts> = {
    low: emptyCounts(), middle: emptyCounts(), high: emptyCounts(),
  };
  const regimeBaseline: Record<Regime, ConfusionCounts> = {
    low: emptyCounts(), middle: emptyCounts(), high: emptyCounts(),
  };
  const random = seededRandomGenerator(MUTATION_AUDIT_RANDOM_SEED);
  const historicalRegimes = expandingSumRegimes(draws);
  const featureRows: DigitMutationFeatureRow[] = [];
  let completedWalkForwardFolds = 0;
  const recentMutationLabTransitions: number[][] = [];
  const recentBonusMutationLabTransitions: number[][] = [];

  draws.forEach((currentDraw, drawIndex) => {
    // At cutoff i, transition (i-1) -> i is already observed and can be used.
    if (drawIndex > 0) {
      const previousDraw = draws[drawIndex - 1];
      const previousWindows = drawWindows(previousDraw);
      const earlierWindows = drawIndex > 1
        ? drawWindows(draws[drawIndex - 2])
        : [];
      recentMutationLabTransitions.push(
        summarizeDigitMutationTransition(previousDraw.winningNumbers, currentDraw.winningNumbers),
      );
      if (recentMutationLabTransitions.length > DIGIT_MUTATION_LAB_RECENT_TRANSITIONS) {
        recentMutationLabTransitions.shift();
      }
      if (previousDraw.bonus !== null && currentDraw.bonus !== null) {
        recentBonusMutationLabTransitions.push(
          summarizeDigitMutationTransition([previousDraw.bonus], [currentDraw.bonus]),
        );
        if (recentBonusMutationLabTransitions.length > DIGIT_MUTATION_LAB_RECENT_TRANSITIONS) {
          recentBonusMutationLabTransitions.shift();
        }
      }

      const recordPredecessorPatterns = (target: number, matchedWindows: RoleAwareWindow[]) => {
        for (const window of matchedWindows) {
          const key = patternKey(target, window);
          exactPatternRecurrences.set(key, (exactPatternRecurrences.get(key) ?? 0) + 1);
          if (earlierWindows.some((earlier) =>
            earlier.sourceRole === window.sourceRole &&
            compareDigitPatterns(earlier.value, window.value) !== null,
          )) {
            chainPatternRecurrences.set(key, (chainPatternRecurrences.get(key) ?? 0) + 1);
          }
        }
      };
      const winningTargets = new Set(currentDraw.winningNumbers);
      for (const target of drawOutcomeValues(currentDraw)) {
        if (target < 1 || target > NUMBER_LIMIT) continue;
        const targetIndex = target - 1;
        const matchedWindows = previousWindows.filter((window) =>
          compareDigitPatterns(window.value, String(target).padStart(2, "0")) !== null,
        );
        occurrences[targetIndex] += 1;
        if (matchedWindows.length) matchedOccurrences[targetIndex] += 1;
        recentOutcomes[targetIndex].push(matchedWindows.length > 0);
        if (recentOutcomes[targetIndex].length > RECENT_OCCURRENCE_WINDOW) {
          recentOutcomes[targetIndex].shift();
        }
        recordPredecessorPatterns(target, matchedWindows);
      }
      if (currentDraw.bonus !== null && currentDraw.bonus >= 1 && currentDraw.bonus <= NUMBER_LIMIT) {
        const targetIndex = currentDraw.bonus - 1;
        const matchedBonusWindows = previousWindows.filter((window) =>
          compareDigitPatterns(window.value, String(currentDraw.bonus).padStart(2, "0")) !== null,
        );
        bonusOccurrences[targetIndex] += 1;
        if (matchedBonusWindows.length) bonusMatchedOccurrences[targetIndex] += 1;
        recentBonusOutcomes[targetIndex].push(matchedBonusWindows.length > 0);
        if (recentBonusOutcomes[targetIndex].length > RECENT_OCCURRENCE_WINDOW) {
          recentBonusOutcomes[targetIndex].shift();
        }
        if (!winningTargets.has(currentDraw.bonus)) {
          occurrences[targetIndex] += 1;
          if (matchedBonusWindows.length) matchedOccurrences[targetIndex] += 1;
          recentOutcomes[targetIndex].push(matchedBonusWindows.length > 0);
          if (recentOutcomes[targetIndex].length > RECENT_OCCURRENCE_WINDOW) {
            recentOutcomes[targetIndex].shift();
          }
          recordPredecessorPatterns(currentDraw.bonus, matchedBonusWindows);
        }
      }

      // Fold i predicts the now-observed draw i from draw i-1. Only completed
      // prior folds enter the feature vector used to predict draw i+1.
      if (drawIndex > MUTATION_WALK_FORWARD_WARMUP) {
        const sourceIndex = drawIndex - 1;
        const sourceDraw = draws[sourceIndex];
        const candidates = new Set(generateMutationCandidates(sourceDraw.winningNumbers));
        if (sourceDraw.bonus !== null) {
          for (const candidate of generateMutationCandidates([sourceDraw.bonus])) candidates.add(candidate);
        }
        const randomCandidates = matchedRandomCandidateSet(candidates.size, random);
        const actual = new Set(drawOutcomeValues(currentDraw));
        const modelHits = [...candidates].filter((number) => actual.has(number)).length;
        const randomHits = [...randomCandidates].filter((number) => actual.has(number)).length;
        modelTotals.truePositives += modelHits;
        modelTotals.falsePositives += candidates.size - modelHits;
        modelTotals.falseNegatives += actual.size - modelHits;
        baselineTotals.truePositives += randomHits;
        baselineTotals.falsePositives += randomCandidates.size - randomHits;
        baselineTotals.falseNegatives += actual.size - randomHits;
        const regime = historicalRegimes[sourceIndex];
        regimeModel[regime].truePositives += modelHits;
        regimeModel[regime].falsePositives += candidates.size - modelHits;
        regimeModel[regime].falseNegatives += actual.size - modelHits;
        regimeBaseline[regime].truePositives += randomHits;
        regimeBaseline[regime].falsePositives += randomCandidates.size - randomHits;
        regimeBaseline[regime].falseNegatives += actual.size - randomHits;
        completedWalkForwardFolds += 1;
      }
    }

    const currentWindowMatches = Array(NUMBER_LIMIT).fill(0) as number[];
    const bonusSourceWindowMatches = Array(NUMBER_LIMIT).fill(0) as number[];
    const exactPatternRecurrenceCounts = Array(NUMBER_LIMIT).fill(0) as number[];
    const multiDrawChainRecurrenceCounts = Array(NUMBER_LIMIT).fill(0) as number[];
    const currentWindows = drawWindows(currentDraw);
    for (const window of currentWindows) {
      for (const firstDelta of DIGIT_DELTAS) {
        for (const secondDelta of DIGIT_DELTAS) {
          const firstDigit = Number(window.value[0]) + firstDelta;
          const secondDigit = Number(window.value[1]) + secondDelta;
          if (firstDigit < 0 || firstDigit > 9 || secondDigit < 0 || secondDigit > 9) continue;
          const target = Number(`${firstDigit}${secondDigit}`);
          if (target < 1 || target > NUMBER_LIMIT) continue;
          currentWindowMatches[target - 1] += 1;
          if (window.sourceRole === "bonus") bonusSourceWindowMatches[target - 1] += 1;
          exactPatternRecurrenceCounts[target - 1] +=
            exactPatternRecurrences.get(patternKey(target, window)) ?? 0;
          multiDrawChainRecurrenceCounts[target - 1] +=
            chainPatternRecurrences.get(patternKey(target, window)) ?? 0;
        }
      }
    }

    const historicalMatchRates = matchedOccurrences.map((matches, index) =>
      (matches + 1) / (occurrences[index] + 2),
    );
    const recentOccurrenceMatchRates = recentOutcomes.map((outcomes) => {
      const recentMatches = outcomes.filter(Boolean).length;
      return (recentMatches + 1) / (outcomes.length + 2);
    });
    const bonusOccurrenceRates = bonusOccurrences.map((count) =>
      (count + 1) / (drawIndex + 2),
    );
    const bonusPredecessorMatchRates = bonusOccurrences.map((count, index) => {
      return (bonusMatchedOccurrences[index] + 1) / (count + 2);
    });
    const globalModelMetrics = scoreCounts(modelTotals);
    const globalBaselineMetrics = scoreCounts(baselineTotals);
    const globalPrecisionDifference = globalModelMetrics.precision - globalBaselineMetrics.precision;
    const globalRecallDifference = globalModelMetrics.recall - globalBaselineMetrics.recall;
    const currentRegime = historicalRegimes[drawIndex];
    const regimeModelMetrics = scoreCounts(regimeModel[currentRegime]);
    const regimeBaselineMetrics = scoreCounts(regimeBaseline[currentRegime]);
    const regimePrecisionDifference = regimeModelMetrics.precision - regimeBaselineMetrics.precision;
    const regimeRecallDifference = regimeModelMetrics.recall - regimeBaselineMetrics.recall;
    const completedFolds = completedWalkForwardFolds;
    const comparisonConfidence = completedFolds / (completedFolds + 20);
    const historicalWalkForwardLift = clamp(
      1 + comparisonConfidence * 0.5 * (
        globalPrecisionDifference + globalRecallDifference +
        regimePrecisionDifference + regimeRecallDifference
      ),
      0.5,
      1.5,
    );
    const mutationLabFeatures = Array(DIGIT_MUTATION_LAB_FEATURE_KEYS.length).fill(0) as number[];
    for (const transitionFeatures of recentMutationLabTransitions) {
      transitionFeatures.forEach((value, index) => {
        mutationLabFeatures[index] += value / recentMutationLabTransitions.length;
      });
    }

    const candidateScores = currentWindowMatches.map((matchCount, index) => {
      if (!matchCount) return 0;
      const occurrenceSupport = (historicalMatchRates[index] + recentOccurrenceMatchRates[index]) / 2;
      const recurrenceSupport = 1 + Math.log1p(
        exactPatternRecurrenceCounts[index] + multiDrawChainRecurrenceCounts[index],
      );
      const bonusSupport = (bonusOccurrenceRates[index] + bonusPredecessorMatchRates[index]) / 2;
      const nonBonusSourceMatches = matchCount - bonusSourceWindowMatches[index];
      const bonusSourceContribution =
        bonusSourceWindowMatches[index] * bonusSupport * recurrenceSupport;
      return (
        nonBonusSourceMatches * occurrenceSupport * recurrenceSupport +
        bonusSourceContribution
      ) * historicalWalkForwardLift;
    });
    const walkForwardComparison = {
      precisionDifference: globalPrecisionDifference,
      recallDifference: globalRecallDifference,
      regimePrecisionDifference,
      regimeRecallDifference,
      completedFolds,
    };
    featureRows.push({
      candidateScores,
      currentWindowMatches,
      bonusSourceWindowMatches,
      historicalMatchRates,
      recentOccurrenceMatchRates,
      bonusOccurrenceRates,
      bonusPredecessorMatchRates,
      exactPatternRecurrenceCounts,
      multiDrawChainRecurrenceCounts,
      mutationLabFeatures,
      bonusMutationLabFeatures: recentBonusMutationLabTransitions.length
        ? Array(DIGIT_MUTATION_LAB_FEATURE_KEYS.length).fill(0).map((_, featureIndex) =>
          recentBonusMutationLabTransitions.reduce(
            (sum, transition) => sum + transition[featureIndex] / recentBonusMutationLabTransitions.length,
            0,
          ),
        )
        : Array(DIGIT_MUTATION_LAB_FEATURE_KEYS.length).fill(0),
      walkForwardComparison,
      modelFeatures: [
        ...candidateScores,
        ...bonusSourceWindowMatches.map((value) => value / 20),
        ...bonusOccurrenceRates,
        ...bonusPredecessorMatchRates,
        globalPrecisionDifference,
        globalRecallDifference,
        regimePrecisionDifference,
        regimeRecallDifference,
        comparisonConfidence,
        ...mutationLabFeatures,
        ...(recentBonusMutationLabTransitions.length
          ? Array(DIGIT_MUTATION_LAB_FEATURE_KEYS.length).fill(0).map((_, featureIndex) =>
            recentBonusMutationLabTransitions.reduce(
              (sum, transition) => sum + transition[featureIndex] / recentBonusMutationLabTransitions.length,
              0,
            ),
          )
          : Array(DIGIT_MUTATION_LAB_FEATURE_KEYS.length).fill(0)),
      ],
    });
  });

  return featureRows;
}

/** Normalize current candidate support to the same total mass as six Markov votes. */
export function normalizedDigitMutationScores(
  featureRow: DigitMutationFeatureRow,
  totalMass = 6,
): Map<number, number> {
  const rawTotal = featureRow.candidateScores.reduce((sum, score) => sum + score, 0);
  if (!rawTotal) return new Map();
  return new Map(
    featureRow.candidateScores.flatMap((score, index) =>
      score > 0 ? [[index + 1, (score / rawTotal) * totalMass] as [number, number]] : [],
    ),
  );
}

