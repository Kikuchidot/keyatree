import { getServerSession } from "@/lib/goalNavigatorStore";
import { sendResendNotification } from "@/lib/emailNotifications";
import { sampleEmailNotices } from "@/lib/emailNotificationTemplates";

export const maxDuration = 30;

const recipient = "otomo.palco.me@gmail.com";

export async function POST(request: Request) {
  if (process.env.EMAIL_NOTIFICATIONS_ENABLED !== "dot-test") return new Response(null, { status: 404 });
  const session = await getServerSession();
  if (request.headers.get("origin") !== "https://www.keyaki-ai.com" ||
      session?.id !== "acc_otomo" || session.email.trim().toLowerCase() !== recipient) {
    return new Response(null, { status: 403 });
  }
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
