export const COVER_ASPECT_RATIOS = [
  "16:9",
  "4:3",
  "1:1",
  "3:4",
  "21:9",
  "auto",
] as const;
export type CoverAspectRatio = (typeof COVER_ASPECT_RATIOS)[number];

export const COVER_FITS = ["cover", "contain"] as const;
export type CoverFit = (typeof COVER_FITS)[number];

export const COVER_POSITIONS = ["center", "top", "bottom"] as const;
export type CoverPosition = (typeof COVER_POSITIONS)[number];

export const COVER_HERO_MIN_WIDTH = 40;
export const COVER_HERO_MAX_WIDTH = 100;

export interface CourseCoverSettings {
  aspectRatio: CoverAspectRatio;
  fit: CoverFit;
  position: CoverPosition;
  heroWidth: number;
}

export const DEFAULT_COURSE_COVER_SETTINGS: CourseCoverSettings = {
  aspectRatio: "16:9",
  fit: "cover",
  position: "center",
  heroWidth: 100,
};

export const COVER_ASPECT_OPTIONS: {
  value: CoverAspectRatio;
  label: string;
  hint: string;
}[] = [
  { value: "16:9", label: "16:9", hint: "Wide" },
  { value: "4:3", label: "4:3", hint: "Standard" },
  { value: "1:1", label: "1:1", hint: "Square" },
  { value: "3:4", label: "3:4", hint: "Portrait" },
  { value: "21:9", label: "21:9", hint: "Banner" },
  { value: "auto", label: "Auto", hint: "Original" },
];

export function clampCoverHeroWidth(width: unknown): number {
  const num = Number(width);
  if (!Number.isFinite(num) || num <= 0) {
    return DEFAULT_COURSE_COVER_SETTINGS.heroWidth;
  }
  return Math.round(
    Math.min(COVER_HERO_MAX_WIDTH, Math.max(COVER_HERO_MIN_WIDTH, num))
  );
}

export function normalizeCourseCoverSettings(
  raw: unknown
): CourseCoverSettings {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...DEFAULT_COURSE_COVER_SETTINGS };
  }
  const obj = raw as Record<string, unknown>;
  const aspectRatio = COVER_ASPECT_RATIOS.includes(
    obj.aspectRatio as CoverAspectRatio
  )
    ? (obj.aspectRatio as CoverAspectRatio)
    : DEFAULT_COURSE_COVER_SETTINGS.aspectRatio;
  const fit = COVER_FITS.includes(obj.fit as CoverFit)
    ? (obj.fit as CoverFit)
    : DEFAULT_COURSE_COVER_SETTINGS.fit;
  const position = COVER_POSITIONS.includes(obj.position as CoverPosition)
    ? (obj.position as CoverPosition)
    : DEFAULT_COURSE_COVER_SETTINGS.position;
  const heroWidth = clampCoverHeroWidth(obj.heroWidth);

  return { aspectRatio, fit, position, heroWidth };
}

export function getCoverAspectClass(ratio: CoverAspectRatio): string {
  switch (ratio) {
    case "4:3":
      return "aspect-[4/3]";
    case "1:1":
      return "aspect-square";
    case "3:4":
      return "aspect-[3/4]";
    case "21:9":
      return "aspect-[21/9]";
    case "auto":
      return "";
    case "16:9":
    default:
      return "aspect-video";
  }
}

export function getCoverFitClass(fit: CoverFit): string {
  return fit === "contain" ? "object-contain" : "object-cover";
}

export function getCoverPositionClass(position: CoverPosition): string {
  if (position === "top") return "object-top";
  if (position === "bottom") return "object-bottom";
  return "object-center";
}
