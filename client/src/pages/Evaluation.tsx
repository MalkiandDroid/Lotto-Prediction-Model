import { PageHeading } from "@/components/PageHeading";
import { WalkForwardEvaluation } from "@/components/WalkForwardEvaluation";

export default function Evaluation() {
  return <div>
    <PageHeading eyebrow="Retrospective diagnostics" title="Walk-forward evaluation" description="Review chronological, cutoff-aware performance measures from the existing evaluation workflow. This retrospective analysis does not establish prospective predictive value." />
    <WalkForwardEvaluation />
  </div>;
}
