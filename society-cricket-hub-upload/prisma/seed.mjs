import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const DEFAULT_RULES = {
  oversPerInnings: 6,
  maxOversPerBowler: 2,
  wideRuns: 1,
  wideReball: true,
  noBallRuns: 1,
  noBallReball: true,
  lbwEnabled: false,
  wallRunsEnabled: false,
  wallRunsValue: 1,
  negativeRunsOnOut: 0,
  lastManBatting: true,
  pointsWin: 2,
  pointsTie: 1,
  pointsNR: 1,
  auctionDefaultPurse: 10000,
  auctionMinSquad: 7,
  auctionMaxSquad: 12,
  auctionBidSlabs: [
    { upTo: 500, step: 50 },
    { upTo: 2000, step: 100 },
    { upTo: 999999, step: 250 },
  ],
};

async function main() {
  const existingConfig = await prisma.tournamentConfig.findUnique({ where: { id: "default" } });
  if (!existingConfig) {
    await prisma.tournamentConfig.create({
      data: {
        id: "default",
        societyName: "Society Cricket League",
        tournamentName: "Premier Society Cup",
        season: "2026",
        defaultEntryFee: 500,
        wingsJson: JSON.stringify(["A", "B"]),
        rulesJson: JSON.stringify(DEFAULT_RULES),
      },
    });
  } else if (existingConfig.wingsJson === '["A","B","C","D"]') {
    const cdPlayers = await prisma.playerEntry.count({ where: { wing: { in: ["C", "D"] } } });
    if (cdPlayers === 0) {
      await prisma.tournamentConfig.update({
        where: { id: "default" },
        data: { wingsJson: JSON.stringify(["A", "B"]) },
      });
    }
  }

  const starterMembers = [
    { name: "Admin Organizer", tagCode: "M-01", role: "ADMIN", pin: "1234", phone: "", color: "#059669" },
    { name: "Treasurer Lead", tagCode: "M-02", role: "TREASURER", pin: "2222", phone: "", color: "#2563eb" },
    { name: "Match Scorer", tagCode: "M-03", role: "SCORER", pin: "3333", phone: "", color: "#7c3aed" },
  ];

  for (const m of starterMembers) {
    await prisma.member.upsert({
      where: { tagCode: m.tagCode },
      update: {},
      create: m,
    });
  }

  const sections = [
    { name: "Marquee / Icon", description: "Top-tier all-rounders & captains", defaultBasePrice: 500, color: "#d97706", sortOrder: 1 },
    { name: "Grade A - Open", description: "Experienced society players", defaultBasePrice: 300, color: "#059669", sortOrder: 2 },
    { name: "Grade B - Regular", description: "Regular society participants", defaultBasePrice: 150, color: "#2563eb", sortOrder: 3 },
    { name: "Women's Division", description: "Women's league pool", defaultBasePrice: 150, color: "#db2777", sortOrder: 4 },
  ];

  for (const s of sections) {
    await prisma.section.upsert({
      where: { name: s.name },
      update: {},
      create: s,
    });
  }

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

  // Remove stale C/D seed flats if no players exist in C/D
  const cdPlayersCount = await prisma.playerEntry.count({ where: { wing: { in: ["C", "D"] } } });
  if (cdPlayersCount === 0) {
    await prisma.flatUnit.deleteMany({ where: { wing: { in: ["C", "D"] } } });
  }

  // Wing A: 17 floors x 4 flats (101..104 -> 1701..1704)
  // Wing B: 15 floors x 4 flats (101..104 -> 1501..1504)
  const wingLayouts = [
    { wing: "A", floors: 17, units: 4 },
    { wing: "B", floors: 15, units: 4 },
  ];
  for (const layout of wingLayouts) {
    for (let floor = 1; floor <= layout.floors; floor++) {
      for (let unit = 1; unit <= layout.units; unit++) {
        const flatNo = `${floor}${String(unit).padStart(2, "0")}`;
        const uniqueKey = `${layout.wing}-${flatNo}`;
        await prisma.flatUnit.upsert({
          where: { uniqueKey },
          update: {},
          create: {
            wing: layout.wing,
            floor,
            flatNo,
            uniqueKey,
            visitStatus: "NOT_VISITED",
          },
        });
      }
    }
  }

  const admin = await prisma.member.findUnique({ where: { tagCode: "M-01" } });
  const treasurer = await prisma.member.findUnique({ where: { tagCode: "M-02" } });
  const existingTasks = await prisma.taskItem.count();
  if (existingTasks === 0) {
    await prisma.taskItem.createMany({
      data: [
        {
          title: "Wing A (17 Floors) & Wing B (15 Floors) Entry Collection",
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
