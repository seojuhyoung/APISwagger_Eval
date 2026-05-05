import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Swagger LLM 친화성 평가 도구",
  description:
    "OpenAPI 3.1 스펙의 LLM Function Calling 호환성을 6축 다차원 레이더로 진단",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <body className="min-h-screen bg-background text-foreground antialiased">
        {children}
      </body>
    </html>
  );
}
