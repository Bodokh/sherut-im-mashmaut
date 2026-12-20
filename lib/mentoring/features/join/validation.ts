import { z } from "zod";
import { phoneSchema } from "../../validation-fields";

// The fields shown to reviewers are single-line text, never direction overrides.
const singleLine = z.string().trim().refine((text) => !/[\p{Cc}\p{Cs}\p{Zl}\p{Zp}\p{Bidi_Control}]/u.test(text));

export const joinSubmissionSchema = z.strictObject({
  displayName: singleLine.max(160).refine((name) => Array.from(name).length >= 2).regex(/\p{L}/u),
  phone: phoneSchema.pipe(z.string()),
  serviceType: z.enum(["national", "military"]).optional(),
  serviceStage: z.enum(["before", "during", "after"]).optional(),
  servicePlace: singleLine.max(240).optional(),
  serviceRole: singleLine.max(240).optional(),
});

export type JoinSubmission = z.output<typeof joinSubmissionSchema>;
