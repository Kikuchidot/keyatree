import { competencyItemsForGrade, competencyLabel } from "@/lib/qualitativeCompetencies";
import { validateGoalField, type GoalField, type GoalStage, type GoalSection } from "@/lib/quantitativeGoalWorkflow";

const numbers = [1, 2, 3, 4, 5];
export const qualitativeCompetencyOptions = competencyItemsForGrade("").map(competencyLabel);
const field = (key: string, label: string, type: GoalField["type"] = "area", rules: Partial<GoalField> = {}): GoalField => ({ key, label, type, ...rules });
const group = (title: string, build: (index: number, mark: string) => GoalField[]): GoalSection => ({ title, columns: numbers.map((index) => build(index, "①②③④⑤"[index - 1])) });
const evaluation = (prefix: "self" | "first" | "second", label: string) => group(`${label}・メッセージ`, (index, mark) => [
  field(`q_${prefix}_${index}`, `${label}${mark}`, "score", { competencyKey: `q_comp_${index}` }),
  field(`q_msg_${prefix}_${index}`, `${label}者メッセージ${mark}`, "area", { optional: true }),
]);

export const qualitativeGoalSections: Record<Exclude<GoalStage, "complete">, GoalSection[]> = {
  setup: [
    { title: "記入情報", columns: [[field("entry_date", "記入日", "date")]] },
    group("能力項目・主要な結果・達成行動・支援者", (index, mark) => {
      const supporter = `q_supporter_${index}_2`;
      const date = `q_supporter_date_${index}_2`;
      return [
        field(`q_comp_${index}`, `能力項目${mark}`, "competency", { optional: true }),
        field(`q_kr_item_${index}`, `主要な結果${mark}の項目`),
        field(`q_kr_num_${index}`, `主要な結果${mark}の数字`, "number"),
        field(`q_kr_action_${index}`, `達成行動${index}`),
        field(`q_supporter_${index}_1`, `依頼者${mark}1`, "text"),
        field(`q_supporter_date_${index}_1`, `依頼日${mark}1`, "date"),
        field(supporter, `依頼者${mark}2`, "text", { partner: date }),
        field(date, `依頼日${mark}2`, "date", { partner: supporter }),
        field(`q_support_content_${index}`, `支援内容${index}`),
      ];
    }),
  ],
  mid: [group("中間実績", (index) => [field(`q_mid_result_${index}`, `中間実績(${index})`, "number")])],
  monthly: [
    group("月間実績・原因・改善策", (index) => [
      field(`q_month_result_${index}`, `月間実績(${index})`, "number"),
      ...numbers.map((number) => field(`q_month_cause_${index}_${number}`, `月間原因(${index})-${number}`)),
      ...numbers.slice(0, 3).map((number) => field(`q_month_action_${index}_${number}`, `月間改善策(${index})-${number}`)),
    ]),
    evaluation("self", "自己評価"),
  ],
  primary: [evaluation("first", "一次評価")],
  secondary: [evaluation("second", "二次評価")],
};

export function editableQualitativeGoalFields(stage: GoalStage | null, answers: Record<string, string>) {
  return stage && stage !== "complete" ? qualitativeGoalSections[stage].flatMap(({ columns }) => columns.flat())
    .filter(({ competencyKey }) => !competencyKey || answers[competencyKey]?.trim()) : [];
}

export function qualitativeGoalValidation(stage: GoalStage, answers: Record<string, string>) {
  const errors = editableQualitativeGoalFields(stage, answers).flatMap((item) => {
    const value = answers[item.key];
    if (item.type === "score" && value?.trim() && value !== "0" && value !== "10") {
      return [{ key: item.key, message: `${item.label}は0または10を選択してください` }];
    }
    return validateGoalField(item, answers);
  });
  if (stage === "setup" && !numbers.some((index) => answers[`q_comp_${index}`]?.trim())) {
    errors.unshift({ key: "q_comp_1", message: "能力項目①〜⑤から1つ以上選択してください" });
  }
  return errors;
}

export function invalidQualitativeChoice(field: GoalField, value: string) {
  if (!value) return false;
  if (field.type === "score") return value !== "0" && value !== "10";
  return field.type === "competency" && !qualitativeCompetencyOptions.includes(value);
}
