import { z } from 'zod';
import { insertDrawSchema, draws, predictions, ticketReviews } from './schema';
import {
  HISTORICAL_METRIC_IDS,
  STRUCTURAL_FLAG_IDS,
  TICKET_MODEL_KEYS,
} from "./ticket-review";

const digitTokenSchema = z.object({
  drawIndex: z.number(),
  sourceNumberIndex: z.number(),
  digitOffset: z.number(),
  concatenatedOffset: z.number(),
  digit: z.string(),
  numberValue: z.number(),
});

const digitRepresentationSchema = z.object({
  drawIndex: z.number(),
  numbers: z.array(z.number()),
  variableWidth: z.string(),
  fixedWidth: z.string(),
  variableTokens: z.array(digitTokenSchema),
  fixedTokens: z.array(digitTokenSchema),
});

const digitFindingSchema = z.object({
  sourceDrawIndex: z.number(),
  targetDrawIndex: z.number(),
  sourceNumberIndices: z.array(z.number()),
  targetNumberIndices: z.array(z.number()),
  sourceDigitOffsets: z.array(z.number()),
  targetDigitOffsets: z.array(z.number()),
  operator: z.enum([
    "digit-shift",
    "substring-window",
    "repeated-substring",
    "alignment-shift",
    "cross-number-boundary",
    "cross-draw-boundary",
  ]),
  direction: z.enum(["forward", "backward", "aligned", "source-to-target"]),
  sourceSubstring: z.string(),
  targetSubstring: z.string(),
  outputSubstring: z.string(),
  transitionPair: z.string(),
  shift: z.number().nullable(),
  crossesNumberBoundary: z.boolean(),
  crossesDrawBoundary: z.boolean(),
});

const digitCountSchema = z.object({
  transitionPair: z.string(),
  operator: z.enum([
    "digit-shift",
    "substring-window",
    "repeated-substring",
    "alignment-shift",
    "cross-number-boundary",
    "cross-draw-boundary",
  ]),
  direction: z.enum(["forward", "backward", "aligned", "source-to-target"]),
  outputSubstring: z.string(),
  count: z.number(),
});

const digitDiagnosticsSchema = z.object({
  seed: z.number(),
  allowCrossDrawTransitions: z.boolean(),
  analyzedDrawCount: z.number(),
  analyzedTransitionCount: z.number(),
  totalCandidateFindings: z.number(),
  variableWidthRepresentation: z.literal("variable-width"),
  fixedWidthRepresentation: z.literal("fixed-width-2-digit (explicit only)"),
  representations: z.array(digitRepresentationSchema),
  transitions: z.array(z.object({
    previousDrawIndex: z.number(),
    nextDrawIndex: z.number(),
    sourceConcatenated: z.string(),
    targetConcatenated: z.string(),
    sourceFixedWidth: z.string(),
    targetFixedWidth: z.string(),
    candidates: z.array(digitFindingSchema),
  })),
  counts: z.array(digitCountSchema),
});

const predecessorFindingSchema = z.object({
  sourceDrawId: z.number(),
  sourceDrawDate: z.string(),
  sourceDrawIndex: z.number(),
  targetDrawId: z.number(),
  targetDrawDate: z.string(),
  targetDrawIndex: z.number(),
  targetNumber: z.number(),
  targetNumberIndex: z.number(),
  sourcePattern: z.string(),
  targetPattern: z.string(),
  operator: z.literal("digitwise-no-wrap-window"),
  outputSubstring: z.string(),
  temporalDirection: z.string(),
  mutationDirection: z.string(),
  temporalDigitDelta: z.array(z.number()),
  mutationDigitDelta: z.array(z.number()),
  absoluteResiduals: z.array(z.number()),
  totalAbsoluteResidual: z.number(),
  patternKind: z.enum(["whole-number", "cross-number-window"]),
  sourceStartOffset: z.number(),
  sourceEndOffset: z.number(),
  sourceNumberIndices: z.array(z.number()),
  sourceDigitOffsets: z.array(z.number()),
  targetNumberIndexForDigits: z.number(),
  targetDigitOffsets: z.array(z.number()),
});

