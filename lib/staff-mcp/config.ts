import { configuredStaffHost, newsletterMcpPath, staffMcpPath } from "../staff-host";

export const draftScope = "newsletter:drafts";
export const segmentScope = "newsletter:segments";
export const reportScope = "newsletter:reports";

export const smsDraftScope = "newsletter:sms:drafts";
export const contactListScope = "newsletter:contact-lists";
const emailScopes = [draftScope, segmentScope, reportScope];

type Env = Readonly<Record<string, string | undefined>>;

export function staffConnection(env: Env = process.env, path: typeof staffMcpPath | typeof newsletterMcpPath = staffMcpPath) {
  const issuer = env.STAFF_MCP_CLERK_ISSUER ?? env.NEWSLETTER_CLERK_ISSUER;
  if (!issuer || !URL.canParse(issuer)) return null;
  const server = new URL(issuer);
  if (server.protocol !== "https:" || server.origin !== issuer.replace(/\/$/, "")) return null;
  const host = configuredStaffHost(env);
  const local = env.STAFF_MCP_LOCAL_ORIGIN;
  const loopback = env.NODE_ENV === "development" && !env.VERCEL &&
    env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.startsWith("pk_test_") &&
    local && /^http:\/\/localhost:\d+$/.test(local) && URL.canParse(local) && new URL(local).origin === local;
  const origin = host ? "https://" + host : loopback ? local : null;
  if (!origin) return null;
  return {
    origin,
    reviewOrigin: host ? origin : origin + "/staff",
    metadataUrl: origin + "/.well-known/oauth-protected-resource" + path,
    metadata: {
      resource: origin + path,
      resource_name: "Imashmaut Staff",
      authorization_servers: [issuer],
      scopes_supported: path === staffMcpPath ? [...emailScopes, smsDraftScope, contactListScope] : [...emailScopes],
      bearer_methods_supported: ["header"],
    },
  };
}
