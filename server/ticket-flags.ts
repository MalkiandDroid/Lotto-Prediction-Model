import type {
  HistoricalMetricId,
  HistoricalRarityMetric,
  ModelAgreement,
  StructuralFlag,
  TicketModelKey,
} from "@shared/ticket-review";

export const MODEL_AGREEMENT_MINIMUM = 3;
export const HISTORICAL_RARITY_RATE_CUTOFF = 0.05;
export const HISTORICAL_RARITY_MINIMUM_DRAWS = 30;

type TicketMetrics = Record<HistoricalMetricId, number>;

function maxCount<T>(values: T[], keyFor: (value: T) => string): { key: string; count: number } {
  const counts = new Map<string, number>();
  for (const value of values) {
    const key = keyFor(value);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  let key = "—";
  let count = 0;
  for (const [candidateKey, candidateCount] of counts) {
    if (candidateCount > count) {
      key = candidateKey;
      count = candidateCount;
    }
  }
  return { key, count };
}

function maxRun(numbers: number[]): number[] {
  let best: number[] = [];
  let current: number[] = [];
  for (const number of numbers) {
    current = current.length && number === current[current.length - 1] + 1
      ? [...current, number]
      : [number];
    if (current.length > best.length) best = current;
  }
  return best;
}

function maxSlidingWindow(numbers: number[], maximumSpan: number): number[] {
  let best: number[] = [];
  let start = 0;
  for (let end = 0; end < numbers.length; end += 1) {
    while (numbers[end] - numbers[start] > maximumSpan) start += 1;
    const current = numbers.slice(start, end + 1);
    if (current.length > best.length) best = current;
  }
  return best;
}

function metricsFor(numbers: number[]): TicketMetrics {
  const sorted = [...numbers].sort((left, right) => left - right);
  const padded = sorted.map((number) => String(number).padStart(2, "0"));
  const lastDigit = maxCount(sorted, (number) => String(number % 10));
  const firstDigit = maxCount(padded, (number) => number[0]);
  const legacyBand = maxCount(sorted, (number) => String(Math.floor((number - 1) / 10)));
  const digitCounts = new Map<string, number>();
  for (const value of padded) {
    for (const digit of value) digitCounts.set(digit, (digitCounts.get(digit) ?? 0) + 1);
  }

  return {
    "longest-run": maxRun(sorted).length,
    "legacy-band-count": legacyBand.count,
    spread: sorted.length ? sorted[sorted.length - 1] - sorted[0] : 0,
    "max-last-digit-count": lastDigit.count,
    "max-first-digit-count": firstDigit.count,
    "max-sliding-window-count": maxSlidingWindow(sorted, 9).length,
    "max-digit-position-count": Math.max(...digitCounts.values(), 0),
  };
}

function assertTicket(numbers: number[]): void {
  if (
    numbers.length !== 6
    || new Set(numbers).size !== 6
    || numbers.some((number) => !Number.isInteger(number) || number < 1 || number > 59)
  ) {
    throw new Error("Ticket pattern analysis requires six unique integers from 1 to 59.");
  }
}

function validHistoryNumbers(numbers: number[]): number[] | null {
  if (
    numbers.length !== 6
    || new Set(numbers).size !== 6
    || numbers.some((number) => !Number.isInteger(number) || number < 1 || number > 59)
  ) {
    return null;
  }
  return numbers;
}

function buildStructuralFlags(numbers: number[]): StructuralFlag[] {
  const sorted = [...numbers].sort((left, right) => left - right);
  const metrics = metricsFor(sorted);
  const run = maxRun(sorted);
  const legacyBand = maxCount(sorted, (number) => String(Math.floor((number - 1) / 10)));
  const sameLastDigit = maxCount(sorted, (number) => String(number % 10));
  const padded = sorted.map((number) => String(number).padStart(2, "0"));
  const sameFirstDigit = maxCount(padded, (number) => number[0]);
  const digitCounts = new Map<string, number>();
  for (const value of padded) {
    for (const digit of value) digitCounts.set(digit, (digitCounts.get(digit) ?? 0) + 1);
  }
  const repeatedDigit = [...digitCounts.entries()]
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))[0];
  const slidingWindow = maxSlidingWindow(sorted, 9);
  const spread = metrics.spread;
  const flags: StructuralFlag[] = [];
  const add = (
    id: StructuralFlag["id"],
    label: string,
    detail: string,
    affectedNumbers: number[],
    overlapNote: string | null = null,
  ) => flags.push({ id, label, detail, affectedNumbers, overlapNote });

  if (metrics["longest-run"] >= 5) {
    add(
      "run-under-five",
      "Five or more consecutive picks",
      `Longest run: ${metrics["longest-run"]}.`,
      run,
      "This also triggers the four-or-more run flag.",
    );
  }
  if (metrics["legacy-band-count"] === 6) {
    add(
      "not-one-decade",
      "All six in one current band",
      `All picks fall in the same existing band (${legacyBand.key === "0" ? "1–10" : `${Number(legacyBand.key) * 10 + 1}–${Math.min(Number(legacyBand.key) * 10 + 10, 59)}`}).`,
      sorted,
    );
  }
  if (spread <= 9) {
    add("spread-over-nine", "Total spread of 9 or less", `Highest minus lowest: ${spread}.`, sorted);
  }
  if (metrics["longest-run"] >= 4) {
    add(
      "run-under-four",
      "Four or more consecutive picks",
      `Longest run: ${metrics["longest-run"]}.`,
      run,
    );
  }
  if ([7, 8, 9].includes(spread)) {
    add(
      "exclude-spread-seven-to-nine",
      "Spread is 7, 8, or 9",
      `Highest minus lowest: ${spread}.`,
      sorted,
      "This overlaps the spread-of-9-or-less flag.",
    );
  }
  if (sameLastDigit.count >= 5) {
    const matching = sorted.filter((number) => String(number % 10) === sameLastDigit.key);
    add(
      "last-digit-count",
      "Five or more share a last digit",
      `${matching.length} picks end in ${sameLastDigit.key}: ${matching.map((number) => String(number).padStart(2, "0")).join(", ")}.`,
      matching,
    );
  }
  if (sameFirstDigit.count >= 5) {
    const matching = sorted.filter((number) => String(number).padStart(2, "0")[0] === sameFirstDigit.key);
    add(
      "first-digit-count",
      "Five or more share a first digit",
      `${matching.length} picks start with ${sameFirstDigit.key} when written as two digits.`,
      matching,
    );
  }
  if (slidingWindow.length >= 5) {
    add(
      "five-in-sliding-ten-window",
      "Five picks fit inside one 10-number window",
      `${slidingWindow.length} picks span ${slidingWindow[0]}–${slidingWindow[slidingWindow.length - 1]}; decade boundaries do not split this window.`,
      slidingWindow,
    );
  }
  if (repeatedDigit && repeatedDigit[1] >= 6) {
    const matching = sorted.filter((number) =>
      String(number).padStart(2, "0").includes(repeatedDigit[0]),
    );
    add(
      "digit-repeats-six-of-twelve",
      "One digit appears in 6+ of 12 places",
      `Digit ${repeatedDigit[0]} appears ${repeatedDigit[1]} times across the six two-digit picks.`,
      matching,
    );
  }
  return flags;
}

