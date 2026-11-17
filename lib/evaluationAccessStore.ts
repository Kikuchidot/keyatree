import "server-only";
import { getSupabaseAdmin, isSupabaseEnabled } from "@/lib/supabaseServer";
import {
  DEFAULT_EVALUATION_ACCESS,
  normalizeEvaluationAccess,
  type EvaluationAccessMember,
} from "@/lib/evaluationApproval";

const BUCKET = "staff";
const PATH = "permissions/evaluation-access.json";
const state = globalThis as typeof globalThis & { evaluationAccessMembers?: EvaluationAccessMember[] };

export async function getEvaluationAccess(): Promise<EvaluationAccessMember[]> {
  if (!isSupabaseEnabled()) {
    if (process.env.NODE_ENV === "production") throw new Error("評価権限の保存先が設定されていません");
    return (state.evaluationAccessMembers ?? DEFAULT_EVALUATION_ACCESS).map((member) => ({ ...member }));
  }
  const supabase = getSupabaseAdmin();
  const { data: bucket, error: bucketError } = await supabase.storage.getBucket(BUCKET);
  if (bucketError || !bucket || bucket.public) throw new Error("評価権限の保存先を確認できません");
  const storage = supabase.storage.from(BUCKET);
  const { data, error } = await storage.download(PATH);
  if (error) {
    if (error.status === 404 || Number(error.statusCode) === 404) {
      return DEFAULT_EVALUATION_ACCESS.map((member) => ({ ...member }));
    }
    throw new Error("評価権限の取得に失敗しました");
  }
  if (!data) throw new Error("評価権限の取得に失敗しました");
  const value: unknown = JSON.parse(await data.text());
  return normalizeEvaluationAccess(value);
}

export async function getEvaluationAccessIds(): Promise<string[]> {
  return (await getEvaluationAccess()).map((member) => member.employeeId);
}

export async function saveEvaluationAccess(members: EvaluationAccessMember[]): Promise<void> {
  const normalized = normalizeEvaluationAccess(members);
  if (!isSupabaseEnabled()) {
    if (process.env.NODE_ENV === "production") throw new Error("評価権限の保存先が設定されていません");
    state.evaluationAccessMembers = normalized;
    return;
  }
  const { error } = await getSupabaseAdmin().storage.from(BUCKET).upload(PATH, JSON.stringify(normalized), {
    contentType: "application/json",
    cacheControl: "0",
    upsert: true,
  });
  if (error) throw new Error("評価権限の保存に失敗しました");
}
