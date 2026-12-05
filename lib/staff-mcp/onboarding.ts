import "server-only";

// Informational only. MCP clients discover and contact Clerk directly.
// Never proxy registration requests or forward the staff session to the issuer.
export async function onboarding(issuer: string, request = fetch) {
  try {
    const origin = new URL(issuer).origin;
    const response = await request(origin + "/.well-known/oauth-authorization-server", {
      redirect: "error", cache: "no-store", signal: AbortSignal.timeout(2500),
    });
    if (!response.ok) return "unknown";
    const metadata = await response.json();
    if (metadata.issuer !== origin || !Array.isArray(metadata.code_challenge_methods_supported) ||
        !metadata.code_challenge_methods_supported.includes("S256")) return "unknown";
    const endpoint = metadata.registration_endpoint;
    if (endpoint !== undefined && (typeof endpoint !== "string" || new URL(endpoint).protocol !== "https:")) return "unknown";
    const cimd = metadata.client_id_metadata_document_supported === true;
    if (endpoint) return cimd ? "both" : "dcr";
    return cimd ? "cimd" : "disabled";
  } catch {
    return "unknown";
  }
}
