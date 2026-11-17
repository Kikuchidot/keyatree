/**
 * 人事評価の算出エンジン（純粋関数・クライアント/サーバー両方で使用可）
 *
 * 定量は全社・個人・チームの月別目標/結果から達成率を求める。
 * 個人とチームは従来の「個人/チーム」配点を共有し、両方に有効な達成率が
 * ある期間は各50%、片方だけの期間はその項目に100%を配分する。
 * 目標値0の達成率は0除算を避けて未算出（null）とし、ポイントは加算しない。
 */

import {
  QUALITATIVE_MAX_POINTS,
  QUALITATIVE_MONTHLY_MAX,
  clampGokyu,
  quantWeightFor,
  rankForScore,
  salaryForGokyu,
  stageForGrade,
  type QuantWeight,
  type RankEntry,
  type Stage,
} from "./evaluationConfig";
import type {
  EvaluationRecord,
  MonthlyTargetResult,
  QualItem,
} from "./evaluationStore";

export type EvaluationComputed = {
  stage: Stage;
  weight: QuantWeight;
  monthlyCompanyRates: (number | null)[];
  monthlyPersonalRates: (number | null)[];
  monthlyTeamRates: (number | null)[];
  /** 旧UI・旧データ互換の個人/チーム合成達成率 */
  monthlyOtherRates: (number | null)[];
  companySum: { target: number; result: number };
  personalSum: { target: number; result: number };
  teamSum: { target: number; result: number };
  otherSum: { target: number; result: number };
  companyRate: number | null;
  personalRate: number | null;
  teamRate: number | null;
  otherRate: number | null;
  companyPoints: number;
  personalPoints: number;
  teamPoints: number;
  otherPoints: number;
  quantPoints: number;
  qualItemScores: number[];
  qualItemMax: number;
  qualScore: number;
  qualMax: number;
  qualRate: number | null;
  qualPoints: number;
  totalScore: number;
  rank: RankEntry;
  newGokyu: number;
  resultSalary: number;
  finalSalary: number;
  diffFromCurrent: number;
  adjustment: number;
};

function monthlyRate(entry: MonthlyTargetResult | undefined): number | null {
  if (!entry || !Number.isFinite(entry.target) || entry.target <= 0) return null;
  return Math.min((entry.result / entry.target) * 100, 100);
}

function hasEntry(entry: MonthlyTargetResult | undefined): boolean {
  return !!entry && Number.isFinite(entry.target) && Number.isFinite(entry.result);
}

function sumEntries(entries: (MonthlyTargetResult | undefined)[]): { target: number; result: number } {
  const sum = { target: 0, result: 0 };
  for (const entry of entries) {
    sum.target += entry?.target || 0;
    sum.result += entry?.result || 0;
  }
  return sum;
}

function totalRate(sum: { target: number; result: number }): number | null {
  return sum.target > 0 ? Math.min((sum.result / sum.target) * 100, 100) : null;
}

