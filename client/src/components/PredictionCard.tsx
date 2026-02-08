import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { motion } from "framer-motion";
import { Sparkles, BrainCircuit } from "lucide-react";

interface PredictionProps {
  numbers: number[];
  score: number;
  reasoning: string[];
  index: number;
}

export function PredictionCard({ numbers, score, reasoning, index }: PredictionProps) {
  // Sort numbers for display
  const sortedNumbers = [...numbers].sort((a, b) => a - b);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.1, duration: 0.4 }}
    >
      <Card className="glass-panel border-primary/20 hover:border-primary/50 transition-all duration-300 group overflow-hidden relative">
        {/* Decorative background glow */}
        <div className="absolute -top-10 -right-10 w-24 h-24 bg-primary/10 blur-3xl rounded-full group-hover:bg-primary/20 transition-all" />
        
        <CardContent className="p-6">
          <div className="flex items-start justify-between mb-4">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-primary/10 text-primary">
                <BrainCircuit className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-display font-bold text-lg">Ensemble #{index + 1}</h4>
                <p className="text-xs text-muted-foreground font-mono">Markov-Viterbi Model</p>
              </div>
            </div>
            <div className="flex flex-col items-end">
              <span className="text-xs text-muted-foreground uppercase tracking-wider font-bold mb-1">Confidence</span>
              <div className="flex items-center gap-1">
                <span className="text-2xl font-bold text-accent font-display">{score}%</span>
                <Sparkles className="w-4 h-4 text-accent" />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 justify-center mb-6 py-4 bg-background/30 rounded-xl border border-white/5">
            {sortedNumbers.map((num) => (
              <div 
                key={num}
                className="w-10 h-10 rounded-full flex items-center justify-center bg-gradient-to-br from-primary to-primary/60 text-primary-foreground font-bold shadow-lg shadow-primary/20 text-sm font-mono"
              >
                {num}
              </div>
            ))}
          </div>

          <div className="space-y-2">
            <p className="text-xs text-muted-foreground font-bold uppercase tracking-wider">Analysis Factors</p>
            <div className="flex flex-wrap gap-1.5">
              {reasoning.map((reason, i) => (
                <Badge 
                  key={i} 
                  variant="outline" 
                  className="bg-secondary/40 border-white/10 text-xs font-normal text-slate-300"
                >
                  {reason}
                </Badge>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}
