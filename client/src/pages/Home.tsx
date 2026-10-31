import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { RefreshCw, Database, Wand2, BarChart2 } from "lucide-react";
import {
  useDraws,
  useDrawStats,
  useDigitMutationDiagnostics,
  useDigitPredecessorAudit,
  useSyncDraws,
  useGeneratePrediction,
  useTicketReviews,
} from "@/hooks/use-lotto";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { DrawsTable } from "@/components/DrawsTable";
import { StatsChart } from "@/components/StatsChart";
import { HeatmapGrid } from "@/components/HeatmapGrid";
import { PredictionCard } from "@/components/PredictionCard";
import { DigitMutationDiagnostics } from "@/components/DigitMutationDiagnostics";
import { DigitPredecessorAudit } from "@/components/DigitPredecessorAudit";
import { WalkForwardEvaluation } from "@/components/WalkForwardEvaluation";
import { TicketFlagReview } from "@/components/TicketFlagReview";
import { Separator } from "@/components/ui/separator";

export default function Home() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState("predictions");

  // Data Hooks
  const { data: draws = [], isLoading: drawsLoading, refetch: refetchDraws } = useDraws();
  const { data: stats, isLoading: statsLoading } = useDrawStats();
  const { data: digitDiagnostics, isLoading: digitDiagnosticsLoading } = useDigitMutationDiagnostics();
  const {
    data: ticketReviewRecords = [],
    isLoading: ticketReviewsLoading,
    error: ticketReviewsError,
  } = useTicketReviews();
  const [targetNumber, setTargetNumber] = useState(31);
  const {
    data: predecessorAudit,
    isLoading: predecessorAuditLoading,
    error: predecessorAuditError,
  } = useDigitPredecessorAudit(targetNumber);
  
  // Mutations
  const { mutate: sync, isPending: isSyncing } = useSyncDraws();
  const { mutate: generate, isPending: isGenerating, data: predictions } = useGeneratePrediction();

  // Handlers
  const handleSync = () => {
    sync(undefined, {
      onSuccess: (data) => {
        toast({
          title: "Sync Complete",
          description: data.message,
        });
        refetchDraws();
      },
      onError: (err) => {
        toast({
          variant: "destructive",
          title: "Sync Failed",
          description: err.message,
        });
      }
    });
  };

  const handleGenerate = () => {
    setActiveTab("predictions");
    generate(undefined, {
      onError: (err) => {
        toast({
          variant: "destructive",
          title: "Prediction Failed",
          description: err.message,
        });
      }
    });
  };

  return (
    <div className="min-h-screen bg-background scientific-grid text-foreground p-4 md:p-8 flex flex-col gap-6">
      
      {/* Header Section */}
      <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 pb-6 border-b border-border/40">
        <div>
          <motion.div 
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            className="flex items-center gap-3 mb-2"
          >
            <div className="p-2.5 bg-primary/20 rounded-xl">
              <Database className="w-6 h-6 text-primary" />
            </div>
            <h1 className="text-3xl font-display font-bold bg-clip-text text-transparent bg-gradient-to-r from-white to-white/60">
              NY Lotto 6/59 Ensemble
            </h1>
          </motion.div>
          <p className="text-muted-foreground max-w-md font-mono text-sm">
            A reproducible research console for the Markov · Viterbi HMM · sum · RF · NN · digit mutation ensemble.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button 
            variant="outline" 
            onClick={handleSync} 
            disabled={isSyncing}
            className="h-12 px-6 border-primary/20 hover:bg-primary/10 hover:border-primary/50 text-primary font-mono"
          >
            <RefreshCw className={`mr-2 h-4 w-4 ${isSyncing ? 'animate-spin' : ''}`} />
            {isSyncing ? "SYNCING..." : "SYNC DATA"}
          </Button>
          
          <Button 
            onClick={handleGenerate} 
            disabled={isGenerating}
            className="h-12 px-8 bg-primary hover:bg-primary/90 text-primary-foreground font-bold shadow-lg shadow-primary/20 hover:shadow-primary/40 transition-all"
          >
            <Wand2 className={`mr-2 h-4 w-4 ${isGenerating ? 'animate-pulse' : ''}`} />
            {isGenerating ? "COMPUTING..." : "GENERATE PREDICTION"}
          </Button>
        </div>
      </header>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-full flex-1">
        
        {/* Left Column: Historical Data */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="lg:col-span-4 xl:col-span-3 flex flex-col gap-4"
        >
          <Card className="glass-panel border-border/50 flex-1 flex flex-col overflow-hidden">
            <CardContent className="p-0">
              <div className="p-4 border-b border-border/50 bg-secondary/20">
                <h3 className="font-display font-bold flex items-center gap-2">
                  <Database className="w-4 h-4 text-primary" />
                  Historical Draws
                </h3>
              </div>
              <DrawsTable draws={draws} isLoading={drawsLoading} />
            </CardContent>
          </Card>
        </motion.div>

        {/* Right Column: Analysis & Predictions */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="lg:col-span-8 xl:col-span-9 flex flex-col gap-6"
        >
          {/* Charts Row */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 h-[400px]">
            <StatsChart data={stats?.frequencies || []} isLoading={statsLoading} />
            <HeatmapGrid data={stats?.frequencies || []} isLoading={statsLoading} />
          </div>

          <DigitMutationDiagnostics
            data={digitDiagnostics}
            isLoading={digitDiagnosticsLoading}
          />

          <DigitPredecessorAudit
            targetNumber={targetNumber}
            onTargetNumberChange={setTargetNumber}
            data={predecessorAudit}
            isLoading={predecessorAuditLoading}
            error={predecessorAuditError instanceof Error ? predecessorAuditError.message : undefined}
          />

          <WalkForwardEvaluation />

          <Separator className="bg-border/50" />

          {/* Predictions / Tabs Area */}
          <div className="flex-1 min-h-[400px]">
            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
              <TabsList className="bg-secondary/40 border border-white/5 p-1 mb-6">
                <TabsTrigger value="predictions" className="font-mono text-xs data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                  LATEST PREDICTIONS
                </TabsTrigger>
                <TabsTrigger value="pattern-review" className="font-mono text-xs data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                  PATTERN REVIEW
                </TabsTrigger>
                <TabsTrigger value="methodology" className="font-mono text-xs data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                  METHODOLOGY
                </TabsTrigger>
              </TabsList>

              <TabsContent value="pattern-review">
                <TicketFlagReview
                  records={ticketReviewRecords}
                  isLoading={ticketReviewsLoading}
                  error={ticketReviewsError instanceof Error ? ticketReviewsError.message : undefined}
                />
              </TabsContent>

              <TabsContent value="predictions" className="space-y-6">
                <AnimatePresence mode="wait">
                  {!predictions && !isGenerating ? (
                    <motion.div 
                      initial={{ opacity: 0 }} 
                      animate={{ opacity: 1 }}
                      className="h-64 flex flex-col items-center justify-center text-center p-8 border-2 border-dashed border-border/50 rounded-2xl bg-secondary/10"
                    >
                      <BarChart2 className="w-12 h-12 text-muted-foreground mb-4 opacity-50" />
                      <h3 className="text-xl font-bold mb-2">Ready to Analyze</h3>
                      <p className="text-muted-foreground max-w-sm">
                        Click "Generate Prediction" to run the Markov-Viterbi ensemble with cutoff-safe mutation evidence.
                      </p>
                    </motion.div>
                  ) : isGenerating ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {Array.from({ length: 10 }, (_, i) => i + 1).map((i) => (
                        <div key={i} className="h-64 rounded-2xl bg-secondary/20 animate-pulse" />
                      ))}
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <p className="text-sm text-muted-foreground">
                        Seven independent model tickets and three ensemble tickets. Each has six picks; all six winners
                        and the bonus are treated as equal draw events, and a bonus match counts as one hit.
                      </p>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {predictions?.map((pred, idx) => (
                          <PredictionCard
                            key={idx}
                            index={idx}
                            numbers={pred.numbers}
                            score={pred.score}
                            modelLabel={pred.modelLabel}
                            ticketKind={pred.ticketKind}
                            reasoning={pred.reasoning}
                            details={pred.details}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </AnimatePresence>
              </TabsContent>

              <TabsContent value="methodology">
                <Card className="glass-panel border-border/50">
                  <CardContent className="p-6 prose prose-invert max-w-none">
                    <h3 className="font-display text-xl text-primary mb-4">Uploaded ensemble architecture</h3>
                    <p className="text-muted-foreground">
                      The app now follows the uploaded NY Lotto (6/59) specification against the synced Socrata history.
                      It is an analysis aid, not a guarantee of future lottery outcomes.
                    </p>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mt-6">
                      <div>
                        <h4 className="font-bold text-white mb-2">Markov transitions</h4>
                        <p className="text-sm text-muted-foreground">
                          Uses adjacent draw-to-draw transitions only. The six winning values are unordered;
                          the bonus is a peer event, and transitions never depend on sorted within-draw positions.
                        </p>
                      </div>
                      
                      <div>
                        <h4 className="font-bold text-white mb-2">Sum transitions + Viterbi</h4>
                        <p className="text-sm text-muted-foreground">
                          Autocorrelation and the quantile-binned HMM use the total event sum for each draw
                          (six winners plus the bonus when available) and map the next state back to number preferences.
                        </p>
                      </div>

                      <div>
                        <h4 className="font-bold text-white mb-2">RF + NN features</h4>
                        <p className="text-sm text-muted-foreground">
                          RF-style and neural models estimate event probabilities over 1–59 from prior draws.
                          Their targets include all six winners and the bonus as equal draw events; sorted numbers
                          are only a set representation, not an event sequence.
                        </p>
                      </div>

                      <div>
                        <h4 className="font-bold text-white mb-2">Digit mutation evidence</h4>
                        <p className="text-sm text-muted-foreground">
                          RF/NN receive rolling Mutation Lab operator/direction summaries. Candidate scores combine recent and
                          historical target-occurrence matches, recurring predecessor patterns and two-draw chains, plus
                          expanding walk-forward performance versus a matched random baseline. Each row uses only prior evidence.
                        </p>
                      </div>

                      <div>
                        <h4 className="font-bold text-white mb-2">Weighted voting + advisory review</h4>
                        <p className="text-sm text-muted-foreground">
                          Markov 2.0 · HMM 1.5 · sum 1.0 · RF 2.0 · NN 1.5 · frequency 0.5 · digit mutation 1.0.
                          Candidate tickets are sampled without hard pattern rejection. Structural rules, observed historical recurrence,
                          and multi-model overlap create review flags.
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
