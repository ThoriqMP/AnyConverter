import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "AnyConverter — Converter PDF ke Excel Otomatis";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          background: "linear-gradient(135deg, #0f172a 0%, #1245FF 65%, #2563eb 100%)",
          padding: "64px",
          flexDirection: "column",
          justifyContent: "space-between",
          color: "#ffffff",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
          <div
            style={{
              width: "56px",
              height: "56px",
              borderRadius: "16px",
              background: "#ffffff",
              color: "#1245FF",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "24px",
              fontWeight: 800,
            }}
          >
            AC
          </div>
          <span style={{ fontSize: "34px", fontWeight: 700 }}>
            AnyConverter
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div
            style={{
              fontSize: "62px",
              fontWeight: 800,
              lineHeight: 1.08,
              letterSpacing: "-1.5px",
              maxWidth: "960px",
            }}
          >
            Converter PDF ke Excel Otomatis dalam Hitungan Detik
          </div>
          <div
            style={{
              fontSize: "26px",
              color: "#dbeafe",
              maxWidth: "880px",
            }}
          >
            Ekstraksi multi-halaman, rumus saldo dinamis, klasifikasi akun otomatis &amp; 100% akurasi desimal.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "16px",
            fontSize: "20px",
            fontWeight: 600,
          }}
        >
          <div
            style={{
              padding: "10px 22px",
              borderRadius: "9999px",
              background: "rgba(52, 211, 153, 0.22)",
              border: "1px solid rgba(52, 211, 153, 0.5)",
              color: "#a7f3d0",
            }}
          >
            BALANCED 100%
          </div>
          <div
            style={{
              padding: "10px 22px",
              borderRadius: "9999px",
              background: "rgba(255,255,255,0.14)",
              color: "#ffffff",
            }}
          >
            PDF → XLSX Siap Audit
          </div>
        </div>
      </div>
    ),
    { ...size }
  );
}
