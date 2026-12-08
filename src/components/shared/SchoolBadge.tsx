import React, { useState } from "react";

export interface SchoolColorTheme {
  primary: string;
  secondary: string;
  accent: string;
  initials: string;
}

// Curated South African school heraldic identities
export const KNOWN_SCHOOL_THEMES: Record<string, SchoolColorTheme> = {
  sacs: { primary: "#0A1D37", secondary: "#1E40AF", accent: "#38BDF8", initials: "SACS" },
  bishops: { primary: "#2E1045", secondary: "#581C87", accent: "#F59E0B", initials: "OD" },
  clifton: { primary: "#18181B", secondary: "#991B1B", accent: "#FFFFFF", initials: "CC" },
  stithians: { primary: "#0F223D", secondary: "#B91C1C", accent: "#38BDF8", initials: "SST" },
  hilton: { primary: "#18181B", secondary: "#27272A", accent: "#F4F4F5", initials: "HC" },
  selborne: { primary: "#0E3820", secondary: "#14532D", accent: "#FACC15", initials: "SC" },
  reddam: { primary: "#0B192C", secondary: "#991B1B", accent: "#38BDF8", initials: "RD" },
  westville: { primary: "#0B2240", secondary: "#1E3A8A", accent: "#EAB308", initials: "WB" },
  michaelhouse: { primary: "#6B1414", secondary: "#881337", accent: "#F3F4F6", initials: "MHS" },
  pretoria: { primary: "#0F172A", secondary: "#B91C1C", accent: "#E2E8F0", initials: "PBH" },
  grey: { primary: "#0B2038", secondary: "#1E293B", accent: "#F59E0B", initials: "GREY" },
  dhs: { primary: "#091B33", secondary: "#1E3A8A", accent: "#F59E0B", initials: "DHS" },
  kingswood: { primary: "#18181B", secondary: "#27272A", accent: "#EAB308", initials: "KC" },
  roedean: { primary: "#091F38", secondary: "#0284C7", accent: "#38BDF8", initials: "ROED" },
  herschel: { primary: "#0A3622", secondary: "#0F2942", accent: "#E0E7FF", initials: "HGS" },
  "st mary": { primary: "#5B1228", secondary: "#831843", accent: "#FFFFFF", initials: "SM" },
  wykeham: { primary: "#083324", secondary: "#0F2942", accent: "#FDE047", initials: "TWC" },
  rustenburg: { primary: "#0F2B5C", secondary: "#0284C7", accent: "#38BDF8", initials: "RGHS" },
  kearsney: { primary: "#500724", secondary: "#831843", accent: "#F59E0B", initials: "KC" },
  stjohn: { primary: "#091D37", secondary: "#0F766E", accent: "#FDE047", initials: "SJC" },
  paulroos: { primary: "#500724", secondary: "#701A75", accent: "#FACC15", initials: "PRG" },
  rondebosch: { primary: "#0B2742", secondary: "#1D4ED8", accent: "#F59E0B", initials: "RBHS" },
  wynberg: { primary: "#082F49", secondary: "#0369A1", accent: "#38BDF8", initials: "WBHS" },
};

