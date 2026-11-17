import { getSupabaseAdmin, isSupabaseEnabled } from "@/lib/supabaseServer";
import type { EvaluationApprovalStatus } from "@/lib/evaluationApproval";
import type { FinalEvaluationResult } from "@/lib/evaluationSharing";

/**
 * 人事評価の永続化層。Supabase Storage バケットJSON方式
 * （mvgEventStore / goalNavigatorStore と同じパターン）。env 未設定時はメモリfallback。
 */

export type EvaluationCool = 1 | 2 | 3;

export type EvaluationPeriod = {
  id: string;
  year: number;
  /** 新形式: 第1=1〜4月、第2=5〜8月、第3=9〜12月 */
  cool?: EvaluationCool;
  /** 旧形式の四半期期間も読み込み専用で保持 */
  quarter?: 1 | 2 | 3 | 4;
  label: string;
  months: string[];
  status: "open" | "closed";
  createdAt: string;
  updatedAt: string;
};

export type QualItem = {
  label: string;
  /** 月（"2026-07"） → 点数（0〜10） */
  monthlyScores: Record<string, number>;
};

/** 月別の目標値・結果値 */
export type MonthlyTargetResult = { target: number; result: number };

export type QuantitativeData = {
  companyMonthly: Record<string, MonthlyTargetResult>;
  /** 旧形式。otherType に応じて個人またはチームとして読み込む */
  otherMonthly: Record<string, MonthlyTargetResult>;
  personalMonthly?: Record<string, MonthlyTargetResult>;
  teamMonthly?: Record<string, MonthlyTargetResult>;
  /** 旧形式（期間合算値）。月別入力がない場合のフォールバック */
  companyTarget?: number;
  companyResult?: number;
  otherTarget?: number;
  otherResult?: number;
  /** 自動取込元の定量目標シートrecordId */
  sourceRecordIds: string[];
};

export type EvaluationRecord = {
  id: string;
  periodId: string;
  employeeId: string;
  employeeName: string;
  teamCode: string;
  teamLabel: string;
  stageGrade: string;
  /** 現状の評価ランク（S/A/B/C/D/E）。スタッフマスターの evaluationRank から取込 */
  currentRank?: string;
  /** 現状号俸 */
  currentGokyu: number;
  /** ①現状基本給 */
  currentSalary: number;
  quantitative: QuantitativeData;
  qualitative: QualItem[];
  /** 手動調整額（③-②） */
  adjustment: number;
  status: EvaluationApprovalStatus;
  primaryApprovedAt?: string;
  primaryApprovedBy?: string;
  returnedAt?: string;
  returnedBy?: string;
  /** ③確定基本給（最終承認時のみ） */
  finalSalary?: number;
  confirmedAt?: string;
  confirmedBy?: string;
  finalResult?: FinalEvaluationResult;
  finalComment?: string;
  sharedAt?: string;
  sharedBy?: string;
  createdAt: string;
  updatedAt: string;
};

export type EvaluationNotification = {
  id: string;
  employeeId: string;
  recordId: string;
  title: string;
  createdAt: string;
  readAt?: string;
};

/** 読み込み時に旧形式を正規化する（companyMonthly/otherMonthly を保証） */
function normalizeRecord(record: EvaluationRecord): EvaluationRecord {
  const q = (record.quantitative || {}) as QuantitativeData;
  return {
    ...record,
    quantitative: {
      ...q,
      companyMonthly: q.companyMonthly || {},
      otherMonthly: q.otherMonthly || {},
      personalMonthly: q.personalMonthly || {},
      teamMonthly: q.teamMonthly || {},
      sourceRecordIds: q.sourceRecordIds || [],
    },
    qualitative: record.qualitative || [],
  };
}

const BUCKET = "evaluations";
const PERIOD_PREFIX = "periods/";
const RECORD_PREFIX = "records/";
const NOTIFICATION_PREFIX = "notifications/";

function periodPath(id: string) {
  return `${PERIOD_PREFIX}${id}.json`;
}
function recordPath(id: string) {
  return `${RECORD_PREFIX}${id}.json`;
}
function notificationPath(employeeId: string, id: string) {
  return `${NOTIFICATION_PREFIX}${encodeURIComponent(employeeId)}/${encodeURIComponent(id)}.json`;
}

async function ensureBucket(supabase: ReturnType<typeof getSupabaseAdmin>) {
  const { data: buckets } = await supabase.storage.listBuckets();
  if (!buckets?.find((b) => b.name === BUCKET)) {
    await supabase.storage.createBucket(BUCKET, { public: false });
  }
}

