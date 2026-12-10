"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { newsDate, type NewsEntry, type NewsInput } from "@/lib/news";

const endpoint = "/api/news/manage";
const field = "mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900";
const button = "max-[768px]:min-h-11 whitespace-nowrap rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium enabled:hover:bg-gray-50 disabled:opacity-50";

function blank(): NewsInput {
  return { title: "", body: "", date: newsDate(), category: "社内通知", published: true, startsOn: "", endsOn: "" };
}

function publication(item: NewsInput) {
  if (!item.published) return "非公開";
  const today = newsDate();
  if (item.startsOn && item.startsOn > today) return "公開待ち";
  if (item.endsOn && item.endsOn < today) return "公開終了";
  return "公開中";
}

function saveNotice(item: NewsInput) {
  const status = publication(item);
  return status === "非公開" ? "NEWSを非公開で保存しました。" : `NEWSを${status}として保存しました。`;
}

async function readItems(): Promise<NewsEntry[]> {
  const response = await fetch(endpoint, { cache: "no-store" });
  if (!response.ok) throw new Error("NEWSを読み込めませんでした。");
  return (await response.json()).items;
}

export default function NewsManager() {
  const router = useRouter();
  const [items, setItems] = useState<NewsEntry[] | null>(null);
  const [draft, setDraft] = useState<NewsInput | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    readItems().then((result) => { if (active) setItems(result); })
      .catch(() => { if (active) setError("NEWSを読み込めませんでした。ページを再読み込みしてください。"); });
    return () => { active = false; };
  }, []);

  function start(item?: NewsEntry) {
    setEditing(item?.id ?? null);
    setDraft(item ?? blank());
    setError("");
    setNotice("");
  }

  async function mutate(method: string, body: object, label: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(endpoint, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!response.ok) throw new Error((await response.json().catch(() => null))?.error ?? "更新できませんでした。");
      setDraft(null);
      setNotice(label);
      router.refresh();
      setItems(await readItems());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "更新できませんでした。");
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (draft && !busy) void mutate(editing ? "PATCH" : "POST", { ...draft, id: editing }, saveNotice(draft));
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-gray-600">掲載日の新しい順に表示します。同じ日は、作成・更新が新しいものが先です。公開期間は日本時間で、終了日を含みます。</p>
        <button type="button" className="max-[768px]:min-h-11 whitespace-nowrap rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50" disabled={busy || !items} onClick={() => start()}>＋ NEWSを追加</button>
      </div>
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
      {draft && (
        <form onSubmit={submit} className="space-y-4 rounded-xl border border-gray-200 bg-white p-5">
          <h2 className="font-bold">{editing ? "NEWSを編集" : "NEWSを追加"}</h2>
          <fieldset disabled={busy} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="text-sm sm:col-span-2">タイトル<input className={field} required maxLength={120} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></label>
            <label className="text-sm sm:col-span-2">本文<textarea className={`${field} min-h-28`} required maxLength={4000} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} /></label>
            <label className="text-sm">カテゴリ<input className={field} list="news-categories" required maxLength={30} value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })} /></label>
            <datalist id="news-categories"><option value="社内通知" /><option value="表彰" /></datalist>
            <label className="text-sm">掲載日<input type="date" className={field} required value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} /></label>
            <label className="text-sm">公開開始日（任意）<input type="date" className={field} value={draft.startsOn} onChange={(e) => setDraft({ ...draft, startsOn: e.target.value })} /></label>
            <label className="text-sm">公開終了日（任意）<input type="date" className={field} min={draft.startsOn || undefined} value={draft.endsOn} onChange={(e) => setDraft({ ...draft, endsOn: e.target.value })} /></label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.published} onChange={(e) => setDraft({ ...draft, published: e.target.checked })} />公開する（保存後に反映）</label>
          </fieldset>
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className="max-[768px]:min-h-11 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">保存</button>
            <button type="button" className={button} disabled={busy} onClick={() => setDraft(null)}>キャンセル</button>
          </div>
        </form>
      )}
      <section aria-label="NEWS一覧" className="divide-y divide-gray-200 rounded-xl border border-gray-200 bg-white">
        {!items && !error && <p className="p-5 text-sm text-gray-500">読み込み中…</p>}
        {items?.length === 0 && <p className="p-5 text-sm text-gray-500">NEWSはありません。</p>}
        {items?.map((item) => {
          const status = publication(item);
          return (
            <article key={item.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-0 flex-1 basis-48">
                <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-gray-600">
                  <span className={`whitespace-nowrap rounded-full px-2 py-0.5 font-semibold ${status === "非公開" ? "bg-amber-100 text-amber-900 ring-1 ring-inset ring-amber-300" : status === "公開中" ? "bg-emerald-100 text-emerald-900" : "bg-gray-100 text-gray-700"}`}>{status}</span>
                  <span className="[overflow-wrap:anywhere]">{item.category}</span>
                  <time className="whitespace-nowrap" dateTime={item.date}>{item.date}</time>
                </div>
                <h2 className="mt-1 break-words text-sm font-bold text-gray-900">{item.title}</h2>
                <p className="mt-1 line-clamp-1 text-xs text-gray-600">{item.body}</p>
                {(item.startsOn || item.endsOn) && <p className="mt-1 text-xs text-gray-600">公開期間：{item.startsOn || "指定なし"} ～ {item.endsOn || "指定なし"}</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={busy} className={button} onClick={() => start(item)}>編集</button>
                <button type="button" disabled={busy || !!draft} className={button} onClick={() => { const next = { ...item, published: !item.published }; void mutate("PATCH", next, saveNotice(next)); }}>{item.published ? "非公開にする" : "公開にする"}</button>
                <button type="button" disabled={busy || !!draft} className={`${button} text-red-700`} onClick={() => { if (window.confirm(`「${item.title}」を削除しますか？`)) void mutate("DELETE", { id: item.id }, "NEWSを削除しました。"); }}>削除</button>
              </div>
            </article>
          );
        })}
      </section>
    </>
  );
}
