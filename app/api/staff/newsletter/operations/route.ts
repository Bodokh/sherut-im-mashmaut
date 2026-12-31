import { after } from "next/server";
import { z } from "zod";
import { StudioError } from "@local/newsletter-studio/locales/errors";
import { getVerifiedIdentity } from "@/lib/mentoring/server/auth";
import { accountBindingFailure, failureStatus, privateHeaders, readCommandBody } from "@/lib/mentoring/server/http";
import { newsletterFailure } from "@/lib/newsletter/api-errors";
import { audience, campaigns, events, runNewsletterQueue } from "@/lib/newsletter/services";
import { contacts, sms, runSmsQueue } from "@/lib/newsletter/sms-services";
import { flows, insights, library, limits, projects, proposals } from "@/lib/newsletter/studio-services";
import { forms } from "@/lib/newsletter/forms";
import { mentoringAudiences } from "@/lib/newsletter/mentoring-audiences";
import { newsletterSession } from "@/lib/newsletter/session";
import { listDraftPage, NewsletterAccessError, type NewsletterActor } from "@/lib/newsletter/store";
import { wakeScheduledJobs } from "@/lib/scheduled-jobs";

export const maxDuration = 120;
const envelope = z.strictObject({ operation: z.string().max(48), input: z.record(z.string(), z.unknown()) });
const single = z.strictObject({id:z.uuid()});
const csv = z.strictObject({rows:z.array(z.record(z.string(),z.unknown())).min(1).max(1000),commit:z.boolean()});

async function perform(actor: NewsletterActor, {operation,input}: z.infer<typeof envelope>) {
  switch (operation) {
    case "library.page": return library.page(actor, input);
    case "library.get": return library.get(actor, input);
    case "library.save": return library.save(actor, input);
    case "library.remove": return library.remove(actor, input);
    case "limits.read": return limits.read(actor, input);
    case "limits.save": return limits.save(actor, input);
    case "insights.read": return insights.read(actor, input);
    case "projects.page": return projects.page(actor, input);
    case "projects.calendar": return projects.calendar(actor, input);
    case "projects.preview": return projects.preview(actor, input);
    case "projects.approve": return projects.approve(actor, input);
    case "proposals.get": return proposals.get(actor, input);
    case "flows.page": return flows.page(actor, input);
    case "flows.save": return flows.save(actor, input);
    case "flows.toggle": return flows.toggle(actor, input);
    case "flows.archive": return flows.archive(actor, input);
    case "flows.exit": return flows.exit(actor, input);
    case "flowSmsPreview": return sms.flowSmsPreview(actor, input);
    case "flowSmsApprove": return sms.flowSmsApprove(actor, input);
    case "flows.done": return flows.done(actor, input);
    case "flows.draft": return flows.draft(actor, input);
    case "forms.page": return forms.page(actor, input);
    case "forms.create": return forms.create(actor, input);
    case "forms.publish": return forms.publish(actor, input);
    case "forms.entries": return forms.entries(actor, input);
    case "forms.verify": return forms.verify(actor, input);
    case "forms.donation": return forms.donation(actor, input);
    case "mentoring.preview": return mentoringAudiences.preview(actor, input);
    case "mentoring.approve": return mentoringAudiences.approve(actor, input);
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

function runAfterResponse(...queues: (() => Promise<number>)[]) {
  after(async () => {
    const results = await Promise.allSettled(queues.map(run => run()));
    // A cron that overlapped this run may have found its rows locked and gone idle.
    await wakeScheduledJobs();
    if (results.some(result => result.status === "rejected")) throw new Error("Campaign worker failed");
  });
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
    // Reads wake the jobs too: the database is already awake while staff work here.
    await wakeScheduledJobs();
    if (command.operation === "projects.approve") runAfterResponse(runNewsletterQueue, runSmsQueue);
    if (command.operation === "sms.approve" || command.operation === "flowSmsApprove") runAfterResponse(runSmsQueue);
    if (command.operation === "campaign.approve" || (command.operation === "campaign.control" && command.input.action === "resume")) {
      runAfterResponse(runNewsletterQueue);
    }
    return Response.json({data:data ?? null},{headers:privateHeaders});
  } catch (error) {
    if (error instanceof NewsletterAccessError) return failure(403, "accessDenied");
    if (error instanceof z.ZodError) return failure(400, "invalidFields");
    if (error instanceof StudioError) return failure(error.status, error.code);
    return failure(503, "unavailable");
  }
}
