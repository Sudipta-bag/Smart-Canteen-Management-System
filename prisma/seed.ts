import { PrismaClient } from "@prisma/client";
import crypto from "crypto";
import { resolveDishImage } from "../lib/dishPhotos";

const prisma = new PrismaClient();

function hashPassword(password: string): string {
  return crypto.createHash("sha256").update(password).digest("hex");
}

async function main() {
  // 1. Seed staff users
  const admin = await prisma.user.upsert({
    where: { email: "admin@canteen.local" },
    update: {},
    create: {
      name: "Canteen Admin",
      email: "admin@canteen.local",
      passwordHash: hashPassword("admin123"),
      role: "ADMIN",
    },
  });

  await prisma.user.upsert({
    where: { email: "cashier@canteen.local" },
    update: {},
    create: {
      name: "Front Desk Cashier",
      email: "cashier@canteen.local",
      passwordHash: hashPassword("cashier123"),
      role: "CASHIER",
    },
  });

  // 2. Seed Canteen Branches (matching multi-branch UI)
  const branchesData = [
    {
      id: "branch-main-block",
      name: "Cafetaria I",
      slug: "cafetaria-i",
      location: "Main Academic Block, Ground Floor",
      description: "Central multi-cuisine campus dining hall",
      image: "/images/canteens/main-cafeteria.jpg",
      rating: 4.8,
      isOpen: true,
      themeColor: "peach",
      iconKey: "school",
      openHours: "7:30 AM - 8:30 PM",
      openTime: "07:30",
      closeTime: "20:30",
    },
    {
      id: "branch-eng-block",
      name: "Cafetaria II",
      slug: "cafetaria-ii",
      location: "Academic Block II, 1st Floor",
      description: "Quick bites, Maggi, rolls & cold coffee",
      image: "/images/canteens/eng-canteen.jpg",
      rating: 4.5,
      isOpen: true,
      themeColor: "sky",
      iconKey: "tech",
      openHours: "8:00 AM - 7:30 PM",
      openTime: "08:00",
      closeTime: "19:30",
    },
    {
      id: "branch-library-cafe",
      name: "Girl's Hostel",
      slug: "girls-hostel",
      location: "Girl's Hostel Block, Ground Floor",
      description: "Fresh snacks, coffee, sandwiches & homestyle meals",
      image: "/images/canteens/library-cafe.jpg",
      rating: 4.2,
      isOpen: true,
      themeColor: "mint",
      iconKey: "library",
      openHours: "8:30 AM - 9:30 PM",
      openTime: "08:30",
      closeTime: "21:30",
    },
    {
      id: "branch-sports-stall",
      name: "New Boy's Hostel",
      slug: "new-boys-hostel",
      location: "New Boy's Hostel, 1st Floor",
      description: "Freshly cooked campus hostel canteen meals",
      image: "/images/canteens/new-boys-hostel.jpg",
      rating: 4.0,
      isOpen: true,
      themeColor: "peach",
      iconKey: "tech",
      openHours: "8:00 AM - 8:00 PM",
      openTime: "08:00",
      closeTime: "20:00",
    },
    {
      id: "branch-hostel-mess",
      name: "Boy's Hostel",
      slug: "boys-hostel",
      location: "Boy's Hostel Block, Ground Floor",
      description: "Homestyle meals, parathas & late-evening chai",
      image: "/images/canteens/hostel-mess.jpg",
      rating: 4.6,
      isOpen: true,
      themeColor: "lavender",
      iconKey: "hostel",
      openHours: "7:00 AM - 11:59 PM",
      openTime: "07:00",
      closeTime: "23:59",
    },
  ];

  for (const branch of branchesData) {
    await prisma.branch.upsert({
      where: { id: branch.id },
      update: {
        name: branch.name,
        slug: branch.slug,
        location: branch.location,
        description: branch.description,
        image: branch.image,
        rating: branch.rating,
        isOpen: branch.isOpen,
        themeColor: branch.themeColor,
        iconKey: branch.iconKey,
        openHours: branch.openHours,
        openTime: branch.openTime,
        closeTime: branch.closeTime,
      },
      create: branch,
    });
  }

  // 3. Seed tables per branch
  const tablesData = [
    { branchId: "branch-main-block", tableNumber: 1, label: "Table 1", capacity: 4, location: "Main Hall" },
    { branchId: "branch-main-block", tableNumber: 2, label: "Table 2", capacity: 4, location: "Main Hall" },
    { branchId: "branch-main-block", tableNumber: 3, label: "Table 3", capacity: 6, location: "Main Hall" },
    { branchId: "branch-main-block", tableNumber: 4, label: "Table 4", capacity: 2, location: "Window" },
    { branchId: "branch-main-block", tableNumber: 5, label: "Table 5", capacity: 8, location: "Group Area" },
    { branchId: "branch-main-block", tableNumber: 6, label: "Table 6", capacity: 4, location: "Courtyard" },
    { branchId: "branch-eng-block", tableNumber: 1, label: "Tech Table 1", capacity: 4, location: "Tech Hall" },
    { branchId: "branch-eng-block", tableNumber: 2, label: "Tech Table 2", capacity: 6, location: "Window" },
    { branchId: "branch-library-cafe", tableNumber: 1, label: "Quiet Pod 1", capacity: 2, location: "Reading Corner" },
    { branchId: "branch-hostel-mess", tableNumber: 1, label: "Mess Table 1", capacity: 8, location: "Dining Hall" },
  ];

  for (const t of tablesData) {
    await prisma.table.upsert({
      where: {
        branchId_tableNumber: {
          branchId: t.branchId,
          tableNumber: t.tableNumber,
        },
      },
      update: {},
      create: t,
    });
  }

  // 4. Seed menu items across branches
  const menuItemsData = [
    // Main Block Cafeteria
    {
      id: "menu-masala-dosa",
      name: "Masala Dosa",
      description: "Crispy dosa with spiced potato filling & chutneys",
      category: "Breakfast",
      price: 45,
      iconKey: "dosa",
      isVeg: true,
      prepTimeMins: 10,
      rating: 4.8,
      branchId: "branch-main-block",
    },
    {
      id: "menu-poha",
      name: "Poha",
      description: "Flattened rice with mustard, peanuts & lemon",
      category: "Breakfast",
      price: 25,
      iconKey: "poha",
      isVeg: true,
      prepTimeMins: 6,
      rating: 4.5,
      branchId: "branch-main-block",
    },
    {
      id: "menu-bread-omelette",
      name: "Bread Omelette",
      description: "Fluffy egg omelette served with buttered toast",
      category: "Breakfast",
      price: 40,
      iconKey: "omelette",
      isVeg: false,
      prepTimeMins: 8,
      rating: 4.6,
      branchId: "branch-main-block",
    },
    {
      id: "menu-dal-rice",
      name: "Dal Rice",
      description: "Steamed rice with yellow dal tadka & papad",
      category: "Lunch",
      price: 60,
      iconKey: "dalrice",
      isVeg: true,
      prepTimeMins: 10,
      rating: 4.7,
      branchId: "branch-main-block",
    },
    {
      id: "menu-chicken-biryani",
      name: "Chicken Biryani",
      description: "Fragrant basmati rice with spiced chicken pieces",
      category: "Lunch",
      price: 120,
      iconKey: "biryani",
      isVeg: false,
      prepTimeMins: 15,
      rating: 4.9,
      branchId: "branch-main-block",
    },
    {
      id: "menu-paneer-butter",
      name: "Paneer Butter Masala",
      description: "Cottage cheese in rich tomato butter gravy with 2 rotis",
      category: "Lunch",
      price: 95,
      iconKey: "paneer",
      isVeg: true,
      prepTimeMins: 14,
      rating: 4.7,
      branchId: "branch-main-block",
    },
    {
      id: "menu-veg-thali",
      name: "Special Veg Thali",
      description: "Dal, paneer curry, sabzi, 3 rotis, rice & sweet",
      category: "Lunch",
      price: 110,
      iconKey: "thali",
      isVeg: true,
      prepTimeMins: 12,
      rating: 4.8,
      branchId: "branch-main-block",
    },
    {
      id: "menu-masala-chai",
      name: "Masala Chai",
      description: "Freshly brewed ginger & cardamom Indian tea",
      category: "Beverages",
      price: 15,
      iconKey: "chai",
      isVeg: true,
      prepTimeMins: 4,
      rating: 4.8,
      branchId: "branch-main-block",
    },
    {
      id: "menu-cold-coffee",
      name: "Cold Coffee",
      description: "Chilled espresso blended with creamy milk & ice",
      category: "Beverages",
      price: 45,
      iconKey: "coffee",
      isVeg: true,
      prepTimeMins: 5,
      rating: 4.6,
      branchId: "branch-main-block",
    },
    {
      id: "menu-mango-lassi",
      name: "Mango Lassi",
      description: "Thick yogurt smoothie with Alphonso mango pulp",
      category: "Beverages",
      price: 50,
      iconKey: "lassi",
      isVeg: true,
      prepTimeMins: 5,
      rating: 4.7,
      branchId: "branch-main-block",
    },
    {
      id: "menu-samosa",
      name: "Punjabi Samosa (2 pcs)",
      description: "Crispy pastry stuffed with spiced potatoes & peas",
      category: "Snacks",
      price: 30,
      iconKey: "samosa",
      isVeg: true,
      prepTimeMins: 5,
      rating: 4.7,
      branchId: "branch-main-block",
    },
    {
      id: "menu-veg-sandwich",
      name: "Grilled Cheese Sandwich",
      description: "Toasted triple-layer sandwich with veggies & mint dip",
      category: "Snacks",
      price: 55,
      iconKey: "sandwich",
      isVeg: true,
      prepTimeMins: 8,
      rating: 4.5,
      branchId: "branch-main-block",
    },

    // Engineering Block Canteen
    {
      id: "menu-eng-maggi",
      name: "Cheese Masala Maggi",
      description: "Campus favorite masala noodles topped with melted cheese",
      category: "Snacks",
      price: 45,
      iconKey: "noodles",
      isVeg: true,
      prepTimeMins: 7,
      rating: 4.8,
      branchId: "branch-eng-block",
    },
    {
      id: "menu-eng-roll",
      name: "Chicken Kathi Roll",
      description: "Chargrilled spiced chicken wrapped in flaky paratha",
      category: "Lunch",
      price: 85,
      iconKey: "roll",
      isVeg: false,
      prepTimeMins: 10,
      rating: 4.7,
      branchId: "branch-eng-block",
    },
    {
      id: "menu-eng-idli",
      name: "Idli Sambar (3 pcs)",
      description: "Steamed fluffy rice cakes with hot sambar & chutney",
      category: "Breakfast",
      price: 35,
      iconKey: "dosa",
      isVeg: true,
      prepTimeMins: 6,
      rating: 4.5,
      branchId: "branch-eng-block",
    },
    {
      id: "menu-eng-iced-tea",
      name: "Lemon Iced Tea",
      description: "Refreshing citrus iced tea with fresh mint",
      category: "Beverages",
      price: 35,
      iconKey: "juice",
      isVeg: true,
      prepTimeMins: 3,
      rating: 4.4,
      branchId: "branch-eng-block",
    },

    // Library Café
    {
      id: "menu-lib-cappuccino",
      name: "Classic Cappuccino",
      description: "Rich espresso with steamed milk & velvety microfoam",
      category: "Beverages",
      price: 60,
      iconKey: "coffee",
      isVeg: true,
      prepTimeMins: 5,
      rating: 4.7,
      branchId: "branch-library-cafe",
    },
    {
      id: "menu-lib-croissant",
      name: "Butter Croissant",
      description: "Flaky, freshly baked French-style butter pastry",
      category: "Breakfast",
      price: 55,
      iconKey: "sandwich",
      isVeg: true,
      prepTimeMins: 4,
      rating: 4.4,
      branchId: "branch-library-cafe",
    },
    {
      id: "menu-lib-brownie",
      name: "Walnut Choco Brownie",
      description: "Warm dark chocolate fudge brownie",
      category: "Snacks",
      price: 65,
      iconKey: "dessert",
      isVeg: true,
      prepTimeMins: 4,
      rating: 4.8,
      branchId: "branch-library-cafe",
    },

    // Hostel Mess
    {
      id: "menu-hostel-paratha",
      name: "Aloo Paratha Combo",
      description: "2 stuffed parathas served with curd & mango pickle",
      category: "Breakfast",
      price: 50,
      iconKey: "dosa",
      isVeg: true,
      prepTimeMins: 10,
      rating: 4.7,
      branchId: "branch-hostel-mess",
    },
    {
      id: "menu-hostel-rajma",
      name: "Rajma Chawal Bowl",
      description: "Slow-cooked kidney bean curry over steamed basmati rice",
      category: "Lunch",
      price: 75,
      iconKey: "dalrice",
      isVeg: true,
      prepTimeMins: 8,
      rating: 4.8,
      branchId: "branch-hostel-mess",
    },
    {
      id: "menu-hostel-egg-curry",
      name: "Egg Curry & Rice",
      description: "Home-style spiced egg masala with steamed rice",
      category: "Lunch",
      price: 85,
      iconKey: "biryani",
      isVeg: false,
      prepTimeMins: 10,
      rating: 4.6,
      branchId: "branch-hostel-mess",
    },
    {
      id: "menu-hostel-chai",
      name: "Hostel Cutting Chai",
      description: "Strong late-evening masala tea",
      category: "Beverages",
      price: 15,
      iconKey: "chai",
      isVeg: true,
      prepTimeMins: 4,
      rating: 4.9,
      branchId: "branch-hostel-mess",
    },
    {
      id: "menu-hostel-paneer-thali",
      name: "Hostel Dinner Thali",
      description: "Paneer sabzi, dal, 4 rotis, rice & sweet",
      category: "Lunch",
      price: 105,
      iconKey: "thali",
      isVeg: true,
      prepTimeMins: 12,
      rating: 4.7,
      branchId: "branch-hostel-mess",
    },

    // Engineering Block Canteen extras
    {
      id: "menu-eng-samosa-chat",
      name: "Samosa Chaat",
      description: "Crushed samosa topped with yogurt, mint & tamarind chutney",
      category: "Snacks",
      price: 40,
      iconKey: "samosa",
      isVeg: true,
      prepTimeMins: 6,
      rating: 4.7,
      branchId: "branch-eng-block",
    },
    {
      id: "menu-eng-cold-coffee",
      name: "Tech Cold Coffee",
      description: "Double-shot chilled coffee shake for coding marathons",
      category: "Beverages",
      price: 50,
      iconKey: "coffee",
      isVeg: true,
      prepTimeMins: 5,
      rating: 4.8,
      branchId: "branch-eng-block",
    },

    // Library Café extras
    {
      id: "menu-lib-club-sandwich",
      name: "Library Club Sandwich",
      description: "Triple-decker herb & cheese toasted sandwich",
      category: "Snacks",
      price: 70,
      iconKey: "sandwich",
      isVeg: true,
      prepTimeMins: 8,
      rating: 4.6,
      branchId: "branch-library-cafe",
    },
    {
      id: "menu-lib-masala-tea",
      name: "Cardamom Study Chai",
      description: "Aromatic spiced tea in a keepsake cup",
      category: "Beverages",
      price: 25,
      iconKey: "chai",
      isVeg: true,
      prepTimeMins: 4,
      rating: 4.7,
      branchId: "branch-library-cafe",
    },

    // Sports Complex Stall
    {
      id: "menu-sports-protein-shake",
      name: "Banana Peanut Protein Shake",
      description: "Fresh banana blended with roasted peanut butter & milk",
      category: "Beverages",
      price: 70,
      iconKey: "lassi",
      isVeg: true,
      prepTimeMins: 5,
      rating: 4.8,
      branchId: "branch-sports-stall",
    },
    {
      id: "menu-sports-sprouts-chaat",
      name: "Masala Sprouts & Corn Bowl",
      description: "High-protein steamed sprouts with sweet corn, lemon & herbs",
      category: "Snacks",
      price: 45,
      iconKey: "poha",
      isVeg: true,
      prepTimeMins: 5,
      rating: 4.7,
      branchId: "branch-sports-stall",
    },
    {
      id: "menu-sports-chicken-wrap",
      name: "Grilled Chicken Energy Wrap",
      description: "Lean spiced grilled chicken & veggies in whole-wheat wrap",
      category: "Lunch",
      price: 95,
      iconKey: "roll",
      isVeg: false,
      prepTimeMins: 10,
      rating: 4.8,
      branchId: "branch-sports-stall",
    },
    {
      id: "menu-sports-egg-toast",
      name: "Athlete Boiled Egg & Toast",
      description: "3 protein-rich eggs with multigrain butter toast",
      category: "Breakfast",
      price: 50,
      iconKey: "omelette",
      isVeg: false,
      prepTimeMins: 7,
      rating: 4.6,
      branchId: "branch-sports-stall",
    },
    {
      id: "menu-sports-lemon-cooler",
      name: "Fresh Lime Electrolyte Cooler",
      description: "Chilled nimbu pani with mint & black salt",
      category: "Beverages",
      price: 25,
      iconKey: "juice",
      isVeg: true,
      prepTimeMins: 3,
      rating: 4.9,
      branchId: "branch-sports-stall",
    },
  ];

  for (const item of menuItemsData) {
    const realisticImage = resolveDishImage(item.iconKey, null, item.name);
    await prisma.menuItem.upsert({
      where: { id: item.id },
      update: {
        name: item.name,
        description: item.description,
        category: item.category,
        price: item.price,
        iconKey: item.iconKey,
        image: realisticImage,
        isVeg: item.isVeg,
        prepTimeMins: item.prepTimeMins,
        rating: item.rating,
        branchId: item.branchId,
      },
      create: {
        ...item,
        image: realisticImage,
      },
    });
  }

  // Clean up any orphaned menu items from deleted branches that have no orders
  await prisma.menuItem.deleteMany({
    where: {
      branchId: null,
      orderItems: { none: {} },
    },
  });

  // Ensure every existing branch in the database has starter menu items
  const allBranches = await prisma.branch.findMany({
    include: {
      _count: {
        select: { menuItems: true },
      },
    },
  });

  for (const b of allBranches) {
    if (b._count.menuItems === 0) {
      await prisma.menuItem.createMany({
        data: [
          {
            name: "Masala Dosa",
            description: "Crispy dosa with spiced potato filling & chutneys",
            category: "Breakfast",
            price: 45,
            iconKey: "dosa",
            image: "/images/food/dosa.jpg",
            isVeg: true,
            prepTimeMins: 10,
            rating: 4.7,
            branchId: b.id,
          },
          {
            name: "Special Veg Thali",
            description: "Dal, paneer curry, sabzi, 3 rotis & steamed rice",
            category: "Lunch",
            price: 100,
            iconKey: "thali",
            image: "/images/food/thali.jpg",
            isVeg: true,
            prepTimeMins: 12,
            rating: 4.8,
            branchId: b.id,
          },
          {
            name: "Grilled Cheese Sandwich",
            description: "Toasted sandwich with fresh veggies & mint dip",
            category: "Snacks",
            price: 55,
            iconKey: "sandwich",
            image: "/images/food/sandwich.jpg",
            isVeg: true,
            prepTimeMins: 8,
            rating: 4.5,
            branchId: b.id,
          },
          {
            name: "Masala Chai",
            description: "Freshly brewed ginger & cardamom Indian tea",
            category: "Beverages",
            price: 15,
            iconKey: "chai",
            image: "/images/food/chai.jpg",
            isVeg: true,
            prepTimeMins: 4,
            rating: 4.8,
            branchId: b.id,
          },
        ],
      });
    }
  }

  // Backfill realistic food photos on any menu items missing an explicit photo
  const itemsNeedingImages = await prisma.menuItem.findMany({
    where: { image: null },
  });
  for (const m of itemsNeedingImages) {
    const resolved = resolveDishImage(m.iconKey, null, m.name);
    if (resolved) {
      await prisma.menuItem.update({
        where: { id: m.id },
        data: { image: resolved },
      });
    }
  }

  // 5. Seed inventory items per branch
  const inventoryData = [
    {
      branchId: "branch-main-block",
      itemName: "Basmati Rice",
      sku: "INV-RICE-01",
      category: "Grains",
      quantity: 50,
      unit: "kg",
      minThreshold: 10,
      costPerUnit: 95,
      supplier: "FreshAgro Supplies",
      status: "IN_STOCK" as const,
    },
    {
      branchId: "branch-main-block",
      itemName: "Cooking Oil",
      sku: "INV-OIL-01",
      category: "Oils & Spices",
      quantity: 20,
      unit: "liters",
      minThreshold: 5,
      costPerUnit: 140,
      supplier: "FreshAgro Supplies",
      status: "IN_STOCK" as const,
    },
    {
      branchId: "branch-main-block",
      itemName: "Milk",
      sku: "INV-MILK-01",
      category: "Dairy",
      quantity: 8,
      unit: "liters",
      minThreshold: 10,
      costPerUnit: 60,
      supplier: "DailyDairy Co.",
      status: "LOW_STOCK" as const,
    },
    {
      branchId: "branch-main-block",
      itemName: "Paneer Blocks",
      sku: "INV-PNR-01",
      category: "Dairy",
      quantity: 12,
      unit: "kg",
      minThreshold: 4,
      costPerUnit: 320,
      supplier: "DailyDairy Co.",
      status: "IN_STOCK" as const,
    },
  ];

  for (const inv of inventoryData) {
    await prisma.inventory.upsert({
      where: {
        branchId_itemName: {
          branchId: inv.branchId,
          itemName: inv.itemName,
        },
      },
      update: {},
      create: inv,
    });
  }

  // 6. Seed sample customer
  let customer = await prisma.customer.findFirst({
    where: {
      OR: [
        { email: "student1@campus.edu" },
        { phone: "9876543210" },
        { studentOrStaffId: "STU-2026-001" },
      ],
    },
  });
  if (!customer) {
    customer = await prisma.customer.create({
      data: {
        name: "Aarav Sharma",
        email: "student1@campus.edu",
        phone: "9876543210",
        studentOrStaffId: "STU-2026-001",
        loyaltyPoints: 50,
        walletBalance: 1200,
      },
    });
  }

  // 7. Seed sample order
  const table1 = await prisma.table.findUnique({
    where: {
      branchId_tableNumber: {
        branchId: "branch-main-block",
        tableNumber: 1,
      },
    },
  });
  const existingOrder = await prisma.order.findUnique({
    where: { orderNumber: "ORD-1001" },
  });

  if (!existingOrder) {
    await prisma.order.create({
      data: {
        orderNumber: "ORD-1001",
        couponToken: "CX-1001-VERIFIED",
        status: "COMPLETED",
        orderType: "DINE_IN",
        paymentStatus: "PAID",
        paymentMethod: "UPI",
        subtotal: 60,
        tax: 3,
        discount: 0,
        totalAmount: 63,
        branchId: "branch-main-block",
        tableId: table1?.id,
        customerId: customer.id,
        userId: admin.id,
        items: {
          create: [
            {
              menuItemId: "menu-dal-rice",
              quantity: 1,
              unitPrice: 60,
              totalPrice: 60,
            },
          ],
        },
      },
    });
  }

  // 8. Seed Campus Departments
  const departmentsData = [
    { name: "Computer Science & Engineering (CSE)", code: "CSE" },
    { name: "Electronics & Communication (ECE)", code: "ECE" },
    { name: "Information Technology (IT)", code: "IT" },
    { name: "Mechanical Engineering (ME)", code: "ME" },
    { name: "Civil Engineering (CE)", code: "CE" },
    { name: "Electrical Engineering (EE)", code: "EE" },
    { name: "Biotechnology", code: "BT" },
    { name: "BCA", code: "BCA" },
    { name: "MCA", code: "MCA" },
    { name: "BBA", code: "BBA" },
    { name: "MBA", code: "MBA" },
    { name: "Agriculture", code: "AGRI" },
    { name: "Hospitality & Hotel Administration", code: "HHA" },
    { name: "Other", code: "OTHER" },
  ];

  for (const dept of departmentsData) {
    await prisma.department.upsert({
      where: { name: dept.name },
      update: { code: dept.code },
      create: dept,
    });
  }

  console.log("Database seeded successfully with branches, departments, menus, tables, inventory, and sample order.");
}

main()
  .catch((error) => {
    console.error("Failed to seed database:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
