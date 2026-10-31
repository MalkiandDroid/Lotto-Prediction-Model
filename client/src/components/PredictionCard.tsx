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
  CheckCircle2,
  XCircle,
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
  const filterChecks = details.filterChecks ?? [];
  const passedFilterCount = filterChecks.filter((check) => check.passed).length;
  const failedFilterChecks = filterChecks.filter((check) => !check.passed);
  const filterSummary = filterChecks.length !== 7
    ? "Filter details unavailable"
    : details.filterStatus === "fallback"
      ? `Fallback · ${passedFilterCount}/7 pass`
      : `${passedFilterCount}/7 pass`;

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
                <SlidersHorizontal className="h-3 w-3 text-primary" /> Filters
              </div>
              <p className="font-mono text-xs text-foreground">{details.filterStatus === "passed" ? "7 / 7 pass" : "fallback"}</p>
            </div>
          </div>
          <details className="group mt-3 rounded-lg border border-primary/20 bg-background/25">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary [&::-webkit-details-marker]:hidden">
              <span>Preview the 7 filters</span>
              <span className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                {filterSummary}
                <ChevronDown aria-hidden="true" className="h-4 w-4 transition-transform group-open:rotate-180" />
              </span>
            </summary>
            <div className="space-y-2 border-t border-white/5 p-3">
              {details.filterStatus === "fallback" && (
                <p className="rounded-md border border-amber-400/30 bg-amber-400/10 p-3 text-xs leading-relaxed text-foreground">
                  No eligible passing candidate was found in the search, so this fallback ticket was returned.
                  {failedFilterChecks.length > 0
                    ? ` This ticket fails ${failedFilterChecks.length} of the current checks.`
                    : " This fallback ticket happens to meet all seven checks."}
                </p>
              )}
              {filterChecks.length === 0 ? (
                <p className="text-xs text-muted-foreground">Filter details are unavailable for this result.</p>
              ) : (
                filterChecks.map((check) => (
                  <div
                    key={check.id}
                    className={`rounded-md border p-3 ${
                      check.passed
                        ? "border-emerald-500/20 bg-emerald-500/5"
                        : "border-rose-500/30 bg-rose-500/5"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                      <span className="text-sm font-semibold">{check.name}</span>
                      <span className={`inline-flex items-center gap-1 text-xs font-semibold ${check.passed ? "text-emerald-300" : "text-rose-300"}`}>
                        {check.passed ? (
                          <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" />
                        ) : (
                          <XCircle aria-hidden="true" className="h-3.5 w-3.5" />
                        )}
                        {check.passed ? "Pass" : "Fail"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{check.rule}</p>
                    <p className="mt-1 font-mono text-xs text-foreground">{check.measurement}</p>
                    {check.overlapNote && (
                      <p className="mt-1 text-xs text-amber-200/90">{check.overlapNote}</p>
                    )}
                  </div>
                ))
              )}
              <p className="text-xs text-muted-foreground">
                The band check rejects only six picks in one current band, so four in a band can pass.
                These checks describe the current filter rules; they are not evidence that a ticket is more likely to win.
              </p>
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
