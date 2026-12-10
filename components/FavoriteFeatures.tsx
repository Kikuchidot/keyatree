"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { activeFavoriteFeature, FAVORITE_FEATURE_LIMIT, type FavoriteFeature } from "@/lib/favoriteFeatures";

type Favorites = { scope: string; ids: string[]; features: FavoriteFeature[] };
const api = "/api/favorite-features";
const editLink = "/features#favorite-editor";
const FavoritesContext = createContext<{
  data: Favorites | null;
  saving: boolean;
  error: string;
  save: (ids: string[]) => Promise<void>;
  reload: () => void;
} | null>(null);

export function FavoriteFeaturesProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [data, setData] = useState<Favorites | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const read = useRef<AbortController | null>(null);
  const writing = useRef(false);

  const reload = useCallback(() => {
    if (writing.current || pathname === "/login") return;
    read.current?.abort();
    const controller = new AbortController();
    read.current = controller;
    void fetch(api, { cache: "no-store", signal: controller.signal, redirect: "error" })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const result: Favorites = await response.json();
        if (!controller.signal.aborted) {
          setData(result);
          setError("");
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setData(null);
          setError("お気に入りを読み込めませんでした。");
        }
      });
  }, [pathname]);

  useEffect(() => {
    reload();
    window.addEventListener("focus", reload);
    return () => {
      read.current?.abort();
      window.removeEventListener("focus", reload);
    };
  }, [reload]);

  async function save(ids: string[]) {
    if (!data || writing.current) return;
    read.current?.abort();
    writing.current = true;
    setSaving(true);
    setError("");
    try {
      const response = await fetch(api, {
        method: "PUT",
        headers: { "Content-Type": "application/json", "X-Favorite-Scope": data.scope },
        body: JSON.stringify({ ids }),
        redirect: "error",
      });
      if (!response.ok) {
        if ([401, 403, 409].includes(response.status)) setData(null);
        throw new Error();
      }
      const result: Pick<Favorites, "ids"> = await response.json();
      setData((current) => current && { ...current, ids: result.ids });
    } catch {
      setError("お気に入りを保存できませんでした。再読み込みしてお試しください。");
    } finally {
      writing.current = false;
      setSaving(false);
    }
  }

  return <FavoritesContext.Provider value={{ data: pathname === "/login" ? null : data, saving, error, save, reload }}>{children}</FavoritesContext.Provider>;
}

