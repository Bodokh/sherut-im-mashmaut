import type {
  Assignment,
  Appointment,
  CeoProtection,
  ContactEntry,
  ContactMethod,
  ContactOutcome,
  ManualColor,
  Participant,
  Review,
  ServiceStage,
  ServiceType,
  StaffMember,
  ParticipantAction,
} from "./domain";
import type { ContactCommand, ContactHistory } from "./features/contacts/contracts";
import type { AuthorityCommand, AuthorityExtras, ParticipantDeletionState } from "./features/authority/contracts";
import type { OversightCommand, OrganizationSettings, MonthlyReview } from "./features/oversight/contracts";
import type { TrackingCardView, TrackingCommand } from "./features/tracking/contracts";
import type { TransferCommand, TransferRequestView, TransferableParticipantSummary } from "./features/transfers/contracts";
import type { ReminderCommand, ReminderJobView, ReminderReadiness } from "./features/reminders/contracts";
import type { SendStaffSmsCommand, StaffSmsBatchView } from "./features/staff-messages/contracts";

export interface StaffProfile extends StaffMember {
  readonly localPending?: boolean;
  readonly localInvitePending?: boolean;
  readonly onboardingEmailStatus?: "queued" | "accepted" | "failed";
  readonly authUserId: string;
  readonly displayName: string;
  readonly email: string | null;
  readonly phone: string | null;
  readonly coordinatorId: string | null;
  readonly smsMuted: boolean;
}

export interface ParticipantProfile extends Participant, Partial<ParticipantDeletionState> {
  readonly localPending?: boolean;
  readonly createdBy?: string;
  readonly localCreatedByStaffId?: string;
  readonly servicePlace: string | null;
  readonly serviceRole: string | null;
  readonly profileNotes: string | null;
  readonly createdAt: string;
}

export interface ParticipantView extends Partial<ContactHistory>, Partial<AuthorityExtras> {
  readonly acceptedNextAppointment?: Appointment | null;
  readonly acceptedAssignment?: Assignment | null;
  readonly allowedActions?: readonly ParticipantAction[];
  readonly canAssignInitial?: boolean;
  readonly participant: ParticipantProfile;
  readonly assignment: Assignment | null;
  readonly nextAppointment: Appointment | null;
  readonly manualColor: ManualColor | null;
  readonly manualColorAt: string | null;
  readonly contacts: readonly ContactEntry[];
  readonly reviews: readonly Review[];
  readonly protections: readonly CeoProtection[];
}

export interface ConflictView {
  readonly id: string;
  readonly participantId: string;
  readonly participantName: string;
  readonly authorName: string;
  readonly authoritativeValue: string;
  readonly submittedValue: string;
  readonly createdAt: string;
  readonly resolvedAt: string | null;
}

export interface WorkspaceSnapshot {
  readonly actor: StaffProfile;
  readonly staff: readonly StaffProfile[];
  readonly participants: readonly ParticipantView[];
  /** Content-free tombstones let an authenticated device erase deleted local work on refresh. */
  readonly permanentlyDeletedParticipantIds?: readonly string[];
  readonly conflicts: readonly ConflictView[];
  readonly serverTime: string;
  readonly offlineValidUntil: string;
  readonly settings?: OrganizationSettings;
  readonly monthlyReviews?: readonly MonthlyReview[];
  readonly reminders?: readonly ReminderJobView[];
  readonly reminderReadiness?: ReminderReadiness;
  readonly staffSmsBatches?: readonly StaffSmsBatchView[];
  /** Management-only: absent for mentors, scoped to the actor's own team for coordinators. */
  readonly trackingCards?: readonly TrackingCardView[];
  /** Scoped to incoming/outgoing requests for coordinators and organization-wide for CEO. */
  readonly transferRequests?: readonly TransferRequestView[];
  /** Minimal redacted directory of active assigned mentees held by other coordinators. */
  readonly transferableParticipants?: readonly TransferableParticipantSummary[];
  readonly capabilities: {
    readonly smsConfigured: boolean;
    readonly smsSendingEnabled: boolean;
  };
}

export interface ParticipantFields {
  readonly displayName?: string;
  readonly phone?: string | null;
  readonly serviceType?: ServiceType | null;
  readonly serviceStage?: ServiceStage | null;
  readonly servicePlace?: string | null;
  readonly serviceRole?: string | null;
  readonly profileNotes?: string | null;
}

interface Operation {
  readonly operationId: string;
}

export interface NewStaffFields {
  readonly displayName: string;
  readonly email: string;
  readonly phone: string | null;
  readonly role: "mentor" | "coordinator";
  readonly coordinatorId: string | null;
}

export type MentoringCommand = Operation & (
  | ContactCommand
  | AuthorityCommand
  | OversightCommand
  | TrackingCommand
  | TransferCommand
  | ReminderCommand
  | SendStaffSmsCommand
  | { readonly type: "create_staff"; readonly fields: NewStaffFields }
  | { readonly type: "resend_staff_invite"; readonly staffId: string; readonly expectedVersion: number }
  | { readonly type: "set_staff_active"; readonly staffId: string; readonly expectedVersion: number; readonly active: boolean }
  | {
      readonly type: "set_department_head";
      readonly department: ServiceType;
      readonly expectedHolderId: string | null;
      readonly expectedHolderVersion: number | null;
      readonly staffId: string | null;
      readonly expectedVersion: number | null;
    }
  | { readonly type: "create_participant"; readonly fields: ParticipantFields }
  | { readonly type: "review_join_request"; readonly requestId: string; readonly decision: "approve" | "dismiss" }
  | { readonly type: "update_participant"; readonly participantId: string; readonly expectedVersion: number; readonly fields: ParticipantFields }
  | { readonly type: "assign_participant"; readonly participantId: string; readonly expectedVersion: number; readonly mentorId: string; readonly coordinatorId: string | null }
  | {
      readonly type: "record_contact";
      readonly participantId: string;
      readonly expectedVersion: number;
      readonly expectedAppointmentVersion: number | null;
      readonly method: ContactMethod;
      readonly outcome: ContactOutcome;
      readonly occurredAt: string;
      readonly notes: string;
      readonly manualColor?: ManualColor;
      readonly nextAppointmentAt?: string;
    }
  | { readonly type: "review_contact"; readonly participantId: string; readonly contactId: string; readonly revision: number; readonly decision: Review["decision"] }
  | { readonly type: "set_sms_muted"; readonly muted: boolean }
  | { readonly type: "resolve_conflict"; readonly conflictId: string; readonly decision: "keep_ceo" }
);

export type ApiErrorCode =
  | "not_authenticated"
  | "not_staff"
  | "password_setup_required"
  | "not_configured"
  | "forbidden"
  | "not_found"
  | "validation"
  | "conflict"
  | "ceo_protected"
  | "unavailable";

export interface ApiFailure {
  readonly ok: false;
  readonly error: {
    readonly code: ApiErrorCode;
    readonly message: string;
    readonly field?: string;
    readonly conflictId?: string;
  };
}

export interface CommandSuccess {
  readonly ok: true;
  readonly operationId: string;
  readonly replayed: boolean;
  readonly acceptance: "queued" | "accepted";
  readonly participantId?: string;
  readonly staffId?: string;
  readonly staffSmsBatchId?: string;
  readonly transferRequestId?: string;
  readonly joinRequestId?: string;
  readonly reminderScan?: { readonly scanned: number; readonly planned: number; readonly nextCursor: string | null };
}

export type CommandResult = CommandSuccess | ApiFailure;
