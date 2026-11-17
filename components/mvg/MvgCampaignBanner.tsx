"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { Heart } from "lucide-react";
import { MVG_2027_END_AT, MVG_2027_START_AT } from "@/lib/mvgSchedule";
import styles from "./MvgCampaignBanner.module.css";

const START = new Date(MVG_2027_START_AT).getTime();
const END = new Date(MVG_2027_END_AT).getTime();

function getState(now: number) {
  return {
    isOpen: now >= START && now <= END,
    isEnded: now > END,
    days: Math.max(0, Math.ceil((START - now) / 86_400_000)),
  };
}

export function MvgMyPageBanner() {
  const pathname = usePathname();
  if (pathname !== "/mypage") return null;
  return (
    <div className="w-full max-w-4xl mx-auto px-4 pt-6">
      <MvgCampaignBanner />
    </div>
  );
}

function subscribeToClock(callback: () => void) {
  const timer = window.setInterval(callback, 1000);
  return () => window.clearInterval(timer);
}

export function MvgVoteLink() {
  const seconds = useSyncExternalStore(subscribeToClock, () => Math.floor(Date.now() / 1000), () => 0);
  const state = seconds ? getState(seconds * 1000) : null;
  const status = state?.isOpen
    ? "ありがとうを贈る"
    : state?.isEnded
      ? "投票期間は終了しました"
      : state
        ? `開始まであと${state.days}日`
        : "投票期間を確認";

  return (
    <div className="border-t pt-4 mt-2">
      <Link href="/mvg" aria-label="MVG投票へ" className="group flex items-center gap-3 rounded-xl border border-rose-200 bg-gradient-to-r from-rose-50 to-orange-50 px-4 py-3 shadow-sm transition hover:border-rose-300 hover:shadow">
        <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-rose-500 text-white transition group-hover:scale-105" aria-hidden="true">
          <Heart className="h-5 w-5" fill="currentColor" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-black text-rose-700">MVG投票へ</span>
          <span className="mt-0.5 block text-xs font-bold text-rose-500" aria-live="polite">{status}</span>
        </span>
        <span className="text-lg text-rose-400" aria-hidden="true">›</span>
      </Link>
    </div>
  );
}

export default function MvgCampaignBanner({ compact = false }: { compact?: boolean }) {
  const seconds = useSyncExternalStore(subscribeToClock, () => Math.floor(Date.now() / 1000), () => 0);
  const state = seconds ? getState(seconds * 1000) : null;

  return (
    <section
      aria-label="2027年度MVG投票のお知らせ"
      className={`${styles.banner} ${compact ? styles.compact : ""}`}
    >
      <div className={styles.hearts} aria-hidden="true">
        {[0, 1, 2, 3, 4].map((heart) => (
          <Heart key={heart} className={styles.heart} fill="currentColor" />
        ))}
      </div>
      <div className={styles.content}>
        <div className={styles.icon} aria-hidden="true">
          <Heart fill="currentColor" />
        </div>
        <div className={styles.copy}>
          <p className={styles.title}>
            {state?.isEnded
              ? "2027年度MVG投票は終了しました"
              : state?.isOpen
                ? "2027年度MVG投票 受付中"
                : "2027年度MVG投票が12月1日からスタート"}
          </p>
          <p className={styles.period}>期間：2026/12/1〜2027/11/30</p>
          {!compact && state && !state.isOpen && !state.isEnded ? (
            <p className={styles.message}>日頃の「ありがとう」を、温かい一票に込めて贈りませんか。</p>
          ) : null}
        </div>
        {state && !state.isOpen && !state.isEnded ? (
          <div className={styles.countdown} aria-live="polite">
            <span>開始まで</span>
            <strong>あと{state.days}日</strong>
          </div>
        ) : null}
        <Link href="/mvg" className={styles.action}>
          {state?.isOpen ? "投票する" : state?.isEnded ? "投票ページへ" : "デモで体験する"}
        </Link>
      </div>
    </section>
  );
}
