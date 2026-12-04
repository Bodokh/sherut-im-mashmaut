"use client";

import dynamic from "next/dynamic";
import type { StudioLocale } from "@local/newsletter-studio/locale";
import { useNewsletterRequest } from "@/components/newsletter/useNewsletterRequest";
import type { Tool } from "./page";

const Projects = dynamic(() => import("@local/newsletter-studio/Projects").then(m => m.Projects));
const Insights = dynamic(() => import("@local/newsletter-studio/Insights").then(m => m.Insights));
const Flows = dynamic(() => import("@local/newsletter-studio/Flows").then(m => m.Flows));
const Limits = dynamic(() => import("@local/newsletter-studio/Limits").then(m => m.Limits));
const Forms = dynamic(() => import("@local/newsletter-studio/Forms").then(m => m.Forms));
const Mentoring = dynamic(() => import("@/components/newsletter/MentoringAudiences").then(m => m.MentoringAudiences));

export function StudioTool({ accountId, locale, root, tool, ceo, proposalId }: {
  accountId: string; locale: StudioLocale; root: string; tool: Tool; ceo: boolean; proposalId?: string;
}) {
  const request = useNewsletterRequest(accountId, locale);
  const props = { locale, request };
  switch (tool) {
    case "projects": return <Projects {...props} root={root} proposalId={proposalId} trackLinks />;
    case "insights": return <Insights {...props} />;
    case "flows": return <Flows {...props} editHref={id => root + "/" + id + "/edit"} />;
    case "forms": return <Forms {...props} />;
    case "limits": return <Limits {...props} canEdit={ceo} />;
    case "mentoring": return <Mentoring {...props} />;
  }
}
