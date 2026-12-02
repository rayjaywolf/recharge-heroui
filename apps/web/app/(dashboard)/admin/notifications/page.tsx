import { AdminNotificationsList } from "@/components/admin/admin-notifications-list";
import { apiGet } from "@/lib/api";
import {
  toNotificationListItems,
  type NotificationListItem,
} from "@/lib/notifications";

export default async function AdminNotificationsPage() {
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
          Retailer applications, direct fund requests, and support disputes that
          need your attention.
        </p>
      </div>
      <AdminNotificationsList initialItems={initialItems} />
    </div>
  );
}
