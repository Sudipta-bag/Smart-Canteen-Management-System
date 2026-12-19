import { prisma } from "@/lib/db";
import { ensureCampusBranchNames } from "@/lib/branchSync";
import { computeBranchStatus } from "@/lib/istTime";

export async function getBranches(branchId?: string) {
  await ensureCampusBranchNames();
  const branches = await prisma.branch.findMany({
    where: branchId ? { id: branchId } : undefined,
    orderBy: [{ isOpen: "desc" }, { rating: "desc" }],
    include: {
      _count: {
        select: {
          menuItems: { where: { isArchived: false } },
          reviews: { where: { targetType: "BRANCH" } },
        },
      },
    },
  });

  return branches
    .map((b) => {
      const istStatus = computeBranchStatus(b);
      return {
        ...b,
        ...istStatus,
      };
    })
    .sort(
      (a, b) =>
        Number(b.isOpen) - Number(a.isOpen) ||
        b.rating - a.rating ||
        a.name.localeCompare(b.name)
    );
}

export async function getMenuItems(options?: {
  branchId?: string;
  category?: string;
  includeUnavailable?: boolean;
}) {
  return prisma.menuItem.findMany({
    where: {
      isArchived: false,
      ...(options?.branchId ? { branchId: options.branchId } : {}),
      ...(options?.category && options.category !== "All"
        ? { category: options.category }
        : {}),
      ...(options?.includeUnavailable ? {} : { isAvailable: true }),
    },
    orderBy: [{ category: "asc" }, { name: "asc" }],
    include: {
      _count: {
        select: {
          reviews: { where: { targetType: "MENU_ITEM" } },
        },
      },
    },
  });
}

export async function getMenuItemById(id: string) {
  return prisma.menuItem.findUnique({
    where: { id },
    include: {
      _count: { select: { orderItems: true } },
    },
  });
}

export async function createMenuItem(data: {
  name: string;
  description?: string;
  category: string;
  price: number;
  isVeg?: boolean;
  prepTimeMins?: number;
  branchId: string;
  iconKey?: string;
  image?: string | null;
}) {
  return prisma.menuItem.create({
    data: {
      name: data.name,
      description: data.description || null,
      category: data.category,
      price: Number(data.price),
      isVeg: data.isVeg ?? true,
      prepTimeMins: data.prepTimeMins ?? 10,
      branchId: data.branchId,
      iconKey: data.iconKey || "dish",
      image: data.image || null,
      rating: 0,
    },
  });
}

export async function updateMenuItem(
  id: string,
  data: {
    isAvailable?: boolean;
    price?: number;
    name?: string;
    category?: string;
    description?: string | null;
    isVeg?: boolean;
    prepTimeMins?: number;
    image?: string | null;
    isArchived?: boolean;
  }
) {
  return prisma.menuItem.update({
    where: { id },
    data,
  });
}

export async function deleteMenuItem(id: string) {
  return prisma.menuItem.delete({ where: { id } });
}
