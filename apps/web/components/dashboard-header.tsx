"use client";

import { Suspense, use } from "react";
import { Menu, Wallet } from "lucide-react";
import Link from "next/link";
import { Button, Chip, Header, Skeleton } from "@heroui/react";
import { Money } from "@/components/money";
import { UserAvatar } from "@/components/user-avatar";
import { SidebarPanelIcon } from "@/components/sidebar-panel-icon";
import { WalletBalanceMenu } from "@/components/wallet-balance-menu";
import { useDashboardSidebar } from "@/components/dashboard-sidebar-context";
import { LogoutButton } from "@/components/logout-button";
import { MobileNavDrawer } from "@/components/mobile-nav-drawer";
import { NotificationBell } from "@/components/notification-bell";
import { ThemeToggle } from "@/components/theme-toggle";

type DashboardHeaderProps = {
  userName: string;
  userImage: string;
  userRole: string;
  balance: number;
  adminProviderBalance?: Promise<number | null> | null;
  pendingApprovalsCount?: number;
  pendingSupportCount?: number;
  pendingFundRequestsCount?: number;
  unreadNotificationCount?: number;
};

function formatRole(role: string): string {
  return role.charAt(0) + role.slice(1).toLowerCase();
}

function AdminProviderBalance({
  balance,
}: {
  balance: Promise<number | null> | null;
}) {
  const amount = balance ? use(balance) : null;
  if (amount == null) {
    return <span className="leading-none text-muted">--</span>;
  }
  return (
    <Money
      amount={amount}
      className="leading-none text-accent-emphasis"
      fractionDigits={2}
    />
  );
}

export function DashboardHeader({
  userName,
  userImage,
  userRole,
  balance,
  adminProviderBalance = null,
  pendingApprovalsCount = 0,
  pendingSupportCount = 0,
  pendingFundRequestsCount = 0,
  unreadNotificationCount = 0,
}: DashboardHeaderProps) {
  const { collapsed, toggle } = useDashboardSidebar();
  const showWalletMenu = userRole === "DISTRIBUTOR" || userRole === "RETAILER";
  const showAdminProviderBalance = userRole === "ADMIN";
  const showNotifications =
    userRole === "ADMIN" ||
    userRole === "DISTRIBUTOR" ||
    userRole === "RETAILER";

  return (
    <Header className="sticky top-0 z-40 flex h-14 shrink-0 items-center gap-3 border-b border-separator bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <Button
        aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        className="hidden md:inline-flex"
        isIconOnly
        variant="ghost"
        onPress={toggle}
      >
        <SidebarPanelIcon className="size-4" />
      </Button>

      <MobileNavDrawer
        pendingApprovalsCount={pendingApprovalsCount}
        pendingFundRequestsCount={pendingFundRequestsCount}
        pendingSupportCount={pendingSupportCount}
        userRole={userRole}
      >
        <Button aria-label="Open menu" className="md:hidden" isIconOnly variant="ghost">
          <Menu className="size-5" />
        </Button>
      </MobileNavDrawer>

      <div className="ml-auto flex min-w-0 items-center gap-2 sm:gap-3">
        <div className="flex items-center gap-0">
          <ThemeToggle />
          {showNotifications ? (
            <NotificationBell
              initialUnreadCount={unreadNotificationCount}
              userRole={userRole}
            />
          ) : null}
          <div className="ml-2">
            {showWalletMenu ? (
              <WalletBalanceMenu balance={balance} userRole={userRole} />
            ) : showAdminProviderBalance ? (
              <Button
                className="inline-flex h-9 items-center gap-2.5 px-3 font-medium"
                variant="secondary"
              >
                <Wallet
                  className="size-4 shrink-0 text-accent-emphasis"
                  strokeWidth={2}
                  aria-hidden
                />
                <Suspense fallback={<Skeleton className="h-4 w-16 rounded" />}>
                  <AdminProviderBalance balance={adminProviderBalance} />
                </Suspense>
              </Button>
            ) : (
              <Chip
                className="inline-flex items-center gap-2.5 font-medium"
                size="md"
                variant="secondary"
              >
                <Wallet
                  className="size-4 shrink-0 text-accent-emphasis"
                  strokeWidth={2}
                  aria-hidden
                />
                <Money
                  amount={balance}
                  className="leading-none text-accent-emphasis"
                  fractionDigits={2}
                />
              </Chip>
            )}
          </div>
        </div>

        <div
          aria-hidden
          className="hidden h-6 w-px shrink-0 bg-separator sm:block"
        />

        <Link
          aria-label="View profile"
          href="/profile"
          className="hidden min-w-0 items-center gap-2 rounded-md py-1 hover:bg-content2/50 sm:inline-flex"
        >
          <div className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full">
            <UserAvatar image={userImage} alt={userName} size={32} />
          </div>
          <div className="min-w-0 text-right">
            <p className="truncate text-sm font-medium text-foreground">
              {userName}
            </p>
            <p className="text-xs text-muted">{formatRole(userRole)}</p>
          </div>
        </Link>

        <Link
          aria-label="View profile"
          href="/profile"
          className="rounded-md p-1 hover:bg-content2/50 sm:hidden"
        >
          <div className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full">
            <UserAvatar image={userImage} alt={userName} size={32} />
          </div>
        </Link>

        <LogoutButton />
      </div>
    </Header>
  );
}
