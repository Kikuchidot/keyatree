"use client";

import { useEffect, useState } from "react";

const endpoint = "/api/email-notification-preference";

export default function EmailNotificationSettings() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    fetch(endpoint, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const data = await response.json();
        setEnabled(data.enabled);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFeedback("設定を読み込めませんでした。ページを再読み込みしてください。");
      });
    return () => controller.abort();
  }, []);

  async function update(next: boolean) {
    setSaving(true);
    setFeedback("");
    try {
      const response = await fetch(endpoint, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: next }),
      });
      if (!response.ok) throw new Error();
      setEnabled(next);
      setFeedback(next ? "メール通知をオンにしました。" : "メール通知をオフにしました。");
    } catch {
      setFeedback("設定を保存できませんでした。もう一度お試しください。");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-2 rounded-2xl border bg-white p-5 shadow-sm">
      <h2 className="text-base font-bold text-gray-800">メール通知設定</h2>
      <label className="flex items-center gap-2 text-sm font-medium text-gray-800">
        <input type="checkbox" checked={enabled === true} disabled={enabled === null || saving}
          onChange={(event) => void update(event.target.checked)} className="h-4 w-4 accent-emerald-600" />
        登録メールアドレスで通知を受け取る
      </label>
      <p className="text-sm text-gray-600">対象：メンション、参加スレッドへの返信、MVGの投票受信。</p>
      <p className="text-sm text-gray-700" role="status">{saving ? "保存中…" : feedback}</p>
    </section>
  );
}