// Curated verified authentic school crest/badge image URLs
export const KNOWN_SCHOOL_CRESTS: Record<string, string> = {
  sacs: "https://upload.wikimedia.org/wikipedia/en/e/eb/South_African_College_Schools_crest.png",
  bishops: "https://upload.wikimedia.org/wikipedia/en/3/30/Bishops_Diocesan_College_Crest.png",
  clifton: "https://upload.wikimedia.org/wikipedia/en/3/3b/Clifton_School_Durban_crest.png",
  stithians: "https://upload.wikimedia.org/wikipedia/en/b/b3/St_Stithians_College_Crest.png",
  hilton: "https://upload.wikimedia.org/wikipedia/en/2/22/Hilton_College_crest.png",
  selborne: "https://upload.wikimedia.org/wikipedia/en/e/e4/Selborne_College_Crest.png",
  reddam: "https://upload.wikimedia.org/wikipedia/en/3/3f/Reddam_House_crest.png",
  westville: "https://upload.wikimedia.org/wikipedia/en/b/ba/Westville_Boys%27_High_School_crest.png",
  michaelhouse: "https://upload.wikimedia.org/wikipedia/en/4/4b/Michaelhouse_crest.png",
  pretoria: "https://upload.wikimedia.org/wikipedia/en/f/fc/Pretoria_Boys_High_School_crest.png",
  grey: "https://upload.wikimedia.org/wikipedia/en/a/a2/Grey_College_Crest.png",
  dhs: "https://upload.wikimedia.org/wikipedia/en/8/87/Durban_High_School_crest.png",
  kingswood: "https://upload.wikimedia.org/wikipedia/en/c/cc/Kingswood_College_%28South_Africa%29_crest.png",
  roedean: "https://upload.wikimedia.org/wikipedia/en/2/26/Roedean_School_%28SA%29_crest.png",
  herschel: "https://upload.wikimedia.org/wikipedia/en/f/f6/Herschel_Girls_School_Crest.png",
  "st mary": "https://upload.wikimedia.org/wikipedia/en/5/52/St_Mary%27s_Diocesan_School_for_Girls%2C_Kloof_crest.png",
  wykeham: "https://upload.wikimedia.org/wikipedia/en/4/44/The_Wykeham_Collegiate_crest.png",
  rustenburg: "https://upload.wikimedia.org/wikipedia/en/4/47/Rustenburg_Girls%27_High_School_crest.png",
  kearsney: "https://upload.wikimedia.org/wikipedia/en/9/93/Kearsney_College_crest.png",
  stjohn: "https://upload.wikimedia.org/wikipedia/en/f/fe/St_John%27s_College%2C_Johannesburg_crest.png",
  paulroos: "https://upload.wikimedia.org/wikipedia/en/0/07/Paul_Roos_Gymnasium_crest.png",
  rondebosch: "https://upload.wikimedia.org/wikipedia/en/8/88/Rondebosch_Boys%27_High_School_crest.png",
  wynberg: "https://upload.wikimedia.org/wikipedia/en/7/7b/Wynberg_Boys%27_High_School_crest.png",
};

export function getSchoolCrest(schoolName: string): string | null {
  const norm = schoolName.toLowerCase();
  for (const [key, url] of Object.entries(KNOWN_SCHOOL_CRESTS)) {
    if (norm.includes(key)) return url;
  }
  return null;
}

export function getSchoolTheme(schoolName: string): SchoolColorTheme {
  const norm = schoolName.toLowerCase();
  for (const [key, theme] of Object.entries(KNOWN_SCHOOL_THEMES)) {
    if (norm.includes(key)) return theme;
  }

  // Deterministic fallback based on name hash
  let hash = 0;
  for (let i = 0; i < schoolName.length; i++) {
    hash = (hash << 5) - hash + schoolName.charCodeAt(i);
    hash |= 0;
  }
  const palettes = [
    { primary: "#0B1E36", secondary: "#1E3A8A", accent: "#38BDF8" },
    { primary: "#0F3822", secondary: "#14532D", accent: "#34D399" },
    { primary: "#2E1045", secondary: "#581C87", accent: "#A78BFA" },
    { primary: "#5C1515", secondary: "#881337", accent: "#F43F5E" },
    { primary: "#1E293B", secondary: "#334155", accent: "#38BDF8" },
  ];
  const p = palettes[Math.abs(hash) % palettes.length];
  
  // Extract up to 3 uppercase letters or initials
  const words = schoolName.replace(/[^a-zA-Z\s]/g, "").split(/\s+/).filter(Boolean);
  let initials = words.slice(0, 3).map((w) => w[0].toUpperCase()).join("");
  if (initials.length < 2 && words[0]) {
    initials = words[0].slice(0, 3).toUpperCase();
  }

  return {
    primary: p.primary,
    secondary: p.secondary,
    accent: p.accent,
    initials: initials || "VP",
  };
}

export interface SchoolBadgeProps {
  schoolName: string;
  logoUrl?: string | null;
  size?: "sm" | "md" | "lg";
  className?: string;
  showInitials?: boolean;
}

