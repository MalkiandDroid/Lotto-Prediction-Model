import { ArrowRight, Braces, Hash, ShieldAlert, Sparkles } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { DigitMutationResponse } from "@shared/routes";

interface DigitMutationDiagnosticsProps {
  data?: DigitMutationResponse;
  isLoading?: boolean;
}

export function DigitMutationDiagnostics({
  data,
  isLoading,
}: DigitMutationDiagnosticsProps) {
  if (isLoading) {
    return (
      <Card className="glass-panel border-border/50">
        <CardContent className="space-y-4 p-6">
          <div className="h-5 w-56 animate-pulse rounded bg-secondary/50" />
          <div className="h-20 w-full animate-pulse rounded bg-secondary/30" />
        </CardContent>
      </Card>
    );
  }

  if (!data || data.analyzedDrawCount === 0) {
    return (
      <Card className="glass-panel border-border/50">
        <CardContent className="flex min-h-32 items-center gap-4 p-6">
          <Braces className="h-8 w-8 text-primary/60" />
          <div>
            <h3 className="font-display font-bold">Digit Mutation Lab</h3>
            <p className="text-sm text-muted-foreground">
              Sync historical draws to inspect exploratory digit matches.
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="glass-panel border-border/50 overflow-hidden">
      <CardHeader className="border-b border-border/50 bg-secondary/20 pb-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Braces className="h-4 w-4 text-primary" />
              Digit Mutation Lab
              <Badge className="bg-accent/15 text-accent hover:bg-accent/15">
                exploratory only
              </Badge>
            </CardTitle>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              Directional substring and digit-shift matches from the latest
              chronological draw window. These displayed findings are exploratory;
              the ensemble uses separate prior-only occurrence, recurrence, and
              walk-forward features rather than this full-history report.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <ShieldAlert className="h-4 w-4 text-accent" />
            <span>Cutoff-safe audit features feed the ensemble</span>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-5 p-5">
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          <Metric label="Draws" value={data.analyzedDrawCount} />
          <Metric label="Transitions" value={data.analyzedTransitionCount} />
          <Metric label="Findings" value={data.totalCandidateFindings} />
          <div className="rounded-lg border border-white/5 bg-background/30 p-3">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
              Encodings
            </p>
            <p className="mt-1 font-mono text-xs text-foreground">
              variable width
            </p>
            <p className="font-mono text-[10px] text-muted-foreground">
              {data.fixedWidthRepresentation}
            </p>
          </div>
        </div>

        <div className="grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="font-display text-sm font-bold">Recent transitions</h4>
              <span className="font-mono text-[10px] text-muted-foreground">
                previous → next
              </span>
            </div>
            <div className="space-y-2">
              {data.transitions.map((transition) => (
                <div
                  key={`${transition.previousDrawIndex}-${transition.nextDrawIndex}`}
                  className="rounded-lg border border-white/5 bg-background/25 p-3"
                >
                  <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                    <span className="text-muted-foreground">
                      draw {transition.previousDrawIndex}
                    </span>
                    <code className="rounded bg-primary/10 px-1.5 py-0.5 text-primary">
                      {transition.sourceConcatenated}
                    </code>
                    <ArrowRight className="h-3 w-3 text-muted-foreground" />
                    <code className="rounded bg-accent/10 px-1.5 py-0.5 text-accent">
                      {transition.targetConcatenated}
                    </code>
                    <span className="text-muted-foreground">
                      draw {transition.nextDrawIndex}
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-[10px] text-muted-foreground">
                    fixed-width reference: {transition.sourceFixedWidth} →{" "}
                    {transition.targetFixedWidth}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {transition.candidates.slice(0, 6).map((candidate, index) => (
                      <Badge
                        key={`${candidate.transitionPair}-${candidate.operator}-${index}`}
                        variant="outline"
                        className="border-white/10 bg-secondary/30 text-[10px] font-normal"
                      >
                        {candidate.transitionPair} · {candidate.operator} ·{" "}
                        {candidate.direction}
                      </Badge>
                    ))}
                    {!transition.candidates.length && (
                      <span className="text-xs text-muted-foreground">
                        No candidate matches in this pair.
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Hash className="h-4 w-4 text-primary" />
              <h4 className="font-display text-sm font-bold">Most frequent findings</h4>
            </div>
            <div className="space-y-1.5">
              {data.counts.slice(0, 10).map((count, index) => (
                <div
                  key={`${count.transitionPair}-${count.operator}-${index}`}
                  className="flex items-center justify-between gap-3 rounded-md bg-background/25 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <code className="font-mono text-primary">
                      {count.transitionPair}
                    </code>
                    <span className="ml-2 text-muted-foreground">
                      {count.operator} · {count.direction}
                    </span>
                  </div>
                  <span className="font-mono font-bold text-accent">{count.count}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 border-t border-white/5 pt-3 text-[11px] text-muted-foreground">
          <Sparkles className="h-3.5 w-3.5 text-accent" />
          Candidate provenance includes source draw, number indices, digit offsets,
          operator, direction, and output substring in the API response.
        </div>
      </CardContent>
    </Card>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-white/5 bg-background/30 p-3">
      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-xl font-bold text-foreground">{value}</p>
    </div>
  );
}
