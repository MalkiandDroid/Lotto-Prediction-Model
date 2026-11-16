import { z } from "zod";

const scoreSchema = z.object({
  hits: z.array(z.number()), truePositives: z.number(), falsePositives: z.number(),
  falseNegatives: z.number(), precision: z.number(), recall: z.number(),
});
export const frozenMutationOutcomeSchema = z.union([
  z.object({ status: z.enum(["pending", "invalidated"]), reason: z.string() }),
  z.object({
    status: z.literal("evaluated"), outcomeDrawDate: z.string(), targetOccurred: z.boolean(),
    targetResult: z.enum(["TP", "FP", "FN", "TN"]),
    randomTargetResult: z.enum(["TP", "FP", "FN", "TN"]),
    model: scoreSchema, randomBaseline: scoreSchema, bonusIncluded: z.number().nullable(),
  }),
]);
export const frozenMutationRecordSchema = z.object({
  id: z.number(), frozenAt: z.string(), commitmentHash: z.string(),
  payload: z.object({
    rules: z.object({
      version: z.literal("frozen-mutation-v1"), operator: z.literal("digitwise-no-wrap-window"),
      deltas: z.array(z.number()), representation: z.string(), targetEvents: z.string(), chainUse: z.string(),
    }),
    ruleHash: z.string(), historyHash: z.string(), historyCount: z.number(),
    cutoffDate: z.string(), targetNumber: z.number(), targetDrawDate: z.string(),
    sourceDraw: z.object({ id: z.number(), drawDate: z.string(), winningNumbers: z.array(z.number()), bonus: z.number().nullable().optional() }),
    randomSeed: z.number(), candidates: z.array(z.number()), randomCandidates: z.array(z.number()),
    targetPredicted: z.boolean(), randomTargetPredicted: z.boolean(),
  }),
  outcome: frozenMutationOutcomeSchema,
});
export type FrozenMutationRecord = z.infer<typeof frozenMutationRecordSchema>;
export const frozenMutationApi = {
  path: "/api/digit-mutations/frozen-hypotheses",
  input: z.object({ targetNumber: z.number().int().min(1).max(59) }).strict(),
  list: z.array(frozenMutationRecordSchema),
  record: frozenMutationRecordSchema,
};
