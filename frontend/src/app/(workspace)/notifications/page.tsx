"use client";

import Link from "next/link";
import { useInfiniteQuery, useMutation, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { Bell, Check, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, LoadingState, RetryState } from "@/components/ui/states";
import { markNotificationRead, listNotifications } from "@/lib/api/workspace";
import { ApiError } from "@/lib/api/client";
import { formatLocalDate } from "@/lib/dates";

type NotificationPage = Awaited<ReturnType<typeof listNotifications>>;
type NotificationPages = InfiniteData<NotificationPage, string | undefined>;

function safeHref(payload: Record<string, unknown>): string | null {
  const candidate = payload.href;
  return typeof candidate === "string" && candidate.startsWith("/") && !candidate.startsWith("//")
    ? candidate
    : null;
}

export default function NotificationsPage() {
  const queryClient = useQueryClient();
  const notifications = useInfiniteQuery({
    queryKey: ["notifications"],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => listNotifications({ limit: 30, cursor: pageParam }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });
  const markRead = useMutation({
    mutationFn: markNotificationRead,
    onMutate: async (id) => {
      const key = ["notifications"];
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<NotificationPages>(key);
      queryClient.setQueryData<NotificationPages>(key, (current) => current && ({
        ...current,
        pages: current.pages.map((page) => ({
          ...page,
          items: page.items.map((item) => item.id === id ? { ...item, read_at: new Date().toISOString() } : item),
        })),
      }));
      return { previous };
    },
    onError: (error, _id, context) => {
      if (context?.previous) queryClient.setQueryData(["notifications"], context.previous);
      toast.error(error instanceof ApiError ? error.message : "Could not mark this notification as read.");
    },
    onSettled: async () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });

  if (notifications.isLoading) return <LoadingState label="Loading notifications" />;
  if (notifications.isError) return <RetryState title="We couldn’t load notifications" onRetry={() => void notifications.refetch()} />;
  const items = notifications.data?.pages.flatMap((page) => page.items) ?? [];
  const unreadCount = items.filter((item) => !item.read_at).length;

  return (
    <div className="feature-page">
      <header className="feature-heading"><div><span className="eyebrow">Stay up to date</span><h1>Notifications</h1><p>{unreadCount} unread in the notifications you’ve loaded.</p></div><span className="feature-heading-icon"><Bell /></span></header>
      {items.length === 0 ? <EmptyState title="You’re all caught up" message="New updates from your PEC Connect community will appear here." /> : (
        <div className="notification-list">
          {items.map((item) => {
            const href = safeHref(item.payload);
            return (
              <Card key={item.id} className={!item.read_at ? "notification-card notification-unread" : "notification-card"}>
                <CardContent>
                  <div className="notification-copy">
                    <span className="notification-dot" aria-hidden="true" />
                    <div><strong>{item.type.replaceAll("_", " ")}</strong><p>{typeof item.payload.message === "string" ? item.payload.message : "There’s an update for you in PEC Connect."}</p><small>{formatLocalDate(item.created_at, "d MMM yyyy · h:mm a")}</small></div>
                  </div>
                  <div className="notification-actions">
                    {href && <Button asChild size="sm" variant="outline"><Link href={href}>Open <ExternalLink size={14} /></Link></Button>}
                    {!item.read_at && <Button size="sm" variant="ghost" disabled={markRead.isPending} onClick={() => markRead.mutate(item.id)}><Check size={15} /> Mark read</Button>}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
      {notifications.hasNextPage && <Button className="load-more-button" variant="outline" onClick={() => void notifications.fetchNextPage()} disabled={notifications.isFetchingNextPage}>{notifications.isFetchingNextPage ? "Loading…" : "Load older notifications"}</Button>}
      <p className="form-help">Notification preferences are available in Settings. The backend doesn’t currently expose an unread-count endpoint, so the count is based on loaded items.</p>
    </div>
  );
}
