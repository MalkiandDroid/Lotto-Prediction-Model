export const TICKET_MODEL_KEYS = [
  "markov",
  "hmm",
  "sum",
  "rf",
  "nn",
  "frequency",
  "digit-mutation",
  "ensemble",
] as const;

export type TicketModelKey = (typeof TICKET_MODEL_KEYS)[number];

export const STRUCTURAL_FLAG_IDS = [
  "run-under-five",
  "not-one-decade",
  "spread-over-nine",
  "run-under-four",
  "exclude-spread-seven-to-nine",
  "last-digit-count",
  "first-digit-count",
  "five-in-sliding-ten-window",
  "digit-repeats-six-of-twelve",
] as const;

export type StructuralFlagId = (typeof STRUCTURAL_FLAG_IDS)[number];

export type StructuralFlag = {
  id: StructuralFlagId;
  label: string;
  detail: string;
  affectedNumbers: number[];
  overlapNote: string | null;
};

export const HISTORICAL_METRIC_IDS = [
  "longest-run",
  "legacy-band-count",
  "spread",
  "max-last-digit-count",
  "max-first-digit-count",
  "max-sliding-window-count",
  "max-digit-position-count",
] as const;

export type HistoricalMetricId = (typeof HISTORICAL_METRIC_IDS)[number];

export type HistoricalRarityMetric = {
  id: HistoricalMetricId;
  label: string;
  candidateValue: number;
  occurrenceCount: number;
  sampleSize: number;
  empiricalRate: number | null;
  isRare: boolean;
  rareRateCutoff: number;
  minimumSampleSize: number;
};

export type ModelAgreement = {
  relation: "model-pair" | "ensemble-alignment";
  peerModelKey: TicketModelKey;
  peerModelLabel: string;
  sharedNumbers: number[];
  requiredSharedPicks: number;
};

export type TicketReviewItem = {
  id: number;
  runId: string;
  generatedAt: string;
  historyCutoffDate: string;
  modelKey: TicketModelKey;
  modelLabel: string;
  ticketKind: "model" | "ensemble";
  numbers: number[];
  score: number;
  structuralFlags: StructuralFlag[];
  historicalRarity: HistoricalRarityMetric[];
  modelAgreement: ModelAgreement[];
  outcomeDrawDate: string | null;
  winningHits: number | null;
  bonusHit: boolean | null;
  totalEventHits: number | null;
  randomBaselineTailProbability: number | null;
};
