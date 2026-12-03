import assert from "node:assert/strict";
import { test } from "node:test";
import { ALL_MENTION_ID } from "../../lib/mentions.ts";
import {
  chatRecipientIds, notificationKey, selectEmailRecipients, sendResendNotification,
} from "../../lib/emailNotifications.ts";
import { emailNotificationEnabled, setEmailNotificationEnabled } from "../../lib/emailNotificationPreference.ts";

import { mvgNotice, talkNotice } from "../../lib/emailNotificationTemplates.ts";

const talk = { id: "talk", members: ["sender", "root", "reply", "observer"].map((id) => ({ id })) };
const message = (id, authorId, overrides = {}) => ({
  id, authorId, talkId: talk.id, createdAt: "2026-12-03T00:00:00Z", ...overrides,
});

test("mentions and prior thread participation are combined without the sender or later replies", () => {
  const incoming = message("incoming", "sender", {
    parentId: "root-post", mentions: ["reply", "observer", "outsider", "sender"].map((id) => ({ id })),
  });
  const history = [
    message("root-post", "root"),
    message("old-reply", "reply", { parentId: "root-post" }),
    message("future-reply", "future", { parentId: "root-post", createdAt: "2026-12-03T01:00:00Z" }),
    message("system", "system", { kind: "system", parentId: "root-post" }),
    message("another-talk", "outsider", { talkId: "other", parentId: "root-post" }),
  ];
  assert.deepEqual(chatRecipientIds(incoming, talk, history), new Set(["reply", "observer", "root"]));
  assert.deepEqual(chatRecipientIds({ ...incoming, kind: "system" }, talk, history), new Set());
  assert.deepEqual(chatRecipientIds({ ...incoming, mentions: [], parentId: "old-reply" }, talk, history), new Set());
});

test("@all expands to talk members only and ordinary DM posts do not broadcast", () => {
  const incoming = message("new", "sender");
  assert.deepEqual(chatRecipientIds(incoming, talk, []), new Set());
  assert.deepEqual(chatRecipientIds({ ...incoming, mentions: [{ id: ALL_MENTION_ID }] }, talk, []),
    new Set(["root", "reply", "observer"]));
});

const account = (employeeId, overrides = {}) => ({
  id: `acc_${employeeId}`, employeeId, email: `${employeeId}@example.test`, isActive: true, permissionId: "staff", ...overrides,
});

test("DM recipients must be members, use accounts email and exclude sender aliases, inactive and ambiguous accounts", () => {
  const registeredEmail = "root@365keyaki.onmicrosoft.com";
  const accounts = [
    account("sender"), account("root", { email: registeredEmail }), account("alias", { email: " SENDER@EXAMPLE.TEST " }),
    account("inactive", { isActive: false }), account("outsider", { permissionId: "admin" }),
    account("ambiguous"), account("ambiguous", { id: "duplicate", email: "alternate@example.test" }),
  ];
  const ids = new Set(accounts.map(({ employeeId }) => employeeId));
  const members = ["sender", "root", "alias", "inactive", "ambiguous"].map((id) => ({ id }));
  assert.deepEqual(selectEmailRecipients(accounts, ids, { id: "acc_sender", employeeId: "sender" }, { type: "dm", members }),
    [{ email: registeredEmail, accountIds: ["acc_root"] }]);
});

test("personal preferences default to ON and are independent across accounts", async () => {
  const original = process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  try {
    assert.equal(await emailNotificationEnabled("account-one"), true);
    await setEmailNotificationEnabled("account-one", false);
    assert.equal(await emailNotificationEnabled("account-one"), false);
    assert.equal(await emailNotificationEnabled("account-two"), true);
    await setEmailNotificationEnabled("account-one", true);
    assert.equal(await emailNotificationEnabled("account-one"), true);
  } finally {
    if (original !== undefined) process.env.NEXT_PUBLIC_SUPABASE_URL = original;
  }
});

