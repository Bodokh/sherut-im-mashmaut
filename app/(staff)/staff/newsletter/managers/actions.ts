"use server";

import { clerkClient } from "@clerk/nextjs/server";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { getVerifiedIdentity } from "@/lib/mentoring/server/auth";
import { changeManager, isNewsletterCeo, verifiedManagerId } from "@/lib/newsletter/managers";
import { staffPublicPath } from "@/lib/staff-host";

async function applyChange(userId: string, form: FormData) {
  const operation = form.get("operation");
  if (operation === "revoke") {
    const id = form.get("userId");
    if (typeof id !== "string" || !id.trim() || id.length > 200 || id.includes("\0")) return "invalid";
    return changeManager(userId, id, operation);
  }
  const email = z.string().trim().toLowerCase().max(320).pipe(z.email()).safeParse(form.get("email"));
  const role = form.get("role");
  if (operation !== "grant" || !email.success || (role !== "email" && role !== "communications")) return "invalid";
  const clerk = await clerkClient();
  const { data, totalCount } = await clerk.users.getUserList({ emailAddress: [email.data], limit: 2 });
  const targetId = totalCount === 1 ? verifiedManagerId(data, email.data) : null;
  return targetId ? changeManager(userId, targetId, operation, role === "communications") : "missing";
}

export async function updateNewsletterManager(form: FormData) {
  const identity = await getVerifiedIdentity();
  if (!identity || !(await isNewsletterCeo(identity.userId))) notFound();

  const result = await applyChange(identity.userId, form).catch(() => "unavailable");
  if (result === "denied") notFound();
  redirect(staffPublicPath(`/staff/newsletter/managers?result=${result}`));
}
