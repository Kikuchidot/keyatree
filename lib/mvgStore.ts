import { getSupabaseAdmin, isSupabaseEnabled } from "@/lib/supabaseServer";

/**
 * MVG（Most Valuable Giver）投票を Supabase Storage に JSON として永続化。
 * スタッフ/目標ナビと同じく DDL 不要のバケット方式。
 */

const BUCKET = "mvg-votes";
const VOTE_PREFIX = "votes";
const REMOVAL_PREFIX = "vote-removals";

// ---- In-memory fallback ----
const g = globalThis as typeof globalThis & {
  __keyatreeMvgVotes?: MvgVote[];
  __keyatreeMvgRemovals?: Map<string, RemovalRecord>;
};
function getStore() {
  if (!g.__keyatreeMvgVotes) {
    g.__keyatreeMvgVotes = [];
  }
  return g.__keyatreeMvgVotes;
}

// ---- Storage helpers ----
type Admin = ReturnType<typeof getSupabaseAdmin>;
let bucketReady = false;

async function ensureBucket(supabase: Admin) {
  if (bucketReady) return;
  const { data } = await supabase.storage.getBucket(BUCKET);
  if (!data) {
    const { error } = await supabase.storage.createBucket(BUCKET, { public: false });
    if (error && !/exist/i.test(error.message)) {
      throw new Error(`bucket作成に失敗: ${error.message}`);
    }
  }
  bucketReady = true;
}

function votePath(id: string) {
  return `${VOTE_PREFIX}/${encodeURIComponent(id)}.json`;
}

async function putJson(supabase: Admin, path: string, value: unknown) {
  const { error } = await supabase.storage.from(BUCKET).upload(path, JSON.stringify(value), {
    contentType: "application/json",
    cacheControl: "0",
    upsert: true,
  });
  if (error) throw new Error(error.message);
}

async function getJson<T>(supabase: Admin, path: string, strict = false): Promise<T | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && serviceRoleKey) {
    try {
      const endpoint = `${url}/storage/v1/object/${BUCKET}/${path}?_cb=${Date.now()}`;
      const res = await fetch(endpoint, {
        headers: { Authorization: `Bearer ${serviceRoleKey}`, apikey: serviceRoleKey },
        cache: "no-store",
      });
      if (res.ok) return (await res.json()) as T;
      if (res.status === 404 && !strict) return null;
    } catch {
      // fall through
    }
  }
  const { data, error } = await supabase.storage.from(BUCKET).download(path);
  if (error || !data) {
    if (strict) throw error ?? new Error("Missing MVG storage object");
    return null;
  }
  try {
    return JSON.parse(await data.text()) as T;
  } catch (error) {
    if (strict) throw error;
    return null;
  }
}

async function listStoredJson<T>(supabase: Admin, prefix: string, strict = false): Promise<{ value: T; createdAt?: string }[]> {
  const pageSize = 100;
  const entries: { value: T; createdAt?: string }[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase.storage.from(BUCKET).list(prefix, {
      limit: pageSize, offset, sortBy: { column: "name", order: "asc" },
    });
    if (error) {
      if (offset === 0 && "statusCode" in error && String(error.statusCode) === "404") return [];
      throw error;
    }
    const files = data.filter((file) => file.name.endsWith(".json"));
    const results = await Promise.all(files.map(async (file) => ({
      value: await getJson<T>(supabase, `${prefix}/${file.name}`, strict), createdAt: file.created_at ?? undefined,
    })));
    for (const { value, createdAt } of results) {
      if (value !== null) entries.push({ value, createdAt });
      else if (strict) throw new Error("Invalid MVG storage object");
    }
    if (data.length < pageSize) return entries;
  }
}

// ---- Types ----
export type MvgVote = {
  id: string;
  period: string; // 年（例：2026）
  fromEmployeeId: string;
  fromEmployeeName: string;
  toEmployeeId: string;
  toEmployeeName: string;
  message: string;
  votedAt: string; // ISO日付
  submittedAt?: string;
};

// ---- CRUD ----
export async function createVote(input: {
  fromEmployeeId: string;
  fromEmployeeName: string;
  toEmployeeId: string;
  toEmployeeName: string;
  message: string;
  votedAt: string;
  period?: string;
}): Promise<MvgVote> {
  if (input.fromEmployeeId === input.toEmployeeId) {
    throw new Error("自分自身への投票はできません");
  }
  const vote: MvgVote = {
    id: crypto.randomUUID(),
    ...input,
    submittedAt: new Date().toISOString(),
    period: input.period ?? new Date(input.votedAt).getFullYear().toString(),
  };

  if (isSupabaseEnabled()) {
    const supabase = getSupabaseAdmin();
    await ensureBucket(supabase);
    await putJson(supabase, votePath(vote.id), vote);
  } else {
    getStore().push(vote);
  }
  return vote;
}

export async function listVotes(): Promise<MvgVote[]> {
  const { votes, records } = await readMvgState();
  return votes.filter((vote) => !isRemoved(records, vote.id)).sort(compareVoteDate);
}