const METRIC_LABELS: Record<HistoricalMetricId, string> = {
  "longest-run": "Longest consecutive run",
  "legacy-band-count": "Largest count in an existing band",
  spread: "Ticket spread",
  "max-last-digit-count": "Largest repeated last-digit group",
  "max-first-digit-count": "Largest repeated first-digit group",
  "max-sliding-window-count": "Largest 10-number sliding-window group",
  "max-digit-position-count": "Most frequent digit across 12 places",
};

export function analyzeTicketPatterns(
  numbers: number[],
  chronologicalWinningDraws: readonly number[][],
): { structuralFlags: StructuralFlag[]; historicalRarity: HistoricalRarityMetric[] } {
  assertTicket(numbers);
  const candidateMetrics = metricsFor(numbers);
  const historicalMetrics = chronologicalWinningDraws
    .map(validHistoryNumbers)
    .filter((draw): draw is number[] => draw !== null)
    .map(metricsFor);

  const historicalRarity = (Object.keys(METRIC_LABELS) as HistoricalMetricId[]).map((id) => {
    const candidateValue = candidateMetrics[id];
    const occurrenceCount = historicalMetrics.filter((metrics) => metrics[id] === candidateValue).length;
    const sampleSize = historicalMetrics.length;
    const empiricalRate = sampleSize ? occurrenceCount / sampleSize : null;
    return {
      id,
      label: METRIC_LABELS[id],
      candidateValue,
      occurrenceCount,
      sampleSize,
      empiricalRate,
      isRare: sampleSize >= HISTORICAL_RARITY_MINIMUM_DRAWS
        && empiricalRate !== null
        && empiricalRate <= HISTORICAL_RARITY_RATE_CUTOFF,
      rareRateCutoff: HISTORICAL_RARITY_RATE_CUTOFF,
      minimumSampleSize: HISTORICAL_RARITY_MINIMUM_DRAWS,
    };
  });

  return {
    structuralFlags: buildStructuralFlags(numbers),
    historicalRarity,
  };
}

