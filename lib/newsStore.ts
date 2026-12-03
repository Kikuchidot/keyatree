import "server-only";
import { getSupabaseAdmin, isSupabaseEnabled } from "@/lib/supabaseServer";
import { mergeNews, parseNewsInput, type NewsEntry, type NewsRecord } from "@/lib/news";

const prefix = "news";
const state = globalThis as typeof globalThis & { keyatreeNews?: Map<string, NewsRecord> };

function memory() {
  return state.keyatreeNews ??= new Map();
}

function storage() {
  return getSupabaseAdmin().storage.from("staff");
}

export async function listNews() {
  if (!isSupabaseEnabled()) {
    if (process.env.NODE_ENV === "production") throw new Error("NEWS storage is not configured");
    return mergeNews([...memory().values()]);
  }
  const bucket = storage();
  const records: NewsRecord[] = [];
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await bucket.list(prefix, { limit: 100, offset, sortBy: { column: "name", order: "asc" } });
    if (error) throw new Error("NEWS list failed");
    const files = data.filter((item) => item.name.endsWith(".json"));
    for (let start = 0; start < files.length; start += 10) {
      records.push(...await Promise.all(files.slice(start, start + 10).map(async (file): Promise<NewsRecord> => {
        const { data, error } = await bucket.download(`${prefix}/${file.name}`, { cacheNonce: file.updated_at ?? undefined });
        if (error) throw new Error("NEWS read failed");
        const record = JSON.parse(await data.text());
        const id = file.name.slice(0, -5);
        if (record?.id !== id) throw new Error("Invalid NEWS record");
        if (record.deleted === true) return { id, deleted: true };
        const input = parseNewsInput(record);
        if (!input) throw new Error("Invalid NEWS record");
        return { id, ...input, updatedAt: file.updated_at || file.created_at || "" };
      })));
    }
    if (data.length < 100) break;
  }
  return mergeNews(records);
}

export async function saveNews(record: Omit<NewsEntry, "updatedAt"> | { id: string; deleted: true }) {
  if (!isSupabaseEnabled()) {
    if (process.env.NODE_ENV === "production") throw new Error("NEWS storage is not configured");
    memory().set(record.id, "deleted" in record ? record : { ...record, updatedAt: new Date().toISOString() });
    return;
  }
  const { error } = await storage().upload(`${prefix}/${record.id}.json`, JSON.stringify(record), {
    contentType: "application/json", cacheControl: "0", upsert: true,
  });
  if (error) throw new Error("NEWS save failed");
}
