import { newsletterMcpPath } from "../staff-host";
import { staffConnection } from "../staff-mcp/config";

// Preserve the previous URL's own audience during client migration.
export function newsletterConnection(env = process.env) {
  return staffConnection(env, newsletterMcpPath);
}