const predecessorAuditSchema = z.object({
  protocol: z.object({
    version: z.literal("target-predecessor-v1"),
    label: z.literal("retrospective walk-forward; exploratory, not validated predictions"),
    representation: z.literal("fixed-width-2-digit per winning number; boundaries retained"),
    allowedDigitDelta: z.tuple([z.literal(-1), z.literal(0), z.literal(1)]),
    wraparound: z.literal(false),
    targetNumber: z.number(),
    chainDepth: z.number(),
    randomSeed: z.number(),
    ruleFreezeNote: z.string(),
    bonusHandling: z.string(),
  }),
  analyzedDrawCount: z.number(),
  chronologicalRange: z.object({ firstDate: z.string().nullable(), lastDate: z.string().nullable() }),
  targetOccurrenceCount: z.number(),
  eligibleOccurrenceCount: z.number(),
  matchedOccurrenceCount: z.number(),
  unmatchedOccurrenceCount: z.number(),
  occurrenceMatchRate: z.number(),
  patternRecurrence: z.array(z.object({
    sourcePattern: z.string(),
    targetPattern: z.string(),
    mutationDigitDelta: z.array(z.number()),
    patternKind: z.enum(["whole-number", "cross-number-window"]),
    occurrences: z.number(),
    distinctSourceDraws: z.number(),
  })),
  recentOccurrences: z.array(z.object({
    targetDrawId: z.number(),
    targetDrawDate: z.string(),
    targetDrawIndex: z.number(),
    targetNumber: z.number(),
    targetNumberIndex: z.number(),
    predecessorDrawId: z.number(),
    predecessorDrawDate: z.string(),
    predecessorFixedWidth: z.string(),
    findings: z.array(predecessorFindingSchema),
  })),
  recentChains: z.array(z.object({
    targetDrawId: z.number(),
    targetDrawDate: z.string(),
    targetNumber: z.number(),
    targetNumberIndex: z.number(),
    nodes: z.array(z.object({
      drawId: z.number(),
      drawDate: z.string(),
      drawIndex: z.number(),
      value: z.string(),
      kind: z.enum(["target-number", "whole-number", "cross-number-window"]),
      numberIndices: z.array(z.number()),
      digitOffsets: z.array(z.number()),
    })),
    edges: z.array(z.object({
      sourceDrawId: z.number(),
      targetDrawId: z.number(),
      temporalDirection: z.string(),
      sourcePattern: z.string(),
      targetPattern: z.string(),
      operator: z.literal("digitwise-no-wrap-window"),
      outputSubstring: z.string(),
      mutationDirection: z.string(),
      temporalDigitDelta: z.array(z.number()),
      mutationDigitDelta: z.array(z.number()),
      absoluteResiduals: z.array(z.number()),
    })),
  })),
  chainSummary: z.object({
    rootOccurrences: z.number(),
    returnedChains: z.number(),
    truncatedRoots: z.number(),
  }),
  walkForward: z.object({
    folds: z.number(),
    warmupDraws: z.number(),
    candidateCountPerFoldMean: z.number(),
    model: z.object({
      truePositives: z.number(),
      falsePositives: z.number(),
      falseNegatives: z.number(),
      precision: z.number(),
      recall: z.number(),
    }),
    matchedRandomBaseline: z.object({
      truePositives: z.number(),
      falsePositives: z.number(),
      falseNegatives: z.number(),
      precision: z.number(),
      recall: z.number(),
    }),
    targetSpecific: z.object({
      targetNumber: z.number(),
      model: z.object({
        truePositives: z.number(), falsePositives: z.number(), falseNegatives: z.number(),
        trueNegatives: z.number(), precision: z.number(), recall: z.number(),
      }),
      matchedRandomBaseline: z.object({
        truePositives: z.number(), falsePositives: z.number(), falseNegatives: z.number(),
        trueNegatives: z.number(), precision: z.number(), recall: z.number(),
      }),
    }),
    regimes: z.array(z.object({
      regime: z.enum(["low", "middle", "high"]),
      folds: z.number(),
      model: z.object({
        truePositives: z.number(),
        falsePositives: z.number(),
        falseNegatives: z.number(),
        precision: z.number(),
        recall: z.number(),
      }),
      matchedRandomBaseline: z.object({
        truePositives: z.number(),
        falsePositives: z.number(),
        falseNegatives: z.number(),
        precision: z.number(),
        recall: z.number(),
      }),
    })),
  }),
  interpretationWarnings: z.array(z.string()),
});

const evaluatedTicketSchema = z.object({
  numbers: z.array(z.number()),
  ticketKind: z.enum(["model", "ensemble"]),
  modelKey: z.string(),
  modelLabel: z.string(),
  ensembleScore: z.number(),
  rawEnsembleScore: z.number(),
  winningNumberHits: z.number(),
  bonusHit: z.boolean(),
  realizedHits: z.number(),
  absoluteSumDifference: z.number(),
  structuralFlagCount: z.number(),
  rareMetricCount: z.number(),
  modelAgreementCount: z.number(),
  activeFlagCount: z.number(),
});

const structuralFlagSchema = z.object({
  id: z.enum(STRUCTURAL_FLAG_IDS),
  label: z.string(),
  detail: z.string(),
  affectedNumbers: z.array(z.number()),
  overlapNote: z.string().nullable(),
});