async function getJson<T>(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  path: string
): Promise<T | null> {
  const { data, error } = await supabase.storage.from(BUCKET).download(path);
  if (error || !data) return null;
  const text = await data.text();
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

async function putJson(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  path: string,
  value: unknown
) {
  const blob = new Blob([JSON.stringify(value, null, 2)], {
    type: "application/json",
  });
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, {
    upsert: true,
    contentType: "application/json",
  });
  if (error) throw new Error("評価データの保存に失敗しました");
}

async function listJson<T>(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  prefix: string
): Promise<T[]> {
  const { data, error } = await supabase.storage.from(BUCKET).list(prefix, { limit: 5000 });
  if (error) return [];
  const files = (data || []).filter((f) => f.name.endsWith(".json"));
  const parsed = await Promise.all(
    files.map((f) => getJson<T>(supabase, `${prefix}${f.name}`))
  );
  const result: T[] = [];
  for (const v of parsed) {
    if (v !== null) result.push(v as T);
  }
  return result;
}

// ---- In-memory fallback ----
function getMemoryStore<T>(key: string): T[] {
  const g = globalThis as unknown as Record<string, unknown>;
  const k = `__keyatree_eval_${key}__`;
  if (!Array.isArray(g[k])) g[k] = [];
  return g[k] as T[];
}

// ---- Periods ----

export function monthsForCool(year: number, cool: EvaluationCool): string[] {
  const startMonth = (cool - 1) * 4 + 1;
  return [0, 1, 2, 3].map((i) => `${year}-${String(startMonth + i).padStart(2, "0")}`);
}

export function monthsForQuarter(year: number, quarter: 1 | 2 | 3 | 4): string[] {
  const startMonth = (quarter - 1) * 3 + 1;
  return [0, 1, 2].map((i) => `${year}-${String(startMonth + i).padStart(2, "0")}`);
}

function periodStart(period: EvaluationPeriod): number {
  return Number((period.months[0] || `${period.year}-01`).replace("-", ""));
}

export async function listEvaluationPeriods(): Promise<EvaluationPeriod[]> {
  let periods: EvaluationPeriod[];
  if (isSupabaseEnabled()) {
    const supabase = getSupabaseAdmin();
    await ensureBucket(supabase);
    periods = await listJson<EvaluationPeriod>(supabase, PERIOD_PREFIX);
  } else {
    periods = getMemoryStore<EvaluationPeriod>("periods");
  }
  return periods.sort((a, b) => periodStart(b) - periodStart(a));
}

export async function getEvaluationPeriod(id: string): Promise<EvaluationPeriod | null> {
  if (isSupabaseEnabled()) {
    const supabase = getSupabaseAdmin();
    await ensureBucket(supabase);
    return await getJson<EvaluationPeriod>(supabase, periodPath(id));
  }
  return getMemoryStore<EvaluationPeriod>("periods").find((p) => p.id === id) ?? null;
}

export async function findEvaluationPeriod(
  year: number,
  cool: EvaluationCool
): Promise<EvaluationPeriod | null> {
  const periods = await listEvaluationPeriods();
  return periods.find((p) => p.year === year && p.cool === cool) ?? null;
}

export async function saveEvaluationPeriod(input: {
  year: number;
  cool: EvaluationCool;
}): Promise<EvaluationPeriod> {
  const now = new Date().toISOString();
  const id = `${input.year}-c${input.cool}`;
  const existing = await getEvaluationPeriod(id);
  const period: EvaluationPeriod = existing
    ? { ...existing, updatedAt: now }
    : {
        id,
        year: input.year,
        cool: input.cool,
        label: `${input.year} 第${input.cool}クール`,
        months: monthsForCool(input.year, input.cool),
        status: "open",
        createdAt: now,
        updatedAt: now,
      };

  if (isSupabaseEnabled()) {
    const supabase = getSupabaseAdmin();
    await ensureBucket(supabase);
    await putJson(supabase, periodPath(id), period);
  } else {
    const store = getMemoryStore<EvaluationPeriod>("periods");
    const idx = store.findIndex((p) => p.id === id);
    if (idx >= 0) store[idx] = period;
    else store.push(period);
  }
  return period;
}

// ---- Records ----

