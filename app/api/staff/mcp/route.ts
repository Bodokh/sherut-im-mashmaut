import { staffConnection } from "@/lib/staff-mcp/config";
import { staffMcp } from "@/lib/staff-mcp/handler";

export function POST(request: Request) {
  return staffMcp(request, staffConnection());
}
