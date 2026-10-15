import { z } from 'zod';
import { insertDrawSchema, draws, predictions } from './schema';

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
    }
  },
  predictions: {
    generate: {
      method: 'POST' as const,
      path: '/api/predictions/generate' as const,
      responses: {
        200: z.array(z.object({
          numbers: z.array(z.number()),
          score: z.number(),
          reasoning: z.array(z.string()),
          details: z.object({
            modelName: z.string(),
            lastDraw: z.array(z.number()),
            lastDrawDate: z.string(),
            lastSum: z.number(),
            nextHMMState: z.number(),
            keyLags: z.array(z.object({
              lag: z.number(),
              absoluteCorrelation: z.number(),
              correlation: z.number(),
            })),
            markovTop: z.array(z.number()),
            hmmTop: z.array(z.number()),
            sumTop: z.array(z.number()),
            rfPrediction: z.array(z.number()),
            nnPrediction: z.array(z.number()),
            rawScore: z.number(),
            filterStatus: z.enum(["passed", "fallback"]),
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
export type PredictionResponse = z.infer<typeof api.predictions.generate.responses[200]>;
