import type { StaffProfile } from "./contracts";
import { canManageStaffAccount } from "./domain";

export const STAFF_LOGIN_URL = "https://staff.imashmaut.co.il/login";
export const STAFF_SIGNUP_URL = "https://staff.imashmaut.co.il/signup";

export function canSendStaffInvite(actor: StaffProfile, member: StaffProfile | undefined): member is StaffProfile & { email: string } {
  return Boolean(actor.active && member?.active && member.email && member.organizationId === actor.organizationId
    && (canManageStaffAccount(actor, member)
      || (actor.role === "coordinator" && member.role === "mentor" && !member.departmentHead && member.coordinatorId === actor.id)));
}
