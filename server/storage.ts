import { db } from "./db";
import { draws, predictions, type InsertDraw, type InsertPrediction } from "@shared/schema";
import { eq, desc, sql } from "drizzle-orm";

export interface IStorage {
  // Draws
  getDraws(limit?: number): Promise<typeof draws.$inferSelect[]>;
  getLatestDrawDate(): Promise<Date | null>;
  createDraw(draw: InsertDraw): Promise<typeof draws.$inferSelect>;
  createDraws(drawsList: InsertDraw[]): Promise<void>;
  
  // Predictions
  createPrediction(prediction: InsertPrediction): Promise<typeof predictions.$inferSelect>;
  getPredictions(): Promise<typeof predictions.$inferSelect[]>;
}

export class DatabaseStorage implements IStorage {
  async getDraws(limit = 100): Promise<typeof draws.$inferSelect[]> {
    return await db.select()
      .from(draws)
      .orderBy(desc(draws.drawDate))
      .limit(limit);
  }

  async getLatestDrawDate(): Promise<Date | null> {
    const result = await db.select({ date: draws.drawDate })
      .from(draws)
      .orderBy(desc(draws.drawDate))
      .limit(1);
    
    return result.length > 0 ? new Date(result[0].date) : null;
  }

  async createDraw(draw: InsertDraw): Promise<typeof draws.$inferSelect> {
    const [newDraw] = await db.insert(draws).values(draw).returning();
    return newDraw;
  }

  async createDraws(drawsList: InsertDraw[]): Promise<void> {
    if (drawsList.length === 0) return;
    // Batch insert with onConflictDoNothing to avoid duplicates
    await db.insert(draws)
      .values(drawsList)
      .onConflictDoNothing({ target: draws.drawDate });
  }

  async createPrediction(prediction: InsertPrediction): Promise<typeof predictions.$inferSelect> {
    const [newPred] = await db.insert(predictions).values(prediction).returning();
    return newPred;
  }

  async getPredictions(): Promise<typeof predictions.$inferSelect[]> {
    return await db.select()
      .from(predictions)
      .orderBy(desc(predictions.generatedAt))
      .limit(20);
  }
}

export const storage = new DatabaseStorage();
