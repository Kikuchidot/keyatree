import { getServerSession } from "@/lib/goalNavigatorStore";
import { sendResendNotification } from "@/lib/emailNotifications";
import { sampleEmailNotices } from "@/lib/emailNotificationTemplates";

export const maxDuration = 30;

const recipient = "otomo.palco.me@gmail.com";

async function isDotRequest(request: Request) {
  if (request.headers.get("origin") !== "https://www.keyaki-ai.com") return false;
  const session = await getServerSession();
  return session?.id === "acc_otomo" && session.email.trim().toLowerCase() === recipient;
}

export async function HEAD(request: Request) {
  if (!(await isDotRequest(request))) return new Response(null, { status: 403 });
  const active = process.env.EMAIL_NOTIFICATIONS_ENABLED === "true" &&
    Boolean(process.env.RESEND_API_KEY?.trim() && process.env.EMAIL_NOTIFICATION_FROM?.trim());
  return new Response(null, { status: active ? 204 : 404, headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  if (process.env.EMAIL_NOTIFICATIONS_ENABLED !== "dot-test") return new Response(null, { status: 404 });
  if (!(await isDotRequest(request))) return new Response(null, { status: 403 });
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_NOTIFICATION_FROM?.trim();
  if (!apiKey || !from) return new Response(null, { status: 503 });

  try {
    const time = Date.now();
    const results: Record<string, string> = {};
    const templates = sampleEmailNotices();
    for (const [kind, notice] of Object.entries(templates)) {
      const id = await sendResendNotification({ apiKey, from }, recipient, {
        ...notice, scope: `production-test:${kind}`,
      }, time);
      if (!id) return new Response(null, { status: 409 });
      results[kind] = id;
    }
    return Response.json(results, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    console.warn("[email-notifications] test delivery failed");
    return new Response(null, { status: 502 });
  }
}
