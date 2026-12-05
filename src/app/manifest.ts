import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "AnyConverter",
    short_name: "AnyConverter",
    description:
      "Converter rekening koran, kartu utang, petty cash, serta pengajuan & reimbursement.",
    start_url: "/workspaces",
    display: "standalone",
    background_color: "#F4F8FB",
    theme_color: "#131B2B",
    icons: [
      {
        src: "/logo.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/logo.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
