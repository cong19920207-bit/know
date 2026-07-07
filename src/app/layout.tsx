import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Knoa - AI 产品知识库工作台",
  description: "可版本化、可追溯、可精准检索的产品知识管理工作台",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
