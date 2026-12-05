import type { Metadata, Viewport } from "next";
import { TopProgressBar } from "@/components/TopProgressBar";
import { PwaRegister } from "@/components/PwaRegister";
import "./globals.css";

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ||
  "https://anyconverter-phi.vercel.app";

export const viewport: Viewport = {
  themeColor: "#131B2B",
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "AnyConverter — Converter PDF ke Excel Otomatis & Akurat",
    template: "%s | AnyConverter",
  },
  description:
    "Converter PDF ke Excel online gratis dan akurat. Ubah dokumen PDF rekening koran & e-Statement BCA multi-halaman menjadi file Excel (.xlsx) rapi dengan rumus saldo otomatis dan klasifikasi akun.",
  keywords: [
    "converter pdf ke excel",
    "pdf to excel converter",
    "pdf converter",
    "convert pdf ke excel gratis",
    "ubah pdf rekening koran bca ke excel",
    "e-statement bca ke excel",
    "konversi mutasi bca ke excel",
    "pdf ke xlsx akuntansi",
    "AnyConverter",
  ],
  authors: [{ name: "AnyConverter" }],
  creator: "AnyConverter",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "id_ID",
    url: SITE_URL,
    siteName: "AnyConverter",
    title: "AnyConverter — Converter PDF ke Excel Otomatis dalam Hitungan Detik",
    description:
      "Ubah dokumen PDF rekening bank & laporan mutasi multi-halaman menjadi Excel (.xlsx) siap pakai dengan rumus saldo dinamis dan verifikasi 100% akurat.",
  },
  twitter: {
    card: "summary_large_image",
    title: "AnyConverter — Converter PDF ke Excel Otomatis",
    description:
      "Converter PDF ke Excel (.xlsx) cepat, rapi, dan 100% akurat dengan rumus saldo otomatis.",
  },
  icons: {
    apple: "/logo.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "AnyConverter",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  verification: {
    google:
      process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION ||
      "9Ii5FWvSIGputQHaS4xShMb08UbYtnttgtW1jM5UBT4",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="min-h-screen antialiased bg-slate-50 text-slate-900">
        <PwaRegister />
        <TopProgressBar />
        {children}
      </body>
    </html>
  );
}