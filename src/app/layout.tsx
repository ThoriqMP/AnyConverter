import type { Metadata } from "next";
import { TopProgressBar } from "@/components/TopProgressBar";
import "./globals.css";

export const metadata: Metadata = {
  title: "AnyConverter — Converter PDF ke Excel Otomatis",
  description:
    "Konversi dokumen PDF Rekening Giro & Tahapan BCA menjadi file Excel pembukuan akuntansi siap pakai secara akurat dan aman.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="min-h-screen antialiased bg-slate-50 text-slate-900">
        <TopProgressBar />
        {children}
      </body>
    </html>
  );
}
