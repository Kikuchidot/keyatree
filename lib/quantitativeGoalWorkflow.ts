import type { NavigatorRecord } from "./goalNavigatorStore";

export const goalStages = ["setup", "mid", "monthly", "primary", "secondary"] as const;
export type GoalStage = (typeof goalStages)[number] | "complete";
export type QuantitativeWorkflow = { period: string; stage: GoalStage; draftSavedAt?: string };
export type GoalFieldError = { key: string; message: string };
export type GoalField = { key: string; label: string; type: "text" | "area" | "date" | "number" | "score" | "competency"; partner?: string; optional?: boolean; competencyKey?: string };
export type GoalSection = { title: string; columns: GoalField[][] };
export const goalStageLabels: Record<GoalStage, string> = {
  setup: "目標設定", mid: "中間振り返り", monthly: "月間振り返り", primary: "一次承認", secondary: "二次承認", complete: "完了",
};
export const goalSubmitLabels = { setup: "目標設定を提出", mid: "中間振り返りを提出", monthly: "月間振り返りを提出", primary: "一次承認する", secondary: "二次承認する", complete: "完了" };
const numbers = [1, 2, 3];
const targets = ["company", "team", "personal"];
const marks = ["①", "②", "③"];
const field = (key: string, label: string, type: GoalField["type"] = "text", partner?: string): GoalField => ({ key, label, type, partner });
const section = (title: string, columns: GoalField[][]): GoalSection => ({ title, columns });
const sectionByTarget = (title: string, build: (target: string, mark: string, index: number) => GoalField[]) => section(title, targets.map((target, index) => build(target, marks[index], index)));

export const goalSections: Record<Exclude<GoalStage, "complete">, GoalSection[]> = {
  setup: [
    section("記入情報", [[field("entry_date", "記入日", "date")]]),
    sectionByTarget("全社・チーム・個人定量目標", (target, mark) => [field(`${target}_deadline`, `目標達成期日${mark}`, "date"), field(`${target}_value`, `目標数値${mark}`, "number"), field(`${target}_item`, `目標項目${mark}`, "area")]),
    section("目的", [[field("purpose_visible1", "目に見えるもの1", "area"), field("purpose_visible2", "目に見えるもの2", "area")], [field("purpose_mind1", "心の変化1", "area"), field("purpose_mind2", "心の変化2", "area")]]),
    sectionByTarget("主要な結果", (_, mark, index) => [field(`kr${index + 1}_item`, `主要な結果${mark}の項目`, "area"), field(`kr${index + 1}_value`, `主要な結果${mark}の数字`, "number")]),
    section("達成行動", numbers.map((number) => [field(`action${number}`, `達成行動${number}`, "area")])),
    sectionByTarget("支援者・支援内容", (_, mark, index) => {
      const key = `supporter${index + 1}`;
      return [field(`${key}_1`, `依頼者${mark}1`), field(`${key}_1_date`, `依頼日${mark}1`, "date"), field(`${key}_2`, `依頼者${mark}2`, "text", `${key}_2_date`), field(`${key}_2_date`, `依頼日${mark}2`, "date", `${key}_2`), field(`support_detail${index + 1}`, `支援内容${index + 1}`, "area")];
    }),
  ],
  mid: [sectionByTarget("中間実績", (_, mark, index) => [field(`mid_result${index + 1}`, `中間実績${mark}`, "number")])],
  monthly: [
    sectionByTarget("結果数値・月間実績", (target, mark, index) => [field(`${target}_result`, `結果数値${mark}`, "number"), field(`monthly_result${index + 1}`, `月間実績${mark}`, "number")]),
    sectionByTarget("月間原因", (_, mark, index) => [1, 2, 3, 4, 5].map((number) => field(`cause${index + 1}_${number}`, `月間原因${mark}-${number}`))),
    sectionByTarget("月間改善策", (_, mark, index) => numbers.map((number) => field(`improve${index + 1}_${number}`, `月間改善策${mark}-${number}`))),
  ],
  primary: [sectionByTarget("一次評価メッセージ（任意）", (target, mark) => [field(`${target}_eval1`, `月間定量一次評価者メッセージ${mark}`, "area")])],
  secondary: [sectionByTarget("二次評価メッセージ（任意）", (target, mark) => [field(`${target}_eval2`, `月間定量二次評価者メッセージ${mark}`, "area")])],
};

