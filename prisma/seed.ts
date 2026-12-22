import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "@better-auth/prisma-adapter";
import { SEED_PRODUCTS, SEED_SIZE_CHARTS, resolveSeedAudience } from "./seed-data";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL must be set to run prisma/seed.ts");
}

const pool = new Pool({ connectionString });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

// Use Better Auth itself to create demo accounts with official password hashing.
const seedAuth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL ?? "http://localhost:3000",
  secret: process.env.BETTER_AUTH_SECRET ?? "fittogether-seed-secret-change-in-production-32chars",
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  emailAndPassword: { enabled: true },
  user: {
    additionalFields: {
      role: {
        type: "string",
        required: false,
        defaultValue: "CUSTOMER",
        input: false,
      },
    },
  },
});

async function ensureDemoUser(opts: {
  email: string;
  password: string;
  name: string;
  role: "CUSTOMER" | "ADMIN";
}) {
  const existing = await prisma.user.findUnique({ where: { email: opts.email } });
  if (existing) {
    if (existing.role !== opts.role) {
      await prisma.user.update({
        where: { id: existing.id },
        data: { role: opts.role },
      });
    }
    return existing;
  }

  await seedAuth.api.signUpEmail({
    body: {
      email: opts.email,
      password: opts.password,
      name: opts.name,
    },
  });

  return prisma.user.update({
    where: { email: opts.email },
    data: { role: opts.role, emailVerified: true },
  });
}

