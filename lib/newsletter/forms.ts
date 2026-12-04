import "server-only";

import { createForms } from "@local/newsletter-studio/formService";
import { withTransaction } from "../mentoring/server/db";
import { SITE_ORIGIN } from "../site-origin";
import { smsAuthorized } from "./sms-services";

const origin = process.env.NEWSLETTER_DELIVERY === "local" && !process.env.VERCEL &&
  (process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test")
  ? process.env.NEWSLETTER_PUBLIC_ORIGIN || "http://localhost:3000" : SITE_ORIGIN;

export const forms = createForms(smsAuthorized, withTransaction, origin);
