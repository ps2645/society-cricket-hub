import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveMember } from "@/lib/auth";
import { recordActivity } from "@/lib/events";

export const dynamic = "force-dynamic";

export async function GET() {
  const [tasks, members] = await Promise.all([
    prisma.taskItem.findMany({ orderBy: [{ status: "asc" }, { priority: "desc" }, { createdAt: "desc" }] }),
    prisma.member.findMany({ where: { isActive: true }, orderBy: { tagCode: "asc" } }),
  ]);

  // Workload optimization metrics per member
  const workload = members.map((m) => {
    const memberTasks = tasks.filter((t) => t.assignedToId === m.id);
    const activeTasks = memberTasks.filter((t) => t.status !== "DONE");
    const doneTasks = memberTasks.filter((t) => t.status === "DONE");
    const openMinutes = activeTasks.reduce((s, t) => s + t.estimatedMinutes, 0);
    return {
      memberId: m.id,
      tagCode: m.tagCode,
      name: m.name,
      role: m.role,
      color: m.color,
      openCount: activeTasks.length,
      doneCount: doneTasks.length,
      openMinutes,
    };
  });

  const avgMinutes =
    workload.length > 0 ? Math.round(workload.reduce((s, w) => s + w.openMinutes, 0) / workload.length) : 0;

  const overloaded = workload.filter((w) => w.openMinutes > Math.max(avgMinutes * 1.4, 90));
  const available = workload.filter((w) => w.openMinutes <= Math.max(avgMinutes * 0.6, 30));
  const unassignedCount = tasks.filter((t) => !t.assignedToId && t.status !== "DONE").length;

  return NextResponse.json({
    tasks,
    workload,
    optimization: {
      avgMinutes,
      unassignedCount,
      overloadedTags: overloaded.map((o) => o.tagCode),
      availableTags: available.map((a) => a.tagCode),
    },
  });
}

