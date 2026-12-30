import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveMember } from "@/lib/auth";
import { recordActivity } from "@/lib/events";
import { parseRules } from "@/lib/rules";

export const dynamic = "force-dynamic";

export async function GET() {
  const config = await prisma.tournamentConfig.findUnique({ where: { id: "default" } });
  return NextResponse.json({
    config: config
      ? {
          ...config,
          wings: JSON.parse(config.wingsJson || '["A","B"]'),
          rules: parseRules(config.rulesJson),
        }
      : null,
  });
}

export async function PATCH(req: NextRequest) {
  try {
    const actor = await getActiveMember(req);
    const body = await req.json();
    const {
      societyName,
      tournamentName,
      season,
      defaultEntryFee,
      wings,
      upiId,
      upiPayeeName,
      upiQrImage,
      rules,
    } = body;

    const existing = await prisma.tournamentConfig.findUnique({ where: { id: "default" } });
    const mergedRules = rules
      ? { ...parseRules(existing?.rulesJson), ...rules }
      : parseRules(existing?.rulesJson);

    const updated = await prisma.tournamentConfig.upsert({
      where: { id: "default" },
      update: {
        ...(societyName !== undefined ? { societyName } : {}),
        ...(tournamentName !== undefined ? { tournamentName } : {}),
        ...(season !== undefined ? { season } : {}),
        ...(typeof defaultEntryFee === "number" ? { defaultEntryFee } : {}),
        ...(Array.isArray(wings) ? { wingsJson: JSON.stringify(wings) } : {}),
        ...(upiId !== undefined ? { upiId: String(upiId).trim() } : {}),
        ...(upiPayeeName !== undefined ? { upiPayeeName: String(upiPayeeName).trim() } : {}),
        ...(upiQrImage !== undefined ? { upiQrImage: String(upiQrImage) } : {}),
        ...(rules ? { rulesJson: JSON.stringify(mergedRules) } : {}),
      },
      create: {
        id: "default",
        societyName: societyName || "Society Cricket League",
        tournamentName: tournamentName || "Premier Society Cup",
        season: season || "2026",
        defaultEntryFee: typeof defaultEntryFee === "number" ? defaultEntryFee : 500,
        wingsJson: JSON.stringify(Array.isArray(wings) ? wings : ["A", "B"]),
        upiId: upiId ? String(upiId).trim() : "",
        upiPayeeName: upiPayeeName ? String(upiPayeeName).trim() : "",
        upiQrImage: upiQrImage ? String(upiQrImage) : "",
        rulesJson: JSON.stringify(mergedRules),
      },
    });

    await recordActivity({
      memberId: actor?.id ?? null,
      memberTag: actor?.tagCode ?? "GUEST",
      memberName: actor?.name ?? "Organizer",
      module: "SETTINGS",
      action: "Updated Tournament Config & Rules",
      details: `${updated.societyName} • Fee ₹${updated.defaultEntryFee}`,
      topic: "rules",
    });

    return NextResponse.json({
      config: {
        ...updated,
        wings: JSON.parse(updated.wingsJson),
        rules: parseRules(updated.rulesJson),
      },
    });
  } catch (error) {
    console.error("Settings update error:", error);
    return NextResponse.json({ error: "Failed to save settings" }, { status: 500 });
  }
}