const historicalRaritySchema = z.array(z.object({
  id: z.enum(HISTORICAL_METRIC_IDS),
  label: z.string(),
  candidateValue: z.number(),
  occurrenceCount: z.number(),
  sampleSize: z.number(),
  empiricalRate: z.number().nullable(),
  isRare: z.boolean(),
  rareRateCutoff: z.number(),
  minimumSampleSize: z.number(),
}));

const modelAgreementSchema = z.array(z.object({
  relation: z.enum(["model-pair", "ensemble-alignment"]),
  peerModelKey: z.enum(TICKET_MODEL_KEYS),
  peerModelLabel: z.string(),
  sharedNumbers: z.array(z.number()),
  requiredSharedPicks: z.number(),
}));

const ticketReviewSchema = z.object({
  id: z.number(),
  runId: z.string(),
  generatedAt: z.string(),
  historyCutoffDate: z.string(),
  modelKey: z.enum(TICKET_MODEL_KEYS),
  modelLabel: z.string(),
  ticketKind: z.enum(["model", "ensemble"]),
  numbers: z.array(z.number()),
  score: z.number(),
  structuralFlags: z.array(structuralFlagSchema),
  historicalRarity: historicalRaritySchema,
  modelAgreement: modelAgreementSchema,
  outcomeDrawDate: z.string().nullable(),
  winningHits: z.number().nullable(),
  bonusHit: z.boolean().nullable(),
  totalEventHits: z.number().nullable(),
  randomBaselineTailProbability: z.number().nullable(),
});

const walkForwardEvaluationSchema = z.object({
  protocol: z.object({
    version: z.literal("ensemble-walk-forward-v2"),
    label: z.literal("historical walk-forward; retrospective diagnostic, not prospective validation"),
    targetDefinition: z.literal("next chronological draw after the training cutoff"),
    markovDivergenceDefinition: z.string(),
    rfDefinition: z.string(),
    nnDefinition: z.string(),
    seed: z.number(),
  }),
  status: z.enum(["complete", "insufficient-history"]),
  reason: z.string().nullable(),
  drawsAvailable: z.number(),
  requestedFolds: z.number(),
  warmupDraws: z.number(),
  summary: z.object({
    folds: z.number(),
    meanMarkovJensenShannonBits: z.number().nullable(),
    hmmStateAgreementCount: z.number(),
    hmmStateAgreementRate: z.number().nullable(),
    rfMeanAbsoluteError: z.number().nullable(),
    nnMeanAbsoluteError: z.number().nullable(),
    rfNnMeanSharedNumbers: z.number().nullable(),
    selectedTicketMeanHits: z.number().nullable(),
    selectedTicketMeanBonusHits: z.number().nullable(),
    selectedTicketMeanAbsoluteSumDifference: z.number().nullable(),
    selectedTicketFlagRate: z.number().nullable(),
    candidateTicketFlagRate: z.number().nullable(),
    selectedTicketMeanRawEnsembleScore: z.number().nullable(),
    meanRawScoreHitRankCorrelation: z.number().nullable(),
    deterministicRepeat: z.object({
      checkedFolds: z.number(),
      exactRepeatFolds: z.number(),
      agreementRate: z.number().nullable(),
      scope: z.literal("most recent evaluated folds, up to three"),
    }),
    hitDistribution: z.array(z.object({
      hits: z.number(),
      foldCount: z.number(),
    })),
  }),
  folds: z.array(z.object({
    trainingDrawCount: z.number(),
    trainingCutoffDate: z.string(),
    targetDrawDate: z.string(),
    actualNumbers: z.array(z.number()),
    actualBonus: z.number().nullable(),
    actualSum: z.number(),
    actualTotalEventSum: z.number(),
    markovJensenShannonBits: z.number(),
    hmmPredictedState: z.number(),
    hmmRealizedState: z.number(),
    hmmStateAgreed: z.boolean(),
    rfEventProbabilities: z.array(z.number()),
    rfMeanAbsoluteError: z.number(),
    nnEventProbabilities: z.array(z.number()),
    nnMeanAbsoluteError: z.number(),
    rfNnSharedNumberCount: z.number(),
    tickets: z.array(evaluatedTicketSchema),
    selectedTicket: evaluatedTicketSchema,
    rawScoreHitRankCorrelation: z.number().nullable(),
  })),
});

// ============================================
// SHARED ERROR SCHEMAS
// ============================================
export const errorSchemas = {
  validation: z.object({
    message: z.string(),
    field: z.string().optional(),
  }),
  notFound: z.object({
    message: z.string(),
  }),
  internal: z.object({
    message: z.string(),
  }),
};

