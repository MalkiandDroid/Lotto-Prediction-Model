import { useState } from "react";
import { Activity, AlertTriangle, Play, ShieldCheck } from "lucide-react";
import type { WalkForwardEvaluationResponse } from "@shared/routes";
import { useWalkForwardEvaluation } from "@/hooks/use-lotto";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const FOLD_CHOICES = [6, 12, 24];

export function WalkForwardEvaluation() {
  const [folds, setFolds] = useState(12);
  const query = useWalkForwardEvaluation(folds);
  const data = query.data;
  const summary = data?.summary;

  const runEvaluation = () => {
    void query.refetch();
  };

  return (
    <Card className="glass-panel border-border/50">
      <CardContent className="space-y-5 p-4 md:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-3xl">
            <div className="mb-2 flex items-center gap-2">
              <Activity className="h-4 w-4 text-primary" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold">Chronological model evaluation</h2>
              {data && (
                <Badge variant="outline" className="border-primary/30 text-primary">
                  {data.status === "complete" ? "Retrospective" : "Needs more history"}
                </Badge>
              )}
            </div>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Each fold trains on all draws through its cutoff, then scores the next draw.
              This read-only check does not save or change predictions.
            </p>
          </div>

          <div className="flex flex-wrap items-end gap-2">
            <label className="flex min-h-11 flex-col gap-1 text-xs text-muted-foreground">
              Recent test folds
              <select
                aria-label="Number of recent walk-forward folds"
                value={folds}
                onChange={(event) => setFolds(Number(event.target.value))}
                className="h-10 rounded-md border border-border bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {FOLD_CHOICES.map((choice) => (
                  <option key={choice} value={choice}>{choice}</option>
                ))}
              </select>
            </label>
            <Button
              type="button"
              onClick={runEvaluation}
              disabled={query.isFetching}
              className="h-11 min-w-40"
              aria-describedby="walk-forward-run-note"
            >
              {query.isFetching ? (
                <Activity className="mr-2 h-4 w-4 animate-pulse" aria-hidden="true" />
              ) : (
                <Play className="mr-2 h-4 w-4" aria-hidden="true" />
              )}
              {query.isFetching ? "Evaluating…" : "Run evaluation"}
            </Button>
          </div>
        </div>

        <p id="walk-forward-run-note" className="text-xs text-muted-foreground">
          Runs on request; the latest three evaluated cutoffs are replayed to check determinism.
        </p>

        {query.error instanceof Error && (
          <div role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{query.error.message}</span>
          </div>
        )}

        {!data && !query.isFetching && !query.error && (
          <div className="rounded-lg border border-dashed border-border/60 bg-background/20 p-4 text-sm text-muted-foreground">
            Run the evaluation to compare historical forecasts with the actual next draws.
          </div>
        )}

        {data?.status === "insufficient-history" && (
          <div role="status" className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-sm text-amber-100">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{data.reason}</span>
          </div>
        )}

        {data?.status === "complete" && summary && (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
              <Metric
                label="Markov divergence"
                value={`${format(summary.meanMarkovJensenShannonBits, 3)} bits`}
                note="Jensen–Shannon; lower is closer"
              />
              <Metric
                label="HMM sum-state match"
                value={`${percent(summary.hmmStateAgreementRate)} · ${summary.hmmStateAgreementCount}/${summary.folds}`}
                note="Predicted bin vs realized sum bin"
              />
              <Metric
                label="RF event MAE"
                value={format(summary.rfMeanAbsoluteError, 2)}
                note="59-number event distribution"
              />
              <Metric
                label="NN event MAE"
                value={format(summary.nnMeanAbsoluteError, 2)}
                note="59-number event distribution"
              />
              <Metric
                label="RF / NN shared picks"
                value={`${format(summary.rfNnMeanSharedNumbers, 2)} / 6`}
                note="Mean exact overlap"
              />
              <Metric
                label="Selected ticket hits"
                value={`${format(summary.selectedTicketMeanHits, 2)} / 6`}
                note={`Winners plus bonus; bonus-hit rate ${percent(summary.selectedTicketMeanBonusHits)}`}
              />
              <Metric
                label="Ticket sum difference"
                value={format(summary.selectedTicketMeanAbsoluteSumDifference, 1)}
                note="Mean absolute sum gap"
              />
              <Metric
                label="Filter pass rate"
                value={percent(summary.selectedTicketFilterPassRate)}
                note={`Selected ticket; candidates ${percent(summary.candidateTicketFilterPassRate)}`}
              />
              <Metric
                label="Selected raw score"
                value={format(summary.selectedTicketMeanRawEnsembleScore, 2)}
                note="Mean sum of component scores"
              />
              <Metric
                label="Raw score vs hits"
                value={formatCorrelation(summary.meanRawScoreHitRankCorrelation)}
                note="Within-fold Spearman rank correlation"
              />
              <Metric
                label="Deterministic replay"
                value={`${summary.deterministicRepeat.exactRepeatFolds}/${summary.deterministicRepeat.checkedFolds}`}
                note="Exact match on latest checked cutoffs"
                icon
              />
            </div>

            <div className="space-y-2 rounded-lg border border-white/5 bg-background/20 p-3 text-xs leading-relaxed text-muted-foreground">
              <h3 className="font-semibold text-foreground">Metric definitions</h3>
              <p>
                RF and NN MAE compare 59-number event-probability distributions with the realized six winners
                and bonus, each weighted equally. “RF” is a weighted-neighbor estimator, not a RandomForest library model.
                HMM agreement compares the predicted next total-event-sum bin with the realized sum’s bin using
                cut-off-only bin edges.
              </p>
              <p>
                Tickets score one hit for each matching winning number or bonus number; a bonus match is not discounted.
                The selected ticket is the highest relative-score ensemble ticket. Raw-score correlation uses the
                three ensemble tickets only; it is descriptive and not a probability calibration.
              </p>
              <p>
                Winning numbers are unordered events. The low-to-high display is only a set representation, not
                a reconstructed draw sequence. A ticket still contains six picks, so its hit total is out of six.
              </p>
              <p className="flex items-start gap-1.5">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                {data.protocol.label}. No future draws are passed into a fold’s forecasting pipeline.
              </p>
            </div>

            <div className="space-y-3 rounded-lg border border-white/5 bg-background/20 p-3">
              <div>
                <h3 className="text-sm font-semibold">Model tickets vs matched random baseline</h3>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Retrospective evidence only, not a guarantee. Each model and the baseline gets one filtered six-pick ticket
                  per cutoff; winner and bonus hits are reported separately, with bonus counting as one of six.
                  Baseline seed: {data.protocol.randomBaselineSeed}.
                </p>
              </div>
              <div className="overflow-x-auto rounded-md border border-white/5">
                <Table>
                  <TableCaption>Aggregate mean hits across the same chronological test folds.</TableCaption>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Ticket source</TableHead>
                      <TableHead>Folds</TableHead>
                      <TableHead>Winner hits</TableHead>
                      <TableHead>Bonus hits</TableHead>
                      <TableHead>Total hits</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {summary.ticketHitComparisons.map((entry) => (
                      <TableRow key={entry.modelKey}>
                        <TableCell className="font-medium">{entry.modelLabel}</TableCell>
                        <TableCell>{entry.foldCount}</TableCell>
                        <TableCell>{format(entry.meanWinningNumberHits, 2)} / 6</TableCell>
                        <TableCell>{format(entry.meanBonusHits, 2)}</TableCell>
                        <TableCell className="font-semibold">{format(entry.meanTotalHits, 2)} / 6</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <details className="rounded-md border border-white/5">
                <summary className="cursor-pointer px-3 py-2 text-xs font-semibold">
                  Show per-fold model and baseline hits
                </summary>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Target</TableHead>
                        <TableHead>Ticket source</TableHead>
                        <TableHead>Six picks</TableHead>
                        <TableHead>Winner hits</TableHead>
                        <TableHead>Bonus hit</TableHead>
                        <TableHead>Total</TableHead>
                        <TableHead>Filters</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.folds.flatMap((fold) => [
                        ...fold.tickets
                          .filter((ticket) => ticket.ticketKind === "model")
                          .map((ticket) => (
                            <TableRow key={`${fold.targetDrawDate}-${ticket.modelKey}`}>
                              <TableCell className="whitespace-nowrap font-mono text-xs">{fold.targetDrawDate}</TableCell>
                              <TableCell>{ticket.modelLabel}</TableCell>
                              <TableCell className="whitespace-nowrap font-mono text-xs">{ticket.numbers.join(" · ")}</TableCell>
                              <TableCell>{ticket.winningNumberHits} / 6</TableCell>
                              <TableCell>{ticket.bonusHit ? "Yes" : "No"}</TableCell>
                              <TableCell>{ticket.realizedHits} / 6</TableCell>
                              <TableCell>{ticket.filterStatus}</TableCell>
                            </TableRow>
                          )),
                        <TableRow key={`${fold.targetDrawDate}-random-baseline`}>
                          <TableCell className="whitespace-nowrap font-mono text-xs">{fold.targetDrawDate}</TableCell>
                          <TableCell>Matched random baseline</TableCell>
                          <TableCell className="whitespace-nowrap font-mono text-xs">{fold.randomBaseline.numbers.join(" · ")}</TableCell>
                          <TableCell>{fold.randomBaseline.winningNumberHits} / 6</TableCell>
                          <TableCell>{fold.randomBaseline.bonusHit ? "Yes" : "No"}</TableCell>
                          <TableCell>{fold.randomBaseline.realizedHits} / 6</TableCell>
                          <TableCell>{fold.randomBaseline.filterStatus}</TableCell>
                        </TableRow>,
                      ])}
                    </TableBody>
                  </Table>
                </div>
              </details>
            </div>

            <div className="overflow-hidden rounded-lg border border-white/5">
              <div className="border-b border-white/5 px-3 py-2">
                <h3 className="text-sm font-semibold">Fold-by-fold results</h3>
              </div>
              <div className="overflow-x-auto">
                <Table>
                  <TableCaption>
                    {summary.folds} next-draw forecasts; each cutoff uses only earlier-or-current history.
                  </TableCaption>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Target</TableHead>
                      <TableHead>Training</TableHead>
                      <TableHead>Actual draw</TableHead>
                      <TableHead>Markov JSD</TableHead>
                      <TableHead>HMM state</TableHead>
                      <TableHead>RF MAE</TableHead>
                      <TableHead>NN MAE</TableHead>
                      <TableHead>RF/NN overlap</TableHead>
                      <TableHead>Selected ticket</TableHead>
                      <TableHead>Hits</TableHead>
                      <TableHead>Sum gap</TableHead>
                      <TableHead>Filter</TableHead>
                      <TableHead>Raw score</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.folds.map((fold) => (
                      <TableRow key={`${fold.trainingCutoffDate}-${fold.targetDrawDate}`}>
                        <TableCell className="whitespace-nowrap font-mono text-xs">{fold.targetDrawDate}</TableCell>
                        <TableCell className="whitespace-nowrap text-xs">
                          {fold.trainingDrawCount} through {fold.trainingCutoffDate}
                        </TableCell>
                        <TableCell className="whitespace-nowrap font-mono text-xs">
                          {fold.actualNumbers.join(" · ")}{fold.actualBonus === null ? "" : ` + bonus ${fold.actualBonus}`}
                        </TableCell>
                        <TableCell>{fold.markovJensenShannonBits.toFixed(3)}</TableCell>
                        <TableCell>
                          {fold.hmmPredictedState} → {fold.hmmRealizedState}
                          <span className="sr-only">{fold.hmmStateAgreed ? ", matched" : ", did not match"}</span>
                        </TableCell>
                        <TableCell>{fold.rfMeanAbsoluteError.toFixed(2)}</TableCell>
                        <TableCell>{fold.nnMeanAbsoluteError.toFixed(2)}</TableCell>
                        <TableCell>{fold.rfNnSharedNumberCount}/6</TableCell>
                        <TableCell className="whitespace-nowrap font-mono text-xs">
                          {fold.selectedTicket.numbers.join(" · ")}
                        </TableCell>
                        <TableCell>{fold.selectedTicket.realizedHits}/6
                          {fold.selectedTicket.bonusHit ? " (bonus)" : ""}
                        </TableCell>
                        <TableCell>{fold.selectedTicket.absoluteSumDifference}</TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={fold.selectedTicket.filterStatus === "passed"
                              ? "border-emerald-500/30 text-emerald-300"
                              : "border-amber-500/30 text-amber-200"}
                          >
                            {fold.selectedTicket.filterStatus}
                          </Badge>
                        </TableCell>
                        <TableCell>{fold.selectedTicket.rawEnsembleScore.toFixed(2)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function Metric({
  label,
  value,
  note,
  icon = false,
}: {
  label: string;
  value: string;
  note: string;
  icon?: boolean;
}) {
  return (
    <div className="min-w-0 rounded-lg border border-white/5 bg-background/30 p-3">
      <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        {icon && <ShieldCheck className="h-3 w-3 text-primary" aria-hidden="true" />}
        {label}
      </div>
      <p className="mt-1 truncate font-mono text-lg font-semibold text-foreground">{value}</p>
      <p className="mt-1 text-[11px] leading-snug text-muted-foreground">{note}</p>
    </div>
  );
}

function format(value: number | null, digits: number): string {
  return value === null || !Number.isFinite(value) ? "—" : value.toFixed(digits);
}

function percent(value: number | null): string {
  return value === null || !Number.isFinite(value) ? "—" : `${(value * 100).toFixed(1)}%`;
}

function formatCorrelation(value: number | null): string {
  return value === null || !Number.isFinite(value) ? "n/a" : value.toFixed(2);
}
