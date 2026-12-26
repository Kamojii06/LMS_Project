"use client";

import { LessonCommentItem } from "@/app/data/discussion/get-lesson-comments";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { tryCatch } from "@/hooks/try-catch";
import { Flag, Loader2, MessageSquare, Reply, Send, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import {
  createLessonCommentAction,
  deleteLessonCommentAction,
  reportLessonCommentAction,
} from "../discussion-actions";

interface LessonDiscussionSectionProps {
  courseSlug: string;
  lessonId: string;
  currentUserId: string;
  isAdmin: boolean;
  isDemo?: boolean;
  comments: LessonCommentItem[];
}

const REPORT_REASONS = [
  "Spam",
  "Harassment",
  "Inappropriate content",
  "Misleading information",
] as const;

function countCommentTree(items: LessonCommentItem[]): number {
  return items.reduce(
    (sum, item) => sum + 1 + countCommentTree(item.replies),
    0
  );
}

export function LessonDiscussionSection({
  courseSlug,
  lessonId,
  currentUserId,
  isAdmin,
  isDemo = false,
  comments,
}: LessonDiscussionSectionProps) {
  const [pending, startTransition] = useTransition();
  const [newContent, setNewContent] = useState("");
  const [replyTargetId, setReplyTargetId] = useState<string | null>(null);
  const [replyContent, setReplyContent] = useState("");

  const [reportTargetId, setReportTargetId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState<string>(REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState("");

  function handlePostTopLevel() {
    if (!newContent.trim() || pending) return;
    startTransition(async () => {
      const { data, error } = await tryCatch(
        createLessonCommentAction({
          lessonId,
          courseSlug,
          content: newContent,
        })
      );
      if (error || !data) {
        toast.error("Failed to post comment");
        return;
      }
      if (data.status === "success") {
        setNewContent("");
        toast.success(data.message);
      } else {
        toast.error(data.message);
      }
    });
  }

  function handlePostReply(parentId: string) {
    if (!replyContent.trim() || pending) return;
    startTransition(async () => {
      const { data, error } = await tryCatch(
        createLessonCommentAction({
          lessonId,
          courseSlug,
          content: replyContent,
          parentId,
        })
      );
      if (error || !data) {
        toast.error("Failed to post reply");
        return;
      }
      if (data.status === "success") {
        setReplyContent("");
        setReplyTargetId(null);
        toast.success(data.message);
      } else {
        toast.error(data.message);
      }
    });
  }

  function handleDelete(commentId: string) {
    startTransition(async () => {
      const { data, error } = await tryCatch(
        deleteLessonCommentAction({ commentId, courseSlug, lessonId })
      );
      if (error || !data) {
        toast.error("Failed to delete");
        return;
      }
      if (data.status === "success") {
        toast.success(data.message);
      } else {
        toast.error(data.message);
      }
    });
  }

  function handleSubmitReport() {
    if (!reportTargetId || pending) return;
    startTransition(async () => {
      const { data, error } = await tryCatch(
        reportLessonCommentAction({
          commentId: reportTargetId,
          courseSlug,
          lessonId,
          reason: reportReason,
          details: reportDetails,
        })
      );
      if (error || !data) {
        toast.error("Failed to submit report");
        return;
      }
      if (data.status === "success") {
        setReportTargetId(null);
        setReportDetails("");
        toast.success(data.message);
      } else {
        toast.error(data.message);
      }
    });
  }

  const totalCommentCount = countCommentTree(comments);

  function renderReplyForm(target: LessonCommentItem) {
    if (replyTargetId !== target.id) return null;

    return (
      <div className="border-l-2 pl-4 space-y-2 pt-2">
        <Textarea
          value={replyContent}
          disabled={pending}
          onChange={(e) => setReplyContent(e.target.value)}
          placeholder={`Reply to ${target.user.name}...`}
          className="min-h-[60px]"
        />
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            size="xs"
            variant="outline"
            onClick={() => setReplyTargetId(null)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            size="xs"
            disabled={pending || !replyContent.trim()}
            onClick={() => handlePostReply(target.id)}
          >
            Reply
          </Button>
        </div>
      </div>
    );
  }

  function renderNestedReply(reply: LessonCommentItem, depth: number) {
    const canDelReply = reply.user.id === currentUserId || isAdmin;
    const canReportReply = reply.user.id !== currentUserId;
    const indentReplies = depth < 3;

    return (
      <div key={reply.id} className="space-y-2">
        <div className="rounded-md bg-muted/35 p-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap text-xs">
              <span className="font-semibold text-foreground">
                {reply.user.name}
              </span>
              {reply.user.role === "admin" && (
                <Badge variant="secondary" className="text-[10px] py-0">
                  Instructor
                </Badge>
              )}
              <span
                suppressHydrationWarning
                className="text-muted-foreground"
              >
                {new Date(reply.createdAt).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            </div>

            {!isDemo && (
              <div className="flex items-center gap-1 shrink-0">
                <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  onClick={() => {
                    setReplyTargetId((prev) =>
                      prev === reply.id ? null : reply.id
                    );
                    setReplyContent("");
                  }}
                >
                  <Reply className="size-3 mr-1" />
                  Reply
                </Button>

                {canReportReply && (
                  <Button
                    type="button"
                    size="icon-xs"
                    variant="ghost"
                    title="Report"
                    onClick={() => {
                      setReportTargetId(reply.id);
                      setReportReason(REPORT_REASONS[0]);
                      setReportDetails("");
                    }}
                  >
                    <Flag className="size-3 text-muted-foreground" />
                  </Button>
                )}
                {canDelReply && (
                  <Button
                    type="button"
                    size="icon-xs"
                    variant="ghost"
                    disabled={pending}
                    title="Delete"
                    onClick={() => handleDelete(reply.id)}
                    className="text-destructive hover:text-destructive"
                  >
                    <Trash2 className="size-3" />
                  </Button>
                )}
              </div>
            )}
          </div>

          <p className="text-sm whitespace-pre-wrap leading-relaxed">
            {reply.content}
          </p>
        </div>

        {renderReplyForm(reply)}

        {reply.replies.length > 0 && (
          <div
            className={
              indentReplies
                ? "border-l-2 pl-4 space-y-2.5 pt-1"
                : "space-y-2.5 pt-1"
            }
          >
            {reply.replies.map((child) => renderNestedReply(child, depth + 1))}
          </div>
        )}
      </div>
    );
  }

  return (
    <section className="mt-8 space-y-4 border-t pt-6">
      <div className="flex items-center gap-2">
        <MessageSquare className="size-4 text-primary" />
        <h2 className="text-lg font-semibold tracking-tight">
          Discussion ({totalCommentCount})
        </h2>
      </div>

      {isDemo ? (
        <div className="rounded-md border border-dashed bg-muted/20 px-3 py-2.5 text-xs text-muted-foreground">
          Comments &amp; replies are disabled in Demo Mode.
        </div>
      ) : (
        <div className="space-y-2">
          <Textarea
            value={newContent}
            disabled={pending}
            onChange={(e) => setNewContent(e.target.value)}
            placeholder="Ask a question or share a comment..."
            className="min-h-[80px]"
          />
          <div className="flex justify-end">
            <Button
              type="button"
              size="sm"
              disabled={pending || !newContent.trim()}
              onClick={handlePostTopLevel}
            >
              {pending ? (
                <Loader2 className="size-3.5 animate-spin mr-1.5" />
              ) : (
                <Send className="size-3.5 mr-1.5" />
              )}
              Post
            </Button>
          </div>
        </div>
      )}

      {comments.length === 0 ? (
        <p className="text-xs text-muted-foreground py-3">No comments yet</p>
      ) : (
        <div className="space-y-3">
          {comments.map((comment) => {
            const canDelete =
              comment.user.id === currentUserId || isAdmin;
            const canReport = comment.user.id !== currentUserId;

            return (
              <Card key={comment.id} className="py-0">
                <CardContent className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap text-xs">
                      <span className="font-semibold text-foreground">
                        {comment.user.name}
                      </span>
                      {comment.user.role === "admin" && (
                        <Badge variant="secondary" className="text-[10px] py-0">
                          Instructor
                        </Badge>
                      )}
                      <span
                        suppressHydrationWarning
                        className="text-muted-foreground"
                      >
                        {new Date(comment.createdAt).toLocaleDateString(
                          "en-US",
                          {
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          }
                        )}
                      </span>
                    </div>

                    {!isDemo && (
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          type="button"
                          size="xs"
                          variant="ghost"
                          onClick={() => {
                            setReplyTargetId((prev) =>
                              prev === comment.id ? null : comment.id
                            );
                            setReplyContent("");
                          }}
                        >
                          <Reply className="size-3 mr-1" />
                          Reply
                        </Button>

                        {canReport && (
                          <Button
                            type="button"
                            size="icon-xs"
                            variant="ghost"
                            title="Report"
                            onClick={() => {
                              setReportTargetId(comment.id);
                              setReportReason(REPORT_REASONS[0]);
                              setReportDetails("");
                            }}
                          >
                            <Flag className="size-3 text-muted-foreground" />
                          </Button>
                        )}

                        {canDelete && (
                          <Button
                            type="button"
                            size="icon-xs"
                            variant="ghost"
                            disabled={pending}
                            title="Delete"
                            onClick={() => handleDelete(comment.id)}
                            className="text-destructive hover:text-destructive"
                          >
                            <Trash2 className="size-3" />
                          </Button>
                        )}
                      </div>
                    )}
                  </div>

                  <p className="text-sm whitespace-pre-wrap leading-relaxed">
                    {comment.content}
                  </p>

                  {comment.replies.length > 0 && (
                    <div className="border-l-2 pl-4 space-y-2.5 pt-1">
                      {comment.replies.map((reply) =>
                        renderNestedReply(reply, 1)
                      )}
                    </div>
                  )}

                  {renderReplyForm(comment)}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog
        open={Boolean(reportTargetId)}
        onOpenChange={(open) => {
          if (!open) setReportTargetId(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Report Comment</DialogTitle>
          </DialogHeader>

          <div className="space-y-3 py-1">
            <div className="space-y-1.5">
              <Label>Reason</Label>
              <Select
                value={reportReason}
                onValueChange={(val) =>
                  setReportReason(val || REPORT_REASONS[0])
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue>{reportReason}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {REPORT_REASONS.map((r) => (
                    <SelectItem key={r} value={r}>
                      {r}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="report-details">Details (optional)</Label>
              <Textarea
                id="report-details"
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder="Additional context..."
                className="min-h-[70px]"
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setReportTargetId(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={pending}
              onClick={handleSubmitReport}
            >
              {pending && <Loader2 className="size-4 animate-spin mr-1.5" />}
              Submit Report
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
