"use client";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { tryCatch } from "@/hooks/try-catch";
import { Loader2, LogOut, Save, UserCheck } from "lucide-react";
import Link from "next/link";
import { FormEvent, useState, useTransition } from "react";
import { toast } from "sonner";
import { leaveCourseAction, updateProfileAction } from "../actions";

interface ProfileSettingsClientProps {
  user: {
    name: string;
    email: string;
    role: string;
  };
  isDemo?: boolean;
  stats: {
    activeCourses: number;
    completedLessons: number;
    quizAttempts: number;
  };
  enrolledCourses: {
    id: string;
    title: string;
    slug: string;
    category: string;
    level: string;
  }[];
}

export function ProfileSettingsClient({
  user,
  isDemo = false,
  stats,
  enrolledCourses,
}: ProfileSettingsClientProps) {
  const [pending, startTransition] = useTransition();
  const [name, setName] = useState(user.name);
  const [leavingCourseId, setLeavingCourseId] = useState<string | null>(null);

  function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const { data, error } = await tryCatch(updateProfileAction({ name }));
      if (error || !data) {
        toast.error("Failed to update profile");
        return;
      }
      if (data.status === "success") {
        setLeavingCourseId(null);
        toast.success(data.message);
      } else {
        toast.error(data.message);
      }
    });
  }

  function handleLeaveCourse(courseId: string) {
    startTransition(async () => {
      const { data, error } = await tryCatch(leaveCourseAction({ courseId }));
      if (error || !data) {
        toast.error("Failed to leave course");
        return;
      }
      if (data.status === "success") {
        setLeavingCourseId(null);
        toast.success(data.message);
      } else {
        toast.error(data.message);
      }
    });
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6 pb-12">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight">Profile</h1>
        <p className="text-sm text-muted-foreground">
          Manage account details and active course enrollments
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Enrolled Courses
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{stats.activeCourses}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Completed Lessons
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{stats.completedLessons}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Quiz Attempts
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{stats.quizAttempts}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="border-b flex flex-row items-center justify-between gap-2">
          <CardTitle className="text-base flex items-center gap-2">
            <UserCheck className="size-4 text-primary" />
            Account Information
          </CardTitle>
          <Badge variant="outline" className="capitalize">
            {user.role || "student"}
          </Badge>
        </CardHeader>
        <CardContent className="pt-5">
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="profile-email">Email</Label>
              <Input id="profile-email" value={user.email} disabled />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="profile-name">Display Name</Label>
              <Input
                id="profile-name"
                value={name}
                disabled={isDemo}
                onChange={(e) => setName(e.target.value)}
                required
                minLength={2}
                maxLength={60}
              />
            </div>

            <div className="flex justify-end">
              <Button
                type="submit"
                disabled={isDemo || pending || !name.trim()}
              >
                {pending ? (
                  <Loader2 className="size-4 animate-spin mr-1.5" />
                ) : (
                  <Save className="size-4 mr-1.5" />
                )}
                Save Changes
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b">
          <CardTitle className="text-base">
            Active Enrollments ({enrolledCourses.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-4">
          {enrolledCourses.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">
              No active enrollments
            </p>
          ) : (
            <div className="space-y-2.5">
              {enrolledCourses.map((course) => (
                <div
                  key={course.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3.5"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-medium text-sm truncate">
                      {course.title}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {course.category} • {course.level}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Link
                      href={`/dashboard/${course.slug}`}
                      className={buttonVariants({ size: "sm", variant: "outline" })}
                    >
                      Open
                    </Link>

                    <AlertDialog
                      open={leavingCourseId === course.id}
                      onOpenChange={(open) =>
                        setLeavingCourseId(open ? course.id : null)
                      }
                    >
                      <AlertDialogTrigger
                        render={
                          <Button
                            type="button"
                            size="sm"
                            variant="destructive"
                            disabled={isDemo || pending}
                          />
                        }
                      >
                        <LogOut className="size-3.5 mr-1" />
                        Leave
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Leave course?</AlertDialogTitle>
                          <AlertDialogDescription>
                            Remove &ldquo;{course.title}&rdquo; from your active
                            enrollments?
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <Button
                            type="button"
                            variant="destructive"
                            disabled={pending}
                            onClick={() => handleLeaveCourse(course.id)}
                          >
                            Confirm Leave
                          </Button>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
