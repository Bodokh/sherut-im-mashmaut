import { newsletterConnection } from "@/lib/newsletter/connection";
import { staffMcp } from "@/lib/staff-mcp/handler";

export function POST(request: Request) {
  return staffMcp(request, newsletterConnection());
}
