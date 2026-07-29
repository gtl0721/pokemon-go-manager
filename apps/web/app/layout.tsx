import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { ToastRegion } from "@/components/providers/toast-region";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Pokémon GO Manager",
    template: "%s | Pokémon GO Manager",
  },
  description: "整理 Pokémon GO 截圖與收藏資料的個人管理工具。",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="zh-Hant"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-slate-50 text-slate-950">
        <ToastRegion />
        {children}
      </body>
    </html>
  );
}
