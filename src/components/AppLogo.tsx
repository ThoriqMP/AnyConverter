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
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src="/logo.png"
      alt="AnyConverter Logo"
      className={`${dim} shrink-0 rounded-[26%] object-cover shadow-xs ${className}`}
    />
  );
}
