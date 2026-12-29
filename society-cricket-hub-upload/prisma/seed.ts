import { PrismaClient } from "@prisma/client";
import { DEFAULT_RULES } from "../src/lib/rules";

const prisma = new PrismaClient();

async function main() {
  // 1. Default Tournament Config
  await prisma.tournamentConfig.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      societyName: "Society Cricket League",
      tournamentName: "Premier Society Cup",
      season: "2026",
      defaultEntryFee: 500,
      wingsJson: JSON.stringify(["A", "B", "C", "D"]),
      rulesJson: JSON.stringify(DEFAULT_RULES),
    },
  });

  // 2. Starter Committee Members (Admins/Organizers can add more manually anytime)
  const starterMembers = [
    {
      name: "Admin Organizer",
      tagCode: "M-01",
      role: "ADMIN",
      pin: "1234",
      phone: "",
      color: "#059669",
    },
    {
      name: "Treasurer Lead",
      tagCode: "M-02",
      role: "TREASURER",
      pin: "2222",
      phone: "",
      color: "#2563eb",
    },
    {
      name: "Match Scorer",
      tagCode: "M-03",
      role: "SCORER",
      pin: "3333",
      phone: "",
      color: "#7c3aed",
    },
  ];

  for (const m of starterMembers) {
    await prisma.member.upsert({
      where: { tagCode: m.tagCode },
      update: {},
      create: m,
    });
  }

  // 3. Default Player Pool Sections (customizable anytime)
  const sections = [
    { name: "Marquee / Icon", description: "Top-tier all-rounders & captains", defaultBasePrice: 500, color: "#d97706", sortOrder: 1 },
    { name: "Grade A - Open", description: "Experienced society players", defaultBasePrice: 300, color: "#059669", sortOrder: 2 },
    { name: "Grade B - Regular", description: "Regular society participants", defaultBasePrice: 150, color: "#2563eb", sortOrder: 3 },
    { name: "Kids / U-14 & Veterans", description: "Junior & senior special pool", defaultBasePrice: 100, color: "#7c3aed", sortOrder: 4 },
  ];

  for (const s of sections) {
    await prisma.section.upsert({
      where: { name: s.name },
      update: {},
      create: s,
    });
  }

  // 4. Singleton Auction State
  await prisma.auctionState.upsert({
    where: { id: "live" },
    update: {},
    create: {
      id: "live",
      status: "IDLE",
      currentBid: 0,
      gavelCall: "OPEN",
      roundNumber: 1,
      bidHistoryJson: "[]",
    },
  });

  // 5. Initial Flat Matrix (Sample 4 wings x 4 floors x 2 flats = 32 flats; user can generate more in UI)
  const wings = ["A", "B", "C", "D"];
  for (const wing of wings) {
    for (let floor = 1; floor <= 3; floor++) {
      for (let unit = 1; unit <= 2; unit++) {
        const flatNo = `${floor}0${unit}`;
        const uniqueKey = `${wing}-${flatNo}`;
        await prisma.flatUnit.upsert({
          where: { uniqueKey },
          update: {},
          create: {
            wing,
            floor,
            flatNo,
            uniqueKey,
            visitStatus: "NOT_VISITED",
          },
        });
      }
    }
  }

  // 6. Initial Starter Tasks for Task Allocation & Optimization
  const admin = await prisma.member.findUnique({ where: { tagCode: "M-01" } });
  const treasurer = await prisma.member.findUnique({ where: { tagCode: "M-02" } });
  const existingTasks = await prisma.taskItem.count();
  if (existingTasks === 0) {
    await prisma.taskItem.createMany({
      data: [
        {
          title: "Wing A & B Door-to-Door Entry Collection",
          description: "Visit flats, collect entries and record Cash vs Online UPI.",
          category: "COLLECTION",
          priority: "HIGH",
          status: "IN_PROGRESS",
          estimatedMinutes: 60,
          wingScope: "A,B",
          assignedToId: admin?.id ?? null,
          assignedToTag: admin?.tagCode ?? "",
          assignedToName: admin?.name ?? "",
          createdByTag: "M-01",
        },
        {
          title: "Reconcile Cash Handover & Setup Bank Sheet",
          description: "Verify all cash held by collectors against Online UTR entries.",
          category: "FINANCE",
          priority: "HIGH",
          status: "TODO",
          estimatedMinutes: 45,
          assignedToId: treasurer?.id ?? null,
          assignedToTag: treasurer?.tagCode ?? "",
          assignedToName: treasurer?.name ?? "",
          createdByTag: "M-01",
        },
        {
          title: "Confirm Turf Booking & Match Rules",
          description: "Finalize overs, boundary/wall rules, and team count before auction.",
          category: "GROUND",
          priority: "MEDIUM",
          status: "TODO",
          estimatedMinutes: 40,
          createdByTag: "M-01",
        },
      ],
    });
  }

  console.log("Seed completed successfully.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
