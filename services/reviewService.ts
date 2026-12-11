import { prisma } from "@/lib/db";
import { notifyRoles } from "@/services/notificationService";
import { getSystemSettings } from "@/services/settingsService";

export interface SubmitItemReviewInput {
  menuItemId: string;
  rating: number;
  comment?: string;
}

export interface SubmitOrderReviewsInput {
  orderId: string;
  customerId: string;
  branchRating?: number;
  branchComment?: string;
  branchTags?: string[];
  itemReviews?: SubmitItemReviewInput[];
}

function validateStarRating(value: unknown, label: string): number {
  const num = Number(value);
  if (!Number.isInteger(num) || num < 1 || num > 5) {
    throw new Error(`${label} rating must be between 1 and 5 stars.`);
  }
  return num;
}

function roundRating(avg: number | null | undefined, fallback = 0): number {
  if (typeof avg !== "number" || !Number.isFinite(avg) || avg <= 0) {
    return fallback;
  }
  return Math.round(avg * 10) / 10;
}

export async function submitOrderReviews(input: SubmitOrderReviewsInput) {
  const sysSettings = await getSystemSettings();
  if (!sysSettings.allowReviews) {
    throw new Error(
      "Customer ratings and reviews are currently disabled by campus administration."
    );
  }

  const order = await prisma.order.findUnique({
    where: { id: input.orderId },
    include: {
      branch: { select: { id: true, name: true } },
      customer: { select: { id: true, name: true } },
      items: {
        select: {
          menuItemId: true,
          menuItem: { select: { id: true, name: true } },
        },
      },
    },
  });

  if (!order) {
    throw new Error("Order not found.");
  }

  if (order.customerId !== input.customerId) {
    throw new Error("You can only review orders placed from your account.");
  }

  if (order.status === "CANCELLED") {
    throw new Error("Cancelled orders cannot be reviewed.");
  }

  if (!order.branchId) {
    throw new Error("This order is not linked to a canteen branch.");
  }

  const orderedMenuItemIds = new Set(order.items.map((it) => it.menuItemId));

  const hasBranchRating =
    input.branchRating !== undefined && input.branchRating !== null;
  const itemReviews = Array.isArray(input.itemReviews)
    ? input.itemReviews.filter(
        (it) => it && it.menuItemId && it.rating !== undefined && it.rating !== null
      )
    : [];

  if (!hasBranchRating && itemReviews.length === 0) {
    throw new Error("Please select at least one star rating before submitting.");
  }

  const validatedBranchRating = hasBranchRating
    ? validateStarRating(input.branchRating, "Canteen")
    : undefined;

  const validatedItems = itemReviews.map((it) => {
    if (!orderedMenuItemIds.has(it.menuItemId)) {
      throw new Error("You can only rate dishes included in this order.");
    }
    return {
      menuItemId: it.menuItemId,
      rating: validateStarRating(it.rating, "Dish"),
      comment: it.comment ? String(it.comment).trim().slice(0, 400) : null,
    };
  });

  const cleanBranchComment = input.branchComment
    ? String(input.branchComment).trim().slice(0, 500)
    : null;
  const cleanTags = Array.isArray(input.branchTags)
    ? input.branchTags
        .map((t) => String(t).trim())
        .filter(Boolean)
        .slice(0, 6)
        .join(", ")
    : null;

  const branchId = order.branchId;

  const result = await prisma.$transaction(async (tx) => {
    if (validatedBranchRating !== undefined) {
      await tx.review.upsert({
        where: {
          orderId_targetKey: {
            orderId: order.id,
            targetKey: "BRANCH",
          },
        },
        update: {
          rating: validatedBranchRating,
          comment: cleanBranchComment,
          tags: cleanTags || null,
        },
        create: {
          orderId: order.id,
          customerId: input.customerId,
          branchId,
          menuItemId: null,
          targetType: "BRANCH",
          targetKey: "BRANCH",
          rating: validatedBranchRating,
          comment: cleanBranchComment,
          tags: cleanTags || null,
        },
      });
    }

    for (const item of validatedItems) {
      const targetKey = `ITEM:${item.menuItemId}`;
      await tx.review.upsert({
        where: {
          orderId_targetKey: {
            orderId: order.id,
            targetKey,
          },
        },
        update: {
          rating: item.rating,
          comment: item.comment,
        },
        create: {
          orderId: order.id,
          customerId: input.customerId,
          branchId,
          menuItemId: item.menuItemId,
          targetType: "MENU_ITEM",
          targetKey,
          rating: item.rating,
          comment: item.comment,
        },
      });
    }

    const branchAgg = await tx.review.aggregate({
      where: { branchId, targetType: "BRANCH" },
      _avg: { rating: true },
      _count: { _all: true },
    });

    let updatedBranchRating: number | undefined;
    if (branchAgg._count._all > 0) {
      updatedBranchRating = roundRating(branchAgg._avg.rating);
      await tx.branch.update({
        where: { id: branchId },
        data: { rating: updatedBranchRating },
      });
    }

    const updatedMenuItems: Array<{
      id: string;
      rating: number;
      reviewCount: number;
    }> = [];

    const uniqueItemIds = Array.from(
      new Set(validatedItems.map((i) => i.menuItemId))
    );
    for (const menuItemId of uniqueItemIds) {
      const itemAgg = await tx.review.aggregate({
        where: { menuItemId, targetType: "MENU_ITEM" },
        _avg: { rating: true },
        _count: { _all: true },
      });
      if (itemAgg._count._all > 0) {
        const nextRating = roundRating(itemAgg._avg.rating);
        await tx.menuItem.update({
          where: { id: menuItemId },
          data: { rating: nextRating },
        });
        updatedMenuItems.push({
          id: menuItemId,
          rating: nextRating,
          reviewCount: itemAgg._count._all,
        });
      }
    }

    const orderReviews = await tx.review.findMany({
      where: { orderId: order.id },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        targetType: true,
        targetKey: true,
        menuItemId: true,
        rating: true,
        comment: true,
        tags: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return {
      branchId,
      branchRating: updatedBranchRating,
      branchReviewCount: branchAgg._count._all,
      updatedMenuItems,
      orderReviews,
    };
  });

  // Notify the canteen manager in real time
  if (validatedBranchRating !== undefined || validatedItems.length > 0) {
    const reviewerName = order.customer?.name || "A customer";
    const starText =
      validatedBranchRating !== undefined
        ? `${validatedBranchRating}★`
        : `${validatedItems[0].rating}★`;
    await notifyRoles({
      accountTypes: ["CANTEEN_MANAGER"],
      branchId,
      scopeBranchId: branchId,
      excludeRecipientId: input.customerId,
      title: `New ${starText} Review • ${order.branch?.name || "Canteen"}`,
      message: cleanBranchComment
        ? `${reviewerName} rated ${order.orderNumber}: "${cleanBranchComment}"`
        : `${reviewerName} submitted a ${starText} rating for ${order.orderNumber}.`,
      category: "GENERAL",
      link: "/menu",
    });
  }

  return result;
}

export async function getReviews(filters: {
  branchId?: string;
  menuItemId?: string;
  orderId?: string;
  limit?: number;
}) {
  const where = filters.orderId
    ? { orderId: filters.orderId }
    : filters.menuItemId
    ? { menuItemId: filters.menuItemId, targetType: "MENU_ITEM" }
    : filters.branchId
    ? { branchId: filters.branchId, targetType: "BRANCH" }
    : {};

  const [reviews, grouped] = await Promise.all([
    prisma.review.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      take: filters.limit ?? 50,
      include: {
        customer: {
          select: {
            id: true,
            name: true,
            accountType: true,
          },
        },
        branch: {
          select: {
            id: true,
            name: true,
          },
        },
        menuItem: {
          select: {
            id: true,
            name: true,
          },
        },
        order: {
          select: {
            orderNumber: true,
          },
        },
      },
    }),
    prisma.review.groupBy({
      by: ["rating"],
      where,
      _count: { _all: true },
    }),
  ]);

  const distribution: Record<1 | 2 | 3 | 4 | 5, number> = {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
  };
  let totalReviews = 0;
  let weightedSum = 0;

  for (const row of grouped) {
    const stars = row.rating as 1 | 2 | 3 | 4 | 5;
    if (stars >= 1 && stars <= 5) {
      distribution[stars] = row._count._all;
      totalReviews += row._count._all;
      weightedSum += stars * row._count._all;
    }
  }

  const averageRating =
    totalReviews > 0 ? Math.round((weightedSum / totalReviews) * 10) / 10 : 0;

  return {
    reviews: reviews.map((r) => ({
      id: r.id,
      orderId: r.orderId,
      orderNumber: r.order.orderNumber,
      targetType: r.targetType,
      targetKey: r.targetKey,
      menuItemId: r.menuItemId,
      menuItemName: r.menuItem?.name ?? null,
      branchId: r.branchId,
      branchName: r.branch.name,
      rating: r.rating,
      comment: r.comment,
      tags: r.tags,
      reviewerName: r.customer.name,
      reviewerRole: r.customer.accountType,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    })),
    summary: {
      averageRating,
      totalReviews,
      distribution,
    },
  };
}
