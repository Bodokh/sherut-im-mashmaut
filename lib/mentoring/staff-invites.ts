import type { StaffProfile } from "./contracts";
import { canManageStaffAccount } from "./domain";

export function canSendStaffInvite(actor: StaffProfile, member: StaffProfile | undefined): member is StaffProfile & { email: string } {
  return Boolean(actor.active && member?.active && member.email && member.organizationId === actor.organizationId
    && (canManageStaffAccount(actor, member)
      || (actor.role === "coordinator" && member.role === "mentor" && !member.departmentHead && member.coordinatorId === actor.id)));
}
