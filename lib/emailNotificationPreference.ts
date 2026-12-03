import { getSupabaseAdmin, isSupabaseEnabled } from "@/lib/supabaseServer";

const prefix = "email-notification-opt-outs";
const globalStore = globalThis as typeof globalThis & { keyatreeEmailOptOuts?: Set<string> };

function memoryOptOuts() {
  return (globalStore.keyatreeEmailOptOuts ??= new Set());
}

function fileName(accountId: string) {
  return `${Buffer.from(accountId).toString("base64url")}.json`;
}

export async function emailNotificationEnabled(accountId: string): Promise<boolean> {
  if (!isSupabaseEnabled()) return !memoryOptOuts().has(accountId);
  const name = fileName(accountId);
  const { data, error } = await getSupabaseAdmin().storage.from("staff").list(prefix, { search: name });
  if (error || !data) throw new Error("email preference read failed");
  return !data.some((entry) => entry.name === name);
}

export async function setEmailNotificationEnabled(accountId: string, enabled: boolean): Promise<void> {
  if (!isSupabaseEnabled()) {
    if (enabled) memoryOptOuts().delete(accountId);
    else memoryOptOuts().add(accountId);
    return;
  }
  const storage = getSupabaseAdmin().storage.from("staff");
  const path = `${prefix}/${fileName(accountId)}`;
  const { error } = enabled
    ? await storage.remove([path])
    : await storage.upload(path, "{}", { contentType: "application/json", cacheControl: "0", upsert: true });
  if (error) throw new Error("email preference write failed");
}
