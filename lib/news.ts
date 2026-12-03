export type NewsItem = {
  id: string;
  title: string;
  body: string;
  date: string;
  category: string;
};

export type NewsInput = Omit<NewsItem, "id"> & {
  published: boolean;
  order: number;
  startsOn: string;
  endsOn: string;
};
export type NewsEntry = NewsInput & { id: string };
export type NewsRecord = NewsEntry | { id: string; deleted: true };

const originalNews: NewsItem[] = [
  {
    id: "n1",
    title: "下半期総会に関するお知らせ",
    body: "今年度の下半期総会を11月30日（土）10:00より本社会議室にて開催します。全社員参加必須となりますので、スケジュールの確保をお願いいたします。詳細は後日メールにてご案内します。",
    date: "2025-05-08",
    category: "社内通知",
  },
  {
    id: "n2",
    title: "10月より新オフィスへ移転予定",
    body: "10月1日より本社オフィスを山梨県甲府市〇〇町1-2-3 新ビル5Fへ移転いたします。移転作業は9月28日〜30日を予定しています。詳細は総務部までお問い合わせください。",
    date: "2025-05-07",
    category: "社内通知",
  },
  {
    id: "n3",
    title: "来月の全体会議は11月15日（金）13:00〜",
    body: "11月の全体会議を11月15日（金）13:00〜15:00、本社大会議室にて実施します。各部門の下半期進捗報告と来期計画の共有を予定しています。資料は前日までに提出をお願いします。",
    date: "2025-05-06",
    category: "社内通知",
  },
  {
    id: "n4",
    title: "鈴木一郎さんが今月の社内MVPを受賞しました！",
    body: "鈴木一郎さんが10月度の社内MVPに選出されました。新規顧客獲得件数で社内最多を記録し、チーム全体の成果にも大きく貢献しました。おめでとうございます！",
    date: "2025-05-05",
    category: "表彰",
  },
  {
    id: "n5",
    title: "年末調整の書類提出期限は12月1日です",
    body: "年末調整に必要な書類（扶養控除等申告書・保険料控除申告書など）の提出期限は12月1日（日）です。期限厳守でご提出ください。不明点は総務部・田中までお問い合わせください。",
    date: "2025-05-04",
    category: "社内通知",
  },
];

export const initialNews: NewsEntry[] = originalNews.map((item, index) => ({
  ...item, published: true, order: (index + 1) * 10, startsOn: "", endsOn: "",
}));

export function newsDate(now = Date.now()) {
  return new Date(now + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function validDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value;
}

export function parseNewsInput(value: unknown): NewsInput | null {
  if (!value || typeof value !== "object") return null;
  const { title, body, date, category, published, order, startsOn, endsOn } = value as Record<string, unknown>;
  if (typeof title !== "string" || !title.trim() || title.trim().length > 120 ||
    typeof body !== "string" || !body.trim() || body.trim().length > 4000 ||
    typeof category !== "string" || !category.trim() || category.trim().length > 30 ||
    typeof date !== "string" || !validDate(date) || typeof published !== "boolean" ||
    typeof order !== "number" || !Number.isInteger(order) || order < 0 || order > 99999 ||
    typeof startsOn !== "string" || (startsOn !== "" && !validDate(startsOn)) ||
    typeof endsOn !== "string" || (endsOn !== "" && !validDate(endsOn)) ||
    (startsOn && endsOn && startsOn > endsOn)) return null;
  return { title: title.trim(), body: body.trim(), category: category.trim(), date, published, order, startsOn, endsOn };
}

export function mergeNews(records: NewsRecord[]): NewsEntry[] {
  const items = new Map(initialNews.map((item) => [item.id, item]));
  for (const record of records) {
    if ("deleted" in record) items.delete(record.id);
    else items.set(record.id, record);
  }
  return [...items.values()].sort((a, b) => a.order - b.order || b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
}

export function publishedNews(items: NewsEntry[], today = newsDate()): NewsItem[] {
  return items.filter((item) => item.published && (!item.startsOn || item.startsOn <= today) && (!item.endsOn || item.endsOn >= today))
    .sort((a, b) => b.date.localeCompare(a.date) || a.order - b.order || a.id.localeCompare(b.id))
    .map(({ id, title, body, category, date }) => ({ id, title, body, category, date }));
}
