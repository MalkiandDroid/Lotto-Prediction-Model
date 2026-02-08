import { pgTable, text, serial, integer, boolean, timestamp, jsonb, date } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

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

// === SCHEMAS ===

export const insertDrawSchema = createInsertSchema(draws).omit({ id: true, createdAt: true });
export const insertPredictionSchema = createInsertSchema(predictions).omit({ id: true, generatedAt: true });

// === TYPES ===

export type Draw = typeof draws.$inferSelect;
export type InsertDraw = z.infer<typeof insertDrawSchema>;

export type Prediction = typeof predictions.$inferSelect;
export type InsertPrediction = z.infer<typeof insertPredictionSchema>;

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