export function SchoolBadge({
  schoolName,
  logoUrl,
  size = "md",
  className = "",
  showInitials = true,
}: SchoolBadgeProps) {
  const [imgError, setImgError] = useState(false);

  // Look up verified official crest if not passed directly
  const effectiveLogoUrl = (logoUrl && logoUrl.trim().length > 0) ? logoUrl.trim() : getSchoolCrest(schoolName);

  const theme = getSchoolTheme(schoolName);

  // Dimension classes for circular badge
  const circularSizeCls =
    size === "sm"
      ? "w-7 h-7 p-0.5"
      : size === "lg"
      ? "w-14 h-14 p-1.5"
      : "w-9 h-9 p-1";

  // Dimensions for fallback SVG heraldic shield
  const dim =
    size === "sm"
      ? { w: 26, h: 30, text: "text-[8px]" }
      : size === "lg"
      ? { w: 44, h: 52, text: "text-[12px]" }
      : { w: 34, h: 40, text: "text-[10px]" };

  // If we have an authentic logo and it hasn't errored out, render clean circular frame
  if (effectiveLogoUrl && !imgError) {
    return (
      <div
        className={`relative inline-flex items-center justify-center shrink-0 rounded-full bg-white border border-slate-200 shadow-2xs overflow-hidden transition-transform hover:scale-105 ${circularSizeCls} ${className}`}
        title={`${schoolName} crest`}
        aria-label={`${schoolName} badge`}
      >
        <img
          src={effectiveLogoUrl}
          alt={`${schoolName} crest`}
          className="w-full h-full object-contain pointer-events-none select-none"
          loading="lazy"
          onError={() => setImgError(true)}
        />
      </div>
    );
  }

  // Graceful fallback to stylized heraldic shield
  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 drop-shadow-xs transition-transform hover:scale-105 ${className}`}
      style={{ width: dim.w, height: dim.h }}
      title={`${schoolName} crest`}
      aria-label={`${schoolName} badge`}
    >
      <svg
        width={dim.w}
        height={dim.h}
        viewBox="0 0 36 42"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full"
      >
        <defs>
          <linearGradient id={`shield-rim-${theme.initials}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.4" />
            <stop offset="60%" stopColor={theme.accent} stopOpacity="0.8" />
            <stop offset="100%" stopColor="#071524" stopOpacity="0.6" />
          </linearGradient>
          <linearGradient id={`shield-bg-${theme.initials}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={theme.primary} />
            <stop offset="100%" stopColor={theme.secondary} />
          </linearGradient>
          <clipPath id={`shield-clip-${theme.initials}`}>
            <path d="M18 1C24.5 1 34 3.5 34 7.5V23C34 33 24 39.5 18 41.5C12 39.5 2 33 2 23V7.5C2 3.5 11.5 1 18 1Z" />
          </clipPath>
        </defs>

        {/* Heraldic Shield Base */}
        <path
          d="M18 1C24.5 1 34 3.5 34 7.5V23C34 33 24 39.5 18 41.5C12 39.5 2 33 2 23V7.5C2 3.5 11.5 1 18 1Z"
          fill={`url(#shield-bg-${theme.initials})`}
        />

        {/* Shield Heraldic Partition Chevron / Accent */}
        <g clipPath={`url(#shield-clip-${theme.initials})`}>
          <path d="M0 0H36V11H0V0Z" fill={theme.primary} opacity="0.6" />
          <path d="M0 24L18 31L36 24V28L18 35L0 28V24Z" fill={theme.accent} opacity="0.85" />
          <circle cx="18" cy="18" r="12" stroke={theme.accent} strokeWidth="0.75" strokeOpacity="0.25" fill="none" />
        </g>

        {/* Shield Embossed Border */}
        <path
          d="M18 1C24.5 1 34 3.5 34 7.5V23C34 33 24 39.5 18 41.5C12 39.5 2 33 2 23V7.5C2 3.5 11.5 1 18 1Z"
          stroke={`url(#shield-rim-${theme.initials})`}
          strokeWidth="1.75"
        />
      </svg>

      {/* Monogram crest text in center */}
      {showInitials && (
        <span
          className={`absolute inset-0 flex items-center justify-center font-mono font-black tracking-tight select-none pb-1 ${dim.text}`}
          style={{
            color: "#FFFFFF",
            textShadow: "0 1px 2px rgba(0,0,0,0.85), 0 0 1px rgba(0,0,0,0.9)",
          }}
        >
          {theme.initials}
        </span>
      )}
    </div>
  );
}

export { SchoolBadge as SchoolLogo };
