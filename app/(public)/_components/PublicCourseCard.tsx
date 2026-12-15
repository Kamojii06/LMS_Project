import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PublicCourseType } from "@/app/data/course/get-all-courses";
import { useConstructUrl } from "@/hooks/use-construct-url";
import Image from "next/image";
import Link from "next/link";
import { SchoolIcon, TimerIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

interface iAppProps {
  data: PublicCourseType;
}

export function PublicCourseCard({ data }: iAppProps) {
  const thumbnailUrl = useConstructUrl(data.fileKey);

  return (
    <Card className="group relative py-0 gap-0 h-full">
      {data.price === 0 && (
        <Badge className="absolute top-2 left-2 z-10 bg-emerald-600 text-white hover:bg-emerald-600">
          Free
        </Badge>
      )}
      <Badge className="absolute top-2 right-2 z-10">{data.level}</Badge>

      <Image
        width={600}
        height={400}
        src={thumbnailUrl}
        className="w-full rounded-t-xl aspect-video object-cover"
        alt={data.title}
        unoptimized
      />

      <CardContent className="p-4 flex flex-1 flex-col">
        <Link
          className="font-medium text-lg line-clamp-2 hover:underline group-hover:text-primary transition-colors"
          href={`/courses/${data.slug}`}
        >
          {data.title}
        </Link>
        <p className="line-clamp-2 text-sm text-muted-foreground leading-tight mt-2">
          {data.smallDescription}
        </p>

        <div className="mt-auto pt-4 space-y-4">
          <div className="flex items-center gap-x-5">
            <div className="flex items-center gap-x-2">
              <TimerIcon className="size-6 p-1 rounded-md text-primary bg-primary/10" />
              <p className="text-sm text-muted-foreground">{data.duration}h</p>
            </div>
            <div className="flex items-center gap-x-2">
              <SchoolIcon className="size-6 p-1 rounded-md text-primary bg-primary/10" />
              <p className="text-sm text-muted-foreground">{data.category}</p>
            </div>
          </div>

          <Link
            href={`/courses/${data.slug}`}
            className={buttonVariants({ className: "w-full" })}
          >
            Learn More
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}

export function PublicCourseCardSkeleton() {
  return (
    <Card className="group relative py-0 gap-0 h-full">
      <div className="absolute top-2 right-2 z-10 flex items-center gap-x-2">
        <Skeleton className="h-6 w-20 rounded-full" />
      </div>
      <div className="w-full relative">
        <Skeleton className="w-full rounded-t-xl aspect-video" />
      </div>

      <CardContent className="p-4">
        <div className="space-y-2">
          <Skeleton className="h-6 w-full" />
          <Skeleton className="h-4 w-3/4" />
        </div>

        <div className="mt-4 flex items-center gap-x-5">
          <div className="flex items-center gap-x-2">
            <Skeleton className="size-6 rounded-md" />
            <Skeleton className="h-4 w-8" />
          </div>
          <div className="flex items-center gap-x-2">
            <Skeleton className="size-6 rounded-md" />
            <Skeleton className="h-4 w-8" />
          </div>
        </div>

        <Skeleton className="mt-4 w-full h-10 rounded-md" />
      </CardContent>
    </Card>
  );
}
