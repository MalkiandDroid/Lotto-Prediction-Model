import type { Draw } from "@shared/schema";
import {
  buildDigitMutationFeatureRows,
  normalizedDigitMutationScores,
} from "./digit-mutation-features";

const N_MAX = 59;
const PICKS = 6;
const INCLUDE_BONUS_AS_FEATURE = true;

export const ENSEMBLE_WEIGHTS = {
  markov: 2,
  hmm: 1.5,
  sum: 1,
  rf: 2,
  nn: 1.5,
  frequency: 0.5,
  digitMutation: 1,
} as const;

export type KeyLag = {
  lag: number;
  absoluteCorrelation: number;
  correlation: number;
};

export type TicketFilterCheck = {
  id:
    | "run-under-five"
    | "not-one-decade"
    | "spread-over-nine"
    | "run-under-four"
    | "exclude-spread-seven-to-nine"
    | "last-digit-count"
    | "first-digit-count";
  name: string;
  rule: string;
  measurement: string;
  passed: boolean;
  overlapNote: string | null;
};

export type TicketModelKey =
  | "markov"
  | "hmm"
  | "sum"
  | "rf"
  | "nn"
  | "frequency"
  | "digit-mutation"
  | "ensemble";

export type EnsembleDetails = {
  modelName: string;
  modelKey: TicketModelKey;
  ticketKind: "model" | "ensemble";
  lastDraw: number[];
  lastBonus: number | null;
  lastDrawDate: string;
  lastSum: number;
  lastTotalEventSum: number;
  nextHMMState: number;
  keyLags: KeyLag[];
  markovTop: number[];
  bonusTransitionTop: number[];
  hmmTop: number[];
  sumTop: number[];
  rfPrediction: number[];
  nnPrediction: number[];
  mutationTop: number[];
  filterChecks: TicketFilterCheck[];
  rawScore: number;
  filterStatus: "passed" | "fallback";
};

export type EnsemblePrediction = {
  ticketKind: "model" | "ensemble";
  modelKey: TicketModelKey;
  modelLabel: string;
  numbers: number[];
  score: number;
  reasoning: string[];
  details: EnsembleDetails;
};

export type EnsembleForecast = {
  predictions: EnsemblePrediction[];
  markovProbabilityByNumber: number[];
  hmmNextState: number;
  hmmSumBinEdges: number[];
  lastEventSum: number;
  rfEventProbabilities: number[];
  nnEventProbabilities: number[];
  rfPrediction: number[];
  nnPrediction: number[];
};

type ScoreMap = Map<number, number>;
type Features = number[];

export type ObservedDrawTransition = {
  sourceDrawIndex: number;
  targetDrawIndex: number;
  fromNumber: number;
  toNumber: number;
  fromRole: "winning" | "bonus";
  toRole: "winning" | "bonus";
};

type DrawRole = ObservedDrawTransition["fromRole"];

/**
 * Build only adjacent-draw, role-labelled transitions. Winning numbers are
 * treated as unordered sets; their source-array or sorted order is not draw
 * chronology. Bonus remains separately labeled but is an equal draw event.
 */
export function buildObservedDrawTransitions(draws: Draw[]): ObservedDrawTransition[] {
  const transitions: ObservedDrawTransition[] = [];
  const isValid = (number: number | null): number is number =>
    number !== null && Number.isInteger(number) && number >= 1 && number <= N_MAX;

  for (let targetDrawIndex = 1; targetDrawIndex < draws.length; targetDrawIndex += 1) {
    const sourceDrawIndex = targetDrawIndex - 1;
    const source = draws[sourceDrawIndex];
    const target = draws[targetDrawIndex];
    const sourceWinners = [...new Set(source.winningNumbers)];
    const targetWinners = [...new Set(target.winningNumbers)];
    const add = (fromNumber: number, toNumber: number, fromRole: DrawRole, toRole: DrawRole) => {
      transitions.push({ sourceDrawIndex, targetDrawIndex, fromNumber, toNumber, fromRole, toRole });
    };

    for (const fromNumber of sourceWinners) {
      for (const toNumber of targetWinners) add(fromNumber, toNumber, "winning", "winning");
      if (isValid(target.bonus)) add(fromNumber, target.bonus, "winning", "bonus");
    }
    if (isValid(source.bonus)) {
      for (const toNumber of targetWinners) add(source.bonus, toNumber, "bonus", "winning");
      if (isValid(target.bonus)) add(source.bonus, target.bonus, "bonus", "bonus");
    }
  }
  return transitions;
}

