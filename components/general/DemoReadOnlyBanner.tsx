import { Badge } from "@/components/ui/badge";
import { Eye } from "lucide-react";
import Link from "next/link";

export function DemoReadOnlyBanner({ role }: { role: "user" | "admin" }) {
  return (
    <div className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-900 dark:text-amber-200">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant="outline"
            className="border-amber-500/40 bg-amber-500/15 text-amber-900 dark:text-amber-200"
          >
            <Eye className="size-3 mr-1" />
            View-Only Demo Mode
          </Badge>
          <span>
            {role === "admin"
              ? "Demo Admin can browse pages only — creating, editing, deleting, and uploading are disabled."
              : "Demo Learner can browse only — lessons, quizzes, downloads, and comments are disabled."}
          </span>
        </div>

        <Link
          href="/login"
          className="font-medium underline underline-offset-2 hover:opacity-80 shrink-0"
        >
          Sign in with your account
        </Link>
      </div>
    </div>
  );
}
