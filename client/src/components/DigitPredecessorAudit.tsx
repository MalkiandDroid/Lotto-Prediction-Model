import { AlertTriangle, ArrowRightLeft, GitBranch, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { DigitPredecessorAuditResponse } from "@shared/routes";

interface DigitPredecessorAuditProps {
  targetNumber: number;
  onTargetNumberChange: (value: number) => void;
  data?: DigitPredecessorAuditResponse;
  isLoading?: boolean;
  error?: string;
}

const percent = (value: number) => `${(value * 100).toFixed(1)}%`;

export function DigitPredecessorAudit({
  targetNumber,
  onTargetNumberChange,
  data,
  isLoading,
  error,
}: DigitPredecessorAuditProps) {
  return (
    <Card className="glass-panel overflow-hidden border-border/50">
      <CardHeader className="border-b border-border/50 bg-secondary/20">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div>
            <CardTitle className="flex flex-wrap items-center gap-2 text-lg">
              <ArrowRightLeft className="h-4 w-4 text-primary" />
              Target predecessor audit
              <Badge variant="outline" className="border-accent/30 text-accent">
                exploratory · not predictive
              </Badge>
            </CardTitle>
            <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
              Checks the immediately previous draw’s fixed-width, overlapping two-digit windows against this target.
              Boundaries and source positions are retained; each adjacent draw pair is evaluated separately.
            </p>
          </div>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <span className="text-muted-foreground">Target number</span>
            <select
              aria-label="Target number for predecessor audit"
              className="h-11 rounded-md border border-border bg-background px-3 font-mono text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              value={targetNumber}
              onChange={(event) => onTargetNumberChange(Number(event.target.value))}
            >
              {Array.from({ length: 59 }, (_, index) => index + 1).map((number) => (
                <option key={number} value={number}>{String(number).padStart(2, "0")}</option>
              ))}
            </select>
          </label>
        </div>
      </CardHeader>

      <CardContent className="space-y-5 p-4 md:p-5">
        {isLoading ? (
          <div className="space-y-3" aria-label="Loading target predecessor audit">
            <div className="h-20 animate-pulse rounded-lg bg-secondary/30" />
            <div className="h-32 animate-pulse rounded-lg bg-secondary/20" />
          </div>
        ) : error ? (
          <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
            {error}
          </p>
        ) : !data || data.analyzedDrawCount === 0 ? (
          <p className="text-sm text-muted-foreground">Sync historical draws to run this separate audit.</p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
              <Metric label="Target occurrences" value={data.targetOccurrenceCount} />
              <Metric label="With predecessor" value={data.eligibleOccurrenceCount} />
              <Metric label="Matched occurrences" value={`${data.matchedOccurrenceCount} · ${percent(data.occurrenceMatchRate)}`} />
              <Metric label="Walk-forward folds" value={data.walkForward.folds} />
            </div>

            <div className="rounded-lg border border-accent/20 bg-accent/5 p-3 text-xs leading-relaxed text-muted-foreground">
              <p className="flex items-center gap-2 font-semibold text-accent">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                Audit report stays descriptive; cutoff-safe features feed a separate model component.
              </p>
              <p className="mt-1">
                No wraparound: target digit − source digit must be −1, 0, or +1. The reported protocol is fixed in
                this code version, not prospectively preregistered before these historical outcomes.
              </p>
              <p className="mt-1">{data.protocol.bonusHandling}</p>
            </div>

            <section aria-labelledby="predecessor-occurrences-heading" className="space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h4 id="predecessor-occurrences-heading" className="font-display text-sm font-bold">
                  Recent target occurrences
                </h4>
                <span className="font-mono text-[11px] text-muted-foreground">
                  newest first · {data.protocol.representation}
                </span>
              </div>
              {data.recentOccurrences.length === 0 ? (
                <p className="text-sm text-muted-foreground">No eligible target occurrences in the supplied history.</p>
              ) : (
                <div className="space-y-2">
                  {data.recentOccurrences.slice(0, 10).map((occurrence) => (
                    <article
                      key={`${occurrence.targetDrawId}-${occurrence.targetNumberIndex}`}
                      className="rounded-lg border border-white/5 bg-background/25 p-3"
                    >
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-xs">
                        <span className="text-muted-foreground">draw {occurrence.predecessorDrawDate}</span>
                        <code className="rounded bg-primary/10 px-1.5 py-0.5 text-primary">
                          {occurrence.predecessorFixedWidth}
                        </code>
                        <span className="text-muted-foreground">→ draw {occurrence.targetDrawDate}</span>
                        <Badge variant="outline" className="font-mono">target {String(occurrence.targetNumber).padStart(2, "0")}</Badge>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {occurrence.findings.map((finding, index) => (
                          <div
                            key={`${finding.sourceStartOffset}-${finding.patternKind}-${index}`}
                            className="max-w-full rounded-md border border-white/10 bg-secondary/20 px-2 py-1.5 text-[11px]"
                          >
                            <div className="font-mono text-foreground">
                              {finding.temporalDirection}
                              <span className="ml-2 text-accent">{finding.patternKind}</span>
                            </div>
                            <div className="mt-0.5 break-words text-muted-foreground">
                              {finding.operator} · output "{finding.outputSubstring}"
                              {" · "}mutation {finding.mutationDirection} · Δ {finding.mutationDigitDelta.join(",")}
                              {" · "}residual [{finding.absoluteResiduals.join(",")}]
                              {" · "}source nums [{finding.sourceNumberIndices.join(",")}], digit offsets [{finding.sourceDigitOffsets.join(",")}]
                              {" · "}string offsets {finding.sourceStartOffset}–{finding.sourceEndOffset}
                            </div>
                          </div>
                        ))}
                        {!occurrence.findings.length && (
                          <span className="text-xs text-muted-foreground">No qualifying predecessor window.</span>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            <div className="grid gap-4 xl:grid-cols-2">
              <section aria-labelledby="recurrence-heading" className="space-y-2">
                <h4 id="recurrence-heading" className="font-display text-sm font-bold">Historical pattern recurrence</h4>
                <p className="text-[11px] text-muted-foreground">
                  Descriptive counts across all supplied target occurrences; not a test of predictive value.
                </p>
                <div className="max-h-64 space-y-1 overflow-auto rounded-lg border border-white/5 p-2">
                  {data.patternRecurrence.slice(0, 12).map((pattern, index) => (
                    <div key={`${pattern.sourcePattern}-${pattern.mutationDigitDelta.join(",")}-${pattern.patternKind}-${index}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded bg-background/25 px-2 py-1.5 text-xs">
                      <span className="font-mono">
                        {pattern.targetPattern} → {pattern.sourcePattern}
                        <span className="ml-2 text-muted-foreground">{pattern.patternKind}</span>
                      </span>
                      <span className="font-mono text-accent">
                        {pattern.occurrences} matches / {pattern.distinctSourceDraws} source draws
                      </span>
                    </div>
                  ))}
                  {!data.patternRecurrence.length && <p className="p-2 text-xs text-muted-foreground">No recurring patterns yet.</p>}
                </div>
              </section>

              <section aria-labelledby="chains-heading" className="space-y-2">
                <h4 id="chains-heading" className="flex items-center gap-2 font-display text-sm font-bold">
                  <GitBranch className="h-4 w-4 text-primary" />
                  Adjacent-draw chains
                </h4>
                <p className="text-[11px] text-muted-foreground">
                  {data.chainSummary.returnedChains} bounded paths across {data.chainSummary.rootOccurrences} recent target roots;
                  {" "}{data.chainSummary.truncatedRoots} roots hit the path cap.
                </p>
                <div className="max-h-64 space-y-1.5 overflow-auto">
                  {data.recentChains.slice(0, 10).map((chain, index) => (
                    <div key={`${chain.targetDrawId}-${index}`} className="rounded-lg border border-white/5 bg-background/25 p-2.5">
                      <div className="flex flex-wrap items-center gap-1 font-mono text-xs">
                        {chain.nodes.map((node, nodeIndex) => (
                          <span key={`${node.drawId}-${nodeIndex}`} className="flex items-center gap-1">
                            {nodeIndex > 0 && <span aria-hidden="true" className="text-muted-foreground">→</span>}
                            <code>{node.value}</code>
                          </span>
                        ))}
                      </div>
                      <p className="mt-1 break-words text-[10px] text-muted-foreground">
                        {chain.edges.map((edge) => `${edge.mutationDirection} Δ[${edge.mutationDigitDelta.join(",")}]`).join(" · ")}
                      </p>
                    </div>
                  ))}
                  {!data.recentChains.length && <p className="text-xs text-muted-foreground">No qualifying adjacent-draw chains found.</p>}
                </div>
              </section>
            </div>

            <section aria-labelledby="walk-forward-heading" className="space-y-2 rounded-lg border border-white/5 bg-background/20 p-3">
              <h4 id="walk-forward-heading" className="font-display text-sm font-bold">Chronological walk-forward comparison</h4>
              <p className="text-xs text-muted-foreground">
                At each cutoff, candidates come only from the immediately preceding draw’s fixed-width windows.
                The random baseline has the same candidate count per fold; regime cutoffs use earlier sums only.
                The first table scores all candidates against all winners plus bonus, not just the selected target.
              </p>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-left text-xs">
                  <thead className="text-muted-foreground">
                    <tr><th className="p-2">Set</th><th className="p-2">TP</th><th className="p-2">FP</th><th className="p-2">FN</th><th className="p-2">Precision</th><th className="p-2">Recall</th></tr>
                  </thead>
                  <tbody>
                    <MetricRow label="Mutation candidates" metrics={data.walkForward.model} />
                    <MetricRow label="Matched random baseline" metrics={data.walkForward.matchedRandomBaseline} />
                  </tbody>
                </table>
              </div>
              <h5 className="pt-2 text-sm font-semibold">Selected target {data.walkForward.targetSpecific.targetNumber} — all chronological folds</h5>
              <p className="text-xs text-muted-foreground">
                TP: proposed and appeared; FP: proposed but absent; FN: not proposed but appeared; TN: not proposed and absent.
                Residuals above are digit distances, not forecast errors. Historical recurrence counts matches and distinct source draws.
              </p>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-left text-xs">
                  <thead className="text-muted-foreground">
                    <tr><th className="p-2">Target-only set</th><th className="p-2">TP</th><th className="p-2">FP</th><th className="p-2">FN</th><th className="p-2">Precision</th><th className="p-2">Recall</th></tr>
                  </thead>
                  <tbody>
                    <MetricRow label="Selected-target mutations" metrics={data.walkForward.targetSpecific.model} />
                    <MetricRow label="Selected-target random" metrics={data.walkForward.targetSpecific.matchedRandomBaseline} />
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-muted-foreground">
                True negatives: mutation {data.walkForward.targetSpecific.model.trueNegatives}
                {" · "}random {data.walkForward.targetSpecific.matchedRandomBaseline.trueNegatives}.
                These historical counts do not establish future accuracy; use the frozen ledger for prospective tests.
              </p>
              <div className="flex flex-wrap gap-2">
                {data.walkForward.regimes.map((regime) => (
                  <div key={regime.regime} className="rounded-md border border-white/10 bg-background/30 px-2.5 py-2 text-[11px]">
                    <p className="font-semibold capitalize">{regime.regime} regime · {regime.folds} folds</p>
                    <p className="mt-1 text-muted-foreground">
                      mutation P/R {percent(regime.model.precision)} / {percent(regime.model.recall)}
                      {" · "}random P/R {percent(regime.matchedRandomBaseline.precision)} / {percent(regime.matchedRandomBaseline.recall)}
                    </p>
                    <p className="text-muted-foreground">
                      mutation FP/FN {regime.model.falsePositives}/{regime.model.falseNegatives}
                      {" · "}random FP/FN {regime.matchedRandomBaseline.falsePositives}/{regime.matchedRandomBaseline.falseNegatives}
                    </p>
                  </div>
                ))}
              </div>
              {data.walkForward.folds === 0 && (
                <p className="flex items-center gap-2 text-xs text-muted-foreground">
                  <AlertTriangle className="h-4 w-4" />Need at least {data.walkForward.warmupDraws + 2} chronological draws for this evaluation.
                </p>
              )}
            </section>

            <ul className="space-y-1 border-t border-white/5 pt-3 text-[11px] text-muted-foreground">
              {data.interpretationWarnings.map((warning) => <li key={warning}>• {warning}</li>)}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function Metric({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-lg border border-white/5 bg-background/30 p-3">
      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="mt-1 break-words font-display text-lg font-bold text-foreground">{value}</p>
    </div>
  );
}

function MetricRow({ label, metrics }: { label: string; metrics: DigitPredecessorAuditResponse["walkForward"]["model"] }) {
  return (
    <tr className="border-t border-white/5">
      <th scope="row" className="p-2 font-medium">{label}</th>
      <td className="p-2 font-mono">{metrics.truePositives}</td>
      <td className="p-2 font-mono">{metrics.falsePositives}</td>
      <td className="p-2 font-mono">{metrics.falseNegatives}</td>
      <td className="p-2 font-mono">{percent(metrics.precision)}</td>
      <td className="p-2 font-mono">{percent(metrics.recall)}</td>
    </tr>
  );
}