export async function getVotesForEmployee(employeeId: string, period?: string): Promise<MvgVote[]> {
  const votes = await listVotes();
  return votes.filter((v) => v.toEmployeeId === employeeId && (!period || v.period === period));
}

export type MvgRankingEntry = {
  employeeId: string;
  name: string;
  count: number;
};

export async function getVoteCountsByPeriod(period: string): Promise<MvgRankingEntry[]> {
  const votes = await listVotes();
  const map = new Map<string, MvgRankingEntry>();
  for (const v of votes) {
    if (v.period !== period) continue;
    const existing = map.get(v.toEmployeeId);
    if (existing) {
      existing.count += 1;
    } else {
      map.set(v.toEmployeeId, {
        employeeId: v.toEmployeeId,
        name: v.toEmployeeName,
        count: 1,
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => b.count - a.count);
}

export async function getAvailablePeriods(): Promise<string[]> {
  const votes = await listVotes();
  const periods = new Set(votes.map((v) => v.period));
  const current = new Date().getFullYear().toString();
  periods.add(current);
  return Array.from(periods).sort((a, b) => b.localeCompare(a));
}

export async function updateVote(
  voteId: string,
  input: {
    message?: string;
    votedAt?: string;
  }
): Promise<MvgVote | null> {
  const votes = await listVotes();
  const target = votes.find((v) => v.id === voteId);
  if (!target) return null;
  const updated: MvgVote = { ...target };
  if (input.message !== undefined) updated.message = input.message;
  if (input.votedAt !== undefined) {
    updated.votedAt = input.votedAt;
  }
  if (isSupabaseEnabled()) {
    const supabase = getSupabaseAdmin();
    await ensureBucket(supabase);
    await putJson(supabase, votePath(updated.id), updated);
  } else {
    const store = getStore();
    const idx = store.findIndex((v) => v.id === voteId);
    if (idx >= 0) store[idx] = updated;
  }
  return updated;
}

type Actor = { id: string; name: string };
type RemovalRecord = { voteId: string; at: string; actor: Actor } & (
  | { kind: "request"; reason: string }
  | { kind: "decision"; approved: boolean }
  | { kind: "removal"; source: "sender" | "admin" }
);

type RemovalStatus = "active" | "pending" | "approved" | "rejected" | "removed";
export type MvgSentVote = Pick<MvgVote, "id" | "toEmployeeName" | "message" | "votedAt" | "submittedAt" | "period"> & {
  status: RemovalStatus;
  canRemoveNow: boolean;
};
export type MvgRemovalRequest = {
  voteId: string;
  applicant: string;
  recipient: string;
  message: string;
  votedAt: string;
  requestedAt: string;
  reason: string;
  status: Exclude<RemovalStatus, "active">;
  resolvedAt?: string;
};

type Mutation = { ok: true; status: "pending" | "approved" | "rejected" | "removed"; recipientId: string }
  | { ok: false; status: 403 | 404 | 409; message: string };

function recordKey(voteId: string, kind: RemovalRecord["kind"]) {
  return `${encodeURIComponent(voteId)}.${kind}.json`;
}

async function readMvgState() {
  if (!isSupabaseEnabled()) {
    return { votes: [...getStore()], records: new Map(g.__keyatreeMvgRemovals) };
  }
  const supabase = getSupabaseAdmin();
  const [votes, removals] = await Promise.all([
    listStoredJson<MvgVote>(supabase, VOTE_PREFIX),
    listStoredJson<RemovalRecord>(supabase, REMOVAL_PREFIX, true),
  ]);
  return {
    votes: votes.map(({ value, createdAt }) => ({ ...value, submittedAt: value.submittedAt ?? createdAt })),
    records: new Map(removals.map(({ value }) => [recordKey(value.voteId, value.kind), value])),
  };
}

async function addRemovalRecord(record: RemovalRecord): Promise<boolean> {
  const key = recordKey(record.voteId, record.kind);
  if (isSupabaseEnabled()) {
    const supabase = getSupabaseAdmin();
    const { error } = await supabase.storage.from(BUCKET).upload(`${REMOVAL_PREFIX}/${key}`, JSON.stringify(record), {
      contentType: "application/json", cacheControl: "0", upsert: false,
    });
    if (!error) return true;
    if ("statusCode" in error && String(error.statusCode) === "409") return false;
    if ("code" in error && (error.code === "Duplicate" || error.code === "ResourceAlreadyExists")) return false;
    throw error;
  }
  const records = g.__keyatreeMvgRemovals ??= new Map();
  if (records.has(key)) return false;
  records.set(key, record);
  return true;
}

function getRemovalRecords(records: Map<string, RemovalRecord>, voteId: string) {
  const request = records.get(recordKey(voteId, "request"));
  const decision = records.get(recordKey(voteId, "decision"));
  const removal = records.get(recordKey(voteId, "removal"));
  return {
    request: request?.kind === "request" ? request : undefined,
    decision: decision?.kind === "decision" ? decision : undefined,
    removal: removal?.kind === "removal" ? removal : undefined,
  };
}

function isRemoved(records: Map<string, RemovalRecord>, voteId: string) {
  const { decision, removal } = getRemovalRecords(records, voteId);
  return Boolean(removal || decision?.approved);
}

function removalStatus({ request, decision, removal }: ReturnType<typeof getRemovalRecords>): RemovalStatus {
  if (decision?.approved) return "approved";
  if (removal) return "removed";
  if (decision) return "rejected";
  return request ? "pending" : "active";
}

function sentTime(vote: MvgVote) {
  return Date.parse(vote.submittedAt ?? "");
}

function compareVoteDate(first: MvgVote, second: MvgVote) {
  return Date.parse(second.votedAt) - Date.parse(first.votedAt)
    || second.votedAt.localeCompare(first.votedAt) || sentTime(second) - sentTime(first) || first.id.localeCompare(second.id);
}

function ownVotes(votes: MvgVote[], senderId: string) {
  return votes.filter((vote) => vote.fromEmployeeId === senderId).sort((first, second) =>
    (sentTime(second) || 0) - (sentTime(first) || 0) || compareVoteDate(first, second));
}

function eligibleVoteIds(votes: MvgVote[], now: number) {
  const known = votes.filter((vote) => Number.isFinite(sentTime(vote)));
  const recent = known.slice(0, Math.max(0, 3 - (votes.length - known.length)));
  return new Set(recent.filter((vote) => {
    const age = now - sentTime(vote);
    return age >= 0 && age <= 24 * 60 * 60 * 1000;
  }).map((vote) => vote.id));
}

export async function listSentMvgVotes(senderId: string): Promise<MvgSentVote[]> {
  const { votes, records } = await readMvgState();
  const sent = ownVotes(votes, senderId);
  const eligible = eligibleVoteIds(sent, Date.now());
  return sent.map(({ id, toEmployeeName, message, votedAt, submittedAt, period }) => {
    const status = removalStatus(getRemovalRecords(records, id));
    return { id, toEmployeeName, message, votedAt, submittedAt, period, status, canRemoveNow: status === "active" && eligible.has(id) };
  });
}

const conflict = { ok: false, status: 409, message: "投票の状態が変わりました。最新の状態を確認してください。" } as const;

export async function removeOrRequestMvgVote(
  senderId: string, actor: Actor, voteId: string, mode: "remove" | "request", reason: string,
): Promise<Mutation> {
  const { votes, records } = await readMvgState();
  const sent = ownVotes(votes, senderId);
  const vote = sent.find((item) => item.id === voteId);
  if (!vote) return { ok: false, status: 403, message: "本人の投票のみ操作できます。" };
  if (removalStatus(getRemovalRecords(records, voteId)) !== "active") return conflict;
  const now = Date.now();
  const canRemove = eligibleVoteIds(sent, now).has(voteId);
  if ((mode === "remove") !== canRemove) return conflict;
  const base = { voteId, at: new Date(now).toISOString(), actor };
  const saved = await addRemovalRecord(canRemove ? { ...base, kind: "removal", source: "sender" } : { ...base, kind: "request", reason });
  return saved ? { ok: true, status: canRemove ? "removed" : "pending", recipientId: vote.toEmployeeId } : conflict;
}

export async function listMvgRemovalRequests(): Promise<MvgRemovalRequest[]> {
  const { votes, records } = await readMvgState();
  return votes.flatMap((vote): MvgRemovalRequest[] => {
    const state = getRemovalRecords(records, vote.id);
    if (!state.request) return [];
    const { at, actor, reason } = state.request;
    return [{
      voteId: vote.id, applicant: actor.name, recipient: vote.toEmployeeName, message: vote.message,
      votedAt: vote.votedAt, requestedAt: at, reason, status: removalStatus(state) as MvgRemovalRequest["status"],
      resolvedAt: state.decision?.at ?? state.removal?.at,
    }];
  }).sort((first, second) => Number(second.status === "pending") - Number(first.status === "pending")
    || second.requestedAt.localeCompare(first.requestedAt));
}

export async function reviewMvgRemoval(
  actor: Actor, voteId: string, mode: "approve" | "reject" | "admin-remove",
): Promise<Mutation> {
  const { votes, records } = await readMvgState();
  const vote = votes.find((item) => item.id === voteId);
  if (!vote) return { ok: false, status: 404, message: "投票が見つかりません。" };
  const status = removalStatus(getRemovalRecords(records, voteId));
  if (status !== "pending" && (mode !== "admin-remove" || (status !== "active" && status !== "rejected"))) return conflict;
  const base = { at: new Date().toISOString(), actor, voteId };
  const record: RemovalRecord = status === "pending"
    ? { ...base, kind: "decision", approved: mode !== "reject" }
    : { ...base, kind: "removal", source: "admin" };
  const saved = await addRemovalRecord(record);
  return saved ? { ok: true, status: record.kind === "removal" ? "removed" : record.approved ? "approved" : "rejected", recipientId: vote.toEmployeeId } : conflict;
}
