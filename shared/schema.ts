import { pgTable, text, serial, integer, boolean, timestamp, jsonb, date, doublePrecision } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import type { FrozenMutationPayload } from "../server/frozen-mutation";
import type {
  HistoricalRarityMetric,
  ModelAgreement,
  StructuralFlag,
  TicketModelKey,
} from "./ticket-review";

// === TABLE DEFINITIONS ===

// Stores historical lottery draws
export const draws = pgTable("draws", {
  id: serial("id").primaryKey(),
  drawDate: date("draw_date").notNull().unique(), // Unique by date
  winningNumbers: integer("winning_numbers").array().notNull(),
  bonus: integer("bonus"),
  extra: integer("extra"),
  createdAt: timestamp("created_at").defaultNow(),
});

// Stores generated predictions for tracking performance
export const predictions = pgTable("predictions", {
  id: serial("id").primaryKey(),
  generatedAt: timestamp("generated_at").defaultNow(),
  numbers: integer("numbers").array().notNull(),
  method: text("method").notNull(), // e.g., "markov", "ensemble", "random"
  confidenceScore: integer("confidence_score"), // 0-100
  actualMatchCount: integer("actual_match_count").default(0), // For backtesting
});

// Append-only diagnostics for every model and ensemble ticket generated in a run.
export const ticketReviews = pgTable("ticket_reviews", {
  id: serial("id").primaryKey(),
  runId: text("run_id").notNull(),
  generatedAt: timestamp("generated_at").defaultNow().notNull(),
  historyCutoffDate: date("history_cutoff_date").notNull(),
  modelKey: text("model_key").$type<TicketModelKey>().notNull(),
  modelLabel: text("model_label").notNull(),
  ticketKind: text("ticket_kind").$type<"model" | "ensemble">().notNull(),
  numbers: integer("numbers").array().notNull(),
  score: integer("score").notNull(),
  structuralFlags: jsonb("structural_flags").$type<StructuralFlag[]>().notNull(),
  historicalRarity: jsonb("historical_rarity").$type<HistoricalRarityMetric[]>().notNull(),
  modelAgreement: jsonb("model_agreement").$type<ModelAgreement[]>().notNull(),
  outcomeDrawDate: date("outcome_draw_date"),
  winningHits: integer("winning_hits"),
  bonusHit: boolean("bonus_hit"),
  totalEventHits: integer("total_event_hits"),
  randomBaselineTailProbability: doublePrecision("random_baseline_tail_probability"),
});

// === SCHEMAS ===

// Append-only commitments. Outcomes are derived separately; no update/delete API.
export const frozenMutationHypotheses = pgTable("frozen_mutation_hypotheses", {
  id: serial("id").primaryKey(),
  frozenAt: timestamp("frozen_at", { withTimezone: true }).defaultNow().notNull(),
  commitmentHash: text("commitment_hash").notNull().unique(),
  payload: jsonb("payload").$type<FrozenMutationPayload>().notNull(),
});

export const insertDrawSchema = createInsertSchema(draws).omit({ id: true, createdAt: true });
export const insertPredictionSchema = createInsertSchema(predictions).omit({ id: true, generatedAt: true });

// === TYPES ===

export type Draw = typeof draws.$inferSelect;
export type InsertDraw = z.infer<typeof insertDrawSchema>;

export type Prediction = typeof predictions.$inferSelect;
export type InsertPrediction = z.infer<typeof insertPredictionSchema>;
export type TicketReview = typeof ticketReviews.$inferSelect;
export type InsertTicketReview = typeof ticketReviews.$inferInsert;

// Stats types for the dashboard
export interface NumberFrequency {
  number: number;
  frequency: number;
  lastDrawnDate: string | null;
}

export interface PredictionResult {
  numbers: number[];
  score: number;
  reasoning: string[]; // e.g., ["Strong Markov Transition", "Hot Sum Range"]
}
