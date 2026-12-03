import { after } from "next/server";
import { z } from "zod";
import { StudioError } from "@local/newsletter-studio/locales/errors";
import { getVerifiedIdentity } from "@/lib/mentoring/server/auth";
import { accountBindingFailure, failureStatus, privateHeaders, readCommandBody } from "@/lib/mentoring/server/http";
import { newsletterFailure } from "@/lib/newsletter/api-errors";
import { audience, campaigns, events, runNewsletterQueue } from "@/lib/newsletter/services";
import { contacts, sms, runSmsQueue } from "@/lib/newsletter/sms-services";
import { newsletterSession } from "@/lib/newsletter/session";
import { listDraftPage, NewsletterAccessError, type NewsletterActor } from "@/lib/newsletter/store";

export const maxDuration = 120;
const envelope = z.strictObject({ operation: z.string().max(48), input: z.record(z.string(), z.unknown()) });
const single = z.strictObject({id:z.uuid()});
const csv = z.strictObject({rows:z.array(z.record(z.string(),z.unknown())).min(1).max(1000),commit:z.boolean()});

async function perform(actor: NewsletterActor, {operation,input}: z.infer<typeof envelope>) {
  switch (operation) {
    case "contacts.page": return contacts.page(actor, input);
    case "contacts.lists": return contacts.lists(actor, input);
    case "contacts.save": return contacts.save(actor, input);
    case "contacts.archive": return contacts.archive(actor, input);
    case "contacts.consent": return contacts.consent(actor, input);
    case "contacts.history": return contacts.history(actor, input);
    case "contacts.saveList": return contacts.saveList(actor, input);
    case "contacts.deleteList": return contacts.deleteList(actor, input);
    case "contacts.members": return contacts.members(actor, input);
    case "contacts.importRows": return contacts.importRows(actor, input);
    case "sms.preview": return sms.preview(actor, input);
    case "sms.approve": return sms.approve(actor, input);
    case "sms.page": return sms.page(actor, input);
    case "sms.report": return sms.report(actor, input);
    case "sms.control": return sms.control(actor, input);
    case "sms.templates": return sms.templates(actor, input);
    case "sms.template": return sms.template(actor, input);
    case "sms.saveTemplate": return sms.saveTemplate(actor, input);
    case "sms.deleteTemplate": return sms.deleteTemplate(actor, input);
    case "overview": return audience.directory(actor,input);
    case "audience.previewSegment": return audience.previewSegment(actor,input);
    case "audience.listSegments": return audience.listSegments(actor);
    case "saveSubscriber": return audience.saveSubscriber(actor,input);
    case "saveSegment": return audience.saveSegment(actor,input);
    case "archiveSubscriber": case "archiveSegment": case "suppress": case "optOut": case "history":
      return audience[operation](actor,single.parse(input).id);
    case "importRows": {
      const {rows,commit} = csv.parse(input);
      return audience.importRows(actor,rows.map(row=>({...row,email:z.string().parse(row.email)})),commit);
    }
    case "undoImport": return audience.undoImport(actor,z.uuid().parse(input.batchId));
    case "draft.page": return listDraftPage(actor, { ...input, availableOnly: true });
    case "campaign.page": return campaigns.page(actor, input);
    case "campaign.list": return campaigns.list(actor);
    case "campaign.preview": return campaigns.preview(actor,input);
    case "campaign.approve": return campaigns.approve(actor,input);
    case "campaign.control": return campaigns.control(actor,input);
    case "campaign.report": return events.report(actor,single.parse(input).id);
    case "campaign.test": {
      const identity = await getVerifiedIdentity();
      if (identity?.userId !== actor.userId || !identity.verifiedEmail) throw new NewsletterAccessError();
      return campaigns.test(actor,input,identity.verifiedEmail);
    }
    default: throw new StudioError(400, "unknownOperation");
  }
}

export async function POST(request:Request) {
  const failure = newsletterFailure(request);
  try {
    const session = await newsletterSession();
    if (session.status !== 200) return failure(session.status, "accessDenied");
    const mismatch = accountBindingFailure(request,session.actor.userId);
    if (mismatch) return failure(401, "accountChanged");
    const body = await readCommandBody(request, 2*1024*1024);
    if (!body.ok) return failure(failureStatus(body), body.error.code === "forbidden" ? "externalRequest" : "invalidRequest");
    const command = envelope.parse(body.value);
    const data = await perform(session.actor,command);
    if (command.operation === "sms.approve") after(runSmsQueue);
    if (command.operation === "campaign.approve" || (command.operation === "campaign.control" && command.input.action === "resume")) {
      after(runNewsletterQueue);
    }
    return Response.json({data:data ?? null},{headers:privateHeaders});
  } catch (error) {
    if (error instanceof NewsletterAccessError) return failure(403, "accessDenied");
    if (error instanceof z.ZodError) return failure(400, "invalidFields");
    if (error instanceof StudioError) return failure(error.status, error.code);
    return failure(503, "unavailable");
  }
}
