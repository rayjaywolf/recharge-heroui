import { NotificationsList } from "@/components/notifications/notifications-list";
import { apiGet } from "@/lib/api";
import {
  toNotificationListItems,
  type NotificationListItem,
} from "@/lib/notifications";
import { requireRetailer } from "@/lib/retailer-auth";

export default async function RetailerNotificationsPage() {
  await requireRetailer();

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
          Account updates, fund requests, recharges, disputes, and wallet
          changes for your shop.
        </p>
      </div>
      <NotificationsList
        emptyMessage="No notifications yet. You will be notified about account status, fund requests, recharges, and wallet updates."
        emptyReadMessage="No read notifications. Items you mark as read appear here."
        emptyUnreadMessage="All caught up. Switch to Read to see older notifications."
        initialItems={initialItems}
      />
    </div>
  );
}
