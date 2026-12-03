import { newsletterConnection } from "@/lib/newsletter/connection";
import { discovery } from "@/lib/staff-mcp/handler";

export function GET() {
  return discovery(newsletterConnection());
}
