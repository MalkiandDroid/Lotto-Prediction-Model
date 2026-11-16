import { useMemo, useState } from "react";
import { AlertCircle, ArrowDownToLine, Check, ChevronDown, Clock3, FlaskConical, RefreshCw, ShieldCheck, Sparkles } from "lucide-react";
import { useFreezeMutationHypothesis, useFrozenMutationHypotheses } from "@/hooks/use-frozen-mutation";
import type { FrozenMutationRecord } from "@shared/frozen-mutation";

type Props = { targetNumber: number };
type OutcomeStatus = FrozenMutationRecord["outcome"]["status"];

const dateLabel = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
};

const dayLabel = (value: string) => {
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(undefined, { dateStyle: "full" }).format(date);
};

const statusStyles: Record<OutcomeStatus, string> = {
  pending: "border-amber-400/25 bg-amber-400/10 text-amber-200",
  evaluated: "border-accent/30 bg-accent/10 text-accent",
  invalidated: "border-destructive/30 bg-destructive/10 text-destructive",
};

function Metric({ label, value }: { label: string; value: string | number }) {
  return <div className="min-w-0 rounded-md border border-border/70 bg-background/45 px-3 py-2">
    <div className="text-[10px] font-semibold uppercase tracking-[0.13em] text-muted-foreground">{label}</div>
    <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-foreground">{value}</div>
  </div>;
}

function NumberSet({ label, values, emphasis = false }: { label: string; values: number[]; emphasis?: boolean }) {
  return <div className="min-w-0">
    <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{label}</p>
    {values.length ? <div className="flex flex-wrap gap-1.5">
      {values.map((number, index) => <span key={`${number}-${index}`} className={`inline-flex h-8 min-w-8 items-center justify-center rounded-md border px-2 font-mono text-xs tabular-nums ${emphasis ? "border-primary/30 bg-primary/10 text-primary" : "border-border/70 bg-secondary/50 text-secondary-foreground"}`}>{String(number).padStart(2, "0")}</span>)}
    </div> : <span className="text-xs text-muted-foreground">No candidates</span>}
  </div>;
}

function ScoreBlock({ label, score }: { label: string; score: Extract<FrozenMutationRecord["outcome"], { status: "evaluated" }>["model"] }) {
  return <div className="rounded-lg border border-border/70 bg-background/35 p-3">
    <p className="mb-2 text-xs font-semibold text-foreground">{label}</p>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
      <Metric label="TP" value={score.truePositives} />
      <Metric label="FP" value={score.falsePositives} />
      <Metric label="FN" value={score.falseNegatives} />
      <Metric label="Precision" value={`${(score.precision * 100).toFixed(1)}%`} />
      <Metric label="Recall" value={`${(score.recall * 100).toFixed(1)}%`} />
    </div>
    <p className="mt-2 text-[11px] text-muted-foreground">Hits: {score.hits.length ? score.hits.join(", ") : "none"}</p>
  </div>;
}