function averageRates(rates: (number | null)[]): number | null {
  const valid = rates.filter((rate): rate is number => rate !== null);
  return valid.length > 0 ? valid.reduce((sum, rate) => sum + rate, 0) / valid.length : null;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function qualItemScore(item: QualItem, months: string[]): number {
  return months.reduce((sum, month) => sum + (Number(item.monthlyScores?.[month]) || 0), 0);
}

export function computeEvaluation(
  record: Pick<
    EvaluationRecord,
    | "stageGrade"
    | "teamCode"
    | "currentGokyu"
    | "currentSalary"
    | "quantitative"
    | "qualitative"
    | "adjustment"
  >,
  months: string[]
): EvaluationComputed {
  const stage = stageForGrade(record.stageGrade);
  const weight = quantWeightFor(record.teamCode, record.stageGrade);
  const q = record.quantitative;

  const companyEntries = months.map((month) => q.companyMonthly?.[month]);
  const personalEntries = months.map(
    (month) => q.personalMonthly?.[month] ?? (weight.otherType === "personal" ? q.otherMonthly?.[month] : undefined),
  );
  const teamEntries = months.map(
    (month) => q.teamMonthly?.[month] ?? (weight.otherType === "team" ? q.otherMonthly?.[month] : undefined),
  );

  const companySum = companyEntries.some(hasEntry)
    ? sumEntries(companyEntries)
    : { target: q.companyTarget || 0, result: q.companyResult || 0 };
  const legacyOtherSum = { target: q.otherTarget || 0, result: q.otherResult || 0 };
  const personalSum = personalEntries.some(hasEntry)
    ? sumEntries(personalEntries)
    : weight.otherType === "personal"
      ? legacyOtherSum
      : { target: 0, result: 0 };
  const teamSum = teamEntries.some(hasEntry)
    ? sumEntries(teamEntries)
    : weight.otherType === "team"
      ? legacyOtherSum
      : { target: 0, result: 0 };

  const companyRate = totalRate(companySum);
  const personalRate = totalRate(personalSum);
  const teamRate = totalRate(teamSum);
  const otherRate = averageRates([personalRate, teamRate]);
  const companyPoints = companyRate !== null ? companyRate * weight.company : 0;
  const otherDivisor = [personalRate, teamRate].filter((rate) => rate !== null).length || 1;
  const personalPoints = personalRate !== null ? (personalRate * weight.other) / otherDivisor : 0;
  const teamPoints = teamRate !== null ? (teamRate * weight.other) / otherDivisor : 0;
  const otherPoints = personalPoints + teamPoints;
  const quantPoints = companyPoints + otherPoints;

  const items = record.qualitative || [];
  const qualItemMax = months.length * QUALITATIVE_MONTHLY_MAX;
  const qualItemScores = items.map((item) => qualItemScore(item, months));
  const qualScore = qualItemScores.reduce((a, b) => a + b, 0);
  const qualMax = items.length * qualItemMax;
  const qualRate = qualMax > 0 ? (qualScore / qualMax) * 100 : null;
  const qualPoints = qualRate !== null ? (qualRate / 100) * QUALITATIVE_MAX_POINTS : 0;

  const totalScore = quantPoints + qualPoints;
  const rank = rankForScore(totalScore);
  const currentGokyu = clampGokyu(stage, record.currentGokyu);
  const newGokyu = clampGokyu(stage, currentGokyu + rank.gokyuPoints);
  const resultSalary = salaryForGokyu(stage, newGokyu);
  const adjustment = Number(record.adjustment) || 0;
  const finalSalary = resultSalary + adjustment;

  const monthlyCompanyRates = companyEntries.map(monthlyRate);
  const monthlyPersonalRates = personalEntries.map(monthlyRate);
  const monthlyTeamRates = teamEntries.map(monthlyRate);

  return {
    stage,
    weight,
    monthlyCompanyRates: monthlyCompanyRates.map((rate) => (rate !== null ? round1(rate) : null)),
    monthlyPersonalRates: monthlyPersonalRates.map((rate) => (rate !== null ? round1(rate) : null)),
    monthlyTeamRates: monthlyTeamRates.map((rate) => (rate !== null ? round1(rate) : null)),
    monthlyOtherRates: months.map((_, index) => {
      const rate = averageRates([monthlyPersonalRates[index], monthlyTeamRates[index]]);
      return rate !== null ? round1(rate) : null;
    }),
    companySum,
    personalSum,
    teamSum,
    otherSum: {
      target: personalSum.target + teamSum.target,
      result: personalSum.result + teamSum.result,
    },
    companyRate: companyRate !== null ? round1(companyRate) : null,
    personalRate: personalRate !== null ? round1(personalRate) : null,
    teamRate: teamRate !== null ? round1(teamRate) : null,
    otherRate: otherRate !== null ? round1(otherRate) : null,
    companyPoints: round2(companyPoints),
    personalPoints: round2(personalPoints),
    teamPoints: round2(teamPoints),
    otherPoints: round2(otherPoints),
    quantPoints: round2(quantPoints),
    qualItemScores,
    qualItemMax,
    qualScore,
    qualMax,
    qualRate: qualRate !== null ? round1(qualRate) : null,
    qualPoints: round2(qualPoints),
    totalScore: round1(totalScore),
    rank,
    newGokyu,
    resultSalary,
    finalSalary,
    diffFromCurrent: finalSalary - record.currentSalary,
    adjustment,
  };
}

export function formatYen(n: number): string {
  return `¥${Math.round(n).toLocaleString("ja-JP")}`;
}