async function main() {
  console.log("Seeding FitTogether database (idempotent, non-destructive)...");

  // 1. Seed Size Charts & Rows
  const chartIdByCode = new Map<string, string>();
  for (const chart of SEED_SIZE_CHARTS) {
    const saved = await prisma.sizeChart.upsert({
      where: { code: chart.code },
      create: {
        code: chart.code,
        name: chart.name,
        brand: chart.brand,
        category: chart.category,
        audience: chart.audience ?? "MEN",
        sizeSystem: chart.sizeSystem,
        isSyntheticDemo: chart.isSyntheticDemo,
        notes: chart.notes,
      },
      update: {
        name: chart.name,
        brand: chart.brand,
        audience: chart.audience ?? "MEN",
        notes: chart.notes,
      },
    });
    chartIdByCode.set(chart.code, saved.id);

    for (const row of chart.rows) {
      await prisma.sizeChartRow.upsert({
        where: {
          sizeChartId_sizeLabel: {
            sizeChartId: saved.id,
            sizeLabel: row.sizeLabel,
          },
        },
        create: {
          sizeChartId: saved.id,
          sizeLabel: row.sizeLabel,
          sortOrder: row.sortOrder,
          garmentChestCm: row.garmentChestCm ?? null,
          garmentShoulderCm: row.garmentShoulderCm ?? null,
          garmentLengthCm: row.garmentLengthCm ?? null,
          garmentWaistCm: row.garmentWaistCm ?? null,
          garmentHipCm: row.garmentHipCm ?? null,
          garmentInseamCm: row.garmentInseamCm ?? null,
          shoeSizeUk: row.shoeSizeUk ?? null,
          footLengthCm: row.footLengthCm ?? null,
          refHeightCm: row.refHeightCm ?? null,
          refWeightKg: row.refWeightKg ?? null,
        },
        update: {
          sortOrder: row.sortOrder,
          garmentChestCm: row.garmentChestCm ?? null,
          garmentShoulderCm: row.garmentShoulderCm ?? null,
          garmentLengthCm: row.garmentLengthCm ?? null,
          garmentWaistCm: row.garmentWaistCm ?? null,
          garmentHipCm: row.garmentHipCm ?? null,
          garmentInseamCm: row.garmentInseamCm ?? null,
          shoeSizeUk: row.shoeSizeUk ?? null,
          footLengthCm: row.footLengthCm ?? null,
          refHeightCm: row.refHeightCm ?? null,
          refWeightKg: row.refWeightKg ?? null,
        },
      });
    }
  }

  // 2. Seed Products & Variants (do NOT overwrite live stockQuantity on existing variants!)
  const productBySlug = new Map<string, { id: string; pricePaise: number; name: string; brand: string; category: "TOP" | "BOTTOM" | "FOOTWEAR" | "ACCESSORY"; audience: "MEN" | "WOMEN" | "KIDS" | "UNISEX"; image: string }>();

  for (const prod of SEED_PRODUCTS) {
    const imagePath = `/products/${prod.slug}.svg`;
    const sizeChartId = chartIdByCode.get(prod.sizeChartCode) ?? null;
    const audience = resolveSeedAudience(prod);

    const saved = await prisma.product.upsert({
      where: { slug: prod.slug },
      create: {
        slug: prod.slug,
        name: prod.name,
        brand: prod.brand,
        description: prod.description,
        category: prod.category,
        audience,
        occasions: prod.occasions,
        pricePaise: prod.pricePaise,
        compareAtPricePaise: prod.compareAtPricePaise ?? null,
        images: [imagePath],
        imageAlt: prod.imageAlt,
        primaryColor: prod.primaryColor,
        colorFamily: prod.colorFamily,
        pattern: prod.pattern,
        formality: prod.formality,
        cut: prod.cut,
        fabric: prod.fabric,
        stretchLevel: prod.stretchLevel,
        sizeChartId,
        isActive: true,
        isFeatured: Boolean(prod.isFeatured),
        demoScenarioTag: prod.demoScenarioTag ?? null,
        sortRank: prod.sortRank,
      },
      update: {
        // Keep metadata fresh without resetting live inventory
        audience,
        imageAlt: prod.imageAlt,
        images: [imagePath],
        sizeChartId,
        isFeatured: Boolean(prod.isFeatured),
        demoScenarioTag: prod.demoScenarioTag ?? null,
        sortRank: prod.sortRank,
      },
    });

    productBySlug.set(prod.slug, {
      id: saved.id,
      pricePaise: saved.pricePaise,
      name: saved.name,
      brand: saved.brand,
      category: saved.category,
      audience: saved.audience,
      image: imagePath,
    });

    for (const v of prod.variants) {
      await prisma.productVariant.upsert({
        where: {
          productId_sizeLabel: {
            productId: saved.id,
            sizeLabel: v.sizeLabel,
          },
        },
        create: {
          productId: saved.id,
          sizeLabel: v.sizeLabel,
          stockQuantity: v.stockQuantity,
          isActive: v.isActive ?? true,
        },
        // Intentional no-op on stockQuantity so ordinary re-seeds never reset live inventory.
        update: {},
      });
    }
  }

  // 3. Seed Demo Customer & Demo Admin from env vars
  const customerEmail = process.env.DEMO_CUSTOMER_EMAIL ?? "customer@fittogether.demo";
  const customerPassword = process.env.DEMO_CUSTOMER_PASSWORD ?? "CustomerDemo!2026";
  const customerName = process.env.DEMO_CUSTOMER_NAME ?? "Aarav Mehta";

  const adminEmail = process.env.DEMO_ADMIN_EMAIL ?? "admin@fittogether.demo";
  const adminPassword = process.env.DEMO_ADMIN_PASSWORD ?? "AdminDemo!2026";
  const adminName = process.env.DEMO_ADMIN_NAME ?? "Priya Nair";

  const customer = await ensureDemoUser({
    email: customerEmail,
    password: customerPassword,
    name: customerName,
    role: "CUSTOMER",
  });

  const admin = await ensureDemoUser({
    email: adminEmail,
    password: adminPassword,
    name: adminName,
    role: "ADMIN",
  });

  // Seed default fit profile for demo customer only if absent
  await prisma.fitProfile.upsert({
    where: { userId: customer.id },
    create: {
      userId: customer.id,
      heightCm: 175,
      weightKg: 70,
      preferredFit: "REGULAR",
      chestCm: 96,
      waistCm: 80,
      hipCm: 96,
      usualShoeSize: 8,
    },
    update: {},
  });

  // 4. Seed Demo Outfits (non-destructive: checked by fixed seed IDs)
  const seedOutfits = [
    {
      id: "seed-outfit-office-under-2500",
      ownerId: customer.id,
      title: "Monday Office Crisp Under ₹2,500",
      occasion: "OFFICE" as const,
      budgetPaise: 250000,
      thirdSlotType: "ACCESSORY" as const,
      sharingEnabled: true,
      shareToken: "demo-office-under-2500",
      styleNotes: [
        "Neutral charcoal trousers balance the crisp white poplin shirt.",
        "All three pieces match your office occasion.",
        "This combination leaves ₹203 within your budget.",
      ],
      slots: [
        { slot: "TOP" as const, slug: "kora-crisp-white-poplin-shirt" },
        { slot: "BOTTOM" as const, slug: "stratum-charcoal-pleated-trousers" },
        { slot: "THIRD" as const, slug: "kora-black-leather-belt" },
      ],
      savedBy: [customer.id, admin.id],
    },
    {
      id: "seed-outfit-ethnic-festive",
      ownerId: customer.id,
      title: "Ivory & Gold Festive Ensemble",
      occasion: "ETHNIC" as const,
      budgetPaise: 400000,
      thirdSlotType: "FOOTWEAR" as const,
      sharingEnabled: true,
      shareToken: "demo-ivory-gold-ethnic",
      styleNotes: [
        "Solid cream bottoms keep the embroidered kurta balanced.",
        "All three pieces match your ethnic occasion.",
      ],
      slots: [
        { slot: "TOP" as const, slug: "indiloom-ivory-embroidered-kurta" },
        { slot: "BOTTOM" as const, slug: "indiloom-cream-churidar-pyjama" },
        { slot: "THIRD" as const, slug: "indiloom-gold-embroidered-juttis" },
      ],
      savedBy: [customer.id, admin.id],
    },
    {
      id: "seed-outfit-weekend-sage",
      ownerId: admin.id,
      title: "Weekend Sage & Stone Edit",
      audience: "MEN" as const,
      occasion: "CASUAL" as const,
      budgetPaise: 350000,
      thirdSlotType: "FOOTWEAR" as const,
      sharingEnabled: true,
      shareToken: "demo-weekend-sage",
      styleNotes: [
        "Top and bottom color families pair cleanly in our curated palette.",
        "All three pieces match your casual occasion.",
      ],
      slots: [
        { slot: "TOP" as const, slug: "northwind-sage-linen-shirt" },
        { slot: "BOTTOM" as const, slug: "stratum-stone-chino-trousers" },
        { slot: "THIRD" as const, slug: "pacecraft-white-minimal-sneakers" },
      ],
      savedBy: [admin.id],
    },
    {
      id: "seed-outfit-women-office-ivory",
      ownerId: admin.id,
      title: "Women Ivory & Charcoal Office Edit",
      audience: "WOMEN" as const,
      occasion: "OFFICE" as const,
      budgetPaise: 420000,
      thirdSlotType: "FOOTWEAR" as const,
      sharingEnabled: true,
      shareToken: "demo-women-office-ivory",
      styleNotes: [
        "Neutral charcoal wide trousers balance the draped ivory satin blouse.",
        "Demo women's capsule outfit priced under ₹4,200.",
      ],
      slots: [
        { slot: "TOP" as const, slug: "women-kora-ivory-satin-blouse" },
        { slot: "BOTTOM" as const, slug: "women-stratum-charcoal-wide-trousers" },
        { slot: "THIRD" as const, slug: "women-pacecraft-tan-block-loafers" },
      ],
      savedBy: [customer.id, admin.id],
    },
    {
      id: "seed-outfit-kids-weekend-play",
      ownerId: customer.id,
      title: "Kids Sky & Khaki Weekend Set",
      audience: "KIDS" as const,
      occasion: "CASUAL" as const,
      budgetPaise: 250000,
      thirdSlotType: "FOOTWEAR" as const,
      sharingEnabled: true,
      shareToken: "demo-kids-weekend-play",
      styleNotes: [
        "Soft cotton tee and elastic-waist chinos keep kids comfortable all day.",
        "Easy-strap sneakers complete the demo kids casual look.",
      ],
      slots: [
        { slot: "TOP" as const, slug: "kids-littleloom-sky-cotton-tee" },
        { slot: "BOTTOM" as const, slug: "kids-littleloom-khaki-play-chinos" },
        { slot: "THIRD" as const, slug: "kids-hopstep-white-velcro-sneakers" },
      ],
      savedBy: [customer.id],
    },
  ];

  for (const so of seedOutfits) {
    const existing = await prisma.outfit.findUnique({ where: { id: so.id } });
    if (existing) continue;

    await prisma.outfit.create({
      data: {
        id: so.id,
        ownerId: so.ownerId,
        title: so.title,
        audience: "audience" in so && so.audience ? so.audience : "MEN",
        occasion: so.occasion,
        budgetPaise: so.budgetPaise,
        thirdSlotType: so.thirdSlotType,
        sharingEnabled: so.sharingEnabled,
        shareToken: so.shareToken,
        styleNotes: so.styleNotes,
        isSeedData: true,
        items: {
          create: so.slots.map((s) => {
            const p = productBySlug.get(s.slug)!;
            return {
              slot: s.slot,
              productId: p.id,
              isLocked: false,
            };
          }),
        },
      },
    });

    for (const saverId of so.savedBy) {
      await prisma.outfitSave.upsert({
        where: { userId_outfitId: { userId: saverId, outfitId: so.id } },
        create: { userId: saverId, outfitId: so.id },
        update: {},
      });
    }
  }

  // 5. Seed Historical Demo Orders & Fit Feedback (marked isSeedData: true)
  const seedOrders = [
    {
      orderNumber: "FT-DEMO-1001",
      userId: customer.id,
      items: [
        {
          slug: "kora-sky-pin-stripe-shirt",
          size: "M",
          qty: 1,
          feedback: {
            fitOutcome: "TOO_TIGHT" as const,
            wouldReturn: true,
            returnReason: "SIZE" as const,
            comment: "Slim chest felt snug around the buttons; would size up to L.",
          },
        },
        {
          slug: "stratum-charcoal-pleated-trousers",
          size: "M",
          qty: 1,
          feedback: {
            fitOutcome: "JUST_RIGHT" as const,
            wouldReturn: false,
            returnReason: null,
            comment: "Waist and ankle taper matched the demo chart nicely.",
          },
        },
      ],
    },
    {
      orderNumber: "FT-DEMO-1002",
      userId: customer.id,
      items: [
        {
          slug: "indiloom-ivory-embroidered-kurta",
          size: "L",
          qty: 1,
          feedback: {
            fitOutcome: "TOO_LOOSE" as const,
            wouldReturn: false,
            returnReason: null,
            comment: "Roomy relaxed drape, comfortable for festive wear.",
          },
        },
        {
          slug: "pacecraft-white-minimal-sneakers",
          size: "8",
          qty: 1,
          feedback: {
            fitOutcome: "JUST_RIGHT" as const,
            wouldReturn: false,
            returnReason: null,
            comment: "True to UK 8.",
          },
        },
      ],
    },
    {
      orderNumber: "FT-DEMO-1003",
      userId: admin.id,
      items: [
        {
          slug: "kora-crisp-white-poplin-shirt",
          size: "M",
          qty: 1,
          feedback: {
            fitOutcome: "JUST_RIGHT" as const,
            wouldReturn: false,
            returnReason: null,
            comment: "Clean tailored shoulder fit.",
          },
        },
        {
          slug: "stratum-stone-chino-trousers",
          size: "M",
          qty: 1,
          feedback: {
            fitOutcome: "TOO_LONG" as const,
            wouldReturn: true,
            returnReason: "SIZE" as const,
            comment: "Length ran slightly long on 172 cm height.",
          },
        },
        {
          slug: "kora-navy-slim-dress-trousers",
          size: "M",
          qty: 1,
          feedback: {
            fitOutcome: "NOT_TRIED" as const,
            wouldReturn: false,
            returnReason: null,
            comment: null,
          },
        },
      ],
    },
    {
      orderNumber: "FT-DEMO-1004",
      userId: admin.id,
      items: [
        {
          slug: "kora-sky-pin-stripe-shirt",
          size: "L",
          qty: 1,
          feedback: {
            fitOutcome: "TOO_TIGHT" as const,
            wouldReturn: false,
            returnReason: null,
            comment: "Snug across shoulders compared to relaxed cuts.",
          },
        },
        {
          slug: "drapelab-charcoal-supima-tee",
          size: "M",
          qty: 1,
          feedback: {
            fitOutcome: "TOO_SHORT" as const,
            wouldReturn: false,
            returnReason: null,
            comment: "Slightly boxy/short torso length.",
          },
        },
      ],
    },
    {
      orderNumber: "FT-DEMO-1005",
      userId: admin.id,
      items: [
        {
          slug: "women-kora-ivory-satin-blouse",
          size: "M",
          qty: 1,
          feedback: {
            fitOutcome: "JUST_RIGHT" as const,
            wouldReturn: false,
            returnReason: null,
            comment: "True to demo chart at shoulders and sleeves.",
          },
        },
        {
          slug: "women-stratum-charcoal-wide-trousers",
          size: "M",
          qty: 1,
          feedback: {
            fitOutcome: "TOO_LONG" as const,
            wouldReturn: true,
            returnReason: "SIZE" as const,
            comment: "Hem ran slightly long on 163 cm height.",
          },
        },
        {
          slug: "women-indiloom-rose-chanderi-kurti",
          size: "S",
          qty: 1,
          feedback: {
            fitOutcome: "TOO_TIGHT" as const,
            wouldReturn: true,
            returnReason: "SIZE" as const,
            comment: "Snug across bust; size up for relaxed ethnic drape.",
          },
        },
      ],
    },
    {
      orderNumber: "FT-DEMO-1006",
      userId: customer.id,
      items: [
        {
          slug: "kids-littleloom-sky-cotton-tee",
          size: "8Y",
          qty: 1,
          feedback: {
            fitOutcome: "JUST_RIGHT" as const,
            wouldReturn: false,
            returnReason: null,
            comment: "Comfortable room for growth on an 8-year-old.",
          },
        },
        {
          slug: "kids-littleloom-striped-oxford-shirt",
          size: "6Y",
          qty: 1,
          feedback: {
            fitOutcome: "TOO_TIGHT" as const,
            wouldReturn: true,
            returnReason: "SIZE" as const,
            comment: "Cuffs and collar felt snug; consider sizing up to 8Y.",
          },
        },
        {
          slug: "kids-hopstep-white-velcro-sneakers",
          size: "K3",
          qty: 1,
          feedback: {
            fitOutcome: "JUST_RIGHT" as const,
            wouldReturn: false,
            returnReason: null,
            comment: "Easy straps and good toe room.",
          },
        },
      ],
    },
  ];

  for (const so of seedOrders) {
    const existing = await prisma.order.findUnique({ where: { orderNumber: so.orderNumber } });
    if (existing) continue;

    let subtotal = 0;
    const itemCreates = [];
    for (const item of so.items) {
      const prod = productBySlug.get(item.slug)!;
      const variant = await prisma.productVariant.findUniqueOrThrow({
        where: { productId_sizeLabel: { productId: prod.id, sizeLabel: item.size } },
      });
      const lineTotal = prod.pricePaise * item.qty;
      subtotal += lineTotal;
      itemCreates.push({
        productId: prod.id,
        variantId: variant.id,
        productSlugSnapshot: item.slug,
        productNameSnapshot: prod.name,
        brandSnapshot: prod.brand,
        categorySnapshot: prod.category,
        audienceSnapshot: prod.audience,
        imageSnapshot: prod.image,
        sizeSnapshot: item.size,
        unitPricePaiseSnapshot: prod.pricePaise,
        quantity: item.qty,
        lineTotalPaiseSnapshot: lineTotal,
        feedback: {
          create: {
            userId: so.userId,
            fitOutcome: item.feedback.fitOutcome,
            wouldReturn: item.feedback.wouldReturn,
            returnReason: item.feedback.returnReason,
            comment: item.feedback.comment,
            isSeedData: true,
          },
        },
      });
    }

    await prisma.order.create({
      data: {
        orderNumber: so.orderNumber,
        userId: so.userId,
        status: "CONFIRMED_MOCK",
        subtotalPaise: subtotal,
        shippingPaise: 0,
        totalPaise: subtotal,
        currency: "INR",
        isMock: true,
        isSeedData: true,
        shippingName: so.userId === customer.id ? customerName : adminName,
        shippingCity: "Bengaluru",
        shippingNote: "Seeded demo historical order",
        items: { create: itemCreates },
      },
    });
  }

  console.log(
    `Seed complete: ${SEED_SIZE_CHARTS.length} size charts, ${SEED_PRODUCTS.length} products, 2 demo accounts, ${seedOutfits.length} outfits, ${seedOrders.length} historical demo orders.`,
  );
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
