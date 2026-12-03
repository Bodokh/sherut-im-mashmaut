import { saveDraft } from "@/lib/newsletter/save";

export function POST(request: Request) {
  return saveDraft(request);
}
