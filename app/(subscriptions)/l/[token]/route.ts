import { privateHeaders } from "@/lib/mentoring/server/http";
import { sms } from "@/lib/newsletter/sms-services";

const headers = {
  ...privateHeaders,
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
};

type Context = { params: Promise<{ token: string }> };

export async function GET(request: Request, { params }: Context) {
  const { token } = await params;
  if (!/^[\w-]{22}$/.test(token)) return new Response(null, { status: 404, headers });
  try {
    // Do not inflate click counts for HEAD, preload or browser prefetch requests.
    const preview = ["purpose", "sec-purpose"].some(name => /prefetch|prerender|preview/i.test(request.headers.get(name) ?? ""));
    const destination = await sms.resolveLink(token, request.method === "GET" && !preview);
    return destination
      ? new Response(null, { status: 302, headers: { ...headers, Location: destination } })
      : new Response(null, { status: 404, headers });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}

export const HEAD = GET;
