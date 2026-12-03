"use client";

import { useState } from "react";

import type { NewsItem } from "@/lib/news";

export default function NewsTicker({ items }: { items: NewsItem[] }) {
  const [selected, setSelected] = useState<NewsItem | null>(null);
  const [showList, setShowList] = useState(false);

  if (!items.length) return null;

  const repeated = [...items, ...items];

  return (
    <>
      <div className="bg-white border-b border-gray-100 overflow-hidden">
        <div className="max-w-5xl mx-auto px-4 flex items-stretch">
          {/* NEWSラベル */}
          <div className="flex-shrink-0 bg-emerald-500 text-white text-xs font-black px-3 flex items-center tracking-widest">
            NEWS
          </div>

          {/* スクロールエリア */}
          <div className="flex-1 overflow-hidden relative py-2">
            <div className="flex whitespace-nowrap animate-ticker">
              {repeated.map((item, i) => (
                <button
                  key={i}
                  onClick={() => setSelected(item)}
                  className="text-xs text-gray-600 font-medium px-8 hover:text-emerald-600 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {item.category}：{item.title}
                </button>
              ))}
            </div>
          </div>

          {/* 詳細表示ボタン */}
          <button
            onClick={() => setShowList(true)}
            className="flex-shrink-0 text-xs text-emerald-600 font-semibold px-3 border-l border-gray-100 hover:bg-emerald-50 transition-colors"
          >
            詳細
          </button>
        </div>
      </div>

      {/* 個別詳細モーダル（テキストクリック時） */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setSelected(null)}>
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md mx-4 overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="bg-emerald-500 px-5 py-4">
              <span className="text-xs text-emerald-100 font-medium">{selected.category}</span>
              <h3 className="text-white font-bold text-base mt-0.5">{selected.title}</h3>
              <p className="text-xs text-emerald-200 mt-1">{selected.date}</p>
            </div>
            <div className="px-5 py-5">
              <p className="text-sm text-gray-600 leading-relaxed whitespace-pre-wrap">{selected.body}</p>
            </div>
            <div className="px-5 pb-5">
              <button
                onClick={() => setSelected(null)}
                className="w-full text-sm border border-gray-200 rounded-xl py-2.5 text-gray-500 hover:bg-gray-50 font-medium transition"
              >
                閉じる
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 一覧モーダル（詳細ボタン時） */}
      {showList && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setShowList(false)}>
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg mx-4 overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-5 py-4 border-b">
              <h3 className="font-bold text-gray-800">社内通知 一覧</h3>
              <button onClick={() => setShowList(false)} className="text-gray-400 hover:text-gray-600 text-xl leading-none">×</button>
            </div>
            <div className="divide-y max-h-[60vh] overflow-y-auto">
              {items.map((item) => (
                <button
                  key={item.id}
                  onClick={() => { setSelected(item); setShowList(false); }}
                  className="w-full text-left px-5 py-4 hover:bg-gray-50 transition-colors"
                >
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full font-medium">{item.category}</span>
                    <span className="text-xs text-gray-400">{item.date}</span>
                  </div>
                  <p className="text-sm font-medium text-gray-700">{item.title}</p>
                  <p className="text-xs text-gray-400 mt-0.5 line-clamp-1">{item.body}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
