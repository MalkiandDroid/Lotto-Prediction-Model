import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { motion } from "framer-motion";
import {
  Sparkles,
  BrainCircuit,
  GitBranch,
  Sigma,
  SlidersHorizontal,
  Braces,
  ChevronDown,
} from "lucide-react";
import type { PredictionResponse } from "@shared/routes";

type PredictionDetails = PredictionResponse[number]["details"];

interface PredictionProps {
  numbers: number[];
  score: number;
  modelLabel: string;
  ticketKind: "model" | "ensemble";
  reasoning: string[];
  index: number;
  details: PredictionDetails;
}

export function PredictionCard({ numbers, score, modelLabel, ticketKind, reasoning, index, details }: PredictionProps) {
  // Sort numbers for display
  const sortedNumbers = [...numbers].sort((a, b) => a - b);
  const structuralFlags = details.structuralFlags ?? [];
  const historicalRarity = details.historicalRarity ?? [];
  const rareMetrics = historicalRarity.filter((metric) => metric.isRare);
  const modelAgreement = details.modelAgreement ?? [];
  const activeSignalCount = structuralFlags.length + rareMetrics.length + modelAgreement.length;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.1, duration: 0.4 }}
    >
      <Card className="glass-panel border-primary/20 hover:border-primary/50 transition-all duration-300 group overflow-hidden relative">
        {/* Decorative background glow */}
        <div className="absolute -top-10 -right-10 w-24 h-24 bg-primary/10 blur-3xl rounded-full group-hover:bg-primary/20 transition-all" />
        
        <CardContent className="p-6">
          <div className="flex items-start justify-between mb-4">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-primary/10 text-primary">
                <BrainCircuit className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-display font-bold text-lg">{modelLabel}</h4>
                <p className="text-xs text-muted-foreground font-mono">
                  {ticketKind === "ensemble" ? "Combined model ticket" : "Independent model ticket"}
                </p>
              </div>
            </div>
            <div className="flex flex-col items-end">
              <span className="text-xs text-muted-foreground uppercase tracking-wider font-bold mb-1">Relative score</span>
              <div className="flex items-center gap-1">
                <span className="text-2xl font-bold text-accent font-display">{score}%</span>
                <Sparkles className="w-4 h-4 text-accent" />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 justify-center mb-6 py-4 bg-background/30 rounded-xl border border-white/5">
            {sortedNumbers.map((num) => (
              <div 
                key={num}
                className="w-10 h-10 rounded-full flex items-center justify-center bg-gradient-to-br from-primary to-primary/60 text-primary-foreground font-bold shadow-lg shadow-primary/20 text-sm font-mono"
              >
                {num}
              </div>
            ))}
          </div>

          <div className="space-y-2">
            <p className="text-xs text-muted-foreground font-bold uppercase tracking-wider">Analysis factors</p>
            <div className="flex flex-wrap gap-1.5">
              {reasoning.map((reason, i) => (
                <Badge 
                  key={i} 
                  variant="outline" 
                  className="bg-secondary/40 border-white/10 text-xs font-normal text-slate-300"
                >
                  {reason}
                </Badge>
              ))}
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-2 border-t border-white/5 pt-4 sm:grid-cols-4">
            <div className="rounded-lg bg-background/30 p-2">
              <div className="mb-1 flex items-center gap-1 text-[10px] uppercase tracking-wider text-muted-foreground">
                <GitBranch className="h-3 w-3 text-primary" /> Markov
              </div>
              <p className="truncate font-mono text-xs text-foreground">{details.markovTop.slice(0, 3).join(" · ") || "—"}</p>
            </div>
            <div className="rounded-lg bg-background/30 p-2">
              <div className="mb-1 flex items-center gap-1 text-[10px] uppercase tracking-wider text-muted-foreground">
                <GitBranch className="h-3 w-3 text-accent" /> Bonus transitions
              </div>
              <p className="truncate font-mono text-xs text-foreground">{details.bonusTransitionTop.slice(0, 3).join(" · ") || "—"}</p>
            </div>
            <div className="rounded-lg bg-background/30 p-2">
              <div className="mb-1 flex items-center gap-1 text-[10px] uppercase tracking-wider text-muted-foreground">
                <Braces className="h-3 w-3 text-accent" /> Mutation
              </div>
              <p className="truncate font-mono text-xs text-foreground">{details.mutationTop.slice(0, 3).join(" · ") || "—"}</p>
            </div>
            <div className="rounded-lg bg-background/30 p-2">
              <div className="mb-1 flex items-center gap-1 text-[10px] uppercase tracking-wider text-muted-foreground">
                <Sigma className="h-3 w-3 text-accent" /> HMM
              </div>
              <p className="font-mono text-xs text-foreground">state {details.nextHMMState}</p>
            </div>
            <div className="rounded-lg bg-background/30 p-2">
              <div className="mb-1 flex items-center gap-1 text-[10px] uppercase tracking-wider text-muted-foreground">
                <SlidersHorizontal className="h-3 w-3 text-primary" /> Review signals
              </div>
              <p className="font-mono text-xs text-foreground">{activeSignalCount} active</p>
            </div>
          </div>
          <details className="group mt-3 rounded-lg border border-primary/20 bg-background/25">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary [&::-webkit-details-marker]:hidden">
              <span>Pattern review signals</span>
              <span className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                {structuralFlags.length} structural · {rareMetrics.length} rare · {modelAgreement.length} agreement
                <ChevronDown aria-hidden="true" className="h-4 w-4 transition-transform group-open:rotate-180" />
              </span>
            </summary>
            <div className="space-y-2 border-t border-white/5 p-3">
              <p className="rounded-md border border-sky-400/20 bg-sky-400/5 p-3 text-xs leading-relaxed text-muted-foreground">
                These are advisory review signals only. They do not remove or down-rank this ticket.
                Historical rates describe observed draws, not different theoretical odds.
              </p>
              {structuralFlags.length === 0 ? (
                <p className="text-xs text-muted-foreground">No structural pattern flags for this ticket.</p>
              ) : (
                structuralFlags.map((flag) => (
                  <div
                    key={flag.id}
                    className="rounded-md border border-amber-400/25 bg-amber-400/5 p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                      <span className="text-sm font-semibold">{flag.label}</span>
                      <span className="text-xs font-mono text-amber-200">{flag.affectedNumbers.join(" · ") || "ticket-level"}</span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{flag.detail}</p>
                    {flag.overlapNote && (
                      <p className="mt-1 text-xs text-amber-200/90">{flag.overlapNote}</p>
                    )}
                  </div>
                ))
              )}
              <div className="rounded-md border border-white/5 p-3">
                <h5 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Observed historical feature rates</h5>
                <div className="mt-2 space-y-1.5">
                  {historicalRarity.map((metric) => (
                    <p key={metric.id} className="flex flex-wrap justify-between gap-x-3 text-xs">
                      <span>{metric.label}: {metric.candidateValue}</span>
                      <span className={metric.isRare ? "font-mono text-amber-200" : "font-mono text-muted-foreground"}>
                        {metric.occurrenceCount}/{metric.sampleSize} draws
                        {metric.empiricalRate === null ? " · sample too small" : ` · ${(metric.empiricalRate * 100).toFixed(1)}%`}
                        {metric.isRare ? " · rare in sample" : ""}
                      </span>
                    </p>
                  ))}
                </div>
                <p className="mt-2 text-[11px] text-muted-foreground">
                  A feature is marked rare only with at least 30 prior draws and an observed exact-value rate of 5% or less.
                </p>
              </div>
              <div className="rounded-md border border-white/5 p-3">
                <h5 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Model agreement</h5>
                {modelAgreement.length ? (
                  <ul className="mt-2 space-y-1.5">
                    {modelAgreement.map((agreement) => (
                      <li key={`${agreement.relation}-${agreement.peerModelKey}`} className="text-xs text-foreground">
                        {agreement.relation === "model-pair" ? "Model overlap" : "Ensemble alignment"} with{" "}
                        <span className="font-semibold">{agreement.peerModelLabel}</span>:{" "}
                        <span className="font-mono">{agreement.sharedNumbers.join(" · ")}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-xs text-muted-foreground">
                    No other model ticket shares at least three picks.
                  </p>
                )}
                <p className="mt-2 text-[11px] text-muted-foreground">
                  Agreement is a review cue, not evidence that shared picks are more likely.
                </p>
              </div>
              {details.searchFallback && (
                <p className="text-xs text-muted-foreground">
                  Candidate search fallback was used because it could not find a distinct ticket within the search attempts.
                </p>
              )}
            </div>
          </details>
          <p className="mt-3 text-xs text-muted-foreground">
            Six picks are displayed low-to-high only. All six winners and the bonus are treated as draw events;
            matching the bonus earns the same one-hit credit.
          </p>
        </CardContent>
      </Card>
    </motion.div>
  );
}
