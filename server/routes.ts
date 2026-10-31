import type { Express } from "express";
import type { Server } from "http";
import { randomUUID } from "node:crypto";
import { storage } from "./storage";
import { api } from "@shared/routes";
import { generateEnsemblePredictions } from "./ensemble";
import { analyzeDigitMutations } from "./digit-mutation";
import { analyzeDigitPredecessors } from "./digit-predecessor-audit";
import { evaluateEnsembleWalkForward } from "./walk-forward-evaluation";

function parseWinningNumbers(s: string): number[] {
  return s.trim().split(/\s+/).map((n) => parseInt(n, 10)).filter((n) => !isNaN(n));
}


export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  
  app.get(api.draws.list.path, async (req, res) => {
    const limit = req.query.limit ? Number(req.query.limit) : 100;
    const data = await storage.getDraws(limit);
    res.json(data);
  });

  app.post(api.draws.sync.path, async (req, res) => {
    try {
      // Socrata NY Lotto Endpoint
      const SOCRATA_ENDPOINT = "https://data.ny.gov/resource/6nbc-h7bj.json";
      const response = await fetch(`${SOCRATA_ENDPOINT}?$limit=5000&$order=draw_date DESC`);
      
      if (!response.ok) {
        throw new Error("Failed to fetch from Socrata");
      }
      
      const data = await response.json();
      const validDraws = [];
      
      for (const row of data) {
        if (row.winning_numbers) {
          const nums = parseWinningNumbers(row.winning_numbers);
          if (nums.length === 6) {
             validDraws.push({
               drawDate: row.draw_date, // Socrata returns ISO strings
               winningNumbers: nums,
               bonus: row.bonus ? parseInt(row.bonus) : null,
               extra: row.extra ? parseInt(row.extra) : null,
             });
          }
        }
      }
      
      // Batch insert
      await storage.createDraws(validDraws);
      await storage.settlePendingTicketReviews(await storage.getDraws(5000));
      
      res.json({ message: "Sync successful", count: validDraws.length });
    } catch (error) {
      console.error("Sync error:", error);
      res.status(500).json({ message: "Failed to sync data" });
    }
  });

  app.get(api.draws.stats.path, async (req, res) => {
    const draws = await storage.getDraws(1000); // Last 1000 for stats
    const totalDraws = draws.length;
    const winningCounts = new Map<number, number>();
    const bonusCounts = new Map<number, number>();
    const lastSeen = new Map<number, string>();
    
    draws.forEach(d => {
      d.winningNumbers.forEach(n => {
        winningCounts.set(n, (winningCounts.get(n) || 0) + 1);
        if (!lastSeen.has(n)) {
          lastSeen.set(n, d.drawDate);
        }
      });
      if (d.bonus !== null && d.bonus >= 1 && d.bonus <= 59) {
        bonusCounts.set(d.bonus, (bonusCounts.get(d.bonus) || 0) + 1);
        if (!lastSeen.has(d.bonus)) lastSeen.set(d.bonus, d.drawDate);
      }
    });
    
    const frequencies = [];
    for (let i = 1; i <= 59; i++) {
      frequencies.push({
        number: i,
        frequency: (winningCounts.get(i) || 0) + (bonusCounts.get(i) || 0),
        winningFrequency: winningCounts.get(i) || 0,
        bonusFrequency: bonusCounts.get(i) || 0,
        lastDrawn: lastSeen.get(i) || null
      });
    }
    
    frequencies.sort((a, b) => b.frequency - a.frequency);
    
    res.json({ frequencies, totalDraws });
  });

  app.get(api.digitMutations.get.path, async (_req, res) => {
    const history = await storage.getDraws(5000);
    const chronological = [...history].reverse();
    // Keep the diagnostics payload focused on a recent, inspectable window.
    // The analyzer itself accepts any raw chronological draw sequence.
    const recentDraws = chronological.slice(-25).map((draw) => [...draw.winningNumbers]);
    const diagnostics = analyzeDigitMutations(recentDraws, {
      seed: 0,
      allowCrossDrawTransitions: false,
      transitionLimit: 8,
      maxFindingsPerTransition: 80,
      maxCounts: 60,
    });
    res.json(diagnostics);
  });

  app.get(api.digitMutations.predecessorAudit.path, async (req, res) => {
    const parsed = api.digitMutations.predecessorAudit.input!.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ message: "targetNumber must be 1–59 and chainDepth must be 1–4." });
    }

    const history = await storage.getDraws(5000);
    const chronological = [...history].reverse().map((draw) => ({
      id: draw.id,
      drawDate: draw.drawDate,
      winningNumbers: [...draw.winningNumbers],
    }));
    const query = parsed.data ?? { targetNumber: 31, chainDepth: 3 };
    const diagnostics = analyzeDigitPredecessors(chronological, {
      targetNumber: query.targetNumber,
      chainDepth: query.chainDepth,
    });
    res.json(diagnostics);
  });

  app.get(api.walkForwardEvaluation.run.path, async (req, res) => {
    const parsed = api.walkForwardEvaluation.run.input.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ message: "folds must be an integer from 1 to 60." });
    }

    try {
      const history = await storage.getDraws(5000);
      const chronological = [...history].reverse();
      const result = evaluateEnsembleWalkForward(chronological, {
        folds: parsed.data.folds,
      });
      return res.json(api.walkForwardEvaluation.run.responses[200].parse(result));
    } catch (error) {
      console.error("Walk-forward evaluation error:", error);
      return res.status(500).json({ message: "Walk-forward evaluation failed." });
    }
  });

  app.post(api.predictions.generate.path, async (req, res) => {
    const history = await storage.getDraws(5000);
    if (history.length < 10) {
      return res.status(400).json({ message: "Not enough data to generate predictions. Please Sync first." });
    }

    const results = generateEnsemblePredictions(history);
    const best = results
      .filter((prediction) => prediction.ticketKind === "ensemble")
      .sort((a, b) => b.score - a.score)[0];
    const runId = randomUUID();
    const reviews = results.map((prediction) => ({
      runId,
      historyCutoffDate: prediction.details.lastDrawDate,
      modelKey: prediction.modelKey,
      modelLabel: prediction.modelLabel,
      ticketKind: prediction.ticketKind,
      numbers: prediction.numbers,
      score: prediction.score,
      structuralFlags: prediction.details.structuralFlags,
      historicalRarity: prediction.details.historicalRarity,
      modelAgreement: prediction.details.modelAgreement,
    }));
    await storage.recordPredictionRun({
      numbers: best.numbers,
      method: "Ensemble (Markov+Viterbi HMM+Sum+RF+NN+Pattern Review)",
      confidenceScore: best.score,
    }, reviews);
    
    res.json(api.predictions.generate.responses[200].parse(results));
  });
  
  app.get(api.predictions.list.path, async (req, res) => {
    const preds = await storage.getPredictions();
    res.json(preds);
  });

  app.get(api.ticketReviews.list.path, async (_req, res) => {
    const reviews = await storage.getTicketReviews(100);
    const serialized = reviews.map((review) => ({
      ...review,
      generatedAt: review.generatedAt.toISOString(),
    }));
    res.json(api.ticketReviews.list.responses[200].parse(serialized));
  });

  // Seed Data if empty (simulated sync just to have something)
  // But strictly we want real data, so we won't fake-seed random numbers.
  // The user should click "Sync".

  return httpServer;
}