export function FavoriteMenuBar() {
  const favorites = useContext(FavoritesContext);
  const pathname = usePathname() ?? "";
  const data = favorites?.data;
  if (!data) return null;
  const active = activeFavoriteFeature(pathname, data.features);
  return (
    <nav aria-label="お気に入り機能" className="border-t border-emerald-100 bg-emerald-50/70">
      <div className="mx-auto flex max-w-5xl items-center gap-2 px-2 sm:px-4">
        <div className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto py-2">
          {data.ids.length === 0 ? (
            <Link href="/features" className="max-sm:inline-flex max-sm:min-h-11 max-sm:items-center py-1 text-xs font-semibold text-emerald-800 hover:underline">
              機能一覧から☆でお気に入り追加
            </Link>
          ) : data.ids.map((id) => {
            const feature = data.features.find((item) => item.id === id);
            if (!feature) return null;
            return (
              <Link
                key={id}
                href={feature.href}
                aria-current={active === id ? (pathname === feature.href ? "page" : "location") : undefined}
                {...(feature.newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 max-sm:inline-flex max-sm:min-h-11 max-sm:items-center text-xs font-bold transition ${active === id ? "border-emerald-700 bg-emerald-700 text-white" : "border-emerald-200 bg-white text-emerald-800 hover:bg-emerald-100"}`}
              >
                {feature.title}
              </Link>
            );
          })}
        </div>
        <Link href={editLink} className="shrink-0 rounded-lg px-2 py-2 max-sm:inline-flex max-sm:min-w-11 max-sm:min-h-11 max-sm:items-center max-sm:justify-center text-xs font-bold text-emerald-800 hover:bg-emerald-100" aria-label="お気に入りを編集">
          編集
        </Link>
      </div>
    </nav>
  );
}

export function FavoriteFeatureToggle({ id, title }: { id: string; title: string }) {
  const favorites = useContext(FavoritesContext);
  if (!favorites?.data?.features.some((feature) => feature.id === id)) return null;
  const ids = favorites.data.ids;
  const marked = ids.includes(id);
  const full = !marked && ids.length >= FAVORITE_FEATURE_LIMIT;
  return (
    <button
      type="button"
      aria-label={`${title}：お気に入り`}
      aria-pressed={marked}
      title={full ? `お気に入りは${FAVORITE_FEATURE_LIMIT}件まで` : marked ? "お気に入りから削除" : "お気に入りに追加"}
      disabled={favorites.saving || full}
      onClick={() => void favorites.save(marked ? ids.filter((item) => item !== id) : [...ids, id])}
      className={`absolute bottom-2 right-2 grid size-10 place-items-center rounded-full text-xl hover:bg-amber-50 disabled:opacity-40 ${marked ? "text-amber-700" : "text-gray-500"}`}
    >
      <span aria-hidden="true">{marked ? "★" : "☆"}</span>
    </button>
  );
}

const control = "rounded-md px-2 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-30";

export function FavoriteFeatureEditor() {
  const favorites = useContext(FavoritesContext);
  const data = favorites?.data;
  if (!favorites) return null;
  const ids = data?.ids ?? [];
  const full = ids.length >= FAVORITE_FEATURE_LIMIT;
  const { saving, save, error, reload } = favorites;
  function move(index: number, direction: number) {
    const next = [...ids];
    const other = index + direction;
    [next[index], next[other]] = [next[other], next[index]];
    void save(next);
  }
  return (
    <section id="favorite-editor" aria-labelledby="favorite-editor-heading" className="scroll-mt-32 space-y-3 rounded-2xl border border-emerald-200 bg-white p-4 sm:p-5" aria-busy={saving}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="favorite-editor-heading" className="text-sm font-black text-emerald-900">お気に入りを編集</h2>
        {data && <span className="text-xs text-gray-500">{ids.length} / {FAVORITE_FEATURE_LIMIT}件</span>}
      </div>
      <p className="text-xs text-gray-600">上から順にメニューバーへ表示されます。変更は自動で保存されます。</p>
      {error && <div role="alert" className="text-xs text-rose-700">{error} <button type="button" onClick={reload} className="font-bold underline">再読み込み</button></div>}
      {!data && !error && <p role="status" className="text-xs text-gray-500">読み込み中…</p>}
      {data && <>
        {ids.length === 0 && <p className="text-xs text-gray-500">機能一覧から☆でお気に入り追加</p>}
        <ol aria-label="お気に入りの表示順" className="divide-y divide-gray-100">
          {ids.map((id, index) => {
            const feature = data.features.find((item) => item.id === id);
            if (!feature) return null;
            return (
              <li key={id} className="flex items-center gap-1 py-1.5 text-sm">
                <span className="mr-auto">{feature.title}</span>
                <button type="button" className={control} aria-label={`${feature.title}を上へ`} onClick={() => move(index, -1)} disabled={saving || index === 0}>↑</button>
                <button type="button" className={control} aria-label={`${feature.title}を下へ`} onClick={() => move(index, 1)} disabled={saving || index === ids.length - 1}>↓</button>
                <button type="button" className={control} aria-label={`${feature.title}を削除`} onClick={() => void save(ids.filter((item) => item !== id))} disabled={saving}>削除</button>
              </li>
            );
          })}
        </ol>
        {full ? <p className="text-xs font-semibold text-emerald-800">上限に達しました。追加するには既存のお気に入りを削除してください。</p> : (
          <select
            aria-label="追加する機能"
            className="max-w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700"
            value=""
            disabled={saving || data.features.length === ids.length}
            onChange={(event) => { if (event.target.value) void save([...ids, event.target.value]); }}
          >
            <option value="">機能を選んで追加</option>
            {data.features.filter(({ id }) => !ids.includes(id)).map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
          </select>
        )}
      </>}
    </section>
  );
}
