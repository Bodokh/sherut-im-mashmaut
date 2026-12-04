import { rejectMicropay } from "@/lib/newsletter/micropay-auth";
import { receiveMicropay } from "@/lib/newsletter/micropay-receipts";

export async function POST(request: Request) {
  return rejectMicropay(request, "delivery") ?? receiveMicropay(request, "direct");
}