export async function POST(req: NextRequest) {
  try {
    const actor = await getActiveMember(req);
    const body = await req.json();

    if (body.action === "auto_balance") {
      const [unassigned, members, openTasks] = await Promise.all([
        prisma.taskItem.findMany({ where: { assignedToId: null, status: { not: "DONE" } } }),
        prisma.member.findMany({ where: { isActive: true } }),
        prisma.taskItem.findMany({ where: { assignedToId: { not: null }, status: { not: "DONE" } } }),
      ]);

      if (members.length === 0) {
        return NextResponse.json({ error: "No active members to assign tasks" }, { status: 400 });
      }

      const loadMap = new Map<string, number>();
      for (const m of members) loadMap.set(m.id, 0);
      for (const t of openTasks) {
        if (t.assignedToId) {
          loadMap.set(t.assignedToId, (loadMap.get(t.assignedToId) ?? 0) + t.estimatedMinutes);
        }
      }

      let assignedCount = 0;
      for (const task of unassigned) {
        // Pick member with lowest current minute load (prefer matching role if possible)
        const sorted = [...members].sort((a, b) => (loadMap.get(a.id) ?? 0) - (loadMap.get(b.id) ?? 0));
        const chosen = sorted[0];
        await prisma.taskItem.update({
          where: { id: task.id },
          data: {
            assignedToId: chosen.id,
            assignedToTag: chosen.tagCode,
            assignedToName: chosen.name,
          },
        });
        loadMap.set(chosen.id, (loadMap.get(chosen.id) ?? 0) + task.estimatedMinutes);
        assignedCount += 1;
      }

      await recordActivity({
        memberId: actor?.id ?? null,
        memberTag: actor?.tagCode ?? "SYSTEM",
        memberName: actor?.name ?? "Optimizer",
        module: "TASK",
        action: `Auto-Balanced ${assignedCount} Unassigned Tasks`,
        details: "Distributed by lowest workload minutes",
        topic: "task",
      });

      return NextResponse.json({ assignedCount });
    }

    const { title, description, category, priority, estimatedMinutes, wingScope, assignedToId, dueDate } = body;
    if (!title || !String(title).trim()) {
      return NextResponse.json({ error: "Task title is required" }, { status: 400 });
    }

    let assignee = null;
    if (assignedToId) {
      assignee = await prisma.member.findUnique({ where: { id: assignedToId } });
    }

    const task = await prisma.taskItem.create({
      data: {
        title: String(title).trim(),
        description: String(description || "").trim(),
        category: (category || "GENERAL").toUpperCase(),
        priority: (priority || "MEDIUM").toUpperCase(),
        status: "TODO",
        estimatedMinutes: Number(estimatedMinutes || 30),
        wingScope: String(wingScope || "").trim(),
        assignedToId: assignee?.id ?? null,
        assignedToTag: assignee?.tagCode ?? "",
        assignedToName: assignee?.name ?? "",
        dueDate: String(dueDate || "").trim(),
        createdByTag: actor?.tagCode ?? "ADMIN",
      },
    });

    await recordActivity({
      memberId: actor?.id ?? null,
      memberTag: actor?.tagCode ?? "ADMIN",
      memberName: actor?.name ?? "Member",
      module: "TASK",
      action: `Created Task: ${task.title}`,
      details: assignee ? `Assigned to ${assignee.tagCode} (${assignee.name})` : "Unassigned",
      topic: "task",
    });

    return NextResponse.json({ task }, { status: 201 });
  } catch (error) {
    console.error("Tasks POST error:", error);
    return NextResponse.json({ error: "Failed to create task" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const actor = await getActiveMember(req);
    const body = await req.json();
    const { taskId, status, assignedToId, priority, title, description, estimatedMinutes } = body;

    if (!taskId) return NextResponse.json({ error: "taskId required" }, { status: 400 });

    let assigneeUpdate: { assignedToId: string | null; assignedToTag: string; assignedToName: string } | undefined;
    if (assignedToId !== undefined) {
      if (assignedToId) {
        const m = await prisma.member.findUnique({ where: { id: assignedToId } });
        assigneeUpdate = {
          assignedToId: m?.id ?? null,
          assignedToTag: m?.tagCode ?? "",
          assignedToName: m?.name ?? "",
        };
      } else {
        assigneeUpdate = { assignedToId: null, assignedToTag: "", assignedToName: "" };
      }
    }

    const updated = await prisma.taskItem.update({
      where: { id: taskId },
      data: {
        ...(status ? { status, completedAt: status === "DONE" ? new Date() : null } : {}),
        ...(priority ? { priority } : {}),
        ...(title ? { title } : {}),
        ...(description !== undefined ? { description } : {}),
        ...(estimatedMinutes !== undefined ? { estimatedMinutes: Number(estimatedMinutes) } : {}),
        ...(assigneeUpdate ?? {}),
      },
    });

    await recordActivity({
      memberId: actor?.id ?? null,
      memberTag: actor?.tagCode ?? "ADMIN",
      memberName: actor?.name ?? "Member",
      module: "TASK",
      action: status ? `Marked Task "${updated.title}" as ${status}` : `Updated Task "${updated.title}"`,
      details: updated.assignedToTag ? `Owner: ${updated.assignedToTag}` : "Unassigned",
      topic: "task",
    });

    return NextResponse.json({ task: updated });
  } catch (error) {
    console.error("Tasks PATCH error:", error);
    return NextResponse.json({ error: "Failed to update task" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const actor = await getActiveMember(req);
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const task = await prisma.taskItem.delete({ where: { id } });
  await recordActivity({
    memberId: actor?.id ?? null,
    memberTag: actor?.tagCode ?? "ADMIN",
    memberName: actor?.name ?? "Member",
    module: "TASK",
    action: `Deleted Task: ${task.title}`,
    topic: "task",
  });
  return NextResponse.json({ ok: true });
}
