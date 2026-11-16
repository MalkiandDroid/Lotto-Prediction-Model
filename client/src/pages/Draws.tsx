import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useDraws, useDrawStats, useSyncDraws } from "@/hooks/use-lotto";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DrawsTable } from "@/components/DrawsTable";
import { HeatmapGrid } from "@/components/HeatmapGrid";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeading } from "@/components/PageHeading";
import { StatsChart } from "@/components/StatsChart";

export default function Draws() {
  const { toast } = useToast();
  const [syncError, setSyncError] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [numberFilter, setNumberFilter] = useState("");
  const draws = useDraws(100);
  const stats = useDrawStats();
  const syncMutation = useSyncDraws();
  const dateRangeInvalid = Boolean(startDate && endDate && startDate > endDate);
  const selectedNumber = numberFilter === "" ? null : Number(numberFilter);
  const filteredDraws = (draws.data ?? []).filter((draw) => {
    const drawDate = draw.drawDate.slice(0, 10);
    if (dateRangeInvalid) return false;
    if (startDate && drawDate < startDate) return false;
    if (endDate && drawDate > endDate) return false;
    if (selectedNumber !== null) {
      if (!Number.isInteger(selectedNumber) || selectedNumber < 1 || selectedNumber > 59) return false;
      if (!draw.winningNumbers.includes(selectedNumber) && draw.bonus !== selectedNumber) return false;
    }
    return true;
  });
  const clearFilters = () => {
    setStartDate("");
    setEndDate("");
    setNumberFilter("");
  };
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
      <CardHeader className="border-b border-border/70 py-4">
        <CardTitle className="text-base">
          Historical draw list{" "}
          <span className="ml-2 font-mono text-xs font-normal text-muted-foreground" aria-live="polite">
            {filteredDraws.length} of {draws.data?.length ?? 0} shown · up to 100
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 p-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="draw-start-date">From date</Label>
            <Input id="draw-start-date" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="draw-end-date">To date</Label>
            <Input id="draw-end-date" type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="draw-number-filter">Winning or bonus number</Label>
            <Input
              id="draw-number-filter"
              type="number"
              min={1}
              max={59}
              step={1}
              inputMode="numeric"
              placeholder="1–59"
              value={numberFilter}
              onChange={(event) => setNumberFilter(event.target.value)}
            />
          </div>
        </div>
        {dateRangeInvalid && <p role="alert" className="text-sm text-destructive">The start date must be on or before the end date.</p>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">Date range is inclusive. Number search includes winning and bonus numbers.</p>
          {(startDate || endDate || numberFilter) && <Button type="button" variant="ghost" className="min-h-11" onClick={clearFilters}>Clear filters</Button>}
        </div>
        <DrawsTable
          draws={filteredDraws}
          isLoading={draws.isLoading}
          emptyMessage={draws.data?.length ? "No draws match these filters." : undefined}
        />
      </CardContent>
    </Card>
    <section className="mt-7">
      <div className="mb-4"><p className="font-mono text-[10px] uppercase tracking-[.16em] text-muted-foreground">Descriptive statistics</p><h2 className="mt-1 text-xl font-bold">Number frequency</h2></div>
      {stats.error ? <Card className="glass-panel"><CardContent className="p-5 text-sm text-muted-foreground">Frequency data could not be loaded. <button className="text-primary underline" onClick={() => void stats.refetch()}>Retry</button></CardContent></Card> :
        <div className="grid gap-5 xl:grid-cols-[1.15fr_.85fr]"><div className="min-h-[330px]"><StatsChart data={stats.data?.frequencies ?? []} isLoading={stats.isLoading} /></div><HeatmapGrid data={stats.data?.frequencies ?? []} isLoading={stats.isLoading} /></div>}
      {stats.data && <p className="mt-3 text-xs text-muted-foreground">Frequency totals reflect {stats.data.totalDraws.toLocaleString()} draw records. They summarize observed history and do not indicate future likelihood.</p>}
    </section>
  </div>;
}
