import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveMember } from "@/lib/auth";
import { recordActivity } from "@/lib/events";

export const dynamic = "force-dynamic";

export async function GET() {
  const [transactions, players] = await Promise.all([
    prisma.financialTransaction.findMany({ orderBy: { createdAt: "desc" } }),
    prisma.playerEntry.findMany({ where: { paymentStatus: "PAID" } }),
  ]);

  let totalIncome = 0;
  let totalExpense = 0;
  let onlineIncome = 0;
  let cashIncome = 0;
  let onlineExpense = 0;
  let cashExpense = 0;

  for (const t of transactions) {
    if (t.type === "INCOME") {
      totalIncome += t.amount;
      if (t.mode === "ONLINE") onlineIncome += t.amount;
      else cashIncome += t.amount;
    } else if (t.type === "EXPENSE") {
      totalExpense += t.amount;
      if (t.mode === "ONLINE") onlineExpense += t.amount;
      else cashExpense += t.amount;
    }
  }

  const cashHeldByCollectors = players
    .filter((p) => p.paymentMode === "CASH" && !p.cashHandedOver)
    .reduce((s, p) => s + p.feeAmount, 0);

  return NextResponse.json({
    transactions,
    summary: {
      totalIncome,
      totalExpense,
      netBalance: totalIncome - totalExpense,
      onlineBalance: onlineIncome - onlineExpense,
      cashBalance: cashIncome - cashExpense,
      cashHeldByCollectors,
      cashWithTreasurer: cashIncome - cashExpense - cashHeldByCollectors,
    },
  });
}

export async function POST(req: NextRequest) {
  try {
    const actor = await getActiveMember(req);
    const body = await req.json();
    const { type, category, title, amount, mode, reference, notes } = body;

    if (!title || !amount) {
      return NextResponse.json({ error: "Title and amount are required" }, { status: 400 });
    }

    const tx = await prisma.financialTransaction.create({
      data: {
        type: (type || "EXPENSE").toUpperCase(),
        category: (category || "OTHER").toUpperCase(),
        title: String(title).trim(),
        amount: Math.abs(Number(amount)),
        mode: (mode || "ONLINE").toUpperCase(),
        reference: String(reference || "").trim(),
        notes: String(notes || "").trim(),
        recordedByTag: actor?.tagCode ?? "ADMIN",
      },
    });

    await recordActivity({
      memberId: actor?.id ?? null,
      memberTag: actor?.tagCode ?? "ADMIN",
      memberName: actor?.name ?? "Treasurer",
      module: "FINANCE",
      action: `Recorded ${tx.type}: ₹${tx.amount}`,
      details: `${tx.title} (${tx.mode})`,
      topic: "finance",
    });

    return NextResponse.json({ transaction: tx }, { status: 201 });
  } catch (error) {
    console.error("Finance POST error:", error);
    return NextResponse.json({ error: "Failed to record transaction" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const actor = await getActiveMember(req);
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const tx = await prisma.financialTransaction.delete({ where: { id } });
  await recordActivity({
    memberId: actor?.id ?? null,
    memberTag: actor?.tagCode ?? "ADMIN",
    memberName: actor?.name ?? "Treasurer",
    module: "FINANCE",
    action: `Deleted Financial Entry`,
    details: `${tx.title} (₹${tx.amount})`,
    topic: "finance",
  });
  return NextResponse.json({ ok: true });
}