export async function listEvaluationRecords(periodId?: string): Promise<EvaluationRecord[]> {
  let records: EvaluationRecord[];
  if (isSupabaseEnabled()) {
    const supabase = getSupabaseAdmin();
    await ensureBucket(supabase);
    records = await listJson<EvaluationRecord>(supabase, RECORD_PREFIX);
  } else {
    records = getMemoryStore<EvaluationRecord>("records");
  }
  const filtered = periodId ? records.filter((r) => r.periodId === periodId) : records;
  return filtered
    .map(normalizeRecord)
    .sort((a, b) => a.employeeName.localeCompare(b.employeeName, "ja"));
}

export async function getEvaluationRecord(id: string): Promise<EvaluationRecord | null> {
  let record: EvaluationRecord | null = null;
  if (isSupabaseEnabled()) {
    const supabase = getSupabaseAdmin();
    await ensureBucket(supabase);
    record = await getJson<EvaluationRecord>(supabase, recordPath(id));
  } else {
    record = getMemoryStore<EvaluationRecord>("records").find((r) => r.id === id) ?? null;
  }
  return record ? normalizeRecord(record) : record;
}

export async function saveEvaluationRecord(record: EvaluationRecord): Promise<EvaluationRecord> {
  const next = { ...record, updatedAt: new Date().toISOString() };
  if (isSupabaseEnabled()) {
    const supabase = getSupabaseAdmin();
    await ensureBucket(supabase);
    await putJson(supabase, recordPath(next.id), next);
  } else {
    const store = getMemoryStore<EvaluationRecord>("records");
    const idx = store.findIndex((r) => r.id === next.id);
    if (idx >= 0) store[idx] = next;
    else store.push(next);
  }
  return next;
}

export async function upsertEvaluationRecords(
  records: EvaluationRecord[]
): Promise<EvaluationRecord[]> {
  await Promise.all(records.map((r) => saveEvaluationRecord(r)));
  return records;
}

// ---- Display order ----
const ROSTER_PATH = "settings/roster.json";

export async function getEvaluationRosterOrder(): Promise<string[]> {
  if (isSupabaseEnabled()) {
    const supabase = getSupabaseAdmin();
    await ensureBucket(supabase);
    const data = await getJson<{ order?: string[] }>(supabase, ROSTER_PATH);
    return Array.isArray(data?.order) ? data.order : [];
  }
  const g = globalThis as typeof globalThis & { __keyatreeEvaluationRosterOrder?: string[] };
  return g.__keyatreeEvaluationRosterOrder ?? [];
}

export async function saveEvaluationRosterOrder(order: string[]): Promise<void> {
  const clean = Array.from(new Set(order.filter((id) => typeof id === "string" && id.trim())));
  if (isSupabaseEnabled()) {
    const supabase = getSupabaseAdmin();
    await ensureBucket(supabase);
    await putJson(supabase, ROSTER_PATH, { order: clean });
    return;
  }
  const g = globalThis as typeof globalThis & { __keyatreeEvaluationRosterOrder?: string[] };
  g.__keyatreeEvaluationRosterOrder = clean;
}

// ---- Employee share notifications ----
export async function saveEvaluationNotification(notification: EvaluationNotification): Promise<void> {
  if (isSupabaseEnabled()) {
    const supabase = getSupabaseAdmin();
    await ensureBucket(supabase);
    await putJson(supabase, notificationPath(notification.employeeId, notification.id), notification);
    return;
  }
  const store = getMemoryStore<EvaluationNotification>("notifications");
  const index = store.findIndex((item) => item.id === notification.id && item.employeeId === notification.employeeId);
  if (index >= 0) store[index] = notification;
  else store.push(notification);
}

export async function listEvaluationNotifications(employeeId: string): Promise<EvaluationNotification[]> {
  let notifications: EvaluationNotification[];
  if (isSupabaseEnabled()) {
    const supabase = getSupabaseAdmin();
    await ensureBucket(supabase);
    notifications = await listJson<EvaluationNotification>(
      supabase,
      `${NOTIFICATION_PREFIX}${encodeURIComponent(employeeId)}/`,
    );
  } else {
    notifications = getMemoryStore<EvaluationNotification>("notifications")
      .filter((item) => item.employeeId === employeeId);
  }
  return notifications
    .filter((item) => item.employeeId === employeeId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function markEvaluationNotificationRead(
  employeeId: string,
  id: string,
  readAt: string,
): Promise<boolean> {
  const notification = (await listEvaluationNotifications(employeeId)).find((item) => item.id === id);
  if (!notification) return false;
  await saveEvaluationNotification({ ...notification, readAt: notification.readAt ?? readAt });
  return true;
}
