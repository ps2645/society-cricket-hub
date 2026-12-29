import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveMember, MEMBER_COOKIE } from "@/lib/auth";
import { emitLiveEvent, recordActivity } from "@/lib/events";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const member = await getActiveMember(req);
  if (!member) return NextResponse.json({ member: null });
  return NextResponse.json({
    member: {
      id: member.id,
      name: member.name,
      tagCode: member.tagCode,
      role: member.role,
      color: member.color,
      currentView: member.currentView,
    },
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { tagCode, memberId, pin } = body as { tagCode?: string; memberId?: string; pin?: string };

    const member = memberId
      ? await prisma.member.findUnique({ where: { id: memberId } })
      : tagCode
      ? await prisma.member.findUnique({ where: { tagCode: tagCode.trim().toUpperCase() } })
      : null;

    if (!member || !member.isActive) {
      return NextResponse.json({ error: "Member tag not found or inactive" }, { status: 404 });
    }

    if (member.pin !== String(pin || "").trim()) {
      return NextResponse.json({ error: "Incorrect Member PIN" }, { status: 401 });
    }

    await prisma.member.update({
      where: { id: member.id },
      data: { lastSeenAt: new Date(), currentView: "Overview" },
    });

    await recordActivity({
      memberId: member.id,
      memberTag: member.tagCode,
      memberName: member.name,
      module: "MEMBER",
      action: "Signed In (Live)",
      details: `${member.name} (${member.role}) joined live workspace`,
      topic: "presence",
    });

    const res = NextResponse.json({
      member: {
        id: member.id,
        name: member.name,
        tagCode: member.tagCode,
        role: member.role,
        color: member.color,
        currentView: "Overview",
      },
    });
    res.cookies.set(MEMBER_COOKIE, member.id, {
      httpOnly: false,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 14,
    });
    return res;
  } catch (error) {
    console.error("Login error:", error);
    return NextResponse.json({ error: "Failed to login" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const member = await getActiveMember(req);
  if (member) {
    await recordActivity({
      memberId: member.id,
      memberTag: member.tagCode,
      memberName: member.name,
      module: "MEMBER",
      action: "Switched to Viewer Mode",
      details: `${member.name} signed out`,
      topic: "presence",
    });
  } else {
    emitLiveEvent("presence");
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(MEMBER_COOKIE);
  return res;
}
