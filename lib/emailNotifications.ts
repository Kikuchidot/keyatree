import { createHash } from "node:crypto";
import { after } from "next/server.js";
import { ALL_MENTION_ID } from "@/lib/mentions";
import type { Account } from "@/lib/mockAccounts";
import { emailNotificationEnabled } from "@/lib/emailNotificationPreference";
import { listStoredAccounts } from "@/lib/staffServerStore";
import { isChannelMember, listTalkMessages, type Channel, type Talk, type TalkMessage } from "@/lib/taskChannelStore";

const origin = "https://www.keyaki-ai.com";
const windowMs = 5 * 60_000;

type Sender = { id?: string; employeeId?: string; email?: string };
type Address = Pick<Account, "id" | "employeeId" | "email" | "isActive" | "permissionId">;
type Notice = { scope: string; subject: string; text: string };

function matches(account: Address, ids: ReadonlySet<string>) {
  return ids.has(account.id) || ids.has(account.employeeId);
}

export function chatRecipientIds(message: TalkMessage, talk: Talk, history: TalkMessage[], kind?: "mention" | "thread"): Set<string> {
  const recipients = new Set<string>();
  if (message.kind === "system" || !message.authorId) return recipients;
  if (kind !== "thread") {
    const mentions = new Set(message.mentions?.map(({ id }) => id));
    for (const { id } of talk.members) {
      if (mentions.has(id) || mentions.has(ALL_MENTION_ID)) recipients.add(id);
    }
  }
  const root = kind !== "mention" && message.parentId && history.find((entry) => entry.talkId === talk.id &&
    entry.id === message.parentId && !entry.parentId && entry.kind !== "system");
  if (root) {
    recipients.add(root.authorId);
    for (const entry of history) {
      if (entry.talkId === talk.id && entry.id !== message.id && entry.parentId === root.id &&
          entry.kind !== "system" && entry.createdAt <= message.createdAt) recipients.add(entry.authorId);
    }
  }
  recipients.delete(message.authorId);
  recipients.delete("");
  return recipients;
}

export function selectEmailRecipients(accounts: Address[], recipientIds: ReadonlySet<string>, sender: Sender, channel?: Channel) {
  const senderIds = new Set([sender.id, sender.employeeId].filter((id): id is string => Boolean(id)));
  const senderAddresses = new Set(accounts.filter((account) => matches(account, senderIds))
    .map((account) => account.email?.trim().toLowerCase()));
  if (sender.email) senderAddresses.add(sender.email.trim().toLowerCase());
  const isDm = (channel as (Channel & { type?: string }) | undefined)?.type === "dm";
  const byIdentity = new Map<string, { id: string; email: string }[]>();
  for (const account of accounts) {
    const email = account.email?.trim().toLowerCase();
    if (!account.isActive || !account.id || !email || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email) ||
        !matches(account, recipientIds) || matches(account, senderIds) || senderAddresses.has(email)) continue;
    if (channel && (isDm
      ? !channel.members.some(({ id }) => id === (account.employeeId || account.id))
      : !isChannelMember(channel, account) && account.permissionId !== "admin")) continue;
    const identity = account.employeeId || account.id;
    const candidates = byIdentity.get(identity) ?? [];
    candidates.push({ id: account.id, email });
    byIdentity.set(identity, candidates);
  }
  const byEmail = new Map<string, Set<string>>();
  for (const candidates of byIdentity.values()) {
    if (new Set(candidates.map(({ email }) => email)).size !== 1) continue;
    for (const { id, email } of candidates) {
      const ids = byEmail.get(email) ?? new Set<string>();
      ids.add(id);
      byEmail.set(email, ids);
    }
  }
  return Array.from(byEmail, ([email, ids]) => ({ email, accountIds: [...ids] }));
}

export function notificationKey(email: string, scope: string, time: number) {
  return createHash("sha256").update(JSON.stringify([email, scope, Math.floor(time / windowMs)])).digest("hex");
}

