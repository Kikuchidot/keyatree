export const MVG_2027_PERIOD = "2027";
export const MVG_2027_TITLE = "2027年度MVG";
export const MVG_2027_START_AT = "2026-12-01T00:00:00+09:00";
export const MVG_2027_END_AT = "2027-11-30T23:59:59.999+09:00";
export const MVG_2027_SCHEDULE = {
  period: MVG_2027_PERIOD,
  startAt: MVG_2027_START_AT,
  endAt: MVG_2027_END_AT,
};

export type MvgSchedule = {
  period: string;
  startAt?: string;
  endAt?: string;
};

export function getMvgScheduleError(
  event: MvgSchedule | null,
  now = new Date()
): string | null {
  if (!event) return null;
  const time = now.getTime();
  if (event.startAt) {
    const start = new Date(event.startAt).getTime();
    if (Number.isFinite(start) && time < start) {
      return event.period === MVG_2027_PERIOD
        ? "2027年度MVGの投票は2026年12月1日0時から受付開始です"
        : "投票受付開始前です";
    }
  }
  if (event.endAt) {
    const end = new Date(event.endAt).getTime();
    if (Number.isFinite(end) && time > end) return "投票受付期間は終了しました";
  }
  return null;
}

export function getDefaultMvgPeriod<T extends MvgSchedule>(
  events: T[],
  now = new Date()
): string {
  const time = now.getTime();
  const scheduled = events.filter((event) => {
    const start = event.startAt ? new Date(event.startAt).getTime() : NaN;
    return Number.isFinite(start);
  });
  const active = scheduled.find((event) => {
    const start = new Date(event.startAt!).getTime();
    const end = event.endAt ? new Date(event.endAt).getTime() : Infinity;
    return start <= time && time <= end;
  });
  if (active) return active.period;

  const upcoming = scheduled
    .filter((event) => new Date(event.startAt!).getTime() > time)
    .sort((a, b) => new Date(a.startAt!).getTime() - new Date(b.startAt!).getTime());
  if (upcoming[0]) return upcoming[0].period;

  return new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
  }).format(now);
}

export function toJstDateTimeLocal(iso?: string): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

export function fromJstDateTimeLocal(value: string, endOfMinute = false): string | undefined {
  return value ? `${value}:${endOfMinute ? "59.999" : "00"}+09:00` : undefined;
}
