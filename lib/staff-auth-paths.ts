import { staffPathsAtRoot, staffPublicPath } from "./staff-host";

const newsletterRoute = /^\/newsletter(?:\/new|\/managers|\/connections|\/audience|\/contacts|\/sms(?:\?template=[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12})?|\/campaigns(?:\?draft=[a-f\d-]{36}(?:&revision=[1-9]\d{0,9})?)?|\/[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}(?:\/edit|\?revision=[1-9]\d{0,9})?)?$/i;

/** Resolve the deployment mount on the server, including for Clerk continuation steps. */
export function staffAuthPaths(returnTo?: string | string[], atRoot = staffPathsAtRoot()) {
  const path = (suffix: string) => staffPublicPath("/staff" + suffix, atRoot);
  const mount = atRoot ? "" : "/staff";
  const destination = typeof returnTo === "string" && returnTo.startsWith(mount)
    && newsletterRoute.test(returnTo.slice(mount.length)) ? returnTo : null;
  const authPath = (suffix: string) => {
    const base = path(suffix);
    if (!destination) return base;
    return base + (base.includes("?") ? "&" : "?") + "returnTo=" + encodeURIComponent(destination);
  };

  return {
    destination: destination ?? path(""),
    login: authPath("/login"),
    signup: authPath("/signup"),
    callback: authPath("/login/google-callback"),
    unavailable: authPath("/login?google=unavailable"),
    verifyAccount: authPath("/login?google=verify-account"),
    continueLogin: authPath("/login?google=continue"),
  };
}

export type StaffAuthPaths = ReturnType<typeof staffAuthPaths>;
