import type { ServiceStage, ServiceType } from "../../domain";

export const JOIN_PAGE_SIZE = 20;

export interface JoinRequestPage {
  readonly total: number;
  readonly requests: readonly JoinRequest[];
}

export interface JoinRequest {
  readonly id: string;
  readonly displayName: string;
  readonly phone: string;
  readonly serviceType: ServiceType | null;
  readonly serviceStage: ServiceStage | null;
  readonly servicePlace: string | null;
  readonly serviceRole: string | null;
  readonly createdAt: string;
}
