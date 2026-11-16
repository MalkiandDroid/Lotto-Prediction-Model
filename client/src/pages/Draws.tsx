import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useDraws, useDrawStats, useSyncDraws } from "@/hooks/use-lotto";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DrawsTable } from "@/components/DrawsTable";
import { HeatmapGrid } from "@/components/HeatmapGrid";
import { PageHeading } from "@/components/PageHeading";
import { StatsChart } from "@/components/StatsChart";

export default function Draws() {
  const { toast } = useToast();
  const [syncError, setSyncError] = useState("");
  const draws = useDraws(100);
  const stats = useDrawStats();
  const syncMutation = useSyncDraws();
  const sync = () => {
    setSyncError("");
    syncMutation.mutate(undefined, {
      onSuccess: (result) => toast({ title: "Draw data synchronized", description: result.message }),
      onError: (error) => {
        setSyncError(error.message);
        toast({ variant: "destructive", title: "Sync failed", description: error.message });
      },
    });
  };
  return <div>
    <PageHeading eyebrow="Source data" title="Draw records" description="Browse the synced historical draw list and inspect event frequencies derived from the same record set." action={<Button variant="outline" onClick={sync} disabled={syncMutation.isPending} className="h-11"><RefreshCw className={`mr-2 h-4 w-4 ${syncMutation.isPending ? "animate-spin" : ""}`} />{syncMutation.isPending ? "Syncing data…" : "Sync draw data"}</Button>} />
    {syncError && <p role="alert" className="mb-4 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{syncError}</p>}
    {draws.error && <p role="alert" className="mb-4 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">Could not load draw records. <button className="underline" onClick={() => void draws.refetch()}>Retry</button></p>}
    <Card className="glass-panel">
      <CardHeader className="border-b border-border/70 py-4"><CardTitle className="text-base">Historical draw list <span className="ml-2 font-mono text-xs font-normal text-muted-foreground">{draws.data?.length ?? 0} shown · up to 100</span></CardTitle></CardHeader>
      <CardContent className="p-4"><DrawsTable draws={draws.data ?? []} isLoading={draws.isLoading} /></CardContent>
    </Card>
    <section className="mt-7">
      <div className="mb-4"><p className="font-mono text-[10px] uppercase tracking-[.16em] text-muted-foreground">Descriptive statistics</p><h2 className="mt-1 text-xl font-bold">Number frequency</h2></div>
      {stats.error ? <Card className="glass-panel"><CardContent className="p-5 text-sm text-muted-foreground">Frequency data could not be loaded. <button className="text-primary underline" onClick={() => void stats.refetch()}>Retry</button></CardContent></Card> :
        <div className="grid gap-5 xl:grid-cols-[1.15fr_.85fr]"><div className="min-h-[330px]"><StatsChart data={stats.data?.frequencies ?? []} isLoading={stats.isLoading} /></div><HeatmapGrid data={stats.data?.frequencies ?? []} isLoading={stats.isLoading} /></div>}
      {stats.data && <p className="mt-3 text-xs text-muted-foreground">Frequency totals reflect {stats.data.totalDraws.toLocaleString()} draw records. They summarize observed history and do not indicate future likelihood.</p>}
    </section>
  </div>;
}
