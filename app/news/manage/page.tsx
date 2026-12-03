import Link from "next/link";
import { notFound } from "next/navigation";
import { getServerSession } from "@/lib/goalNavigatorStore";
import { canManageNews } from "@/lib/newsAccess";
import NewsManager from "./NewsManager";

export default async function NewsManagePage() {
  if (!canManageNews(await getServerSession())) notFound();
  return (
    <main className="min-h-screen bg-gray-50">
      <div className="mx-auto max-w-5xl space-y-6 px-4 py-8">
        <header>
          <Link href="/features" className="text-sm font-medium text-emerald-700 hover:underline">機能一覧に戻る</Link>
          <h1 className="mt-2 text-2xl font-black text-gray-900">NEWS管理</h1>
          <p className="mt-1 text-sm text-gray-600">マイページのティッカーと詳細一覧に掲載するお知らせを管理します。</p>
        </header>
        <NewsManager />
      </div>
    </main>
  );
}
