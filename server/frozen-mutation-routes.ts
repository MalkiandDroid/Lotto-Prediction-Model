import type { Express } from "express";
import { desc, eq } from "drizzle-orm";
import { db } from "./db";
import { storage } from "./storage";
import { frozenMutationHypotheses } from "@shared/schema";
import { frozenMutationApi } from "@shared/frozen-mutation";
import { evaluateFrozenMutation, fingerprint, freezeMutationHypothesis } from "./frozen-mutation";

export function registerFrozenMutationRoutes(app: Express) {
  app.get(frozenMutationApi.path, async (_req, res) => {
    try {
      const [rows, history] = await Promise.all([
        db.select().from(frozenMutationHypotheses).orderBy(desc(frozenMutationHypotheses.id)).limit(100),
        storage.getDraws(5000),
      ]);
      const chronological = [...history].reverse();
      res.json(rows.map((row) => ({
        ...row, frozenAt: row.frozenAt.toISOString(),
        outcome: fingerprint(row.payload) !== row.commitmentHash
          ? { status: "invalidated", reason: "Commitment content no longer matches its recorded hash." }
          : evaluateFrozenMutation(row.payload, chronological, row.frozenAt.toISOString()),
      })));
    } catch (error) {
      console.error("Frozen mutation list failed:", error);
      res.status(500).json({ message: "Could not load frozen hypotheses." });
    }
  });
  app.post(frozenMutationApi.path, async (req, res) => {
    const parsed = frozenMutationApi.input.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "A target number from 1–59 is required." });
    try {
      const history = [...await storage.getDraws(5000)].reverse();
      let payload;
      try {
        payload = freezeMutationHypothesis(history, parsed.data.targetNumber, new Date());
      } catch (error) {
        return res.status(409).json({ message: error instanceof Error ? error.message : "Cannot freeze this history." });
      }
      const commitmentHash = fingerprint(payload);
      const [inserted] = await db.insert(frozenMutationHypotheses)
        .values({ payload, commitmentHash })
        .onConflictDoNothing({ target: frozenMutationHypotheses.commitmentHash }).returning();
      const row = inserted ?? (await db.select().from(frozenMutationHypotheses)
        .where(eq(frozenMutationHypotheses.commitmentHash, commitmentHash)))[0];
      res.status(inserted ? 201 : 200).json({
        ...row, frozenAt: row.frozenAt.toISOString(),
        outcome: evaluateFrozenMutation(row.payload, history, row.frozenAt.toISOString()),
      });
    } catch (error) {
      console.error("Frozen mutation save failed:", error);
      res.status(500).json({ message: "Could not save the frozen hypothesis." });
    }
  });
}
