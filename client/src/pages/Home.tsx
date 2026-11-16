import { Link } from "wouter";
import { ArrowRight, Database, LineChart, Sparkles } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DrawsTable } from "@/components/DrawsTable";
import { HeatmapGrid } from "@/components/HeatmapGrid";
import { PageHeading } from "@/components/PageHeading";
import { StatsChart } from "@/components/StatsChart";
import { useDraws, useDrawStats } from "@/hooks/use-lotto";

export default function Home() {
  const drawsQuery = useDraws(4);
  const statsQuery = useDrawStats();
  return <div>
    <PageHeading eyebrow="Research workspace / NY Lotto" title="Inspect the evidence." description="A shared place to examine draw records and follow model experiments. Historical patterns describe the past; they do not predict or guarantee future outcomes." />
    <section aria-labelledby="latest-draws-heading" className="grid gap-5 lg:grid-cols-[1fr_300px]">
      <Card className="glass-panel overflow-hidden">
        <CardHeader className="flex-row items-center justify-between border-b border-border/70 bg-secondary/20 py-4">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[.16em] text-muted-foreground">Source data</p>
            <CardTitle id="latest-draws-heading" className="mt-1 flex items-center gap-2 text-lg"><Database className="h-4 w-4 text-primary" />Latest four draws</CardTitle>
          </div>
          <Link href="/draws" className="inline-flex min-h-11 items-center gap-2 rounded-md px-3 text-sm text-primary hover:bg-primary/10">All draw records <ArrowRight size={15} /></Link>
        </CardHeader>
        <CardContent className="p-4">
          {drawsQuery.error ? <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">Draw records could not be loaded. <button onClick={() => void drawsQuery.refetch()} className="ml-1 underline">Retry</button></p> :
            <DrawsTable draws={drawsQuery.data ?? []} isLoading={drawsQuery.isLoading} compact />}
        </CardContent>
      </Card>
      <Card className="glass-panel flex flex-col justify-between border-primary/20">
        <CardContent className="p-6">
          <span className="mb-5 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary"><Sparkles size={18} /></span>
          <p className="font-mono text-[10px] uppercase tracking-[.16em] text-muted-foreground">Current workbench</p>
          <h2 className="mt-2 text-xl font-bold">Models are experiments, not advice.</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Review the generated model tickets alongside their reasoning, then inspect the underlying method and historical evaluation.</p>
          <Link href="/predictions" className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90">Open predictions <ArrowRight size={15} /></Link>
        </CardContent>
      </Card>
    </section>
    <section className="mt-7">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div><p className="font-mono text-[10px] uppercase tracking-[.16em] text-muted-foreground">Frequency overview</p><h2 className="mt-1 flex items-center gap-2 text-xl font-bold"><LineChart size={18} className="text-accent" />Draw-event counts</h2></div>
        <p className="max-w-lg text-xs leading-relaxed text-muted-foreground">Counts are summaries of recorded history, not estimates of the next draw.</p>
      </div>
      {statsQuery.error ? <Card className="glass-panel"><CardContent className="p-5 text-sm text-muted-foreground">Frequency summary is unavailable. <button onClick={() => void statsQuery.refetch()} className="text-primary underline">Retry</button></CardContent></Card> :
        <div className="grid gap-5 xl:grid-cols-[1.15fr_.85fr]">
          <div className="min-h-[330px]"><StatsChart data={statsQuery.data?.frequencies ?? []} isLoading={statsQuery.isLoading} /></div>
          <HeatmapGrid data={statsQuery.data?.frequencies ?? []} isLoading={statsQuery.isLoading} />
        </div>}
      {statsQuery.data && <p className="mt-3 text-xs text-muted-foreground">Based on {statsQuery.data.totalDraws.toLocaleString()} draw records · winning and bonus events are included in the event count.</p>}
    </section>
  </div>;
}
