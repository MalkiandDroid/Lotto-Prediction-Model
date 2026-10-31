import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { motion } from "framer-motion";

interface FrequencyData {
  number: number;
  frequency: number;
  winningFrequency: number;
  bonusFrequency: number;
  lastDrawn: string | null;
}

interface StatsChartProps {
  data: FrequencyData[];
  isLoading?: boolean;
}

export function StatsChart({ data, isLoading }: StatsChartProps) {
  // Sort data by number for the chart
  const sortedData = [...data].sort((a, b) => a.number - b.number);
  
  // Find hot/cold for coloring
  const maxFreq = Math.max(...data.map(d => d.frequency));
  const minFreq = Math.min(...data.map(d => d.frequency));

  const getBarColor = (freq: number) => {
    // Gradient from blue (cold) to accent (hot)
    if (freq === maxFreq) return "hsl(var(--accent))";
    if (freq === minFreq) return "hsl(var(--primary))";
    return "hsl(var(--primary) / 0.6)";
  };

  return (
    <Card className="glass-panel border-border/50 h-full">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <span className="w-2 h-2 rounded-full bg-accent animate-pulse" />
          Event Frequency Distribution
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="h-[300px] w-full">
          {isLoading ? (
            <div className="h-full w-full flex items-center justify-center">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sortedData} margin={{ top: 5, right: 5, bottom: 5, left: -20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis 
                  dataKey="number" 
                  stroke="hsl(var(--muted-foreground))" 
                  fontSize={10} 
                  tickLine={false}
                  axisLine={false}
                  interval={4} // Show every 5th number to avoid clutter
                />
                <YAxis 
                  stroke="hsl(var(--muted-foreground))" 
                  fontSize={10} 
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: 'hsl(var(--card))', 
                    borderColor: 'hsl(var(--border))',
                    borderRadius: '8px',
                    color: 'hsl(var(--foreground))'
                  }}
                  cursor={{ fill: 'hsl(var(--muted) / 0.4)' }}
                />
                <Bar dataKey="frequency" radius={[4, 4, 0, 0]}>
                  {sortedData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={getBarColor(entry.frequency)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
