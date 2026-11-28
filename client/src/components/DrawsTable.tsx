import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { motion } from "framer-motion";
import { formatDrawDate } from "@/lib/draw-date";

// Need to match the type from the API
interface Draw {
  id: number;
  drawDate: string;
  winningNumbers: number[];
  bonus: number | null;
  extra: number | null;
}

interface DrawsTableProps {
  draws: Draw[];
  isLoading: boolean;
  compact?: boolean;
  emptyMessage?: string;
}

export function DrawsTable({ draws, isLoading, compact = false, emptyMessage = "No historical data found. Sync to populate." }: DrawsTableProps) {
  if (isLoading) {
    return (
      <div className="space-y-3 p-4">
        {[...Array(5)].map((_, i) => (
          <div key={i} className="h-12 w-full bg-secondary/50 rounded animate-pulse" />
        ))}
      </div>
    );
  }

  return (
    <ScrollArea className={compact ? "w-full rounded-md border border-border/50 bg-card/30" : "max-h-[760px] w-full rounded-md border border-border/50 bg-card/30"}>
      <Table>
        <TableHeader className="bg-secondary/50 sticky top-0 backdrop-blur-sm z-10">
          <TableRow className="border-border/50 hover:bg-transparent">
            <TableHead className="w-[100px] font-mono text-primary">Date</TableHead>
            <TableHead className="font-mono text-primary">Winning Numbers</TableHead>
            <TableHead className="w-[60px] font-mono text-primary text-right">Bonus</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {draws.map((draw, i) => (
            <motion.tr 
              key={draw.id}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.05, duration: 0.3 }}
              className="border-border/50 hover:bg-secondary/30 transition-colors group"
            >
              <TableCell className="font-mono text-xs text-muted-foreground group-hover:text-foreground transition-colors">
                {formatDrawDate(draw.drawDate)}
              </TableCell>
              <TableCell>
                <div className="flex flex-wrap gap-1.5">
                  {draw.winningNumbers.map((num) => (
                    <Badge 
                      key={num} 
                      variant="outline" 
                      className="w-7 h-7 flex items-center justify-center p-0 rounded-full bg-background border-primary/20 text-xs font-mono hover:bg-primary hover:text-primary-foreground hover:border-primary transition-all"
                    >
                      {num}
                    </Badge>
                  ))}
                </div>
              </TableCell>
              <TableCell className="text-right">
                {draw.bonus && (
                  <Badge 
                    variant="secondary"
                    className="w-7 h-7 flex items-center justify-center p-0 rounded-full bg-accent/10 text-accent border-accent/20"
                  >
                    {draw.bonus}
                  </Badge>
                )}
              </TableCell>
            </motion.tr>
          ))}
          {!isLoading && draws.length === 0 && (
            <TableRow>
              <TableCell colSpan={3} className="h-24 text-center text-muted-foreground">
                {emptyMessage}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </ScrollArea>
  );
}