function RecordCard({ record }: { record: FrozenMutationRecord }) {
  const { payload, outcome } = record;
  return <article className="overflow-hidden rounded-xl border border-border/80 bg-card/80 shadow-sm shadow-black/10">
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/70 px-4 py-3.5 sm:px-5">
      <div className="flex min-w-0 items-start gap-3">
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary"><ShieldCheck className="h-4 w-4" /></span>
        <div className="min-w-0">
          <h3 className="text-sm font-semibold">Target <span className="font-mono text-primary">{String(payload.targetNumber).padStart(2, "0")}</span><span className="font-normal text-muted-foreground"> · draw {dayLabel(payload.targetDrawDate)}</span></h3>
          <p className="mt-1 text-xs text-muted-foreground">Frozen {dateLabel(record.frozenAt)} <span className="px-1 text-border">/</span> source cutoff {dayLabel(payload.cutoffDate)}</p>
        </div>
      </div>
      <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] ${statusStyles[outcome.status]}`}>
        {outcome.status === "pending" ? <Clock3 className="h-3 w-3" /> : outcome.status === "evaluated" ? <Check className="h-3 w-3" /> : <AlertCircle className="h-3 w-3" />}
        {outcome.status}
      </span>
    </div>
    <div className="grid gap-4 px-4 py-4 sm:grid-cols-[1fr_auto] sm:px-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <NumberSet label="Frozen mutation candidates" values={payload.candidates} emphasis />
        <NumberSet label="Matched seeded random candidates" values={payload.randomCandidates} />
      </div>
      <div className="flex flex-wrap gap-2 sm:max-w-[290px] sm:justify-end">
        <div className={`rounded-md border px-3 py-2 text-xs ${payload.targetPredicted ? "border-accent/30 bg-accent/10 text-accent" : "border-border bg-secondary/40 text-muted-foreground"}`}>
          Target predicted: <strong>{payload.targetPredicted ? "YES" : "NO"}</strong>
        </div>
        <div className="rounded-md border border-border bg-secondary/40 px-3 py-2 text-xs text-muted-foreground">
          Random predicted: <strong className="text-foreground">{payload.randomTargetPredicted ? "YES" : "NO"}</strong>
        </div>
      </div>
    </div>
    {outcome.status === "pending" && <p className="mx-4 mb-4 rounded-md border border-amber-400/15 bg-amber-400/5 px-3 py-2 text-xs text-muted-foreground sm:mx-5"><Clock3 className="mr-1.5 inline h-3.5 w-3.5 text-amber-200" />Pending evaluation. {outcome.reason}</p>}
    {outcome.status === "invalidated" && <p className="mx-4 mb-4 rounded-md border border-destructive/20 bg-destructive/5 px-3 py-2 text-xs text-destructive sm:mx-5"><AlertCircle className="mr-1.5 inline h-3.5 w-3.5" />Invalidated: {outcome.reason}</p>}
    {outcome.status === "evaluated" && <div className="space-y-3 border-t border-border/70 px-4 py-4 sm:px-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">Evaluated against draw on <strong className="text-foreground">{dayLabel(outcome.outcomeDrawDate)}</strong><span className="ml-2 rounded border border-border/70 px-2 py-1">Target occurred: <strong className="text-foreground">{outcome.targetOccurred ? "YES" : "NO"}</strong></span></p>
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="rounded-md border border-border bg-secondary/40 px-2.5 py-1.5">Target <strong className="font-mono text-foreground">{outcome.targetResult}</strong></span>
          <span className="rounded-md border border-border bg-secondary/40 px-2.5 py-1.5">Random target <strong className="font-mono text-foreground">{outcome.randomTargetResult}</strong></span>
          <span className="rounded-md border border-border bg-secondary/40 px-2.5 py-1.5">Bonus credit <strong className="font-mono text-foreground">{outcome.bonusIncluded ?? "—"}</strong></span>
        </div>
      </div>
      <div className="grid gap-2 lg:grid-cols-2">
        <ScoreBlock label="Full-set mutation model" score={outcome.model} />
        <ScoreBlock label="Matched random baseline" score={outcome.randomBaseline} />
      </div>
    </div>}
    <details className="group border-t border-border/60">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-4 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground sm:px-5">
        <span>Commitment & protocol details</span><ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" />
      </summary>
      <div className="grid gap-4 border-t border-border/50 bg-background/25 px-4 py-4 text-xs sm:grid-cols-2 sm:px-5">
        <div className="space-y-2">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Immutable hashes</p>
          <p className="break-all font-mono leading-relaxed text-foreground/85"><span className="text-muted-foreground">Commitment · </span>{record.commitmentHash}</p>
          <p className="break-all font-mono leading-relaxed text-foreground/85"><span className="text-muted-foreground">Rule · </span>{payload.ruleHash}</p>
        </div>
        <div className="space-y-1.5 text-muted-foreground">
          <p><span className="text-foreground">Rule:</span> {payload.rules.version} · {payload.rules.operator}</p>
          <p><span className="text-foreground">Deltas:</span> {payload.rules.deltas.join(", ") || "none"}</p>
          <p><span className="text-foreground">Representation:</span> {payload.rules.representation}</p>
          <p><span className="text-foreground">Target events:</span> {payload.rules.targetEvents}</p>
          <p><span className="text-foreground">Chain use:</span> {payload.rules.chainUse}</p>
          <p><span className="text-foreground">History:</span> {payload.historyCount} source draws · {payload.historyHash}</p>
          <p><span className="text-foreground">Source draw:</span> #{payload.sourceDraw.id} · {dayLabel(payload.sourceDraw.drawDate)} · {payload.sourceDraw.winningNumbers.join(", ")}{payload.sourceDraw.bonus != null ? ` · bonus ${payload.sourceDraw.bonus}` : ""}</p>
          <p><span className="text-foreground">Random seed:</span> <span className="font-mono">{payload.randomSeed}</span></p>
        </div>
      </div>
    </details>
  </article>;
}

export function FrozenMutationHypotheses({ targetNumber }: Props) {
  const query = useFrozenMutationHypotheses();
  const freeze = useFreezeMutationHypothesis();
  const [filter, setFilter] = useState("all");
  const [actionMessage, setActionMessage] = useState("");
  const [actionIsError, setActionIsError] = useState(false);
  const records = query.data ?? [];
  const visibleRecords = useMemo(() => {
    const latest = [...records].sort((a, b) => new Date(b.frozenAt).getTime() - new Date(a.frozenAt).getTime()).slice(0, 100);
    return filter === "all" ? latest : latest.filter(record => record.payload.targetNumber === Number(filter));
  }, [records, filter]);

  const onFreeze = () => {
    setActionMessage("");
    setActionIsError(false);
    freeze.mutate(targetNumber, {
      onSuccess: record => {
        setActionIsError(false);
        setActionMessage(`Commitment saved for target ${record.payload.targetNumber}; frozen server-side for draw ${record.payload.targetDrawDate}.`);
      },
      onError: error => {
        setActionIsError(true);
        setActionMessage(error instanceof Error ? error.message : "The commitment could not be saved.");
      },
    });
  };

  const refresh = async () => {
    setActionMessage("");
    setActionIsError(false);
    try {
      const result = await query.refetch();
      if (result.error) throw result.error;
      const count = result.data?.length ?? 0;
      setActionIsError(false);
      setActionMessage(`Refresh complete. ${count} ${count === 1 ? "commitment" : "commitments"} available (newest 100 shown).`);
    } catch (error) {
      setActionIsError(true);
      setActionMessage(error instanceof Error ? `Refresh failed: ${error.message}` : "Refresh failed. Try again.");
    }
  };

  return <section aria-label="Frozen mutation hypotheses" className="mb-6 overflow-hidden rounded-xl border border-border/80 bg-card/70 shadow-lg shadow-black/10">
    <div className="scientific-grid border-b border-border/70 px-4 py-4 sm:px-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-accent/25 bg-accent/10 text-accent"><FlaskConical className="h-4 w-4" /></span>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.17em] text-accent">Prospective protocol</p>
            <h2 className="mt-0.5 text-lg font-bold sm:text-xl">Frozen mutation hypotheses</h2>
            <p className="mt-1 max-w-3xl text-xs leading-relaxed text-muted-foreground">Commit to a target before its future draw, then compare the frozen candidates with a seeded random set. No win claims—just an auditable experiment.</p>
          </div>
        </div>
        <button type="button" onClick={() => void refresh()} disabled={query.isFetching} className="inline-flex min-h-10 items-center gap-2 rounded-md border border-border bg-card/80 px-3 text-xs font-semibold text-foreground transition-colors hover:bg-secondary disabled:cursor-wait disabled:opacity-60">
          <RefreshCw className={`h-3.5 w-3.5 ${query.isFetching ? "animate-spin" : ""}`} /> Refresh outcomes
        </button>
      </div>
      <div className="mt-4 grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(240px,0.8fr)]">
        <div className="rounded-lg border border-primary/20 bg-primary/5 p-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-foreground"><ArrowDownToLine className="h-3.5 w-3.5 text-primary" />Freeze selected target <span className="font-mono text-primary">{String(targetNumber).padStart(2, "0")}</span></div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">Creates a server-timestamped, immutable commitment for a future scheduled draw. Same-day freezes are blocked; the server selects the next Wednesday or Saturday using the latest completed source draw.</p>
          <button type="button" onClick={onFreeze} disabled={freeze.isPending} className="mt-3 inline-flex min-h-10 items-center justify-center gap-2 rounded-md bg-primary px-3.5 text-xs font-bold text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-wait disabled:opacity-55">
            {freeze.isPending ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />}
            {freeze.isPending ? "Saving commitment…" : "Freeze target for future draw"}
          </button>
          {actionMessage && <p role={actionIsError ? "alert" : "status"} className={`mt-2 text-xs leading-relaxed ${actionIsError ? "text-destructive" : "text-accent"}`}>{actionMessage}</p>}
        </div>
        <div className="rounded-lg border border-border/70 bg-background/35 p-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-foreground"><Sparkles className="h-3.5 w-3.5 text-accent" />Protocol guardrails</div>
          <ul className="mt-2 space-y-1.5 text-[11px] leading-relaxed text-muted-foreground">
            <li>Winner windows and separate bonus whole-number mutations; no bonus boundary.</li>
            <li>Chains are descriptive only—not a selection condition in this frozen protocol.</li>
            <li>Historical replay is not prospective. Server-timestamped commitments cannot be edited here.</li>
            <li>Exploratory tests are not statistical validation.</li>
          </ul>
        </div>
      </div>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 px-4 py-3 sm:px-5">
      <div>
        <h3 className="text-sm font-semibold">Commitment ledger <span className="ml-1 font-mono text-xs font-normal text-muted-foreground">latest 100</span></h3>
        <p className="mt-0.5 text-[11px] text-muted-foreground">Frozen records and evaluation against their target draw.</p>
      </div>
      <label className="flex items-center gap-2 text-xs text-muted-foreground">
        Target filter
        <select aria-label="Filter by target number" value={filter} onChange={event => setFilter(event.target.value)} className="min-h-10 rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground">
          <option value="all">All targets</option>
          {[...new Set(records.map(record => record.payload.targetNumber))].sort((a, b) => a - b).map(number => <option key={number} value={number}>{String(number).padStart(2, "0")}</option>)}
        </select>
      </label>
    </div>
    <div className="space-y-3 p-3 sm:p-4">
      {query.isLoading && <div className="space-y-3" aria-label="Loading frozen commitments">
        {[0, 1].map(item => <div key={item} className="animate-pulse rounded-xl border border-border/70 bg-card/60 p-4"><div className="h-4 w-44 rounded bg-secondary" /><div className="mt-4 flex gap-2">{[0, 1, 2, 3, 4].map(chip => <span key={chip} className="h-8 w-9 rounded bg-secondary" />)}</div><div className="mt-4 h-3 w-2/3 rounded bg-secondary/70" /></div>)}
      </div>}
      {query.error && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/25 bg-destructive/5 p-4">
        <div className="flex items-start gap-2.5 text-sm text-destructive"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><span>Frozen commitments could not be loaded. {query.error instanceof Error ? query.error.message : "Check the connection and retry."}</span></div>
        <button type="button" onClick={() => void query.refetch()} className="min-h-10 rounded-md border border-destructive/30 px-3 text-xs font-semibold text-destructive hover:bg-destructive/10">Retry loading</button>
      </div>}
      {!query.isLoading && !query.error && visibleRecords.length === 0 && <div className="rounded-xl border border-dashed border-border bg-background/25 px-5 py-8 text-center">
        <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border border-accent/20 bg-accent/5 text-accent"><FlaskConical className="h-4 w-4" /></span>
        <p className="mt-3 text-sm font-semibold">{records.length ? "No commitments for this target" : "No frozen commitments yet"}</p>
        <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-muted-foreground">{records.length ? "Choose another target or switch the filter to All targets." : "When you are ready to test prospectively, freeze the selected target above. The server will reject a same-day commitment."}</p>
      </div>}
      {!query.isLoading && visibleRecords.map(record => <RecordCard key={record.id} record={record} />)}
    </div>
  </section>;
}
