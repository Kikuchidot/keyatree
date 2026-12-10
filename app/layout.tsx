import type { Metadata } from "next";
import { Geist, Geist_Mono, Noto_Sans_JP } from "next/font/google";
import "./globals.css";
import HeaderNavWrapper from "@/components/HeaderNavWrapper";
import { FavoriteFeaturesProvider } from "@/components/FavoriteFeatures";
import { MvgMyPageBanner } from "@/components/mvg/MvgCampaignBanner";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const notoSansJP = Noto_Sans_JP({
  variable: "--font-noto-sans-jp",
  preload: false,
  display: "swap",
  adjustFontFallback: false,
});

export const metadata: Metadata = {
  title: "K.AI",
  description: "K.AI 組織・人事管理システム",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ja"
      className={`${geistSans.variable} ${geistMono.variable} ${notoSansJP.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-white text-gray-800">
        <FavoriteFeaturesProvider>
          <HeaderNavWrapper />
          <MvgMyPageBanner />
          {children}
        </FavoriteFeaturesProvider>
      </body>
    </html>
  );
}
