"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useApp } from "./AppProvider";
import { exportToExcel, exportToPdf } from "@/lib/exportUtils";
import { CheckSquare, Download, FileSpreadsheet, Gauge, Plus, Sparkles, Trash2 } from "lucide-react";

interface TaskItem {
  id: string;
  title: string;
  description: string;
  category: string;
  priority: string;
  status: string;
  estimatedMinutes: number;
  wingScope: string;
  assignedToId?: string | null;
  assignedToTag: string;
  assignedToName: string;
  dueDate: string;
  createdByTag: string;
}

interface WorkloadItem {
  memberId: string;
  tagCode: string;
  name: string;
  role: string;
  color: string;
  openCount: number;
  doneCount: number;
  openMinutes: number;
}

export function TasksTab() {
  const { config, activeMember, members, lastEvent } = useApp();
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [workload, setWorkload] = useState<WorkloadItem[]>([]);
  const [optimization, setOptimization] = useState<{
    avgMinutes: number;
    unassignedCount: number;
    overloadedTags: string[];
    availableTags: string[];
  } | null>(null);
  const [onlyMine, setOnlyMine] = useState(false);

  const [form, setForm] = useState({
    title: "",
    description: "",
    category: "COLLECTION",
    priority: "MEDIUM",
    estimatedMinutes: 30,
    wingScope: "",
    assignedToId: "",
  });

  const loadData = useCallback(async () => {
    const res = await fetch("/api/tasks", { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    setTasks(data.tasks ?? []);
    setWorkload(data.workload ?? []);
    setOptimization(data.optimization ?? null);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (lastEvent && ["task", "member"].includes(lastEvent.topic)) {
      loadData();
    }
  }, [lastEvent, loadData]);

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    const res = await fetch("/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    if (res.ok) {
      setForm({
        title: "",
        description: "",
        category: "COLLECTION",
        priority: "MEDIUM",
        estimatedMinutes: 30,
        wingScope: "",
        assignedToId: "",
      });
      loadData();
    }
  };

  const handleAutoBalance = async () => {
    await fetch("/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "auto_balance" }),
    });
    loadData();
  };

  const handleStatusChange = async (taskId: string, status: string) => {
    await fetch("/api/tasks", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ taskId, status }),
    });
    loadData();
  };

  const handleReassign = async (taskId: string, assignedToId: string) => {
    await fetch("/api/tasks", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ taskId, assignedToId }),
    });
    loadData();
  };

  const handleDelete = async (id: string) => {
    await fetch(`/api/tasks?id=${id}`, { method: "DELETE" });
    loadData();
  };

  const visibleTasks = tasks.filter((t) => {
    if (onlyMine && activeMember) return t.assignedToId === activeMember.id;
    return true;
  });

  const handleExportPdf = () => {
    exportToPdf(
      {
        societyName: config?.societyName,
        tournamentName: config?.tournamentName,
        title: "Committee Task Allocation & Workload Optimization",
        generatedByTag: activeMember ? `${activeMember.tagCode} (${activeMember.name})` : "Public Viewer",
        filename: "task-allocation-roster",
      },
      [
        {
          heading: "Task Roster",
          headers: ["Title", "Category", "Priority", "Status", "Est. Min", "Assigned Tag", "Assignee"],
          rows: visibleTasks.map((t) => [
            t.title,
            t.category,
            t.priority,
            t.status,
            t.estimatedMinutes,
            t.assignedToTag || "Unassigned",
            t.assignedToName || "—",
          ]),
        },
        {
          heading: "Member Workload Balance",
          headers: ["Tag", "Member Name", "Role", "Open Tasks", "Done Tasks", "Open Workload (min)"],
          rows: workload.map((w) => [w.tagCode, w.name, w.role, w.openCount, w.doneCount, w.openMinutes]),
        },
      ],
      true
    );
  };

  const handleExportExcel = () => {
    exportToExcel(
      {
        societyName: config?.societyName,
        tournamentName: config?.tournamentName,
        title: "Task Allocation & Optimization",
        generatedByTag: activeMember ? `${activeMember.tagCode} (${activeMember.name})` : "Public Viewer",
        filename: "task-allocation-roster",
      },
      [
        {
          sheetName: "Tasks",
          headers: ["Title", "Description", "Category", "Priority", "Status", "Est. Minutes", "Wing Scope", "Assigned Tag", "Assignee"],
          rows: visibleTasks.map((t) => [
            t.title,
            t.description,
            t.category,
            t.priority,
            t.status,
            t.estimatedMinutes,
            t.wingScope,
            t.assignedToTag,
            t.assignedToName,
          ]),
        },
        {
          sheetName: "Workload Balance",
          headers: ["Tag", "Name", "Role", "Open Count", "Done Count", "Open Minutes"],
          rows: workload.map((w) => [w.tagCode, w.name, w.role, w.openCount, w.doneCount, w.openMinutes]),
        },
      ]
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Task Allocation & Workload Optimization</h2>
          <p className="text-xs text-slate-500">
            Assign tournament duties by Member Tag, balance workload minutes, and auto-assign unassigned tasks.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleAutoBalance}
            className="inline-flex items-center gap-1.5 rounded-lg bg-purple-600 px-3 py-2 text-xs font-semibold text-white shadow-sm hover:bg-purple-700"
          >
            <Sparkles className="h-3.5 w-3.5" /> Auto-Optimize Unassigned ({optimization?.unassignedCount ?? 0})
          </button>
          <button
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5 text-rose-600" /> PDF
          </button>
          <button
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" /> Excel
          </button>
        </div>
      </div>

      {/* Workload Optimization Panel */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Gauge className="h-4 w-4 text-purple-600" />
            Member Workload Balance (Avg: {optimization?.avgMinutes ?? 0} mins)
          </h3>
          <div className="flex gap-2 text-xs">
            {optimization && optimization.overloadedTags.length > 0 && (
              <span className="rounded-full bg-rose-100 px-2.5 py-0.5 font-semibold text-rose-700">
                Overloaded: {optimization.overloadedTags.join(", ")}
              </span>
            )}
            {optimization && optimization.availableTags.length > 0 && (
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-semibold text-emerald-700">
                Available capacity: {optimization.availableTags.join(", ")}
              </span>
            )}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {workload.map((w) => {
            const pct = Math.min(100, Math.round((w.openMinutes / Math.max(optimization?.avgMinutes || 60, 60)) * 60));
            return (
              <div key={w.memberId} className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
                <div className="flex items-center justify-between">
                  <span
                    className="rounded px-1.5 py-0.5 text-[11px] font-bold text-white"
                    style={{ backgroundColor: w.color }}
                  >
                    {w.tagCode}
                  </span>
                  <span className="text-xs font-semibold text-slate-600">{w.openMinutes} mins open</span>
                </div>
                <div className="mt-1.5 text-sm font-bold text-slate-900">{w.name}</div>
                <div className="text-[11px] text-slate-500">
                  {w.openCount} active • {w.doneCount} done
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div className="h-full rounded-full bg-purple-600" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Create Task Form */}
      <form onSubmit={handleCreateTask} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <CheckSquare className="h-4 w-4 text-emerald-600" />
          Add New Tournament Task
        </h3>
        <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-6">
          <input
            required
            placeholder="Task Title *"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            className="col-span-2 rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
          <select
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          >
            <option value="COLLECTION">Collection</option>
            <option value="FINANCE">Finance</option>
            <option value="AUCTION">Auction Prep</option>
            <option value="GROUND">Ground / Turf</option>
            <option value="KIT">Jerseys & Kit</option>
            <option value="SCORING">Scoring Duty</option>
            <option value="GENERAL">General</option>
          </select>
          <select
            value={form.priority}
            onChange={(e) => setForm({ ...form, priority: e.target.value })}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          >
            <option value="LOW">Low Priority</option>
            <option value="MEDIUM">Medium Priority</option>
            <option value="HIGH">High Priority</option>
            <option value="URGENT">Urgent</option>
          </select>
          <input
            type="number"
            min={5}
            step={5}
            value={form.estimatedMinutes}
            onChange={(e) => setForm({ ...form, estimatedMinutes: Number(e.target.value) })}
            placeholder="Est. Mins"
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
          <select
            value={form.assignedToId}
            onChange={(e) => setForm({ ...form, assignedToId: e.target.value })}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          >
            <option value="">Unassigned (Auto-balance later)</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.tagCode} • {m.name}
              </option>
            ))}
          </select>
          <input
            placeholder="Notes / Wing scope (optional)"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="col-span-4 rounded-lg border border-slate-200 px-3 py-2 text-sm md:col-span-5"
          />
          <button
            type="submit"
            className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 md:col-span-1"
          >
            <Plus className="h-4 w-4" /> Add Task
          </button>
        </div>
      </form>

      {/* Filter & Task List */}
      <div className="space-y-3">
        {activeMember && (
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500">Showing {visibleTasks.length} tasks</span>
            <button
              onClick={() => setOnlyMine(!onlyMine)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                onlyMine ? "border-emerald-600 bg-emerald-50 text-emerald-800" : "border-slate-200 bg-white text-slate-600"
              }`}
            >
              {onlyMine ? `My Tasks (${activeMember.tagCode})` : "Show All Tasks"}
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {["TODO", "IN_PROGRESS", "DONE"].map((colStatus) => {
            const colTasks = visibleTasks.filter((t) => t.status === colStatus);
            return (
              <div key={colStatus} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    {colStatus.replace("_", " ")} ({colTasks.length})
                  </span>
                </div>
                <div className="space-y-2.5">
                  {colTasks.map((t) => (
                    <div key={t.id} className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm">
                      <div className="flex items-start justify-between gap-2">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                          {t.category} • {t.estimatedMinutes}m
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            t.priority === "URGENT" || t.priority === "HIGH"
                              ? "bg-rose-100 text-rose-700"
                              : "bg-blue-50 text-blue-700"
                          }`}
                        >
                          {t.priority}
                        </span>
                      </div>
                      <div className="mt-1.5 text-sm font-bold text-slate-900">{t.title}</div>
                      {t.description && <div className="mt-0.5 text-xs text-slate-500">{t.description}</div>}

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
                        <select
                          value={t.assignedToId || ""}
                          onChange={(e) => handleReassign(t.id, e.target.value)}
                          className="rounded border border-slate-200 px-1.5 py-1 text-[11px]"
                        >
                          <option value="">Unassigned</option>
                          {members.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.tagCode} • {m.name}
                            </option>
                          ))}
                        </select>
                        <div className="flex items-center gap-1">
                          <select
                            value={t.status}
                            onChange={(e) => handleStatusChange(t.id, e.target.value)}
                            className="rounded border border-slate-200 bg-slate-50 px-1.5 py-1 text-[11px] font-semibold"
                          >
                            <option value="TODO">To Do</option>
                            <option value="IN_PROGRESS">In Progress</option>
                            <option value="DONE">Done</option>
                          </select>
                          {activeMember && (
                            <button
                              onClick={() => handleDelete(t.id)}
                              className="rounded p-1 text-slate-400 hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                  {colTasks.length === 0 && (
                    <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">
                      No tasks in {colStatus.replace("_", " ").toLowerCase()}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