export function talkNotice(kind: "mention" | "thread", talkId: string, channelId: string, isDm = false): Notice {
  const query = new URLSearchParams({ [isDm ? "dm" : "channel"]: channelId, talk: talkId });
  const link = talkId && channelId ? `${origin}/tasks/channels?${query}` : `${origin}/tasks/channels`;
  return {
    scope: `${kind}:${talkId}`,
    subject: kind === "mention" ? "【K.AI】メンションされました" : "【K.AI】参加中のスレッドに返信がありました",
    text: `${kind === "mention" ? "トークでメンションされました。" : "参加中のスレッドに新しい返信がありました。"}\n\nK.AIを開く：${link}`,
  };
}

export function mvgNotice(): Notice {
  return {
    scope: "mvg",
    subject: "【K.AI】MVGの投票が届きました",
    text: `MVGの投票を受け取りました。\n\nK.AIを開く：${origin}/mvg`,
  };
}

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function sendResendNotification(config: { apiKey: string; from: string }, email: string, notice: Notice, time: number) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": notificationKey(email, notice.scope, time),
      },
      body: JSON.stringify({ from: config.from, to: [email], subject: notice.subject, text: notice.text }),
      signal: AbortSignal.timeout(5_000),
    });
    if (response.ok) {
      const result = await response.json() as { id?: string };
      if (!result.id) throw new Error("notification provider response incomplete");
      return result.id;
    }
    if (response.status !== 429 || attempt > 0) throw new Error("notification provider rejected request");
    const seconds = Number(response.headers.get("Retry-After"));
    await pause(seconds > 0 ? Math.min(seconds * 1_000, 3_000) : 1_000);
  }
  throw new Error("notification provider request exhausted");
}

function schedule(run: (config: { apiKey: string; from: string }) => Promise<void>) {
  if (process.env.EMAIL_NOTIFICATIONS_ENABLED !== "true") return;
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_NOTIFICATION_FROM?.trim();
  if (!apiKey || !from) {
    console.warn("[email-notifications] delivery configuration missing");
    return;
  }
  try {
    after(async () => {
      try {
        await run({ apiKey, from });
      } catch {
        console.warn("[email-notifications] processing failed");
      }
    });
  } catch {
    console.warn("[email-notifications] scheduling failed");
  }
}

async function deliver(config: { apiKey: string; from: string }, notice: Notice, ids: Set<string>, sender: Sender, time: number, channel?: Channel) {
  if (ids.size === 0) return;
  const recipients = selectEmailRecipients(await listStoredAccounts(), ids, sender, channel);
  for (let index = 0; index < recipients.length; index += 2) {
    const batch = recipients.slice(index, index + 2);
    await Promise.all(batch.map(async ({ email, accountIds }) => {
      try {
        const preferences = await Promise.all(accountIds.map(emailNotificationEnabled));
        if (preferences.every(Boolean)) await sendResendNotification(config, email, notice, time);
      } catch {
        console.warn("[email-notifications] delivery failed");
      }
    }));
    if (index + 2 < recipients.length) await pause(1_000);
  }
}

export function notifyTalkMessage(channel: Channel, talk: Talk, message: TalkMessage, sender: Sender) {
  if (channel.archived || talk.archived || message.kind === "system" || (!message.mentions?.length && !message.parentId)) return;
  const isDm = (channel as Channel & { type?: string }).type === "dm";
  if (isDm && !channel.members.some(({ id }) => id === message.authorId)) return;
  const time = Date.now();
  schedule(async (config) => {
    const history = message.parentId ? await listTalkMessages(talk.id) : [];
    const mentions = chatRecipientIds(message, talk, [], "mention");
    const thread = chatRecipientIds(message, talk, history, "thread");
    for (const id of mentions) thread.delete(id);
    await deliver(config, talkNotice("mention", talk.id, channel.id, isDm), mentions, sender, time, channel);
    await deliver(config, talkNotice("thread", talk.id, channel.id, isDm), thread, sender, time, channel);
  });
}

export function notifyMvgVote(toEmployeeId: string, sender: Sender) {
  if (!toEmployeeId || toEmployeeId === sender.employeeId || toEmployeeId === sender.id) return;
  const time = Date.now();
  schedule((config) => deliver(config, mvgNotice(), new Set([toEmployeeId]), sender, time));
}
