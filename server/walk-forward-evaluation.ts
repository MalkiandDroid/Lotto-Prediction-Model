import type { Draw } from "@shared/schema";
import {
  generateEnsembleForecast,
  sumToBin,
  type EnsembleForecast,
} from "./ensemble";

const NUMBER_COUNT = 59;
const WINNING_NUMBER_COUNT = 6;
const DEFAULT_FOLDS = 12;
const MAX_FOLDS = 60;
const DEFAULT_WARMUP_DRAWS = 30;
const MAX_REPEAT_CHECK_FOLDS = 3;

export type WalkForwardEvaluationOptions = {
  folds?: number;
  warmupDraws?: number;
};

export type EvaluatedTicket = {
  numbers: number[];
  ensembleScore: number;
  rawEnsembleScore: number;
  realizedHits: number;
  absoluteSumDifference: number;
  filterStatus: "passed" | "fallback";
};

export type WalkForwardFold = {
  trainingDrawCount: number;
  trainingCutoffDate: string;
  targetDrawDate: string;
  actualNumbers: number[];
  actualSum: number;
  markovJensenShannonBits: number;
  hmmPredictedState: number;
  hmmRealizedState: number;
  hmmStateAgreed: boolean;
  rfContinuousPrediction: number[];
  rfMeanAbsoluteError: number;
  nnContinuousPrediction: number[];
  nnMeanAbsoluteError: number;
  rfNnSharedNumberCount: number;
  tickets: EvaluatedTicket[];
  selectedTicket: EvaluatedTicket;
  rawScoreHitRankCorrelation: number | null;
};

export type WalkForwardEvaluation = {
  protocol: {
    version: "ensemble-walk-forward-v1";
    label: "historical walk-forward; retrospective diagnostic, not prospective validation";
    targetDefinition: "next chronological draw after the training cutoff";
    markovDivergenceDefinition: "Jensen–Shannon divergence in bits between the normalized Markov candidate distribution and six equal realized-number probabilities";
    rfDefinition: "weighted-neighbor continuous regressor already used by the app; not scikit-learn RandomForest";
    nnDefinition: "TypeScript ReLU regressor trained at each cutoff";
    seed: 42;
  };
  status: "complete" | "insufficient-history";
  reason: string | null;
  drawsAvailable: number;
  requestedFolds: number;
  warmupDraws: number;
  summary: {
    folds: number;
    meanMarkovJensenShannonBits: number | null;
    hmmStateAgreementCount: number;
    hmmStateAgreementRate: number | null;
    rfMeanAbsoluteError: number | null;
    nnMeanAbsoluteError: number | null;
    rfNnMeanSharedNumbers: number | null;
    selectedTicketMeanHits: number | null;
    selectedTicketMeanAbsoluteSumDifference: number | null;
    selectedTicketFilterPassRate: number | null;
    candidateTicketFilterPassRate: number | null;
    selectedTicketMeanRawEnsembleScore: number | null;
    meanRawScoreHitRankCorrelation: number | null;
    deterministicRepeat: {
      checkedFolds: number;
      exactRepeatFolds: number;
      agreementRate: number | null;
      scope: "most recent evaluated folds, up to three";
    };
    hitDistribution: Array<{ hits: number; foldCount: number }>;
  };
  folds: WalkForwardFold[];
};

