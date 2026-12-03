import nextEnv from "@next/env";
import { Resend } from "resend";
import { fileURLToPath } from "node:url";
import { deliveryIssues, newsletterResendKey } from "../../lib/newsletter/delivery-config.ts";
import { SITE_ORIGIN } from "../../lib/site-origin.ts";
import { providerIssues } from "./provider-check.mjs";

const args = process.argv.slice(2);
if (args.length > 1 || (args.length && args[0] !== "--provider")) {
  console.error("Usage: npm run newsletter:check [-- --provider]");
  process.exitCode = 1;
} else {
  nextEnv.loadEnvConfig(fileURLToPath(new URL("../../", import.meta.url)), false);
  const env = process.env;
  const problems = deliveryIssues(env);
  for (const name of ["NEWSLETTER_TRACK_OPENS", "NEWSLETTER_TRACK_CLICKS"]) {
    if (env[name] !== undefined && !["true", "false"].includes(env[name])) problems.push(name);
  }
  if (problems.length) {
    console.error("Missing or invalid newsletter settings", problems.join(", "));
    process.exitCode = 1;
  } else if (args.includes("--provider")) {
    const key = env.NEWSLETTER_RESEND_AUDIT_KEY?.trim() || newsletterResendKey(env);
    try {
      const issues = await providerIssues(new Resend(key), env, SITE_ORIGIN);
      for (const issue of issues) console.error(issue);
      if (issues.length) process.exitCode = 1;
      else console.info("Resend sender records, tracking and webhook configuration verified.");
    } catch {
      console.error("Could not inspect Resend settings. Check network access and domain and webhook read permissions.");
      process.exitCode = 1;
    }
  } else {
    console.info("Local newsletter delivery settings validated. Use --provider to inspect Resend.");
  }
}