function mean(values: number[]): number {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

function standardDeviation(values: number[], average = mean(values)): number {
  if (!values.length) return 1;
  return Math.sqrt(mean(values.map((value) => (value - average) ** 2))) || 1;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function seededRandom(seed: number): () => number {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function countConsecutivePairs(sortedNumbers: number[]): number {
  let count = 0;
  for (let i = 0; i < sortedNumbers.length - 1; i += 1) {
    if (sortedNumbers[i + 1] === sortedNumbers[i] + 1) count += 1;
  }
  return count;
}

function maxConsecutiveRun(sortedNumbers: number[]): number {
  if (!sortedNumbers.length) return 0;
  let best = 1;
  let current = 1;
  for (let i = 0; i < sortedNumbers.length - 1; i += 1) {
    if (sortedNumbers[i + 1] === sortedNumbers[i] + 1) {
      current += 1;
      best = Math.max(best, current);
    } else {
      current = 1;
    }
  }
  return best;
}

function allInSameDecade(sortedNumbers: number[]): boolean {
  return new Set(sortedNumbers.map((number) => Math.floor((number - 1) / 10))).size === 1;
}

function maxGroupCount<T>(
  values: T[],
  keyFor: (value: T) => string,
): { key: string; count: number } {
  const counts = new Map<string, number>();
  for (const value of values) {
    const key = keyFor(value);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  let highestKey = "—";
  let highestCount = 0;
  for (const [key, count] of counts) {
    if (count > highestCount) {
      highestKey = key;
      highestCount = count;
    }
  }
  return { key: highestKey, count: highestCount };
}

function decadeLabel(bucket: number): string {
  const first = bucket === 0 ? 1 : bucket * 10 + 1;
  const last = Math.min(bucket === 0 ? 10 : first + 9, N_MAX);
  return `${first}–${last}`;
}

export function evaluateTicketFilters(numbers: number[]): TicketFilterCheck[] {
  const sorted = [...numbers].sort((a, b) => a - b);
  const run = maxConsecutiveRun(sorted);
  const spread = sorted.length ? sorted[sorted.length - 1] - sorted[0] : 0;
  const decade = maxGroupCount(sorted, (number) => String(Math.floor((number - 1) / 10)));
  const lastDigit = maxGroupCount(sorted, (number) => String(number % 10));
  const firstDigit = maxGroupCount(sorted, (number) => String(number)[0]);

  return [
    {
      id: "run-under-five",
      name: "No run of 5+",
      rule: "The longest consecutive run must be shorter than 5.",
      measurement: `Longest run: ${run}`,
      passed: run < 5,
      overlapNote: "Redundant with rule 4, which rejects runs of 4 or more.",
    },
    {
      id: "not-one-decade",
      name: "Not all in one band",
      rule: "Reject only when all 6 picks are in one current ten-number band (1–10, 11–20, …, 51–59).",
      measurement: `Most in one band: ${decade.count}/6 in ${decadeLabel(Number(decade.key))}`,
      passed: !allInSameDecade(sorted),
      overlapNote: null,
    },
    {
      id: "spread-over-nine",
      name: "Spread greater than 9",
      rule: "Highest pick minus lowest pick must be greater than 9.",
      measurement: `Spread: ${spread}`,
      passed: spread > 9,
      overlapNote: null,
    },
    {
      id: "run-under-four",
      name: "No run of 4+",
      rule: "The longest consecutive run must be shorter than 4.",
      measurement: `Longest run: ${run}`,
      passed: run < 4,
      overlapNote: "This also covers rule 1, so rule 1 adds no separate restriction.",
    },
    {
      id: "exclude-spread-seven-to-nine",
      name: "No spread of 7–9",
      rule: "Spread must not equal 7, 8, or 9.",
      measurement: `Spread: ${spread}`,
      passed: ![7, 8, 9].includes(spread),
      overlapNote: "Redundant with rule 3, which rejects every spread of 9 or less.",
    },
    {
      id: "last-digit-count",
      name: "Limit repeated last digits",
      rule: "Fewer than 5 picks may share the same last digit.",
      measurement: `Largest group: ${lastDigit.count}/6 end in ${lastDigit.key}`,
      passed: lastDigit.count < 5,
      overlapNote: null,
    },
    {
      id: "first-digit-count",
      name: "Limit repeated first digits",
      rule: "Fewer than 5 picks may share the same first digit.",
      measurement: `Largest group: ${firstDigit.count}/6 start with ${firstDigit.key}`,
      passed: firstDigit.count < 5,
      overlapNote: null,
    },
  ];
}

function markovCandidateScores(transitions: Map<number, ScoreMap>, lastEvents: number[]): ScoreMap {
  const scores = new Map<number, number>();
  for (const from of lastEvents) {
    for (const [to, probability] of transitions.get(from) ?? []) {
      scores.set(to, (scores.get(to) ?? 0) + probability);
    }
  }
  return scores;
}

function roleTransitions(
  edges: ObservedDrawTransition[],
  fromRole?: DrawRole,
  toRole?: DrawRole,
): Map<number, ScoreMap> {
  const counts = new Map<number, Map<number, number>>();
  for (const edge of edges) {
    if (fromRole && edge.fromRole !== fromRole) continue;
    if (toRole && edge.toRole !== toRole) continue;
    const row = counts.get(edge.fromNumber) ?? new Map<number, number>();
    row.set(edge.toNumber, (row.get(edge.toNumber) ?? 0) + 1);
    counts.set(edge.fromNumber, row);
  }

  return new Map([...counts.entries()].map(([from, row]) => {
    const total = [...row.values()].reduce((sum, count) => sum + count, 0);
    return [from, new Map([...row.entries()].map(([to, count]) => [to, count / total]))];
  }));
}

function normalizeScoreMap(scores: ScoreMap, totalMass: number): ScoreMap {
  const positiveTotal = [...scores.values()].reduce((sum, score) => sum + Math.max(0, score), 0);
  if (!positiveTotal) return new Map();
  return new Map([...scores.entries()].flatMap(([number, score]) =>
    score > 0 ? [[number, (score / positiveTotal) * totalMass] as [number, number]] : [],
  ));
}

function addScoreMaps(target: ScoreMap, source: ScoreMap): void {
  for (const [number, score] of source) {
    target.set(number, (target.get(number) ?? 0) + score);
  }
}

function computeSums(draws: number[][]): number[] {
  return draws.map((draw) => draw.reduce((sum, number) => sum + number, 0));
}

function discoverKeyLags(sums: number[], maxLag = 30, topK = 5): KeyLag[] {
  if (sums.length < 2) return [];
  const lagLimit = Math.min(maxLag, Math.max(1, sums.length - 1));
  const average = mean(sums);
  const deviation = standardDeviation(sums, average);
  const normalized = sums.map((sum) => (sum - average) / deviation);
  const correlations: KeyLag[] = [];

  for (let lag = 1; lag <= lagLimit; lag += 1) {
    const first = normalized.slice(0, -lag);
    const second = normalized.slice(lag);
    const firstMean = mean(first);
    const secondMean = mean(second);
    const numerator = first.reduce(
      (total, value, index) => total + (value - firstMean) * (second[index] - secondMean),
      0,
    );
    const denominator = Math.sqrt(
      first.reduce((total, value) => total + (value - firstMean) ** 2, 0) *
        second.reduce((total, value) => total + (value - secondMean) ** 2, 0),
    );
    const correlation = denominator ? numerator / denominator : 0;
    correlations.push({
      lag,
      absoluteCorrelation: Math.abs(correlation),
      correlation,
    });
  }

  return correlations
    .sort((a, b) => b.absoluteCorrelation - a.absoluteCorrelation)
    .slice(0, topK);
}

function sumTransitionCandidates(
  draws: number[][],
  sums = computeSums(draws),
  topN = 25,
): ScoreMap {
  if (sums.length < 2) return new Map();

  const deltaCounts = new Map<number, number>();
  for (let index = 0; index < sums.length - 1; index += 1) {
    const delta = Math.round(sums[index + 1] - sums[index]);
    deltaCounts.set(delta, (deltaCounts.get(delta) ?? 0) + 1);
  }

  const commonDeltas = [...deltaCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([delta]) => delta);
  const lastSum = Math.round(sums[sums.length - 1]);
  const scores = new Map<number, number>();

  for (const targetSum of commonDeltas.map((delta) => lastSum + delta)) {
    for (let index = 0; index < sums.length; index += 1) {
      if (Math.abs(Math.round(sums[index]) - targetSum) > 3) continue;
      for (const number of draws[index]) {
        scores.set(number, (scores.get(number) ?? 0) + 1);
      }
    }
  }

  return new Map(
    [...scores.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, topN),
  );
}

function quantile(sortedValues: number[], probability: number): number {
  if (!sortedValues.length) return 0;
  const position = (sortedValues.length - 1) * probability;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  if (lower === upper) return sortedValues[lower];
  return sortedValues[lower] + (sortedValues[upper] - sortedValues[lower]) * (position - lower);
}

function makeSumBins(sums: number[], binCount = 12): number[] {
  const sorted = [...sums].sort((a, b) => a - b);
  const edges = Array.from({ length: binCount + 1 }, (_, index) =>
    quantile(sorted, index / binCount),
  ).filter((edge, index, all) => index === 0 || edge > all[index - 1]);

  if (edges.length >= 4) return edges;
  const min = Math.min(...sums);
  const max = Math.max(...sums);
  const width = (max - min || 1) / 7;
  return Array.from({ length: 8 }, (_, index) => min + width * index);
}

export function sumToBin(sum: number, edges: number[]): number {
  let bin = 0;
  for (let index = 1; index < edges.length; index += 1) {
    if (sum >= edges[index]) bin = index;
    else break;
  }
  return clamp(bin, 0, edges.length - 2);
}

function estimateHmm(
  obsBins: number[],
  smoothing = 1e-3,
): { pi: number[]; transitions: number[][] } {
  const stateCount = Math.max(...obsBins, 0) + 1;
  const pi = Array(stateCount).fill(smoothing) as number[];
  pi[obsBins[0]] += 1;
  const piTotal = pi.reduce((sum, value) => sum + value, 0);
  for (let index = 0; index < pi.length; index += 1) pi[index] /= piTotal;

  const transitions = Array.from({ length: stateCount }, () =>
    Array(stateCount).fill(smoothing) as number[],
  );
  for (let index = 0; index < obsBins.length - 1; index += 1) {
    transitions[obsBins[index]][obsBins[index + 1]] += 1;
  }
  for (const row of transitions) {
    const total = row.reduce((sum, value) => sum + value, 0);
    for (let index = 0; index < row.length; index += 1) row[index] /= total;
  }

  return { pi, transitions };
}

function viterbiDecode(
  observations: number[],
  pi: number[],
  transitions: number[][],
): number[] {
  const dp = Array.from({ length: observations.length }, () =>
    Array(pi.length).fill(Number.NEGATIVE_INFINITY) as number[],
  );
  const backPointers = Array.from({ length: observations.length }, () =>
    Array(pi.length).fill(0) as number[],
  );
  dp[0] = pi.map((probability, state) =>
    Math.log(probability) + (state === observations[0] ? Math.log(1) : Math.log(1e-3)),
  );

  for (let time = 1; time < observations.length; time += 1) {
    for (let state = 0; state < pi.length; state += 1) {
      let bestPrevious = 0;
      let bestValue = Number.NEGATIVE_INFINITY;
      for (let previous = 0; previous < pi.length; previous += 1) {
        const value = dp[time - 1][previous] + Math.log(transitions[previous][state]);
        if (value > bestValue) {
          bestValue = value;
          bestPrevious = previous;
        }
      }
      dp[time][state] = bestValue + (state === observations[time] ? Math.log(1) : Math.log(1e-3));
      backPointers[time][state] = bestPrevious;
    }
  }

  let lastState = 0;
  for (let state = 1; state < pi.length; state += 1) {
    if (dp[dp.length - 1][state] > dp[dp.length - 1][lastState]) lastState = state;
  }
  const path = [lastState];
  for (let time = observations.length - 1; time > 0; time -= 1) {
    path.push(backPointers[time][path[path.length - 1]]);
  }
  return path.reverse();
}

function hmmCandidateScores(draws: number[][], binCount = 12, topN = 25) {
  const sums = computeSums(draws);
  const edges = makeSumBins(sums, binCount);
  const observations = sums.map((sum) => sumToBin(sum, edges));
  const { pi, transitions } = estimateHmm(observations);
  const path = viterbiDecode(observations, pi, transitions);
  const lastState = path[path.length - 1];
  let nextState = 0;
  for (let state = 1; state < transitions[lastState].length; state += 1) {
    if (transitions[lastState][state] > transitions[lastState][nextState]) nextState = state;
  }

  const frequencies = new Map<number, number>();
  draws.forEach((draw, index) => {
    if (observations[index] !== nextState) return;
    for (const number of draw) frequencies.set(number, (frequencies.get(number) ?? 0) + 1);
  });

  return {
    scores: new Map(
      [...frequencies.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, topN),
    ),
    nextState,
    sumBinEdges: edges,
  };
}

function drawFeatures(draw: number[], bonus: number | null, extra: number | null): Features {
  const numbers = [...draw].sort((a, b) => a - b);
  const gaps = numbers.slice(1).map((number, index) => number - numbers[index]);
  const low = numbers.filter((number) => number <= 29).length;
  const odd = numbers.filter((number) => number % 2 === 1).length;

  return [
    ...numbers.map((number) => number / N_MAX),
    numbers.reduce((sum, number) => sum + number, 0) / (N_MAX * PICKS),
    mean(gaps) / N_MAX,
    standardDeviation(gaps) / N_MAX,
    countConsecutivePairs(numbers) / 5,
    odd / PICKS,
    low / PICKS,
    (PICKS - low) / PICKS,
    ...(INCLUDE_BONUS_AS_FEATURE ? [(bonus ?? 0) / N_MAX, (extra ?? 0) / N_MAX] : []),
  ];
}

function eventDistribution(events: number[]): number[] {
  const validEvents = events.filter((number) =>
    Number.isInteger(number) && number >= 1 && number <= N_MAX,
  );
  const distribution = Array(N_MAX).fill(0) as number[];
  if (!validEvents.length) return distribution.map(() => 1 / N_MAX);
  for (const number of validEvents) distribution[number - 1] += 1 / validEvents.length;
  return distribution;
}

function probabilityScores(probabilities: number[]): ScoreMap {
  return normalizeScoreMap(
    new Map(probabilities.map((probability, index) => [index + 1, Math.max(0, probability)])),
    PICKS,
  );
}

function drawDateFeatures(drawDate: string, previousDrawDate: string | null): Features {
  const parseUtcDate = (value: string): Date => {
    const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00.000Z` : value);
    if (!Number.isFinite(date.getTime())) {
      throw new Error(`Invalid historical draw date: ${value}`);
    }
    return date;
  };
  const currentDate = parseUtcDate(drawDate);
  const dayAngle = (2 * Math.PI * currentDate.getUTCDay()) / 7;
  const previousDate = previousDrawDate ? parseUtcDate(previousDrawDate) : null;
  const elapsedDays = previousDate
    ? (currentDate.getTime() - previousDate.getTime()) / 86_400_000
    : 0;
  if (elapsedDays < 0) {
    throw new Error("Historical draws must be ordered chronologically for date features.");
  }
  return [Math.sin(dayAngle), Math.cos(dayAngle), elapsedDays / 7];
}

function standardize(features: Features[]): { scaled: Features[]; means: number[]; deviations: number[] } {
  const dimension = features[0]?.length ?? 0;
  const means = Array.from({ length: dimension }, (_, column) =>
    mean(features.map((row) => row[column])),
  );
  const deviations = Array.from({ length: dimension }, (_, column) =>
    standardDeviation(features.map((row) => row[column]), means[column]),
  );
  return {
    scaled: features.map((row) => row.map((value, column) => (value - means[column]) / deviations[column])),
    means,
    deviations,
  };
}

function euclideanDistance(a: number[], b: number[]): number {
  return Math.sqrt(a.reduce((sum, value, index) => sum + (value - b[index]) ** 2, 0));
}

/**
 * A dependency-free weighted-neighbor estimator for the next draw's event
 * distribution; each winning or bonus event contributes equal target mass.
 */
function forestPrediction(features: Features[], targets: number[][], last: Features): number[] {
  const { scaled, means, deviations } = standardize(features);
  const scaledLast = last.map((value, index) => (value - means[index]) / deviations[index]);
  const neighbors = scaled
    .map((row, index) => ({ index, distance: euclideanDistance(row, scaledLast) }))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, Math.min(48, scaled.length));

  const totalWeight = neighbors.reduce((sum, neighbor) => sum + 1 / (1 + neighbor.distance), 0);
  return Array.from({ length: N_MAX }, (_, numberIndex) =>
    neighbors.reduce(
      (sum, neighbor) => sum + targets[neighbor.index][numberIndex] / (1 + neighbor.distance),
      0,
    ) / totalWeight,
  );
}

/**
 * A compact 59-class event-distribution network. Outputs are number likelihoods,
 * not six chronological positions; the seven draw outcomes are an unordered set.
 */
function neuralPrediction(features: Features[], targets: number[][], last: Features, seed: number): number[] {
  const { scaled, means, deviations } = standardize(features);
  const scaledLast = last.map((value, index) => (value - means[index]) / deviations[index]);
  const inputSize = scaled[0]?.length ?? 0;
  const hiddenSize = 12;
  const classCount = N_MAX;
  const random = seededRandom(seed);
  const weights = Array.from({ length: inputSize }, () =>
    Array.from({ length: hiddenSize }, () =>
      (random() - 0.5) * 2 * Math.sqrt(2 / Math.max(1, inputSize)),
    ),
  );
  const hiddenBias = Array(hiddenSize).fill(0) as number[];
  const outputWeights = Array.from({ length: hiddenSize }, () =>
    Array.from({ length: classCount }, () =>
      (random() - 0.5) * 2 * Math.sqrt(1 / hiddenSize),
    ),
  );
  const outputBias = Array(classCount).fill(0) as number[];
  const normalizedTargets = targets;
  const learningRate = 0.001;
  const weightDecay = 0.00002;

  const forward = (input: number[]) => {
    const preActivation = hiddenBias.map((bias, hiddenIndex) =>
      bias + input.reduce(
        (sum, value, inputIndex) => sum + value * weights[inputIndex][hiddenIndex],
        0,
      ),
    );
    const hidden = preActivation.map((value) => Math.max(0, value));
    const logits = outputBias.map((bias, outputIndex) =>
      bias + hidden.reduce(
        (sum, value, hiddenIndex) => sum + value * outputWeights[hiddenIndex][outputIndex],
        0,
      ),
    );
    const maxLogit = Math.max(...logits);
    const exponentials = logits.map((value) => Math.exp(clamp(value - maxLogit, -40, 0)));
    const total = exponentials.reduce((sum, value) => sum + value, 0) || 1;
    const output = exponentials.map((value) => value / total);
    return { preActivation, hidden, output };
  };

  for (let epoch = 0; epoch < 8; epoch += 1) {
    for (let rowIndex = 0; rowIndex < scaled.length; rowIndex += 1) {
      const { preActivation, hidden, output } = forward(scaled[rowIndex]);
      const outputGradient = output.map((value, column) =>
        clamp(value - normalizedTargets[rowIndex][column], -1, 1),
      );
      const hiddenGradient = hidden.map((value, hiddenIndex) => {
        if (preActivation[hiddenIndex] <= 0) return 0;
        const gradient = outputGradient.reduce(
          (sum, outputValue, outputIndex) =>
            sum + outputValue * outputWeights[hiddenIndex][outputIndex],
          0,
        );
        return clamp(gradient, -1, 1);
      });

      for (let column = 0; column < classCount; column += 1) {
        outputBias[column] -= learningRate * outputGradient[column];
        for (let hiddenIndex = 0; hiddenIndex < hiddenSize; hiddenIndex += 1) {
          outputWeights[hiddenIndex][column] -= learningRate * (
            outputGradient[column] * hidden[hiddenIndex] +
            weightDecay * outputWeights[hiddenIndex][column]
          );
        }
      }
      for (let hiddenIndex = 0; hiddenIndex < hiddenSize; hiddenIndex += 1) {
        if (preActivation[hiddenIndex] <= 0) continue;
        hiddenBias[hiddenIndex] -= learningRate * hiddenGradient[hiddenIndex];
        for (let inputIndex = 0; inputIndex < inputSize; inputIndex += 1) {
          weights[inputIndex][hiddenIndex] -= learningRate * (
            hiddenGradient[hiddenIndex] * scaled[rowIndex][inputIndex] +
            weightDecay * weights[inputIndex][hiddenIndex]
          );
        }
      }
    }
  }

  return forward(scaledLast).output.map((value) => Number.isFinite(value) ? value : 1 / N_MAX);
}

function sanitizePrediction(numbers: number[], random: () => number): number[] {
  const unique = [...new Set(numbers.map((number) => Math.round(clamp(number, 1, N_MAX))))];
  while (unique.length < PICKS) {
    const candidate = Math.floor(random() * N_MAX) + 1;
    if (!unique.includes(candidate)) unique.push(candidate);
  }
  return unique.sort((a, b) => a - b).slice(0, PICKS);
}

function addWeightedScores(combined: ScoreMap, scores: ScoreMap, weight: number): void {
  for (const [number, score] of scores) {
    combined.set(number, (combined.get(number) ?? 0) + score * weight);
  }
}

function topNumbers(scores: ScoreMap, count = 12): number[] {
  return [...scores.entries()]
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, count)
    .map(([number]) => number);
}

export function proposeTicket(
  scores: ScoreMap,
  seed: number,
  attempts = 1400,
  excludedSignatures: Set<string> = new Set(),
): { numbers: number[]; rawScore: number; passed: boolean; filterChecks: TicketFilterCheck[] } {
  const random = seededRandom(seed);
  const ranked = topNumbers(scores, 30);
  const candidatePool = ranked.length >= PICKS
    ? ranked
    : Array.from({ length: N_MAX }, (_, index) => index + 1);
  let best: number[] | null = null;
  let bestScore = Number.NEGATIVE_INFINITY;
  let bestFilterChecks: TicketFilterCheck[] = [];

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const candidate = new Set<number>();
    while (candidate.size < PICKS) {
      const index = Math.min(
        candidatePool.length - 1,
        Math.floor(-Math.log(Math.max(random(), 1e-9)) * 6),
      );
      candidate.add(candidatePool[index]);
    }
    const numbers = [...candidate].sort((a, b) => a - b);
    if (excludedSignatures.has(numbers.join("-"))) continue;
    const filterChecks = evaluateTicketFilters(numbers);
    if (filterChecks.some((check) => !check.passed)) continue;
    const score = numbers.reduce((total, number) => total + (scores.get(number) ?? 0), 0);
    if (score > bestScore) {
      best = numbers;
      bestScore = score;
      bestFilterChecks = filterChecks;
    }
  }

  if (best) {
    return { numbers: best, rawScore: bestScore, passed: true, filterChecks: bestFilterChecks };
  }

  let fallback = [...scores.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, PICKS)
    .map(([number]) => number);
  if (fallback.length < PICKS) {
    fallback = sanitizePrediction(fallback, random);
  } else {
    fallback.sort((a, b) => a - b);
  }
  for (let attempt = 0; excludedSignatures.has(fallback.join("-")) && attempt < 1000; attempt += 1) {
    const candidate = new Set<number>();
    while (candidate.size < PICKS) candidate.add(Math.floor(random() * N_MAX) + 1);
    fallback = [...candidate].sort((a, b) => a - b);
  }
  return {
    numbers: fallback,
    rawScore: fallback.reduce((total, number) => total + (scores.get(number) ?? 0), 0),
    passed: false,
    filterChecks: evaluateTicketFilters(fallback),
  };
}

function formatScore(rawScore: number, scores: ScoreMap): number {
  const topSix = [...scores.values()].sort((a, b) => b - a).slice(0, PICKS);
  const ceiling = topSix.reduce((sum, value) => sum + value, 0) || 1;
  // Keep this as a relative model score, not a claim of lottery certainty.
  // A wider range prevents every passing ticket from displaying 99%.
  return Math.round(clamp(65 + (rawScore / ceiling) * 25, 0, 90));
}

function probabilityVector(scores: ScoreMap): number[] {
  const total = [...scores.values()].reduce((sum, score) => sum + Math.max(0, score), 0);
  if (!total) return Array(N_MAX).fill(1 / N_MAX) as number[];
  return Array.from({ length: N_MAX }, (_, index) =>
    Math.max(0, scores.get(index + 1) ?? 0) / total,
  );
}

export function generateEnsembleForecast(draws: Draw[]): EnsembleForecast {
  if (draws.length < 10) {
    throw new Error("Not enough data to generate predictions. Please Sync first.");
  }

  // Storage returns newest first. Reverse only the analysis copy; the six
  // winning values remain an unordered set for event/Markov modeling.
  const chronological = [...draws].reverse();
  const mutationFeatureRows = buildDigitMutationFeatureRows(
    chronological.map((draw) => ({
      winningNumbers: [...draw.winningNumbers],
      bonus: draw.bonus,
    })),
  );
  const numberDraws = chronological.map((draw) => [...draw.winningNumbers].sort((a, b) => a - b));
  const bonusDraws = chronological.map((draw) =>
    draw.bonus !== null && draw.bonus >= 1 && draw.bonus <= N_MAX ? [draw.bonus] : [],
  );
  // Appending the bonus here creates a seven-outcome draw-level aggregate only.
  // These arrays are never flattened to infer within-draw chronology.
  const eventDraws = numberDraws.map((winningNumbers, index) =>
    bonusDraws[index].length ? [...winningNumbers, bonusDraws[index][0]] : [...winningNumbers],
  );
  const eventSums = computeSums(eventDraws);
  const lastDraw = numberDraws[numberDraws.length - 1];
  const lastDrawRecord = chronological[chronological.length - 1];
  const lastBonus = bonusDraws[bonusDraws.length - 1][0] ?? null;
  const latestTransitions = buildObservedDrawTransitions(chronological);
  const allEventTransitions = roleTransitions(latestTransitions);
  const bonusTargetTransitions = roleTransitions(latestTransitions, undefined, "bonus");
  const lastEvents = [...lastDraw, ...(lastBonus === null ? [] : [lastBonus])];
  // Each prior and target outcome is an equal event. This only crosses draw
  // boundaries; it never invents an order among a draw's winning numbers.
  const markovScores = markovCandidateScores(allEventTransitions, lastEvents);
  const markovBonusScores = markovCandidateScores(bonusTargetTransitions, lastEvents);

  const sums = computeSums(numberDraws);
  const keyLags = discoverKeyLags(eventSums);
  const sumScores = normalizeScoreMap(
    sumTransitionCandidates(eventDraws, eventSums),
    PICKS,
  );
  const hmm = hmmCandidateScores(eventDraws);
  const frequencyScores = new Map<number, number>();
  for (const draw of numberDraws) {
    for (const number of draw) frequencyScores.set(number, (frequencyScores.get(number) ?? 0) + 1);
  }
  for (const bonusValues of bonusDraws) {
    for (const number of bonusValues) {
      frequencyScores.set(number, (frequencyScores.get(number) ?? 0) + 1);
    }
  }

  const features = chronological.map((draw, index) => [
    ...drawFeatures(draw.winningNumbers, draw.bonus, draw.extra),
    ...drawDateFeatures(draw.drawDate, index > 0 ? chronological[index - 1].drawDate : null),
    ...mutationFeatureRows[index].modelFeatures,
  ]);
  const targets = eventDraws.slice(1).map(eventDistribution);
  const inputFeatures = features.slice(0, -1);
  const lastFeatures = features[features.length - 1];
  const rfEventProbabilities = forestPrediction(inputFeatures, targets, lastFeatures);
  const nnEventProbabilities = neuralPrediction(inputFeatures, targets, lastFeatures, 42);
  const rfScores = probabilityScores(rfEventProbabilities);
  const nnScores = probabilityScores(nnEventProbabilities);
  const digitMutationScores = normalizedDigitMutationScores(mutationFeatureRows[mutationFeatureRows.length - 1]);
  const componentModels: Array<{
    modelKey: Exclude<TicketModelKey, "ensemble">;
    modelLabel: string;
    scores: ScoreMap;
  }> = [
    { modelKey: "markov", modelLabel: "Markov", scores: markovScores },
    { modelKey: "hmm", modelLabel: "HMM", scores: hmm.scores },
    { modelKey: "sum", modelLabel: "Sum transitions", scores: sumScores },
    { modelKey: "rf", modelLabel: "RF-style event estimator", scores: rfScores },
    { modelKey: "nn", modelLabel: "Neural network", scores: nnScores },
    { modelKey: "frequency", modelLabel: "Frequency", scores: frequencyScores },
    { modelKey: "digit-mutation", modelLabel: "Digit mutation", scores: digitMutationScores },
  ];
  const modelTickets = new Map<TicketModelKey, ReturnType<typeof proposeTicket>>();
  componentModels.forEach((model, modelIndex) => {
    modelTickets.set(model.modelKey, proposeTicket(model.scores, 42 + (modelIndex + 1) * 104729));
  });
  const rfPrediction = modelTickets.get("rf")?.numbers ?? [];
  const nnPrediction = modelTickets.get("nn")?.numbers ?? [];

  const combined = new Map<number, number>();
  addWeightedScores(combined, markovScores, ENSEMBLE_WEIGHTS.markov);
  addWeightedScores(combined, hmm.scores, ENSEMBLE_WEIGHTS.hmm);
  addWeightedScores(combined, sumScores, ENSEMBLE_WEIGHTS.sum);
  addWeightedScores(combined, rfScores, ENSEMBLE_WEIGHTS.rf);
  addWeightedScores(combined, nnScores, ENSEMBLE_WEIGHTS.nn);
  addWeightedScores(combined, frequencyScores, ENSEMBLE_WEIGHTS.frequency);
  addWeightedScores(combined, digitMutationScores, ENSEMBLE_WEIGHTS.digitMutation);

  const overallModelName = "Bonus-aware Markov + Viterbi HMM + Sum + RF + NN + Frequency + Digit Mutation";
  const consensus = rfPrediction.filter((number) => nnPrediction.includes(number)).length;
  const latestTotalEventSum = eventSums[eventSums.length - 1];
  const commonDetails = {
    lastDraw,
    lastBonus,
    lastDrawDate: String(lastDrawRecord.drawDate),
    lastSum: sums[sums.length - 1],
    lastTotalEventSum: latestTotalEventSum,
    nextHMMState: hmm.nextState,
    keyLags,
    markovTop: topNumbers(markovScores),
    bonusTransitionTop: topNumbers(markovBonusScores),
    hmmTop: topNumbers(hmm.scores),
    sumTop: topNumbers(sumScores),
    rfPrediction,
    nnPrediction,
    mutationTop: topNumbers(digitMutationScores, 12),
  };
  const predictions: EnsemblePrediction[] = componentModels.map((model) => {
    const ticket = modelTickets.get(model.modelKey)!;
    return {
      ticketKind: "model",
      modelKey: model.modelKey,
      modelLabel: model.modelLabel,
      numbers: ticket.numbers,
      score: formatScore(ticket.rawScore, model.scores),
      reasoning: [
        `Model-only ticket: ${model.modelLabel}`,
        `Bonus-aware data: ${lastBonus === null ? "bonus history has gaps" : `latest bonus ${lastBonus}; separate role history used`}`,
        "Six winners treated as an unordered set",
        ticket.passed ? "7 filters: Passed" : "No eligible passing candidate found; fallback selected",
      ],
      details: {
        modelName: model.modelLabel,
        modelKey: model.modelKey,
        ticketKind: "model",
        ...commonDetails,
        filterChecks: ticket.filterChecks,
        rawScore: Number(ticket.rawScore.toFixed(4)),
        filterStatus: ticket.passed ? "passed" : "fallback",
      },
    };
  });

  const ensembleSignatures = new Set<string>();
  for (let variant = 0; variant < 3; variant += 1) {
    const variantScores = new Map(combined);
    // Keep the three ensemble cards distinct, without changing any model ticket.
    for (const signature of ensembleSignatures) {
      for (const number of signature.split("-").map(Number)) {
        variantScores.set(number, (variantScores.get(number) ?? 0) * 0.52);
      }
    }
    const ticket = proposeTicket(variantScores, 42 + variant * 7919, 1400, ensembleSignatures);
    const signature = ticket.numbers.join("-");
    ensembleSignatures.add(signature);
    const score = formatScore(ticket.rawScore, variantScores);
    predictions.push({
      ticketKind: "ensemble",
      modelKey: "ensemble",
      modelLabel: `Ensemble #${variant + 1}`,
      numbers: ticket.numbers,
      score,
      reasoning: [
        `Markov lead: ${topNumbers(markovScores, 3).join(", ") || "n/a"}`,
        `Digit mutation lead: ${topNumbers(digitMutationScores, 3).join(", ") || "n/a"}`,
        `HMM sum state: ${hmm.nextState}`,
        `RF + NN shared picks: ${consensus}/6`,
        `Bonus stream: ${topNumbers(markovBonusScores, 3).join(", ") || "no bonus transitions yet"}`,
        ticket.passed ? "7 filters: Passed" : "No eligible passing candidate found; fallback selected",
      ],
      details: {
        modelName: overallModelName,
        modelKey: "ensemble",
        ticketKind: "ensemble",
        ...commonDetails,
        filterChecks: ticket.filterChecks,
        rawScore: Number(ticket.rawScore.toFixed(4)),
        filterStatus: ticket.passed ? "passed" : "fallback",
      },
    });
  }

  return {
    predictions,
    markovProbabilityByNumber: probabilityVector(markovScores),
    hmmNextState: hmm.nextState,
    hmmSumBinEdges: hmm.sumBinEdges,
    lastEventSum: latestTotalEventSum,
    rfEventProbabilities,
    nnEventProbabilities,
    rfPrediction,
    nnPrediction,
  };
}

export function generateEnsemblePredictions(draws: Draw[]): EnsemblePrediction[] {
  return generateEnsembleForecast(draws).predictions;
}