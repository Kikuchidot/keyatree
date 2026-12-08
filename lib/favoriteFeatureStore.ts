import "server-only";
import { parseFavoriteFeatureIds } from "@/lib/favoriteFeatures";
import { getSupabaseAdmin, isSupabaseEnabled } from "@/lib/supabaseServer";

const bucketName = "staff";
const prefix = "favorite-features";
const globalStore = globalThis as typeof globalThis & { keyatreeFavoriteFeatures?: Map<string, string[]> };

function memory() {
  if (process.env.NODE_ENV === "production") throw new Error("favorite storage unavailable");
  return (globalStore.keyatreeFavoriteFeatures ??= new Map<string, string[]>());
}

function fileName(accountId: string) {
  return `${Buffer.from(accountId).toString("base64url")}.json`;
}

async function storage() {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.storage.getBucket(bucketName);
  if (error || !data || data.public !== false) throw new Error("favorite storage unavailable");
  return supabase.storage.from(bucketName);
}

export async function readFavoriteFeatureIds(accountId: string): Promise<string[]> {
  if (!isSupabaseEnabled()) return [...(memory().get(accountId) ?? [])];
  const store = await storage();
  const name = fileName(accountId);
  const { data, error } = await store.download(`${prefix}/${name}`);
  if (error && (error.status === 404 || Number(error.statusCode) === 404)) return [];
  if (error || !data) throw new Error("favorite read failed");
  const ids = parseFavoriteFeatureIds(JSON.parse(await data.text()));
  if (!ids) throw new Error("invalid favorite data");
  return ids;
}

export async function writeFavoriteFeatureIds(accountId: string, ids: string[]) {
  if (!isSupabaseEnabled()) {
    memory().set(accountId, [...ids]);
    return;
  }
  const { error } = await (await storage()).upload(`${prefix}/${fileName(accountId)}`, JSON.stringify(ids), {
    contentType: "application/json",
    cacheControl: "0",
    upsert: true,
  });
  if (error) throw new Error("favorite write failed");
}
