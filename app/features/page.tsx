import Link from "next/link";
import { FavoriteFeatureEditor, FavoriteFeatureToggle } from "@/components/FavoriteFeatures";
import MvgCampaignBanner from "@/components/mvg/MvgCampaignBanner";
import { getFeatureCatalogForSession } from "@/lib/featureAccess";
import { featureCategories } from "@/lib/featureCatalog";

const statusStyle = {
  公開中: "bg-emerald-100 text-emerald-700 border-emerald-200",
  開発中: "bg-sky-100 text-sky-700 border-sky-200",
  準備中: "bg-gray-100 text-gray-400 border-gray-200",
};

export default async function FeaturesPage() {
  const catalog = await getFeatureCatalogForSession();
  const grouped = featureCategories.map((category) => ({
    category,
    items: (catalog?.features ?? []).filter((feature) => feature.category === category),
  })).filter(({ items }) => items.length > 0);

  return (
    <div className="min-h-screen bg-gray-50">
      <main className="max-w-5xl mx-auto px-4 py-10 space-y-10">
        <div className="text-center sm:text-left">
          <h1 className="text-2xl font-black text-gray-800 tracking-tight">機能一覧</h1>
          <p className="text-sm text-gray-500 mt-2">必要な機能のカードを選択して、各画面へ移動できます。</p>
        </div>

        <MvgCampaignBanner compact />
        <FavoriteFeatureEditor />

        {grouped.map(({ category, items }) => (
          <section key={category} className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="h-px flex-1 bg-gray-200" />
              <h2 className="text-xs font-black text-gray-400 uppercase tracking-widest">{category}</h2>
              <div className="h-px flex-1 bg-gray-200" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {items.map((feature) => (
                <div key={feature.id} className="relative">
                  <Link
                    href={feature.href}
                    {...(feature.newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                    className="group block h-full rounded-2xl border border-gray-200 bg-white shadow-sm transition hover:border-emerald-300 hover:shadow-lg"
                  >
                    <div className="flex h-full flex-col p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className={`flex size-12 shrink-0 items-center justify-center rounded-xl border border-white shadow-sm ${feature.bgLight}`}>
                            <span className={`text-sm font-black ${feature.color}`}>{feature.icon}</span>
                          </div>
                          <div>
                            <h3 className="text-sm font-black leading-tight text-gray-800">{feature.title}</h3>
                            <span className="font-mono text-[10px] font-bold text-gray-400">{feature.label}</span>
                          </div>
                        </div>
                        <span className={`rounded-full border px-2 py-1 text-center text-[10px] font-bold ${feature.badge ? "border-slate-200 bg-slate-100 text-slate-700" : statusStyle[feature.status]}`}>
                          {feature.badge ?? feature.status}
                        </span>
                      </div>
                      <p className="mt-4 flex-1 text-xs leading-relaxed text-gray-500">{feature.desc}</p>
                      <div className="mt-4 flex min-h-8 items-center gap-1.5 border-t border-gray-100 pr-9 pt-3">
                        {feature.tags.slice(0, 2).map((tag) => (
                          <span key={tag} className="rounded-md bg-gray-100 px-2 py-1 text-[10px] font-medium text-gray-600">{tag}</span>
                        ))}
                      </div>
                    </div>
                  </Link>
                  <FavoriteFeatureToggle id={feature.id} title={feature.title} />
                </div>
              ))}
            </div>
          </section>
        ))}
      </main>
    </div>
  );
}