function average(values: number[]): number | null {
  if (!values.length) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function jensenShannonDivergenceBits(predicted: number[], actualNumbers: number[]): number {
  const actual = Array(NUMBER_COUNT).fill(0) as number[];
  for (const number of actualNumbers) {
    if (Number.isInteger(number) && number >= 1 && number <= NUMBER_COUNT) {
      actual[number - 1] = 1 / WINNING_NUMBER_COUNT;
    }
  }
  const midpoint = predicted.map((probability, index) => (probability + actual[index]) / 2);
  const klBits = (from: number[], to: number[]) =>
    from.reduce((sum, probability, index) => {
      if (probability <= 0 || to[index] <= 0) return sum;
      return sum + probability * Math.log2(probability / to[index]);
    }, 0);
  return (klBits(predicted, midpoint) + klBits(actual, midpoint)) / 2;
}

function averageRank(values: number[], index: number): number {
  const lower = values.filter((value) => value < values[index]).length;
  const tied = values.filter((value) => value === values[index]).length;
  return lower + (tied + 1) / 2;
}

function spearmanCorrelation(left: number[], right: number[]): number | null {
  if (left.length !== right.length || left.length < 2) return null;
  const leftRanks = left.map((_, index) => averageRank(left, index));
  const rightRanks = right.map((_, index) => averageRank(right, index));
  const leftMean = leftRanks.reduce((sum, value) => sum + value, 0) / leftRanks.length;
  const rightMean = rightRanks.reduce((sum, value) => sum + value, 0) / rightRanks.length;
  const covariance = leftRanks.reduce(
    (sum, value, index) => sum + (value - leftMean) * (rightRanks[index] - rightMean),
    0,
  );
  const leftVariance = leftRanks.reduce((sum, value) => sum + (value - leftMean) ** 2, 0);
  const rightVariance = rightRanks.reduce((sum, value) => sum + (value - rightMean) ** 2, 0);
  const denominator = Math.sqrt(leftVariance * rightVariance);
  return denominator ? covariance / denominator : null;
}

function countOverlap(left: number[], right: number[]): number {
  const rightSet = new Set(right);
  return left.filter((number) => rightSet.has(number)).length;
}

function dateKey(draw: Draw): string {
  return String(draw.drawDate).slice(0, 10);
}

function forecastFingerprint(forecast: EnsembleForecast): string {
  return JSON.stringify({
    predictions: forecast.predictions.map(({ numbers, score, details }) => ({
      numbers,
      score,
      rawScore: details.rawScore,
      filterStatus: details.filterStatus,
    })),
    markovProbabilityByNumber: forecast.markovProbabilityByNumber,
    hmmNextState: forecast.hmmNextState,
    hmmSumBinEdges: forecast.hmmSumBinEdges,
    rfContinuousPrediction: forecast.rfContinuousPrediction,
    nnContinuousPrediction: forecast.nnContinuousPrediction,
    rfPrediction: forecast.rfPrediction,
    nnPrediction: forecast.nnPrediction,
  });
}

function makeTicketMetrics(
  forecast: EnsembleForecast,
  actualNumbers: number[],
  actualSum: number,
): EvaluatedTicket[] {
  return forecast.predictions.map((prediction) => ({
    numbers: [...prediction.numbers],
    ensembleScore: prediction.score,
    rawEnsembleScore: prediction.details.rawScore,
    realizedHits: countOverlap(prediction.numbers, actualNumbers),
    absoluteSumDifference: Math.abs(
      prediction.numbers.reduce((sum, number) => sum + number, 0) - actualSum,
    ),
    filterStatus: prediction.details.filterStatus,
  }));
}

function chooseServedTicket(tickets: EvaluatedTicket[]): EvaluatedTicket {
  return [...tickets].sort((left, right) => right.ensembleScore - left.ensembleScore)[0];
}

function scoreFold(
  trainingDraws: Draw[],
  targetDraw: Draw,
  forecast: EnsembleForecast,
): WalkForwardFold {
  const actualNumbers = [...targetDraw.winningNumbers].sort((a, b) => a - b);
  const actualSum = actualNumbers.reduce((sum, number) => sum + number, 0);
  const realizedHMMState = sumToBin(actualSum, forecast.hmmSumBinEdges);
  const tickets = makeTicketMetrics(forecast, actualNumbers, actualSum);
  const ticketCorrelation = spearmanCorrelation(
    tickets.map((ticket) => ticket.rawEnsembleScore),
    tickets.map((ticket) => ticket.realizedHits),
  );

  return {
    trainingDrawCount: trainingDraws.length,
    trainingCutoffDate: dateKey(trainingDraws[trainingDraws.length - 1]),
    targetDrawDate: dateKey(targetDraw),
    actualNumbers,
    actualSum,
    markovJensenShannonBits: jensenShannonDivergenceBits(
      forecast.markovProbabilityByNumber,
      actualNumbers,
    ),
    hmmPredictedState: forecast.hmmNextState,
    hmmRealizedState: realizedHMMState,
    hmmStateAgreed: forecast.hmmNextState === realizedHMMState,
    rfContinuousPrediction: forecast.rfContinuousPrediction,
    rfMeanAbsoluteError: average(
      forecast.rfContinuousPrediction.map((value, index) => Math.abs(value - actualNumbers[index])),
    ) ?? 0,
    nnContinuousPrediction: forecast.nnContinuousPrediction,
    nnMeanAbsoluteError: average(
      forecast.nnContinuousPrediction.map((value, index) => Math.abs(value - actualNumbers[index])),
    ) ?? 0,
    rfNnSharedNumberCount: countOverlap(forecast.rfPrediction, forecast.nnPrediction),
    tickets,
    selectedTicket: chooseServedTicket(tickets),
    rawScoreHitRankCorrelation: ticketCorrelation,
  };
}

export function evaluateEnsembleWalkForward(
  chronologicalDraws: Draw[],
  options: WalkForwardEvaluationOptions = {},
): WalkForwardEvaluation {
  const requestedFolds = Math.min(
    MAX_FOLDS,
    Math.max(1, Math.trunc(options.folds ?? DEFAULT_FOLDS)),
  );
  const warmupDraws = Math.max(
    10,
    Math.trunc(options.warmupDraws ?? DEFAULT_WARMUP_DRAWS),
  );

  for (let index = 1; index < chronologicalDraws.length; index += 1) {
    if (dateKey(chronologicalDraws[index]) < dateKey(chronologicalDraws[index - 1])) {
      throw new Error("Walk-forward evaluation requires draws in oldest-to-newest order.");
    }
  }

  const protocol: WalkForwardEvaluation["protocol"] = {
    version: "ensemble-walk-forward-v1",
    label: "historical walk-forward; retrospective diagnostic, not prospective validation",
    targetDefinition: "next chronological draw after the training cutoff",
    markovDivergenceDefinition: "Jensen–Shannon divergence in bits between the normalized Markov candidate distribution and six equal realized-number probabilities",
    rfDefinition: "weighted-neighbor continuous regressor already used by the app; not scikit-learn RandomForest",
    nnDefinition: "TypeScript ReLU regressor trained at each cutoff",
    seed: 42,
  };

  const firstTargetIndex = Math.max(warmupDraws, chronologicalDraws.length - requestedFolds);
  const folds: WalkForwardFold[] = [];
  const forecastsForRepeatCheck: Array<{ training: Draw[]; forecast: EnsembleForecast }> = [];

  for (let targetIndex = firstTargetIndex; targetIndex < chronologicalDraws.length; targetIndex += 1) {
    const trainingDraws = chronologicalDraws.slice(0, targetIndex);
    const newestFirstTraining = [...trainingDraws].reverse();
    const forecast = generateEnsembleForecast(newestFirstTraining);
    folds.push(scoreFold(trainingDraws, chronologicalDraws[targetIndex], forecast));
    forecastsForRepeatCheck.push({ training: newestFirstTraining, forecast });
  }

  const repeatSamples = forecastsForRepeatCheck.slice(-MAX_REPEAT_CHECK_FOLDS);
  const exactRepeatFolds = repeatSamples.filter(({ training, forecast }) =>
    forecastFingerprint(forecast) === forecastFingerprint(generateEnsembleForecast(training)),
  ).length;
  const allTickets = folds.flatMap((fold) => fold.tickets);
  const selectedTickets = folds.map((fold) => fold.selectedTicket);
  const hitDistribution = Array.from({ length: WINNING_NUMBER_COUNT + 1 }, (_, hits) => ({
    hits,
    foldCount: selectedTickets.filter((ticket) => ticket.realizedHits === hits).length,
  }));
  const selectedPassCount = selectedTickets.filter((ticket) => ticket.filterStatus === "passed").length;
  const candidatePassCount = allTickets.filter((ticket) => ticket.filterStatus === "passed").length;
  const scoreCorrelations = folds.flatMap((fold) =>
    fold.rawScoreHitRankCorrelation === null ? [] : [fold.rawScoreHitRankCorrelation],
  );
  const foldCount = folds.length;
  const insufficient = foldCount === 0;

  return {
    protocol,
    status: insufficient ? "insufficient-history" : "complete",
    reason: insufficient
      ? `Need at least ${warmupDraws + 1} chronological draws to create one train-before-target fold; received ${chronologicalDraws.length}.`
      : null,
    drawsAvailable: chronologicalDraws.length,
    requestedFolds,
    warmupDraws,
    summary: {
      folds: foldCount,
      meanMarkovJensenShannonBits: average(folds.map((fold) => fold.markovJensenShannonBits)),
      hmmStateAgreementCount: folds.filter((fold) => fold.hmmStateAgreed).length,
      hmmStateAgreementRate: foldCount
        ? folds.filter((fold) => fold.hmmStateAgreed).length / foldCount
        : null,
      rfMeanAbsoluteError: average(folds.map((fold) => fold.rfMeanAbsoluteError)),
      nnMeanAbsoluteError: average(folds.map((fold) => fold.nnMeanAbsoluteError)),
      rfNnMeanSharedNumbers: average(folds.map((fold) => fold.rfNnSharedNumberCount)),
      selectedTicketMeanHits: average(selectedTickets.map((ticket) => ticket.realizedHits)),
      selectedTicketMeanAbsoluteSumDifference: average(
        selectedTickets.map((ticket) => ticket.absoluteSumDifference),
      ),
      selectedTicketFilterPassRate: foldCount ? selectedPassCount / foldCount : null,
      candidateTicketFilterPassRate: allTickets.length ? candidatePassCount / allTickets.length : null,
      selectedTicketMeanRawEnsembleScore: average(
        selectedTickets.map((ticket) => ticket.rawEnsembleScore),
      ),
      meanRawScoreHitRankCorrelation: average(scoreCorrelations),
      deterministicRepeat: {
        checkedFolds: repeatSamples.length,
        exactRepeatFolds,
        agreementRate: repeatSamples.length ? exactRepeatFolds / repeatSamples.length : null,
        scope: "most recent evaluated folds, up to three",
      },
      hitDistribution,
    },
    folds,
  };
}
