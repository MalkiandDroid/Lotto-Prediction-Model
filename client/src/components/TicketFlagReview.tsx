import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { TicketReviewResponse } from "@shared/routes";

type ReviewRecord = TicketReviewResponse[number];

interface TicketFlagReviewProps {
  records: ReviewRecord[];
  isLoading: boolean;
  error?: string;
}

function formatTimestamp(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export function TicketFlagReview({ records, isLoading, error }: TicketFlagReviewProps) {
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-display text-2xl font-bold">Pattern review history</h2>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            Saved model and ensemble tickets are matched to the first later draw after their cutoff.
            Flags are advisory; historical recurrence is descriptive, not a change to lottery odds.
          </p>
        </div>
        <Badge variant="outline" className="border-primary/30">
          Latest {records.length} saved tickets
        </Badge>
      </div>

      {isLoading ? (
        <div className="grid gap-3 md:grid-cols-2">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="h-40 animate-pulse rounded-xl bg-secondary/30" />
          ))}
        </div>
      ) : error ? (
        <Card className="border-rose-400/30 bg-rose-400/5">
          <CardContent className="p-5 text-sm text-rose-200">{error}</CardContent>
        </Card>
      ) : records.length === 0 ? (
        <Card className="glass-panel border-border/50">
          <CardContent className="p-8 text-center text-sm text-muted-foreground">
            No saved ticket reviews yet. Generate predictions to start a timestamped review history.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {records.map((record) => {
            const rareMetrics = record.historicalRarity.filter((metric) => metric.isRare);
            const notableOutcome = record.randomBaselineTailProbability !== null
              && record.randomBaselineTailProbability <= 0.05;
            return (
              <Card key={record.id} className="glass-panel border-border/50">
                <CardContent className="space-y-3 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-display text-lg font-bold">{record.modelLabel}</h3>
                      <p className="text-xs text-muted-foreground">
                        {record.ticketKind === "model" ? "Model-only ticket" : "Ensemble ticket"} · generated {formatTimestamp(record.generatedAt)}
                      </p>
                    </div>
                    <Badge variant="outline" className="font-mono">
                      score {record.score}%
                    </Badge>
                  </div>

                  <div className="flex flex-wrap gap-2" aria-label="Ticket picks">
                    {[...record.numbers].sort((a, b) => a - b).map((number) => (
                      <span
                        key={number}
                        className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/15 font-mono text-sm font-bold text-primary"
                      >
                        {number}
                      </span>
                    ))}
                  </div>

                  <p className="text-xs text-muted-foreground">
                    Data cutoff: <span className="font-mono text-foreground">{record.historyCutoffDate}</span>
                  </p>

                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant="outline" className="border-amber-400/30 text-amber-100">
                      {record.structuralFlags.length} structural
                    </Badge>
                    <Badge variant="outline" className="border-amber-400/30 text-amber-100">
                      {rareMetrics.length} historical rarity
                    </Badge>
                    <Badge variant="outline" className="border-sky-400/30 text-sky-100">
                      {record.modelAgreement.length} agreement
                    </Badge>
                  </div>

                  {record.structuralFlags.length > 0 && (
                    <ul className="space-y-1 border-l-2 border-amber-400/30 pl-3 text-xs">
                      {record.structuralFlags.map((flag) => (
                        <li key={flag.id}>
                          <span className="font-semibold">{flag.label}:</span> {flag.detail}
                        </li>
                      ))}
                    </ul>
                  )}

                  {rareMetrics.length > 0 && (
                    <p className="text-xs text-muted-foreground">
                      Rare in the prior sample: {rareMetrics.map((metric) =>
                        `${metric.label}=${metric.candidateValue} (${metric.occurrenceCount}/${metric.sampleSize})`,
                      ).join("; ")}
                    </p>
                  )}

                  <div className="rounded-lg border border-white/10 bg-background/30 p-3">
                    {record.outcomeDrawDate === null ? (
                      <p className="text-sm text-muted-foreground">Awaiting the next synced draw after this cutoff.</p>
                    ) : (
                      <>
                        <p className="text-sm font-semibold">
                          Outcome {record.outcomeDrawDate}: {record.winningHits} winner hit
                          {record.winningHits === 1 ? "" : "s"}
                          {" + "}{record.bonusHit ? "1" : "0"} bonus hit
                          {" = "}{record.totalEventHits}/6 total hits
                        </p>
                        {record.randomBaselineTailProbability !== null && (
                          <p className="mt-1 text-xs text-muted-foreground">
                            Uniform-draw baseline chance of at least this many hits:{" "}
                            {(record.randomBaselineTailProbability * 100).toFixed(3)}%
                          </p>
                        )}
                        {notableOutcome && (
                          <Badge className="mt-2 border border-emerald-300/30 bg-emerald-400/10 text-emerald-100">
                            Unusual realized hit count — review as a candidate signal
                          </Badge>
                        )}
                      </>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </section>
  );
}
