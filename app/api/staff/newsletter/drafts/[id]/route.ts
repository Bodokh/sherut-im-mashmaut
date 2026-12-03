import { saveDraft } from "@/lib/newsletter/save";

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return saveDraft(request, (await params).id);
}
