import { NotificationsList } from "@/components/notifications/notifications-list";
import { apiGet } from "@/lib/api";
import {
  toNotificationListItems,
  type NotificationListItem,
} from "@/lib/notifications";
import { requireDistributor } from "@/lib/distributor-retailers";

export default async function DistributorNotificationsPage() {
  await requireDistributor();

  const { notifications } = await apiGet<{
    notifications: Parameters<typeof toNotificationListItems>[0];
  }>("/api/notifications?limit=50");
  const initialItems: NotificationListItem[] = toNotificationListItems(notifications);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Notifications
        </h1>
        <p className="mt-1 text-sm text-muted">
          Retailer updates, fund requests, disputes, and wallet changes for
          your network.
        </p>
      </div>
      <NotificationsList
        emptyMessage="No notifications yet. You will be notified about retailer KYC, fund requests, disputes, and wallet updates."
        emptyReadMessage="No read notifications. Items you mark as read appear here."
        emptyUnreadMessage="All caught up. Switch to Read to see older notifications."
        initialItems={initialItems}
      />
    </div>
  );
}
