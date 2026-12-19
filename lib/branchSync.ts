import { prisma } from "@/lib/db";

const LEGACY_BRANCH_RENAMES = [
  {
    id: "branch-main-block",
    oldName: "Main Block Cafeteria",
    name: "Cafetaria I",
    slug: "cafetaria-i",
    location: "Main Academic Block, Ground Floor",
    description: "Central multi-cuisine campus dining hall",
    openTime: "07:30",
    closeTime: "20:30",
    openHours: "7:30 AM - 8:30 PM",
    image: "/images/canteens/main-cafeteria.jpg",
  },
  {
    id: "branch-eng-block",
    oldName: "Engineering Block Canteen",
    name: "Cafetaria II",
    slug: "cafetaria-ii",
    location: "Academic Block II, 1st Floor",
    description: "Quick bites, Maggi, rolls & cold coffee",
    openTime: "08:00",
    closeTime: "19:30",
    openHours: "8:00 AM - 7:30 PM",
    image: "/images/canteens/eng-canteen.jpg",
  },
  {
    id: "branch-library-cafe",
    oldName: "Library Café",
    name: "Girl's Hostel",
    slug: "girls-hostel",
    location: "Girl's Hostel Block, Ground Floor",
    description: "Fresh snacks, coffee, sandwiches & homestyle meals",
    openTime: "08:30",
    closeTime: "21:30",
    openHours: "8:30 AM - 9:30 PM",
    image: "/images/canteens/library-cafe.jpg",
  },
  {
    id: "branch-hostel-mess",
    oldName: "Hostel Mess",
    name: "Boy's Hostel",
    slug: "boys-hostel",
    location: "Boy's Hostel Block, Ground Floor",
    description: "Homestyle meals, parathas & late-evening chai",
    openTime: "07:00",
    closeTime: "23:59",
    openHours: "7:00 AM - 11:59 PM",
    image: "/images/canteens/hostel-mess.jpg",
  },
  {
    id: "branch-sports-stall",
    oldName: "Sports Complex Stall",
    name: "New Boy's Hostel",
    slug: "new-boys-hostel",
    location: "New Boy's Hostel, 1st Floor",
    description: "Freshly cooked campus hostel canteen meals",
    openTime: "08:00",
    closeTime: "20:00",
    openHours: "8:00 AM - 8:00 PM",
    image: "/images/canteens/new-boys-hostel.jpg",
  },
] as const;

const globalForBranchSync = globalThis as unknown as {
  legacyBranchSyncPromise?: Promise<void>;
};

/**
 * Migrates untouched default seed branch names in the active database to the
 * campus canteen names once per server process without overwriting Admin edits.
 */
export function ensureCampusBranchNames(): Promise<void> {
  if (!globalForBranchSync.legacyBranchSyncPromise) {
    globalForBranchSync.legacyBranchSyncPromise = (async () => {
      try {
        for (const item of LEGACY_BRANCH_RENAMES) {
          const existing = await prisma.branch.findUnique({
            where: { id: item.id },
            select: { id: true, name: true },
          });
          if (!existing || existing.name !== item.oldName) {
            continue;
          }
          const slugConflict = await prisma.branch.findFirst({
            where: { slug: item.slug, id: { not: item.id } },
            select: { id: true },
          });
          await prisma.branch.updateMany({
            where: { id: item.id, name: item.oldName },
            data: {
              name: item.name,
              ...(slugConflict ? {} : { slug: item.slug }),
              location: item.location,
              description: item.description,
              openTime: item.openTime,
              closeTime: item.closeTime,
              openHours: item.openHours,
              image: item.image,
            },
          });
          await prisma.customer.updateMany({
            where: { branchId: item.id, department: item.oldName },
            data: { department: item.name },
          });
        }
      } catch {
        // Allow retry on next request if database was unreachable during cold start
        globalForBranchSync.legacyBranchSyncPromise = undefined;
      }
    })();
  }
  return globalForBranchSync.legacyBranchSyncPromise;
}
