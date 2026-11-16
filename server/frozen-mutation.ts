import { createHash } from "node:crypto";
import {
  generateMutationCandidates,
  matchedRandomCandidateSet,
  seededRandomGenerator,
  type AuditDraw,
} from "./digit-predecessor-audit";

/** Versioned, literal rules are stored with every commitment, not inferred later. */
export const FROZEN_MUTATION_RULES = {
  version: "frozen-mutation-v1",
  operator: "digitwise-no-wrap-window",
  deltas: [-1, 0, 1],
  representation: "six original winners, two-digit windows; bonus as separate whole-number window",
  targetEvents: "six winners and bonus, equal credit",
  chainUse: "descriptive only; chains do not gate these candidates",
} as const;

export function fingerprint(value: unknown): string {
  // PostgreSQL JSONB reorders object keys; commitments must survive round-trips.
  const canonicalize = (item: unknown): unknown => {
    if (Array.isArray(item)) return item.map(canonicalize);
    if (item && typeof item === "object") return Object.fromEntries(
      Object.entries(item).sort(([a], [b]) => a.localeCompare(b))
        .map(([key, nested]) => [key, canonicalize(nested)]),
    );
    return item;
  };
  return createHash("sha256").update(JSON.stringify(canonicalize(JSON.parse(JSON.stringify(value))))).digest("hex");
}

function events(draw: AuditDraw): number[] {
  return [...draw.winningNumbers, ...(draw.bonus != null ? [draw.bonus] : [])];
}

function drawIdentity(draw: AuditDraw) {
  return { id: draw.id, drawDate: draw.drawDate, winningNumbers: draw.winningNumbers, bonus: draw.bonus ?? null };
}

export type FrozenMutationPayload = {
  rules: typeof FROZEN_MUTATION_RULES;
  ruleHash: string;
  historyHash: string;
  historyCount: number;
  cutoffDate: string;
  sourceDraw: AuditDraw;
  targetNumber: number;
  targetDrawDate: string;
  randomSeed: number;
  candidates: number[];
  randomCandidates: number[];
  targetPredicted: boolean;
  randomTargetPredicted: boolean;
};

/** Conservatively starts tomorrow: same-day draws cannot be registered after results. */
export function nextFutureDrawDate(now: Date): string {
  const day = new Date(`${now.toISOString().slice(0, 10)}T00:00:00Z`);
  do { day.setUTCDate(day.getUTCDate() + 1); } while (![3, 6].includes(day.getUTCDay()));
  return day.toISOString().slice(0, 10);
}

export function freezeMutationHypothesis(
  history: AuditDraw[], targetNumber: number, now: Date, randomSeed = 20261026,
): FrozenMutationPayload {
  if (!Number.isInteger(targetNumber) || targetNumber < 1 || targetNumber > 59) throw new Error("Target must be 1–59.");
  if (!history.length) throw new Error("Sync historical draws before freezing a hypothesis.");
  for (let i = 0; i < history.length; i++) {
    if (!Number.isFinite(Date.parse(history[i].drawDate)) ||
        (i > 0 && history[i].drawDate <= history[i - 1].drawDate)) {
      throw new Error("History must contain unique chronological dates.");
    }
  }
  const targetDrawDate = nextFutureDrawDate(now);
  const sourceDraw = history[history.length - 1];
  const expectedSource = new Date(`${targetDrawDate}T00:00:00Z`);
  do { expectedSource.setUTCDate(expectedSource.getUTCDate() - 1); } while (![3, 6].includes(expectedSource.getUTCDay()));
  if (sourceDraw.drawDate !== expectedSource.toISOString().slice(0, 10) ||
      sourceDraw.drawDate > now.toISOString().slice(0, 10)) {
    throw new Error("Sync the latest completed draw first. Freezing requires the immediately preceding scheduled draw; same-day hypotheses are not accepted.");
  }
  const candidates = new Set(generateMutationCandidates(sourceDraw.winningNumbers));
  if (sourceDraw.bonus != null) {
    for (const value of generateMutationCandidates([sourceDraw.bonus])) candidates.add(value);
  }
  const randomCandidates = [...matchedRandomCandidateSet(candidates.size, seededRandomGenerator(randomSeed))].sort((a, b) => a - b);
  return {
    rules: FROZEN_MUTATION_RULES,
    ruleHash: fingerprint(FROZEN_MUTATION_RULES),
    historyHash: fingerprint(history.map(drawIdentity)),
    historyCount: history.length,
    cutoffDate: sourceDraw.drawDate,
    sourceDraw: structuredClone(drawIdentity(sourceDraw)),
    targetNumber, targetDrawDate, randomSeed,
    candidates: [...candidates].sort((a, b) => a - b),
    randomCandidates,
    targetPredicted: candidates.has(targetNumber),
    randomTargetPredicted: randomCandidates.includes(targetNumber),
  };
}

function score(candidates: number[], actual: Set<number>) {
  const hits = candidates.filter((value) => actual.has(value));
  return {
    hits,
    truePositives: hits.length,
    falsePositives: candidates.length - hits.length,
    falseNegatives: actual.size - hits.length,
    precision: candidates.length ? hits.length / candidates.length : 0,
    recall: actual.size ? hits.length / actual.size : 0,
  };
}

export function evaluateFrozenMutation(
  frozen: FrozenMutationPayload, history: AuditDraw[], frozenAt: string,
) {
  const cutoff = history.filter((draw) => draw.drawDate <= frozen.cutoffDate);
  if (fingerprint(cutoff.map(drawIdentity)) !== frozen.historyHash) {
    return { status: "invalidated" as const, reason: "Source history changed after freezing; not scored." };
  }
  if (!Number.isFinite(Date.parse(frozenAt)) || frozenAt.slice(0, 10) >= frozen.targetDrawDate) {
    return { status: "invalidated" as const, reason: "The commitment was not recorded before the target draw date." };
  }
  const target = history.find((draw) => draw.drawDate > frozen.cutoffDate);
  if (!target) return { status: "pending" as const, reason: "Waiting for the frozen target draw to be synced." };
  if (target.drawDate !== frozen.targetDrawDate) {
    return { status: "invalidated" as const, reason: "The next recorded draw is not the frozen target date; sync and inspect the missing history." };
  }
  const actual = new Set(events(target));
  const targetOccurred = actual.has(frozen.targetNumber);
  const classification = (predicted: boolean) => predicted
    ? targetOccurred ? "TP" : "FP"
    : targetOccurred ? "FN" : "TN";
  return {
    status: "evaluated" as const, outcomeDrawDate: target.drawDate,
    targetOccurred,
    targetResult: classification(frozen.targetPredicted),
    randomTargetResult: classification(frozen.randomTargetPredicted),
    model: score(frozen.candidates, actual),
    randomBaseline: score(frozen.randomCandidates, actual),
    bonusIncluded: target.bonus ?? null,
  };
}