export type AgreementTicket = {
  modelKey: TicketModelKey;
  modelLabel: string;
  ticketKind: "model" | "ensemble";
  numbers: number[];
};

export function calculateModelAgreement(
  tickets: readonly AgreementTicket[],
  requiredSharedPicks = MODEL_AGREEMENT_MINIMUM,
): ModelAgreement[][] {
  const modelTickets = tickets
    .map((ticket, index) => ({ ticket, index }))
    .filter(({ ticket }) => ticket.ticketKind === "model");

  return tickets.map((ticket) => {
    const comparisonModels = ticket.ticketKind === "model"
      ? modelTickets.filter(({ ticket: other }) => other.modelKey !== ticket.modelKey)
      : modelTickets;
    return comparisonModels.flatMap(({ ticket: other }) => {
      const sharedNumbers = ticket.numbers
        .filter((number) => other.numbers.includes(number))
        .sort((left, right) => left - right);
      if (sharedNumbers.length < requiredSharedPicks) return [];
      return [{
        relation: ticket.ticketKind === "model" ? "model-pair" as const : "ensemble-alignment" as const,
        peerModelKey: other.modelKey,
        peerModelLabel: other.modelLabel,
        sharedNumbers,
        requiredSharedPicks,
      }];
    });
  });
}

function combinations(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  const count = Math.min(k, n - k);
  let result = 1;
  for (let index = 1; index <= count; index += 1) {
    result = (result * (n - count + index)) / index;
  }
  return result;
}

export function randomBaselineTailProbability(totalEventHits: number): number {
  if (totalEventHits <= 0) return 1;
  if (totalEventHits > 6) return 0;
  const denominator = combinations(59, 6);
  let tail = 0;
  for (let hits = totalEventHits; hits <= 6; hits += 1) {
    tail += (combinations(7, hits) * combinations(52, 6 - hits)) / denominator;
  }
  return Math.min(1, Math.max(0, tail));
}

export function scoreTicketOutcome(
  ticketNumbers: number[],
  winningNumbers: number[],
  bonus: number | null,
): {
  winningHits: number;
  bonusHit: boolean;
  totalEventHits: number;
  randomBaselineTailProbability: number;
} {
  const winningSet = new Set(winningNumbers);
  const winningHits = ticketNumbers.filter((number) => winningSet.has(number)).length;
  const bonusHit = bonus !== null && ticketNumbers.includes(bonus);
  const totalEventHits = winningHits + (bonusHit ? 1 : 0);
  return {
    winningHits,
    bonusHit,
    totalEventHits,
    randomBaselineTailProbability: randomBaselineTailProbability(totalEventHits),
  };
}
