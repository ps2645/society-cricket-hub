import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { prisma } from "./prisma";

export const MEMBER_COOKIE = "sc_member_id";

export async function getActiveMember(req?: NextRequest) {
  let memberId: string | undefined;

  if (req) {
    memberId = req.headers.get("x-member-id") || req.cookies.get(MEMBER_COOKIE)?.value;
  } else {
    const cookieStore = await cookies();
    memberId = cookieStore.get(MEMBER_COOKIE)?.value;
  }

  if (!memberId) return null;

  const member = await prisma.member.findUnique({
    where: { id: memberId },
  });

  if (!member || !member.isActive) return null;
  return member;
}

export async function requireMember(req: NextRequest) {
  const member = await getActiveMember(req);
  if (!member) {
    throw new Error("UNAUTHORIZED_MEMBER");
  }
  return member;
}
