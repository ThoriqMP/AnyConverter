import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AnyConverter — BCA e-Statement PDF to Accounting Excel",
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
        {children}
      </body>
    </html>
  );
}