export function isGoalPeriod(period: unknown): period is string {
  return typeof period === "string" && /^20\d{2}-(0[1-9]|1[0-2])$/.test(period);
}

export function todayJst(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  return ["year", "month", "day"].map((part) => parts.find(({ type }) => type === part)?.value).join("-");
}

export function recordGoalPeriod(record: Pick<NavigatorRecord, "title" | "quantitativeWorkflow" | "qualitativeWorkflow" | "status" | "createdAt">) {
  const workflow = getGoalWorkflow(record);
  const titlePeriod = (record.title || "").match(/^(\d{4})年(\d{2})月/)?.slice(1).join("-");
  const period = workflow?.period ?? titlePeriod;
  if (isGoalPeriod(period)) return period;
  if (!workflow && (record.status === "draft" || record.status === "rejected")) {
    const created = new Date(record.createdAt);
    if (Number.isFinite(created.getTime())) return todayJst(created).slice(0, 7);
  }
  return null;
}

export function needsSecondary(period: string) {
  return ["04", "08", "12"].includes(period.slice(5));
}

export function goalDeadline(period: string, stage: Exclude<GoalStage, "complete">) {
  if (stage === "secondary" && !needsSecondary(period)) return null;
  if (stage === "setup" || stage === "mid") return `${period}-${stage === "setup" ? "03" : "17"}`;
  const [year, month] = period.split("-").map(Number);
  return `${month === 12 ? year + 1 : year}-${String(month === 12 ? 1 : month + 1).padStart(2, "0")}-${stage === "monthly" ? "03" : stage === "primary" ? "06" : "09"}`;
}

export function nextGoalStage(stage: Exclude<GoalStage, "complete">, period: string): GoalStage {
  if (stage === "setup") return "mid";
  if (stage === "mid") return "monthly";
  if (stage === "monthly") return "primary";
  return stage === "primary" && needsSecondary(period) ? "secondary" : "complete";
}

export function editableGoalFields(stage: GoalStage | null) {
  return stage && stage !== "complete" ? goalSections[stage].flatMap(({ columns }) => columns.flat()) : [];
}

export function getGoalWorkflow(record: Pick<NavigatorRecord, "quantitativeWorkflow" | "qualitativeWorkflow">) {
  return record.quantitativeWorkflow ?? record.qualitativeWorkflow;
}

export function currentGoalStage(record: NavigatorRecord): GoalStage | null {
  return getGoalWorkflow(record)?.stage ?? (record.status === "draft" || record.status === "rejected" ? "setup" : null);
}

export function goalStageEditable(stage: GoalStage | null, period: string, role: { owner: boolean; primary: boolean; secondary: boolean }) {
  if (stage === "primary") return !role.owner && role.primary;
  if (stage === "secondary") return !role.owner && role.secondary && needsSecondary(period);
  return role.owner && (stage === "setup" || stage === "mid" || stage === "monthly");
}

export function goalValidation(stage: GoalStage, answers: Record<string, string>): GoalFieldError[] {
  if (stage === "primary" || stage === "secondary" || stage === "complete") return [];
  return editableGoalFields(stage).flatMap((field) => validateGoalField(field, answers));
}

export function validateGoalField({ key, label, type, partner, optional }: GoalField, answers: Record<string, string>): GoalFieldError[] {
  const value = answers[key]?.trim();
  const error = (reason: string) => [{ key, message: `${label}${reason}` }];
  if (!value) return optional || (partner && !answers[partner]?.trim()) ? [] : error("が未入力です");
  if (type === "number" && !/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(value.normalize("NFKC"))) return error("は数値で入力してください");
  if (type === "date" && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value)) return error("を正しい日付で入力してください");
  return [];
}

export function goalStatusLabel(record: NavigatorRecord) {
  const workflow = getGoalWorkflow(record);
  if (!workflow) return { draft: "下書き", submitted: "提出済み（旧形式）", approved: "承認済み（旧形式）", rejected: "差戻し" }[record.status];
  if (workflow.stage === "complete") return "承認完了";
  if (workflow.draftSavedAt) return `下書き保存 · ${goalStageLabels[workflow.stage]}`;
  return `${goalStageLabels[workflow.stage]}${workflow.stage === "primary" || workflow.stage === "secondary" ? "待ち" : "入力待ち"}`;
}
