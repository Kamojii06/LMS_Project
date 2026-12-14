"use client";

import { buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { triggerNavigationStart } from "@/components/general/TopNavigationProgress";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";
import { Bell, CheckCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  link: string | null;
  isRead: boolean;
  createdAt: string;
}

const NOTIF_CACHE_TTL_MS = 30 * 1000;
let cachedUserId: string | null = null;
let cachedNotifications: NotificationItem[] = [];
let cachedUnreadCount = 0;
let cachedAt = 0;

export function NotificationBell() {
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const userId = session?.user?.id ?? null;

  const hasFreshCache =
    userId !== null &&
    cachedUserId === userId &&
    Date.now() - cachedAt < NOTIF_CACHE_TTL_MS;

  const [notifications, setNotifications] = useState<NotificationItem[]>(() =>
    hasFreshCache ? cachedNotifications : []
  );
  const [unreadCount, setUnreadCount] = useState(() =>
    hasFreshCache ? cachedUnreadCount : 0
  );

  const loadNotifications = useCallback(async () => {
    if (!userId) return;
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        notifications: NotificationItem[];
        unreadCount: number;
      };
      const nextNotifs = data.notifications ?? [];
      const nextUnread = data.unreadCount ?? 0;
      cachedUserId = userId;
      cachedNotifications = nextNotifs;
      cachedUnreadCount = nextUnread;
      cachedAt = Date.now();
      setNotifications(nextNotifs);
      setUnreadCount(nextUnread);
    } catch {
      // Ignore transient polling failures
    }
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    if (
      cachedUserId === userId &&
      Date.now() - cachedAt < NOTIF_CACHE_TTL_MS
    ) {
      setNotifications(cachedNotifications);
      setUnreadCount(cachedUnreadCount);
      return;
    }
    const id = setTimeout(() => {
      void loadNotifications();
    }, 0);
    return () => clearTimeout(id);
  }, [userId, loadNotifications]);

  if (!session?.user) {
    return null;
  }

  async function handleSelect(item: NotificationItem) {
    if (!item.isRead) {
      setNotifications((prev) => {
        const next = prev.map((n) =>
          n.id === item.id ? { ...n, isRead: true } : n
        );
        cachedNotifications = next;
        return next;
      });
      setUnreadCount((c) => {
        const next = Math.max(0, c - 1);
        cachedUnreadCount = next;
        return next;
      });
      void fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id }),
        keepalive: true,
      }).catch(() => {});
    }

    if (item.link) {
      triggerNavigationStart();
      router.push(item.link);
    }
  }

  async function handleMarkAllRead() {
    setNotifications((prev) => {
      const next = prev.map((n) => ({ ...n, isRead: true }));
      cachedNotifications = next;
      return next;
    });
    cachedUnreadCount = 0;
    setUnreadCount(0);
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAll: true }),
    }).catch(() => {});
  }

  return (
    <DropdownMenu
      onOpenChange={(open) => {
        if (open) void loadNotifications();
      }}
    >
      <DropdownMenuTrigger
        className={cn(
          buttonVariants({ variant: "outline", size: "icon" }),
          "relative"
        )}
        aria-label="Notifications"
      >
        <Bell className="size-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex min-w-4 h-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </DropdownMenuTrigger>

      <DropdownMenuContent className="w-80 max-h-96 overflow-y-auto" align="end">
        <div className="flex items-center justify-between px-2 py-1.5">
          <span className="text-xs font-semibold text-foreground">
            Notifications
          </span>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline cursor-pointer"
            >
              <CheckCheck className="size-3" />
              Mark all read
            </button>
          )}
        </div>

        <DropdownMenuSeparator />

        {notifications.length === 0 ? (
          <div className="px-3 py-6 text-center text-xs text-muted-foreground">
            No notifications yet
          </div>
        ) : (
          <DropdownMenuGroup>
            {notifications.map((item) => (
              <DropdownMenuItem
                key={item.id}
                onClick={() => handleSelect(item)}
                className={cn(
                  "flex flex-col items-start gap-1 py-2.5 cursor-pointer",
                  !item.isRead && "bg-primary/5"
                )}
              >
                <div className="flex items-center justify-between gap-2 w-full">
                  <span
                    className={cn(
                      "text-xs truncate",
                      !item.isRead ? "font-semibold" : "font-medium"
                    )}
                  >
                    {item.title}
                  </span>
                  {!item.isRead && (
                    <span className="size-2 rounded-full bg-primary shrink-0" />
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground line-clamp-2">
                  {item.message}
                </p>
                <span
                  suppressHydrationWarning
                  className="text-[10px] text-muted-foreground/80"
                >
                  {new Date(item.createdAt).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
