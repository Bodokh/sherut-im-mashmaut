import { staffConnection } from "@/lib/staff-mcp/config";
import { discovery } from "@/lib/staff-mcp/handler";

export function GET() {
  return discovery(staffConnection());
}
