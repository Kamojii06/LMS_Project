"use client";

import { useConstructUrl } from "@/hooks/use-construct-url";
import {
  getCoverAspectClass,
  getCoverFitClass,
  getCoverPositionClass,
  normalizeCourseCoverSettings,
} from "@/lib/course-cover";
import { cn } from "@/lib/utils";
import Image from "next/image";

interface CourseCoverImageProps {
  fileKey: string;
  alt: string;
  coverSettings?: unknown;
  variant?: "card" | "hero";
  className?: string;
  priority?: boolean;
}

export function CourseCoverImage({
  fileKey,
  alt,
  coverSettings,
  variant = "card",
  className,
  priority = false,
}: CourseCoverImageProps) {
  const src = useConstructUrl(fileKey);
  const settings = normalizeCourseCoverSettings(coverSettings);
  const isAuto = settings.aspectRatio === "auto";
  const isContain = settings.fit === "contain" || isAuto;
  const aspectClass = getCoverAspectClass(settings.aspectRatio);
  const fitClass = getCoverFitClass(settings.fit);
  const positionClass = getCoverPositionClass(settings.position);

  if (variant === "hero") {
    return (
      <div
        className="mx-auto max-w-full transition-all"
        style={{ width: `${settings.heroWidth}%` }}
      >
        <div
          className={cn(
            "relative w-full overflow-hidden rounded-xl shadow-lg",
            isContain && "bg-muted/30 border",
            !isAuto && aspectClass,
            className
          )}
        >
          {isAuto ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={src}
              alt={alt}
              className="block w-full h-auto max-h-[560px] object-contain mx-auto"
            />
          ) : (
            <>
              <Image
                src={src}
                alt={alt}
                fill
                priority={priority}
                unoptimized
                className={cn(fitClass, positionClass)}
              />
              {!isContain && (
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/20 to-transparent" />
              )}
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "relative w-full overflow-hidden rounded-t-xl",
        isContain && "bg-muted/30",
        isAuto ? "flex items-center justify-center max-h-72 min-h-40" : aspectClass,
        !isAuto && settings.aspectRatio === "3:4" && "max-h-72",
        className
      )}
    >
      {isAuto ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={alt}
          className="block w-full h-auto max-h-72 object-contain"
        />
      ) : (
        <Image
          src={src}
          alt={alt}
          fill
          priority={priority}
          unoptimized
          className={cn(fitClass, positionClass)}
        />
      )}
    </div>
  );
}
