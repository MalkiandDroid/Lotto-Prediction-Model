import { db } from "./db";
import {
  draws,
  predictions,
  ticketReviews,
  type Draw,
  type InsertDraw,
  type InsertPrediction,
  type InsertTicketReview,
} from "@shared/schema";
import { eq, desc, isNull } from "drizzle-orm";
import { scoreTicketOutcome } from "./ticket-flags";

export interface IStorage {
  // Draws
  getDraws(limit?: number): Promise<typeof draws.$inferSelect[]>;
  getLatestDrawDate(): Promise<Date | null>;
  createDraw(draw: InsertDraw): Promise<typeof draws.$inferSelect>;
  createDraws(drawsList: InsertDraw[]): Promise<void>;
  
  // Predictions
  createPrediction(prediction: InsertPrediction): Promise<typeof predictions.$inferSelect>;
  getPredictions(): Promise<typeof predictions.$inferSelect[]>;
  recordPredictionRun(
    prediction: InsertPrediction,
    reviews: InsertTicketReview[],
  ): Promise<typeof predictions.$inferSelect>;
  getTicketReviews(limit?: number): Promise<typeof ticketReviews.$inferSelect[]>;
  settlePendingTicketReviews(availableDraws: Draw[]): Promise<number>;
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

  async recordPredictionRun(
    prediction: InsertPrediction,
    reviews: InsertTicketReview[],
  ): Promise<typeof predictions.$inferSelect> {
    return db.transaction(async (transaction) => {
      const [savedPrediction] = await transaction.insert(predictions).values(prediction).returning();
      if (reviews.length) {
        await transaction.insert(ticketReviews).values(reviews);
      }
      return savedPrediction;
    });
  }

  async getTicketReviews(limit = 100): Promise<typeof ticketReviews.$inferSelect[]> {
    return db.select()
      .from(ticketReviews)
      .orderBy(desc(ticketReviews.generatedAt), desc(ticketReviews.id))
      .limit(limit);
  }

  async settlePendingTicketReviews(availableDraws: Draw[]): Promise<number> {
    const chronological = [...availableDraws]
      .sort((left, right) => String(left.drawDate).localeCompare(String(right.drawDate)));

    return db.transaction(async (transaction) => {
      const pending = await transaction.select()
        .from(ticketReviews)
        .where(isNull(ticketReviews.outcomeDrawDate))
        .limit(5000);

      let settled = 0;
      for (const review of pending) {
        const targetDraw = chronological.find(
          (draw) => String(draw.drawDate) > review.historyCutoffDate,
        );
        if (!targetDraw) continue;

        const outcome = scoreTicketOutcome(review.numbers, targetDraw.winningNumbers, targetDraw.bonus);
        await transaction.update(ticketReviews)
          .set({
            outcomeDrawDate: String(targetDraw.drawDate),
            winningHits: outcome.winningHits,
            bonusHit: outcome.bonusHit,
            totalEventHits: outcome.totalEventHits,
            randomBaselineTailProbability: outcome.randomBaselineTailProbability,
          })
          .where(eq(ticketReviews.id, review.id));
        settled += 1;
      }
      return settled;
    });
  }
}

export const storage = new DatabaseStorage();
