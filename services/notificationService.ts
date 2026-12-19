import { prisma } from "@/lib/db";

export type NotificationCategory =
  | "ORDER"
  | "KITCHEN"
  | "WALLET"
  | "BILLING"
  | "INVENTORY"
  | "MENU"
  | "CANTEEN"
  | "ADMIN"
  | "GENERAL";

export interface NotifyRecipientInput {
  recipientId: string;
  branchId?: string | null;
  title: string;
  message: string;
  category?: NotificationCategory;
  link?: string | null;
}

export interface NotifyRolesInput {
  accountTypes: string[];
  /** Stored on the notification record as branch context. */
  branchId?: string | null;
  /** Filters recipients to Customer rows assigned to this branchId (e.g. Manager/Kitchen staff). */
  scopeBranchId?: string | null;
  department?: string | null;
  excludeRecipientId?: string | null;
  title: string;
  message: string;
  category?: NotificationCategory;
  link?: string | null;
}

/**
 * Inserts a real DB-backed notification for a single user (`Customer.id`).
 */
export async function notifyCustomer(input: NotifyRecipientInput): Promise<void> {
  if (!input.recipientId) return;
  try {
    await prisma.notification.create({
      data: {
        recipientId: input.recipientId,
        branchId: input.branchId || null,
        title: input.title,
        message: input.message,
        category: input.category || "GENERAL",
        link: input.link || null,
      },
    });
  } catch (error) {
    console.error("notifyCustomer error:", error);
  }
}

/**
 * Queries matching users by role (plus optional branch/department scope) and inserts
 * independent per-user notifications so each user tracks read/unread state cleanly.
 */
export async function notifyRoles(input: NotifyRolesInput): Promise<void> {
  if (!input.accountTypes.length) return;
  try {
    const recipients = await prisma.customer.findMany({
      where: {
        accountType: { in: input.accountTypes },
        ...(input.scopeBranchId ? { branchId: input.scopeBranchId } : {}),
        ...(input.department ? { department: input.department } : {}),
        ...(input.excludeRecipientId ? { id: { not: input.excludeRecipientId } } : {}),
      },
      select: { id: true },
    });

    if (recipients.length === 0) return;

    await prisma.notification.createMany({
      data: recipients.map((r) => ({
        recipientId: r.id,
        branchId: input.branchId || null,
        title: input.title,
        message: input.message,
        category: input.category || "GENERAL",
        link: input.link || null,
      })),
    });
  } catch (error) {
    console.error("notifyRoles error:", error);
  }
}

export async function getNotificationsForUser(
  recipientId: string,
  limit = 30,
  unreadOnly = false
) {
  const [notifications, unreadCount, totalCount] = await Promise.all([
    prisma.notification.findMany({
      where: {
        recipientId,
        ...(unreadOnly ? { isRead: false } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: limit,
    }),
    prisma.notification.count({
      where: { recipientId, isRead: false },
    }),
    prisma.notification.count({
      where: { recipientId },
    }),
  ]);

  return { notifications, unreadCount, totalCount };
}

export async function markNotificationsRead(
  recipientId: string,
  notificationId?: string
): Promise<{ updated: number; unreadCount: number }> {
  if (notificationId) {
    const existing = await prisma.notification.findFirst({
      where: { id: notificationId, recipientId },
      select: { id: true },
    });
    if (!existing) {
      const unreadCount = await prisma.notification.count({
        where: { recipientId, isRead: false },
      });
      return { updated: 0, unreadCount };
    }

    await prisma.notification.update({
      where: { id: existing.id },
      data: { isRead: true },
    });
    const unreadCount = await prisma.notification.count({
      where: { recipientId, isRead: false },
    });
    return { updated: 1, unreadCount };
  }

  const res = await prisma.notification.updateMany({
    where: { recipientId, isRead: false },
    data: { isRead: true },
  });
  return { updated: res.count, unreadCount: 0 };
}

export async function deleteNotificationsForUser(
  recipientId: string,
  options: { notificationId?: string; clearReadOnly?: boolean }
): Promise<{ deleted: number; unreadCount: number }> {
  if (options.notificationId) {
    const res = await prisma.notification.deleteMany({
      where: { id: options.notificationId, recipientId },
    });
    const unreadCount = await prisma.notification.count({
      where: { recipientId, isRead: false },
    });
    return { deleted: res.count, unreadCount };
  }

  const res = await prisma.notification.deleteMany({
    where: {
      recipientId,
      ...(options.clearReadOnly ? { isRead: true } : {}),
    },
  });
  const unreadCount = await prisma.notification.count({
    where: { recipientId, isRead: false },
  });
  return { deleted: res.count, unreadCount };
}