test("mention and thread templates have distinct subjects and link to the requested chat or DM", () => {
  const mention = talkNotice("mention", "talk x", "channel");
  const thread = talkNotice("thread", "talk x", "channel", true);
  assert.notEqual(mention.subject, thread.subject);
  assert.match(mention.text, /https:\/\/www\.keyaki-ai\.com\/tasks\/channels\?channel=channel&talk=talk\+x\n/);
  assert.match(thread.text, /https:\/\/www\.keyaki-ai\.com\/tasks\/channels\?dm=channel&talk=talk\+x\n/);
});

test("Resend POST uses one idempotency key per address, scope and five-minute window; MVG omits voter details", async (context) => {
  const address = "recipient@example.test";
  const notice = mvgNotice();
  const mock = context.mock.method(globalThis, "fetch", async () => Response.json({ id: "test-email-id" }));
  const config = { apiKey: "unit-test-only", from: "K.AI <noreply@example.test>" };
  await sendResendNotification(config, address, notice, 123);
  await sendResendNotification(config, address, notice, 299_999);
  const [endpoint, request] = mock.mock.calls[0].arguments;
  assert.equal(endpoint, "https://api.resend.com/emails");
  assert.equal(request.headers["Idempotency-Key"], mock.mock.calls[1].arguments[1].headers["Idempotency-Key"]);
  assert.notEqual(request.headers["Idempotency-Key"], notificationKey(address, notice.scope, 300_000));
  assert.notEqual(request.headers["Idempotency-Key"], notificationKey(address, "talk:r", 123));
  assert.deepEqual(JSON.parse(request.body), {
    from: config.from, to: [address], subject: "【K.AI】MVGの投票が届きました",
    text: notice.text, html: notice.html,
  });
});

test("HTML escapes talk context and caps the excerpt at 100 graphemes", () => {
  const glyph = "👩‍💻";
  const notice = talkNotice("thread", "talk", "channel", false, {
    channelName: "<script>", talkName: "R&D", authorName: "A \"B\"", text: ` < ${glyph.repeat(100)} \n`, messageId: "message&2",
  });
  assert.match(notice.html, /&lt;script&gt;/);
  assert.match(notice.html, /R&amp;D/);
  assert.match(notice.html, /A &quot;B&quot;/);
  assert.ok(!notice.html.includes("<script>"));
  assert.ok(notice.html.includes(`&lt; ${glyph.repeat(98)}…`));
  assert.ok(notice.text.includes(`msg=message%262`));
  assert.ok(notice.html.includes("channel=channel&amp;talk=talk&amp;msg=message%262"));
  assert.ok(notice.html.includes("https://www.keyaki-ai.com/mypage"));
  assert.match(notice.html, /mso-hide:all;">あなたが参加/);
  assert.doesNotMatch(notice.html, /prefers-color-scheme|light dark/);
  assert.match(notice.html, /name="color-scheme" content="light"/);
  assert.match(notice.html, /color-scheme: light only/);
  assert.match(notice.html, /background-image:linear-gradient\(#ffffff,#ffffff\)/);
});

test("MVG stays anonymous and keeps the plain-text CTA and settings links", () => {
  const notice = mvgNotice();
  assert.doesNotMatch(notice.html + notice.text, /投稿者|投票者|class="panel"/);
  assert.match(notice.html, /href="https:\/\/www\.keyaki-ai\.com\/mvg"/);
  assert.match(notice.text, /https:\/\/www\.keyaki-ai\.com\/mypage$/);
});

test("a changed excerpt within the same window is throttled when Resend reports an existing key", async (context) => {
  const mock = context.mock.method(globalThis, "fetch", async () => Response.json({ name: "invalid_idempotent_request" }, { status: 409 }));
  const id = await sendResendNotification({ apiKey: "unit-test-only", from: "K.AI <noreply@example.test>" },
    "recipient@example.test", talkNotice("mention", "talk", "channel", false, { text: "second" }), 456);
  assert.equal(id, null);
  assert.equal(mock.mock.callCount(), 1);
});
