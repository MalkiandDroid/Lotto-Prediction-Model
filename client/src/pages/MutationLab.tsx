import { useState } from "react";
import { Braces } from "lucide-react";
import { useDigitMutationDiagnostics, useDigitPredecessorAudit } from "@/hooks/use-lotto";
import { FrozenMutationHypotheses } from "@/components/FrozenMutationHypotheses";
import { DigitMutationDiagnostics } from "@/components/DigitMutationDiagnostics";
import { DigitPredecessorAudit } from "@/components/DigitPredecessorAudit";
import { PageHeading } from "@/components/PageHeading";

export default function MutationLab() {
  const [targetNumber, setTargetNumber] = useState(31);
  const diagnostics = useDigitMutationDiagnostics();
  const audit = useDigitPredecessorAudit(targetNumber);
  return <div>
    <PageHeading eyebrow="Exploratory analysis" title="Digit mutation lab" description="Inspect digit-level relationships in historical draw representations and a separately selected target predecessor audit. Findings are descriptive and exploratory, not validated predictions." />
    <label className="mb-5 flex flex-wrap items-center gap-3 text-sm">
      Selected target for audit and frozen hypotheses
      <select aria-label="Shared mutation target" value={targetNumber} onChange={(event) => setTargetNumber(Number(event.target.value))} className="h-11 rounded-md border border-border bg-background px-3 font-mono">
        {Array.from({ length: 59 }, (_, index) => index + 1).map((number) => <option key={number} value={number}>{String(number).padStart(2, "0")}</option>)}
      </select>
    </label>
    <FrozenMutationHypotheses targetNumber={targetNumber} />
    {diagnostics.error && <p role="alert" className="mb-4 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">Mutation diagnostics could not be loaded. <button onClick={() => void diagnostics.refetch()} className="underline">Retry</button></p>}
    <section aria-label="Digit mutation diagnostics"><DigitMutationDiagnostics data={diagnostics.data} isLoading={diagnostics.isLoading} /></section>
    <section className="mt-6" aria-label="Target predecessor audit">
      <DigitPredecessorAudit targetNumber={targetNumber} onTargetNumberChange={setTargetNumber} data={audit.data} isLoading={audit.isLoading} error={audit.error instanceof Error ? audit.error.message : undefined} />
    </section>
    <div className="mt-5 flex items-start gap-3 rounded-lg border border-accent/20 bg-accent/5 p-4 text-sm text-muted-foreground"><Braces className="mt-0.5 h-4 w-4 shrink-0 text-accent" /><p>Changing the target number runs the existing audit for that selection. Historical co-occurrence is not evidence that a number will appear in a future draw.</p></div>
  </div>;
}
