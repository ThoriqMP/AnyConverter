interface AppLogoProps {
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function AppLogo({ size = "md", className = "" }: AppLogoProps) {
  const dim =
    size === "sm"
      ? "w-8 h-8"
      : size === "lg"
        ? "w-11 h-11"
        : "w-9 h-9";

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      aria-label="AnyConverter Logo"
      className={`${dim} shrink-0 shadow-xs rounded-[25%] ${className}`}
    >
      <rect width="64" height="64" rx="16" fill="#1245FF" />
      {/* Top-left PDF document lines */}
      <rect x="13" y="16" width="19" height="4.5" rx="2.25" fill="#FFFFFF" />
      <rect
        x="13"
        y="25"
        width="13"
        height="4.5"
        rx="2.25"
        fill="#FFFFFF"
        fillOpacity="0.92"
      />
      {/* Diagonal morph line */}
      <path
        d="M47 15L17 49"
        stroke="#FFFFFF"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeOpacity="0.35"
      />
      {/* Bottom-right Excel 2x2 grid with mint-emerald highlight */}
      <rect x="33" y="33" width="8.5" height="7" rx="2" fill="#FFFFFF" />
      <rect x="43.5" y="33" width="8.5" height="7" rx="2" fill="#34D399" />
      <rect
        x="33"
        y="42"
        width="8.5"
        height="7"
        rx="2"
        fill="#FFFFFF"
        fillOpacity="0.9"
      />
      <rect x="43.5" y="42" width="8.5" height="7" rx="2" fill="#FFFFFF" />
    </svg>
  );
}
