"use client";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  COVER_ASPECT_OPTIONS,
  COVER_HERO_MAX_WIDTH,
  COVER_HERO_MIN_WIDTH,
  CourseCoverSettings,
  CoverFit,
  CoverPosition,
  DEFAULT_COURSE_COVER_SETTINGS,
  normalizeCourseCoverSettings,
} from "@/lib/course-cover";
import { cn } from "@/lib/utils";
import { CourseCoverImage } from "./CourseCoverImage";

interface CourseCoverSettingsFieldProps {
  fileKey?: string;
  value?: Partial<CourseCoverSettings> | null;
  onChange: (next: CourseCoverSettings) => void;
}

const FIT_OPTIONS: { value: CoverFit; label: string }[] = [
  { value: "cover", label: "Fill frame" },
  { value: "contain", label: "Fit whole image" },
];

const POSITION_OPTIONS: { value: CoverPosition; label: string }[] = [
  { value: "top", label: "Top" },
  { value: "center", label: "Center" },
  { value: "bottom", label: "Bottom" },
];

export function CourseCoverSettingsField({
  fileKey,
  value,
  onChange,
}: CourseCoverSettingsFieldProps) {
  const settings = normalizeCourseCoverSettings(
    value ?? DEFAULT_COURSE_COVER_SETTINGS
  );

  function update(patch: Partial<CourseCoverSettings>) {
    onChange({ ...settings, ...patch });
  }

  return (
    <div className="rounded-lg border bg-muted/20 p-4 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Label className="text-sm font-medium">Cover Image Size &amp; Fit</Label>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          onClick={() => onChange({ ...DEFAULT_COURSE_COVER_SETTINGS })}
          className="text-xs text-muted-foreground"
        >
          Reset
        </Button>
      </div>

      <div className="space-y-2">
        <span className="text-xs text-muted-foreground block">Aspect Ratio</span>
        <div className="flex flex-wrap gap-1.5">
          {COVER_ASPECT_OPTIONS.map((opt) => {
            const active = settings.aspectRatio === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => update({ aspectRatio: opt.value })}
                className={cn(
                  "rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background hover:bg-muted text-foreground"
                )}
              >
                {opt.label}{" "}
                <span
                  className={cn(
                    "font-normal",
                    active ? "text-primary-foreground/80" : "text-muted-foreground"
                  )}
                >
                  ({opt.hint})
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <span className="text-xs text-muted-foreground block">Image Fit</span>
          <div className="flex flex-wrap gap-1.5">
            {FIT_OPTIONS.map((opt) => {
              const active = settings.fit === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => update({ fit: opt.value })}
                  className={cn(
                    "rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                    active
                      ? "border-primary bg-primary/15 text-primary"
                      : "border-border bg-background hover:bg-muted text-foreground"
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {settings.fit === "cover" && settings.aspectRatio !== "auto" && (
          <div className="space-y-2">
            <span className="text-xs text-muted-foreground block">
              Crop Position
            </span>
            <div className="flex flex-wrap gap-1.5">
              {POSITION_OPTIONS.map((opt) => {
                const active = settings.position === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => update({ position: opt.value })}
                    className={cn(
                      "rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                      active
                        ? "border-primary bg-primary/15 text-primary"
                        : "border-border bg-background hover:bg-muted text-foreground"
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="text-muted-foreground">
            Detail Page Banner Width
          </span>
          <span className="font-semibold tabular-nums text-foreground">
            {settings.heroWidth}%
          </span>
        </div>
        <input
          type="range"
          min={COVER_HERO_MIN_WIDTH}
          max={COVER_HERO_MAX_WIDTH}
          step={5}
          value={settings.heroWidth}
          onChange={(e) => update({ heroWidth: Number(e.target.value) })}
          aria-label="Detail page banner width"
          className="w-full accent-primary cursor-pointer"
        />
      </div>

      {fileKey && (
        <div className="grid grid-cols-1 md:grid-cols-[260px_1fr] gap-4 pt-2 border-t">
          <div className="space-y-1.5">
            <span className="text-[11px] font-medium text-muted-foreground block">
              Card Preview
            </span>
            <div className="overflow-hidden rounded-xl border bg-card">
              <CourseCoverImage
                fileKey={fileKey}
                alt="Cover card preview"
                coverSettings={settings}
                variant="card"
              />
            </div>
          </div>
          <div className="space-y-1.5 min-w-0">
            <span className="text-[11px] font-medium text-muted-foreground block">
              Course Detail Preview ({settings.heroWidth}%)
            </span>
            <div className="rounded-xl border bg-background p-3">
              <CourseCoverImage
                fileKey={fileKey}
                alt="Cover banner preview"
                coverSettings={settings}
                variant="hero"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
