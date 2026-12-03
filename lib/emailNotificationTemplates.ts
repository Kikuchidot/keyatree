export type Notice = { scope: string; subject: string; text: string; html: string };

type TalkContext = {
  channelName?: string;
  talkName?: string;
  authorName?: string;
  text?: string;
  messageId?: string;
};

const origin = "https://www.keyaki-ai.com";
const settingsUrl = `${origin}/mypage`;
const entities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escape = (value: string) => value.replace(/[&<>"']/g, (character) => entities[character]);
const segmenter = new Intl.Segmenter("ja", { granularity: "grapheme" });

function shorten(value: string | undefined, limit: number) {
  const compact = value?.replace(/\s+/g, " ").trim() ?? "";
  let result = "";
  let length = 0;
  for (const { segment } of segmenter.segment(compact)) {
    if (++length > limit) return `${result}…`;
    result += segment;
  }
  return result;
}

function renderNotice({ scope, subject, label, title, description, link, details = [], excerpt = "" }: {
  scope: string; subject: string; label: string; title: string; description: string; link: string;
  details?: [string, string][]; excerpt?: string;
}): Notice {
  const contextRows = details.map(([key, value]) =>
    `<tr><td style="padding:3px 12px 3px 0;color:#425d54;font-size:13px;white-space:nowrap;vertical-align:top;">${escape(key)}</td><td class="ink" style="padding:3px 0;color:#18362c;font-size:14px;font-weight:bold;word-break:break-word;overflow-wrap:anywhere;">${escape(value)}</td></tr>`).join("");
  const context = contextRows || excerpt ? `<tr><td class="gutter" style="padding:0 36px 24px;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#eaf7f1" class="panel" style="background-color:#eaf7f1;border-left:4px solid #00b386;border-radius:8px;">
      <tr><td style="padding:14px 16px;">
        ${contextRows ? `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="width:100%;table-layout:fixed;"><col width="84">${contextRows}</table>` : ""}
        ${excerpt ? `<p class="ink" style="margin:${contextRows ? "10px" : "0"} 0 0;color:#18362c;font-size:15px;line-height:1.65;word-break:break-word;overflow-wrap:anywhere;">${escape(excerpt)}</p>` : ""}
      </td></tr>
    </table>
  </td></tr>` : "";
  const html = `<!doctype html>
<html lang="ja" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${escape(subject)}</title>
<style>
:root { color-scheme: light dark; supported-color-schemes: light dark; }
@media screen and (max-width:480px) {
  .outer { padding:16px 10px !important; }
  .gutter { padding-left:22px !important; padding-right:22px !important; }
  .title { font-size:23px !important; }
}
@media (prefers-color-scheme:dark) {
  .canvas { background-color:#0e1714 !important; }
  .card { background-color:#182620 !important; border-color:#375348 !important; }
  .ink { color:#f0faf6 !important; }
  .muted, .panel td { color:#bbd3c8 !important; }
  .panel .ink { color:#f0faf6 !important; }
  .panel { background-color:#22392f !important; }
  .accent, .footerlink { color:#78e0bc !important; }
  .footer { border-color:#375348 !important; }
}
</style>
</head>
<body class="canvas" style="margin:0;padding:0;background-color:#eef5f1;">
<div aria-hidden="true" style="display:none!important;visibility:hidden;opacity:0;overflow:hidden;max-height:0;max-width:0;font-size:1px;line-height:1px;mso-hide:all;">${escape(description)}${"&nbsp;&#8204;".repeat(32)}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#eef5f1" class="canvas" style="background-color:#eef5f1;">
<tr><td align="center" class="outer" style="padding:36px 16px;">
<!--[if mso]><table role="presentation" width="600" align="center" cellspacing="0" cellpadding="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#ffffff" class="card" style="width:100%;max-width:600px;background-color:#ffffff;border:1px solid #d9e8df;border-radius:16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Meiryo,sans-serif;">
<tr><td bgcolor="#073c2e" class="gutter" style="background-color:#073c2e;padding:22px 36px;border-radius:15px 15px 0 0;">
<table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr>
<td width="40" height="40" align="center" bgcolor="#00b386" style="background-color:#00b386;border-radius:10px;color:#073227;font-size:24px;font-weight:bold;line-height:40px;">K</td>
<td style="padding-left:12px;color:#ffffff;font-size:21px;font-weight:bold;letter-spacing:1px;">K.AI</td>
</tr></table></td></tr>
<tr><td class="gutter" style="padding:28px 36px 22px;">
<p class="accent" style="margin:0 0 8px;color:#007252;font-size:13px;line-height:1.5;font-weight:bold;">${escape(label)}</p>
<h1 class="title ink" style="margin:0 0 12px;color:#18362c;font-size:27px;line-height:1.45;">${escape(title)}</h1>
<p class="muted" style="margin:0;color:#425d54;font-size:15px;line-height:1.7;">${escape(description)}</p>
</td></tr>
${context}
<tr><td class="gutter" align="center" style="padding:0 36px 28px;">
<!--[if mso]><v:roundrect href="${escape(link)}" style="height:48px;v-text-anchor:middle;width:224px;" arcsize="18%" stroke="f" fillcolor="#007a57"><w:anchorlock/><center style="font-family:Meiryo,sans-serif;color:#ffffff;font-size:16px;font-weight:bold;">K.AIで確認する</center></v:roundrect><![endif]-->
<!--[if !mso]><!--><a href="${escape(link)}" style="display:inline-block;background-color:#007a57;border:1px solid #007a57;border-radius:8px;color:#ffffff;font-size:16px;font-weight:bold;line-height:46px;min-width:222px;text-align:center;text-decoration:none;mso-hide:all;">K.AIで確認する</a><!--<![endif]-->
</td></tr>
<tr><td class="gutter footer muted" align="center" style="padding:18px 36px 22px;border-top:1px solid #d9e8df;color:#425d54;font-size:13px;line-height:1.8;">
このメールはK.AIから自動送信されています。<br>メール通知は<a class="footerlink" href="${settingsUrl}" style="color:#007252;text-decoration:underline;">マイページ</a>でオフにできます。
</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body></html>`;
  const text = [description, details.map(([key, value]) => `${key}：${value}`).join("\n"), excerpt,
    `K.AIで確認する：${link}`, `このメールはK.AIから自動送信されています。\nメール通知はマイページでオフにできます：${settingsUrl}`]
    .filter(Boolean).join("\n\n");
  return { scope, subject, text, html };
}

export function talkNotice(kind: "mention" | "thread", talkId: string, channelId: string, isDm = false, context: TalkContext = {}): Notice {
  const query = new URLSearchParams({ [isDm ? "dm" : "channel"]: channelId, talk: talkId });
  if (context.messageId) query.set("msg", context.messageId);
  const link = talkId && channelId ? `${origin}/tasks/channels?${query}` : `${origin}/tasks/channels`;
  const details: [string, string][] = [
    ["チャンネル", isDm ? "ダイレクトメッセージ" : shorten(context.channelName, 80)],
    ["トーク", isDm ? "" : shorten(context.talkName, 80)],
    ["投稿者", shorten(context.authorName, 80)],
  ];
  const isMention = kind === "mention";
  const title = isMention ? "メンションされました" : "参加中のスレッドに返信がありました";
  return renderNotice({ scope: `${kind}:${talkId}`, subject: `【K.AI】${title}`, label: isMention ? "メンション" : "スレッド返信", title,
    description: isMention ? "K.AIのトークであなた宛てのメンションがありました。" : "あなたが参加しているスレッドに新しい返信があります。",
    link, details: details.filter(([, value]) => Boolean(value)), excerpt: shorten(context.text, 100) });
}

export function mvgNotice(): Notice {
  const title = "MVGの投票が届きました";
  return renderNotice({ scope: "mvg", subject: `【K.AI】${title}`, label: "MVG投票受信", title,
    description: "あなたへのMVG投票を受け取りました。投票履歴はK.AIで確認できます。", link: `${origin}/mvg` });
}

export function sampleEmailNotices() {
  const context = { channelName: "プロジェクト推進", talkName: "新オフィスの準備", authorName: "木村 はるか（サンプル）" };
  return {
    mention: talkNotice("mention", "", "", false, { ...context, text: "新オフィスの案内文を更新しました。公開前に、アクセス情報の確認をお願いします。" }),
    thread: talkNotice("thread", "", "", false, { ...context, text: "アクセスマップと受付の写真を差し替えました。ほかに修正があれば、このスレッドに返信してください。" }),
    mvg: mvgNotice(),
  };
}
