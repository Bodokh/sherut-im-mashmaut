import "server-only";
import { z } from "zod";
import { accountBindingFailure, failureStatus, privateHeaders, readCommandBody } from "../mentoring/server/http";
import { newsletterFailure } from "./api-errors";
import { contentSchema } from "./model";
import { newsletterSession } from "./session";
import { createDraft, updateDraft, DraftConflictError, DraftNotFoundError, NewsletterAccessError } from "./store";

const create = z.strictObject({ content: contentSchema, key: z.uuid() });
const update = create.extend({ expectedRevision: z.int().positive().lt(2147483647) });

export async function saveDraft(request: Request, id?: string) {
  const fail = newsletterFailure(request);
  try {
    const access = await newsletterSession();
    if (access.status !== 200) return fail(access.status, "saveDenied");
    const mismatch = accountBindingFailure(request, access.actor.userId);
    if (mismatch) return fail(401, "accountChanged");
    if (id !== undefined && !z.uuid().safeParse(id).success) return fail(404, "draftMissing");
    const body = await readCommandBody(request, 256 * 1024 + 256);
    if (!body.ok) return fail(failureStatus(body), body.error.code === "forbidden" ? "externalRequest" : "invalidRequest");
    const input = (id ? update : create).parse(body.value);
    const draft = id && "expectedRevision" in input
      ? await updateDraft(access.actor, id, Number(input.expectedRevision), input.content, input.key)
      : await createDraft(access.actor, input.content, input.key);
    return Response.json({ draft }, { headers: privateHeaders });
  } catch (error) {
    if (error instanceof z.ZodError) return fail(400, "invalidDraft");
    if (error instanceof DraftConflictError) return fail(409, error.reason);
    if (error instanceof NewsletterAccessError) return fail(403, "updateDenied");
    if (error instanceof DraftNotFoundError) return fail(404, "draftMissing");
    return fail(503, "saveFailed");
  }
}
