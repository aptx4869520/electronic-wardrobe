import { useId } from "react";

// The site's logo (ADR 0033): a closed wardrobe, two rounded doors with handles beside the seam.
// Same drawing as app/icon.svg, inline so the header shows it without another request.
export function WardrobeMark({ size = 22 }: { readonly size?: number }) {
  const gradient = useId();
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ece7dd" />
          <stop offset="1" stopColor="#ddd6c9" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="14" fill="#8c8373" />
      <rect x="7" y="7" width="23" height="50" rx="6" fill={`url(#${gradient})`} />
      <rect x="34" y="7" width="23" height="50" rx="6" fill={`url(#${gradient})`} />
      <rect x="25" y="23" width="3" height="18" rx="1.5" fill="#6b6355" />
      <rect x="36" y="23" width="3" height="18" rx="1.5" fill="#6b6355" />
    </svg>
  );
}
