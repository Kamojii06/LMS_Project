import { getAllCourses } from "@/app/data/course/get-all-courses";
import {
  EnrolledCourseType,
  getEnrolledCourses,
} from "@/app/data/course/get-enrolled-courses";
import { PublicCourseCard } from "@/app/(public)/_components/PublicCourseCard";
import { EmptyState } from "@/components/general/EmptyState";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useConstructUrl } from "@/hooks/use-construct-url";
import { BookOpen, CheckCircle2, PlayCircle, TimerIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

function EnrolledCourseCard({ course }: { course: EnrolledCourseType }) {
  const thumbnailUrl = useConstructUrl(course.fileKey);
  const lessons = course.chapter.flatMap((ch) => ch.lessons);
  const totalLessons = lessons.length;
  const completedLessons = lessons.filter((lesson) =>
    lesson.lessonProgress.some((p) => p.completed)
  ).length;
  const progressPercent =
    totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;
  const isCourseCompleted =
    totalLessons > 0 && completedLessons === totalLessons;

  return (
    <Card className="group relative py-0 gap-0 h-full">
      {isCourseCompleted ? (
        <Badge className="absolute top-2 right-2 z-10 bg-emerald-600 text-white hover:bg-emerald-600">
          <CheckCircle2 className="size-3 mr-1" />
          Completed
        </Badge>
      ) : (
        <Badge className="absolute top-2 right-2 z-10">{course.level}</Badge>
      )}

      <Image
        width={600}
        height={400}
        src={thumbnailUrl}
        alt={course.title}
        unoptimized
        className="w-full rounded-t-xl aspect-video object-cover"
      />

      <CardContent className="p-4 flex flex-1 flex-col">
        <Link
          href={`/dashboard/${course.slug}`}
          className="font-medium text-lg line-clamp-2 hover:underline group-hover:text-primary transition-colors"
        >
          {course.title}
        </Link>
        <p className="line-clamp-2 text-sm text-muted-foreground leading-tight mt-2">
          {course.smallDescription}
        </p>

        <div className="mt-auto pt-4 space-y-4">
          <div className="flex items-center gap-x-5">
            <div className="flex items-center gap-x-2">
              <TimerIcon className="size-6 p-1 rounded-md text-primary bg-primary/10" />
              <p className="text-sm text-muted-foreground">{course.duration}h</p>
            </div>
            <div className="flex items-center gap-x-2">
              <BookOpen className="size-6 p-1 rounded-md text-primary bg-primary/10" />
              <p className="text-sm text-muted-foreground">
                {totalLessons} {totalLessons === 1 ? "Lesson" : "Lessons"}
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                {completedLessons}/{totalLessons} lessons
              </span>
              <span className="font-medium text-foreground">
                {progressPercent}%
              </span>
            </div>
            <Progress value={progressPercent} className="h-1.5" />
          </div>

          <Link
            href={`/dashboard/${course.slug}`}
            className={buttonVariants({ className: "w-full" })}
          >
            <PlayCircle className="size-4 mr-1" />
            {isCourseCompleted
              ? "Review Course"
              : completedLessons > 0
              ? "Continue Learning"
              : "Start Course"}
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}

export default async function DashboardPage() {
  const [enrolledCourses, allCourses] = await Promise.all([
    getEnrolledCourses(),
    getAllCourses(),
  ]);

  const enrolledIds = new Set(enrolledCourses.map((c) => c.id));
  const availableCourses = allCourses.filter((c) => !enrolledIds.has(c.id));

  return (
    <div className="space-y-12">
      <section className="space-y-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-3xl font-bold tracking-tight">
            Enrolled Courses
          </h1>
          <p className="text-muted-foreground">
            Pick up right where you left off in your learning journey.
          </p>
        </div>

        {enrolledCourses.length === 0 ? (
          <EmptyState
            title="No courses purchased yet"
            description="You have not enrolled in any courses yet. Explore our catalog to start learning!"
            buttonText="Browse Courses"
            href="/courses"
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {enrolledCourses.map((course) => (
              <EnrolledCourseCard key={course.id} course={course} />
            ))}
          </div>
        )}
      </section>

      {availableCourses.length > 0 && (
        <section className="space-y-4">
          <div className="flex flex-col gap-1">
            <h2 className="text-2xl font-bold tracking-tight">
              Available Courses
            </h2>
            <p className="text-muted-foreground">
              Discover more courses to expand your skills.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {availableCourses.map((course) => (
              <PublicCourseCard key={course.id} data={course} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