// ============================================
// API CONTRACT
// ============================================
export const api = {
  draws: {
    list: {
      method: 'GET' as const,
      path: '/api/draws' as const,
      input: z.object({
        limit: z.coerce.number().optional().default(100),
      }).optional(),
      responses: {
        200: z.array(z.custom<typeof draws.$inferSelect>()),
      },
    },
    sync: {
      method: 'POST' as const,
      path: '/api/draws/sync' as const,
      responses: {
        200: z.object({
          message: z.string(),
          count: z.number(),
        }),
      },
    },
    stats: {
      method: 'GET' as const,
      path: '/api/draws/stats' as const,
      responses: {
        200: z.object({
          frequencies: z.array(z.object({
            number: z.number(),
            frequency: z.number(),
            winningFrequency: z.number(),
            bonusFrequency: z.number(),
            lastDrawn: z.string().nullable(),
          })),
          totalDraws: z.number(),
        }),
      },
    }
  },
  digitMutations: {
    get: {
      method: "GET" as const,
      path: "/api/digit-mutations" as const,
      responses: {
        200: digitDiagnosticsSchema,
      },
    },
    predecessorAudit: {
      method: "GET" as const,
      path: "/api/digit-mutations/predecessor-audit" as const,
      input: z.object({
        targetNumber: z.coerce.number().int().min(1).max(59).default(31),
        chainDepth: z.coerce.number().int().min(1).max(4).default(3),
      }).optional(),
      responses: {
        200: predecessorAuditSchema,
      },
    },
  },
  walkForwardEvaluation: {
    run: {
      method: "GET" as const,
      path: "/api/evaluations/walk-forward" as const,
      input: z.object({
        folds: z.coerce.number().int().min(1).max(60).default(12),
      }),
      responses: {
        200: walkForwardEvaluationSchema,
        400: z.object({ message: z.string() }),
        500: z.object({ message: z.string() }),
      },
    },
  },
  predictions: {
    generate: {
      method: 'POST' as const,
      path: '/api/predictions/generate' as const,
      responses: {
        200: z.array(z.object({
          numbers: z.array(z.number()),
          score: z.number(),
          ticketKind: z.enum(["model", "ensemble"]),
          modelKey: z.enum(["markov", "hmm", "sum", "rf", "nn", "frequency", "digit-mutation", "ensemble"]),
          modelLabel: z.string(),
          reasoning: z.array(z.string()),
          details: z.object({
            modelName: z.string(),
            modelKey: z.enum(["markov", "hmm", "sum", "rf", "nn", "frequency", "digit-mutation", "ensemble"]),
            ticketKind: z.enum(["model", "ensemble"]),
            lastDraw: z.array(z.number()),
            lastBonus: z.number().nullable(),
            lastDrawDate: z.string(),
            lastSum: z.number(),
            lastTotalEventSum: z.number(),
            nextHMMState: z.number(),
            keyLags: z.array(z.object({
              lag: z.number(),
              absoluteCorrelation: z.number(),
              correlation: z.number(),
            })),
            markovTop: z.array(z.number()),
            bonusTransitionTop: z.array(z.number()),
            hmmTop: z.array(z.number()),
            sumTop: z.array(z.number()),
            rfPrediction: z.array(z.number()),
            nnPrediction: z.array(z.number()),
            mutationTop: z.array(z.number()),
            structuralFlags: z.array(structuralFlagSchema),
            historicalRarity: historicalRaritySchema,
            modelAgreement: modelAgreementSchema,
            rawScore: z.number(),
            searchFallback: z.boolean(),
          }),
        })),
      },
    },
    list: {
      method: 'GET' as const,
      path: '/api/predictions' as const,
      responses: {
        200: z.array(z.custom<typeof predictions.$inferSelect>()),
      },
    }
  },
  ticketReviews: {
    list: {
      method: "GET" as const,
      path: "/api/ticket-reviews" as const,
      responses: {
        200: z.array(ticketReviewSchema),
      },
    },
  }
};

// ============================================
// REQUIRED: buildUrl helper
// ============================================
export function buildUrl(path: string, params?: Record<string, string | number>): string {
  let url = path;
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (url.includes(`:${key}`)) {
        url = url.replace(`:${key}`, String(value));
      }
    });
  }
  return url;
}

// ============================================
// TYPE HELPERS
// ============================================
export type DrawResponse = z.infer<typeof api.draws.list.responses[200]>;
export type DigitMutationResponse = z.infer<typeof api.digitMutations.get.responses[200]>;
export type DigitPredecessorAuditResponse = z.infer<typeof api.digitMutations.predecessorAudit.responses[200]>;
export type WalkForwardEvaluationResponse = z.infer<typeof api.walkForwardEvaluation.run.responses[200]>;
export type PredictionResponse = z.infer<typeof api.predictions.generate.responses[200]>;
export type TicketReviewResponse = z.infer<typeof api.ticketReviews.list.responses[200]>;
