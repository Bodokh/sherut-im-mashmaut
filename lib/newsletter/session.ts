import "server-only";
import { auth } from "@clerk/nextjs/server";
import { notFound } from "next/navigation";
import { ORGANIZATION_ID } from "../mentoring/server/db";
import { resolveStudioAccess } from "./store";

export async function newsletterSession() {
  const session = await auth();
  if (!session.isAuthenticated || session.sessionStatus !== "active") return { status: 401 } as const;
  const access = await resolveStudioAccess(ORGANIZATION_ID, session.userId);
  if (!access) return { status: 403 } as const;
  return { status: 200, ...access } as const;
}

export async function requireNewsletterActor() {
  const access = await newsletterSession();
  if (access.status !== 200) notFound();
  return access.actor;
}

export async function requireSmsActor() {
  const access = await newsletterSession();
  if (access.status !== 200 || !access.communications) notFound();
  return access.actor;
}
