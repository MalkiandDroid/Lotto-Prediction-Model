import { useMemo } from "react";
import { useGeneratePrediction, usePredictions } from "@/hooks/use-lotto";
import { useToast } from "@/hooks/use-toast";
import type { PredictionResponse } from "@shared/routes";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PredictionCard } from "@/components/PredictionCard";
import { PageHeading } from "@/components/PageHeading";
import { WandSparkles } from "lucide-react";

export default function Predictions() {
  const { toast } = useToast();
  const generator = useGeneratePrediction();
  const history = usePredictions();
  const tickets = (generator.data ?? []) as PredictionResponse;
  const modelTickets = useMemo(() => tickets.filter((ticket) => ticket.ticketKind === "model"), [tickets]);
  const ensembleTickets = useMemo(() => tickets.filter((ticket) => ticket.ticketKind === "ensemble"), [tickets]);
  const generate = () => generator.mutate(undefined, { onError: (error) => toast({ variant: "destructive", title: "Prediction failed", description: error.message }) });
  return <div>
    <PageHeading eyebrow="Model workbench" title="Prediction experiments" description="Inspect the seven independent model tickets and three ensemble tickets produced by the existing generator. Relative scores describe the model ranking only; they are not probabilities or assurances of a result." action={<Button onClick={generate} disabled={generator.isPending} className="h-11 px-5"><WandSparkles className="mr-2 h-4 w-4" />{generator.isPending ? "Generating tickets…" : "Generate prediction"}</Button>} />
    {generator.error instanceof Error && <p role="alert" className="mb-5 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{generator.error.message}</p>}
    {!generator.data && !generator.isPending && <Card className="glass-panel mb-7 border-dashed"><CardContent className="p-6 sm:p-8"><p className="font-mono text-[10px] uppercase tracking-[.16em] text-primary">Ready when you are</p><h2 className="mt-2 text-xl font-bold">No new experiment run in this session</h2><p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">Generate a run to inspect its model and combined tickets. This action runs the existing prediction pipeline and stores history according to its current behavior.</p></CardContent></Card>}
    {generator.isPending && <div className="mb-7 grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-label="Generating prediction tickets">{Array.from({ length: 6 }, (_, i) => <div key={i} className="h-64 animate-pulse rounded-xl border border-border bg-secondary/40" />)}</div>}
    {!!tickets.length && <>
      <section aria-labelledby="model-tickets-heading" className="mb-8">
        <div className="mb-4 flex items-baseline justify-between gap-3"><div><p className="font-mono text-[10px] uppercase tracking-[.16em] text-muted-foreground">Independent systems</p><h2 id="model-tickets-heading" className="mt-1 text-xl font-bold">Model tickets <span className="font-mono text-sm font-normal text-muted-foreground">{modelTickets.length}</span></h2></div></div>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{modelTickets.map((ticket, index) => <PredictionCard key={`${ticket.modelKey}-${index}`} index={index} numbers={ticket.numbers} score={ticket.score} modelLabel={ticket.modelLabel} ticketKind={ticket.ticketKind} reasoning={ticket.reasoning} details={ticket.details} />)}</div>
      </section>
      <section aria-labelledby="ensemble-tickets-heading" className="mb-8">
        <div className="mb-4"><p className="font-mono text-[10px] uppercase tracking-[.16em] text-muted-foreground">Combined ranking</p><h2 id="ensemble-tickets-heading" className="mt-1 text-xl font-bold">Ensemble tickets <span className="font-mono text-sm font-normal text-muted-foreground">{ensembleTickets.length}</span></h2></div>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{ensembleTickets.map((ticket, index) => <PredictionCard key={`${ticket.modelKey}-${index}`} index={index} numbers={ticket.numbers} score={ticket.score} modelLabel={ticket.modelLabel} ticketKind={ticket.ticketKind} reasoning={ticket.reasoning} details={ticket.details} />)}</div>
      </section>
    </>}
    <section aria-labelledby="prediction-history-heading" className="border-t border-border/70 pt-6">
      <div className="mb-4"><p className="font-mono text-[10px] uppercase tracking-[.16em] text-muted-foreground">Stored runs</p><h2 id="prediction-history-heading" className="mt-1 text-xl font-bold">Prediction history</h2></div>
      {history.isLoading ? <div className="space-y-2">{[0, 1, 2].map((item) => <div key={item} className="h-16 animate-pulse rounded-lg bg-secondary/40" />)}</div> :
        history.error ? <p role="alert" className="text-sm text-destructive">Saved prediction history could not be loaded. <button onClick={() => void history.refetch()} className="underline">Retry</button></p> :
        !history.data?.length ? <Card className="glass-panel border-dashed"><CardContent className="p-5 text-sm text-muted-foreground">No saved prediction runs are available.</CardContent></Card> :
        <div className="space-y-2">{history.data.map((record) => <article key={record.id} className="flex flex-col gap-3 rounded-lg border border-border/70 bg-card/70 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div><p className="font-semibold">{record.method}</p><p className="mt-1 font-mono text-xs text-muted-foreground">{record.generatedAt ? new Date(record.generatedAt).toLocaleString() : "Date unavailable"}</p></div>
          <div className="flex flex-wrap items-center gap-2"><span className="font-mono text-sm">{record.numbers.join(" · ")}</span><span className="rounded-md bg-secondary px-2 py-1 text-xs text-muted-foreground">Score {record.confidenceScore ?? "—"}</span><span className="rounded-md bg-secondary px-2 py-1 text-xs text-muted-foreground">{record.actualMatchCount ?? 0} recorded hits</span></div>
        </article>)}</div>}
    </section>
  </div>;
}
