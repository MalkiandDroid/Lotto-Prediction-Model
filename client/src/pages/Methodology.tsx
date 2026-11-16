import { ArrowRight, Braces, GitBranch, Sigma, Sparkles } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeading } from "@/components/PageHeading";

const methods = [
  { icon: GitBranch, title: "Markov transitions", body: "Uses adjacent draw-to-draw transitions. The six winning values are unordered; the bonus is a peer event, and transitions do not depend on sorted positions within a draw." },
  { icon: Sigma, title: "Sum transitions and Viterbi HMM", body: "Autocorrelation and the quantile-binned hidden Markov model use each draw’s total event sum: six winning values plus the bonus when available. The next state maps back to number preferences." },
  { icon: Sparkles, title: "RF-style and neural features", body: "The RF-style weighted-neighbor estimator and neural model estimate event probabilities across 1–59 from prior draws. Targets include six winners and the bonus as equal draw events; sorted values are only a set representation." },
  { icon: Braces, title: "Digit mutation evidence", body: "The models receive rolling mutation operator and direction summaries. Candidate scores combine recent and historical target-occurrence matches, recurring predecessor patterns, two-draw chains, and expanding walk-forward performance against a matched random baseline. Each row uses prior evidence only." },
  { icon: ArrowRight, title: "Weighted voting and ticket selection", body: "The current weighted components are Markov 2.0, HMM 1.5, sum 1.0, RF 2.0, NN 1.5, frequency 0.5, and digit mutation 1.0. Candidate tickets are sampled from the combined ranking; no structural-pattern rejection is applied." },
];

export default function Methodology() {
  return <div>
    <PageHeading eyebrow="How this console works" title="Methods, plainly stated." description="A description of the current modeling and evaluation pipeline. These techniques summarize historical data; lottery outcomes remain uncertain and no method can promise a win." />
    <Card className="glass-panel mb-6 border-primary/20">
      <CardContent className="grid gap-5 p-5 sm:grid-cols-[1fr_auto] sm:items-center sm:p-6">
        <div><p className="font-mono text-[10px] uppercase tracking-[.16em] text-primary">Scope and limits</p><h2 className="mt-1 text-lg font-bold">Research aid, not a forecast service</h2><p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground">The system analyzes synced NY Lotto 6/59 history and creates experimental ticket sets. A relative score is an internal ranking measure, not a calibrated probability that a ticket will win. Draws are random and past results do not determine future outcomes.</p></div>
        <span className="rounded-md border border-border bg-background/60 px-3 py-2 font-mono text-xs text-muted-foreground">Current model specification</span>
      </CardContent>
    </Card>
    <div className="space-y-3">
      {methods.map(({ icon: Icon, title, body }) => <article key={title} className="grid gap-4 rounded-xl border border-border/70 bg-card/75 p-5 sm:grid-cols-[44px_1fr] sm:p-6">
        <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary"><Icon size={18} /></span>
        <div><h2 className="text-lg font-bold">{title}</h2><p className="mt-2 max-w-4xl text-sm leading-relaxed text-muted-foreground">{body}</p></div>
      </article>)}
    </div>
    <section className="mt-7 rounded-xl border border-border/70 bg-secondary/25 p-5 sm:p-6">
      <p className="font-mono text-[10px] uppercase tracking-[.16em] text-muted-foreground">Evaluation distinction</p>
      <h2 className="mt-2 text-lg font-bold">Chronological replay is still retrospective.</h2>
      <p className="mt-2 max-w-4xl text-sm leading-relaxed text-muted-foreground">Walk-forward folds train on draws through a historical cutoff and assess the next chronological draw. This helps inspect how the pipeline behaved under an earlier-only data boundary, but does not by itself demonstrate reliable future performance or probability calibration.</p>
    </section>
  </div>;
}
