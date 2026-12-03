import type { ParticipantView } from "@/lib/mentoring/contracts";
import { stageCounts, stageLabels } from "./service-stage-state";

const barColors = {
  before: "bg-sky-600",
  during: "bg-teal-600",
  after: "bg-violet-600",
  unknown: "bg-slate-500",
};

export function ServiceStageSummary({ views, title }: {
  views: readonly ParticipantView[];
  title: string;
}) {
  const counts = stageCounts(views);
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
  if (!total) return null;
  return (
    <div className="rounded-xl border bg-card p-4">
      <p className="mb-4 text-sm font-semibold">{title}</p>
      <dl aria-label={title} className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {(Object.keys(counts) as Array<keyof typeof counts>).map((stage) => (
          <div key={stage} className="grid grid-cols-[1fr_auto] items-center gap-2 text-sm">
            <dt>{stageLabels[stage]}</dt>
            <dd className="font-semibold tabular-nums">{counts[stage]}</dd>
            <dd aria-hidden className="col-span-full h-1.5 overflow-hidden rounded-full bg-muted">
              <div className={`h-full rounded-full ${barColors[stage]}`} style={{ width: `${100 * counts[stage] / total}%` }} />
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
