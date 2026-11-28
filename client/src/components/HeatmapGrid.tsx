import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { formatDrawDate } from "@/lib/draw-date";

interface FrequencyData {
  number: number;
  frequency: number;
  winningFrequency: number;
  bonusFrequency: number;
  lastDrawn: string | null;
}

interface HeatmapGridProps {
  data: FrequencyData[];
  isLoading?: boolean;
}

export function HeatmapGrid({ data, isLoading }: HeatmapGridProps) {
  // Create array 1-59
  const numbers = Array.from({ length: 59 }, (_, i) => i + 1);
  
  // Calculate relative intensity for heatmap
  const maxFreq = Math.max(...data.map(d => d.frequency), 1);
  const minFreq = Math.min(...data.map(d => d.frequency), 0);
  
  const getIntensity = (num: number) => {
    const stat = data.find(d => d.number === num);
    if (!stat) return 0;
    
    // Normalize to 0-1 range
    return (stat.frequency - minFreq) / (maxFreq - minFreq);
  };

  const getStat = (num: number) => data.find(d => d.number === num);

  return (
    <Card className="glass-panel border-border/50">
      <CardHeader>
        <CardTitle className="text-lg">Event Frequency Heatmap</CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="grid grid-cols-10 gap-1.5 sm:gap-2" aria-label="Loading event frequency heatmap">
            {numbers.map((number) => <div key={number} className="aspect-square animate-pulse rounded bg-secondary/60" />)}
          </div>
        ) : !data.length ? (
          <div className="flex min-h-64 items-center justify-center rounded-lg border border-dashed border-border text-sm text-muted-foreground">No frequency records available yet.</div>
        ) : (
          <div className="grid grid-cols-10 gap-1.5 sm:gap-2">
            {numbers.map((num) => {
              const intensity = getIntensity(num);
              const stat = getStat(num);
              
              return (
                <Tooltip key={num}>
                  <TooltipTrigger asChild>
                    <div 
                      className={cn(
                        "aspect-square rounded flex items-center justify-center text-xs font-mono transition-all duration-200 cursor-help hover:scale-110",
                        intensity > 0.8 ? "text-background font-bold" : "text-foreground"
                      )}
                      style={{
                        backgroundColor: `hsl(var(--primary) / ${0.1 + (intensity * 0.9)})`,
                        boxShadow: intensity > 0.8 ? '0 0 10px -2px hsl(var(--primary))' : 'none'
                      }}
                    >
                      {num}
                    </div>
                  </TooltipTrigger>
                  <TooltipContent>
                    <div className="text-xs">
                      <p className="font-bold">Number {num}</p>
                      <p>Total events: {stat?.frequency ?? 0}</p>
                      <p>Winning-number events: {stat?.winningFrequency ?? 0}</p>
                      <p>Bonus events: {stat?.bonusFrequency ?? 0}</p>
                      <p className="text-muted-foreground">
                        Last drawn: {stat?.lastDrawn ? formatDrawDate(stat.lastDrawn) : 'Never'}
                      </p>
                    </div>
                  </TooltipContent>
                </Tooltip>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
