import type { ParticipantView } from "@/lib/mentoring/contracts";
import { serviceStageLabel, serviceStageNames } from "./participant-form-state";

export const stageLabels = { ...serviceStageNames, unknown: serviceStageLabel() } as const;

export function stageCounts(views: readonly ParticipantView[]) {
  const counts = { before: 0, during: 0, after: 0, unknown: 0 };
  for (const { participant, deletedAt } of views) {
    if (!deletedAt && !participant.deletedAt) counts[participant.serviceStage ?? "unknown"]++;
  }
  return counts;
}

export function filterParticipants(
  views: readonly ParticipantView[],
  filters: { query: string; service: string; stage: string; lifecycle: string },
) {
  const normalized = filters.query.trim().toLocaleLowerCase("he");
  return views.filter(({ participant, deletedAt }) => {
    const stage = participant.serviceStage ?? "unknown";
    return !deletedAt && !participant.deletedAt &&
      (filters.lifecycle === "all" || participant.lifecycle === filters.lifecycle) &&
      (filters.service === "all" || (participant.serviceType ?? "unknown") === filters.service) &&
      (filters.stage === "all" || stage === filters.stage) &&
      (!normalized || [
        participant.displayName, participant.phone, participant.servicePlace, stageLabels[stage],
      ].some((value) => value?.toLocaleLowerCase("he").includes(normalized)));
  });
}
