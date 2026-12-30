"use client";

import React, { useEffect, useRef, useState } from "react";
import { useApp } from "./AppProvider";
import { Award, Check, Pencil, Plus, Save, Settings, ShieldCheck, Trash2, UserCheck, X } from "lucide-react";

export function MembersAndRulesTab() {
  const { config, activeMember, members, refreshBootstrap } = useApp();
  const [memberForm, setMemberForm] = useState({
    name: "",
    role: "COORDINATOR",
    pin: "",
    phone: "",
    customTag: "",
  });
  const [memberMsg, setMemberMsg] = useState<string | null>(null);
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({
    tagCode: "",
    name: "",
    role: "COORDINATOR",
    phone: "",
    pin: "",
    color: "#059669",
  });
  const [editError, setEditError] = useState<string | null>(null);

  const [cfgForm, setCfgForm] = useState({
    societyName: "",
    tournamentName: "",
    season: "2026",
    defaultEntryFee: "500",
    wingsText: "A, B",
    upiId: "",
    upiPayeeName: "",
    upiQrImage: "",
    oversPerInnings: "6",
    maxOversPerBowler: "2",
    wideRuns: "1",
    wideReball: true,
    noBallRuns: "1",
    noBallReball: true,
    lbwEnabled: false,
    wallRunsEnabled: false,
    wallRunsValue: "1",
    negativeRunsOnOut: "0",
    lastManBatting: true,
    pointsWin: "2",
    pointsTie: "1",
    pointsNR: "1",
    auctionDefaultPurse: "10000",
    auctionMinSquad: "7",
    auctionMaxSquad: "12",
  });
  const [rulesMsg, setRulesMsg] = useState<string | null>(null);
  const [rulesError, setRulesError] = useState<string | null>(null);
  const [savingRules, setSavingRules] = useState(false);
  const isRulesDirty = useRef(false);

  const updateCfg = (patch: Partial<typeof cfgForm>) => {
    isRulesDirty.current = true;
    setRulesMsg(null);
    setRulesError(null);
    setCfgForm((prev) => ({ ...prev, ...patch }));
  };

  useEffect(() => {
    if (!config || isRulesDirty.current) return;
    setCfgForm({
      societyName: config.societyName,
      tournamentName: config.tournamentName,
      season: config.season,
      defaultEntryFee: String(config.defaultEntryFee),
      wingsText: config.wings.join(", "),
      upiId: config.upiId || "",
      upiPayeeName: config.upiPayeeName || "",
      upiQrImage: config.upiQrImage || "",
      oversPerInnings: String(config.rules.oversPerInnings),
      maxOversPerBowler: String(config.rules.maxOversPerBowler),
      wideRuns: String(config.rules.wideRuns),
      wideReball: config.rules.wideReball,
      noBallRuns: String(config.rules.noBallRuns),
      noBallReball: config.rules.noBallReball,
      lbwEnabled: config.rules.lbwEnabled,
      wallRunsEnabled: config.rules.wallRunsEnabled,
      wallRunsValue: String(config.rules.wallRunsValue),
      negativeRunsOnOut: String(config.rules.negativeRunsOnOut),
      lastManBatting: config.rules.lastManBatting,
      pointsWin: String(config.rules.pointsWin),
      pointsTie: String(config.rules.pointsTie),
      pointsNR: String(config.rules.pointsNR),
      auctionDefaultPurse: String(config.rules.auctionDefaultPurse),
      auctionMinSquad: String(config.rules.auctionMinSquad),
      auctionMaxSquad: String(config.rules.auctionMaxSquad),
    });
  }, [config]);

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setMemberMsg(null);
    const res = await fetch("/api/members", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(memberForm),
    });
    const data = await res.json();
    if (res.ok) {
      setMemberMsg(
        `Tag Generated: ${data.member.tagCode} for ${data.member.name} (PIN: ${data.member.pin})`
      );
      setMemberForm({ name: "", role: "COORDINATOR", pin: "", phone: "", customTag: "" });
      refreshBootstrap();
    } else {
      setMemberMsg(data.error || "Failed to add member");
    }
  };

  const handleToggleActive = async (memberId: string, current: boolean) => {
    await fetch("/api/members", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ memberId, isActive: !current }),
    });
    refreshBootstrap();
  };

  const startEditMember = (m: (typeof members)[number]) => {
    setEditError(null);
    setEditingMemberId(m.id);
    setEditForm({
      tagCode: m.tagCode,
      name: m.name,
      role: m.role,
      phone: m.phone || "",
      pin: "",
      color: m.color,
    });
  };

  const handleSaveEditMember = async (memberId: string) => {
    setEditError(null);
    const res = await fetch("/api/members", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        memberId,
        tagCode: editForm.tagCode,
        name: editForm.name,
        role: editForm.role,
        phone: editForm.phone,
        pin: editForm.pin,
        color: editForm.color,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setEditError(data.error || "Failed to update member");
      return;
    }
    setEditingMemberId(null);
    refreshBootstrap();
  };

  const handleDeleteMember = async (memberId: string, tagCode: string) => {
    if (!window.confirm(`Remove member ${tagCode}?`)) return;
    setEditError(null);
    const res = await fetch(`/api/members?memberId=${memberId}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      setEditError(data.error || "Failed to remove member");
      return;
    }
    refreshBootstrap();
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setRulesMsg(null);
    setRulesError(null);
    setSavingRules(true);
    try {
      const wings = cfgForm.wingsText
        .split(",")
        .map((w) => w.trim().toUpperCase())
        .filter(Boolean);

      const toNum = (val: string, fallback: number, min = 0) => {
        const n = Number(val);
        return Number.isFinite(n) ? Math.max(min, n) : fallback;
      };

      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          societyName: cfgForm.societyName.trim() || "Society Cricket League",
          tournamentName: cfgForm.tournamentName.trim() || "Premier Society Cup",
          season: cfgForm.season.trim() || "2026",
          defaultEntryFee: toNum(cfgForm.defaultEntryFee, 500, 0),
          wings: wings.length > 0 ? wings : ["A", "B"],
          upiId: cfgForm.upiId.trim(),
          upiPayeeName: cfgForm.upiPayeeName.trim(),
          upiQrImage: cfgForm.upiQrImage,
          rules: {
            oversPerInnings: toNum(cfgForm.oversPerInnings, 6, 1),
            maxOversPerBowler: toNum(cfgForm.maxOversPerBowler, 2, 1),
            wideRuns: toNum(cfgForm.wideRuns, 1, 0),
            wideReball: cfgForm.wideReball,
            noBallRuns: toNum(cfgForm.noBallRuns, 1, 0),
            noBallReball: cfgForm.noBallReball,
            lbwEnabled: cfgForm.lbwEnabled,
            wallRunsEnabled: cfgForm.wallRunsEnabled,
            wallRunsValue: toNum(cfgForm.wallRunsValue, 1, 0),
            negativeRunsOnOut: toNum(cfgForm.negativeRunsOnOut, 0, 0),
            lastManBatting: cfgForm.lastManBatting,
            pointsWin: toNum(cfgForm.pointsWin, 2, 0),
            pointsTie: toNum(cfgForm.pointsTie, 1, 0),
            pointsNR: toNum(cfgForm.pointsNR, 1, 0),
            auctionDefaultPurse: toNum(cfgForm.auctionDefaultPurse, 10000, 100),
            auctionMinSquad: toNum(cfgForm.auctionMinSquad, 7, 1),
            auctionMaxSquad: toNum(cfgForm.auctionMaxSquad, 12, 1),
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRulesError(data.error || "Failed to save settings");
      } else {
        isRulesDirty.current = false;
        setRulesMsg("Society Settings & Scoring/Auction Rules saved live!");
        await refreshBootstrap();
      }
    } catch {
      setRulesError("Network error while saving rules. Please try again.");
    } finally {
      setSavingRules(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Member Tags & Configurable Tournament Rules</h2>
        <p className="text-xs text-slate-500">
          Manually add committee member names to generate their live Tags & PINs, and configure your scoring/auction rules anytime.
        </p>
      </div>

      {/* Add Member + Member Directory */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <form onSubmit={handleAddMember} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Award className="h-4 w-4 text-emerald-600" />
            Add Member Name & Generate Tag
          </h3>
          <div className="mt-3 space-y-3">
            <input
              required
              placeholder="Member Full Name *"
              value={memberForm.name}
              onChange={(e) => setMemberForm({ ...memberForm, name: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
            <select
              value={memberForm.role}
              onChange={(e) => setMemberForm({ ...memberForm, role: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="ADMIN">Admin / Head Organizer</option>
              <option value="TREASURER">Treasurer (Finance)</option>
              <option value="COLLECTOR">Flat Collector</option>
              <option value="AUCTIONEER">Auctioneer</option>
              <option value="SCORER">Match Scorer</option>
              <option value="COORDINATOR">Coordinator / Volunteer</option>
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                placeholder="Tag (Auto e.g. M-04)"
                value={memberForm.customTag}
                onChange={(e) => setMemberForm({ ...memberForm, customTag: e.target.value.toUpperCase() })}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                placeholder="4-digit PIN (Auto)"
                maxLength={6}
                value={memberForm.pin}
                onChange={(e) => setMemberForm({ ...memberForm, pin: e.target.value })}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <input
              placeholder="Phone (optional)"
              value={memberForm.phone}
              onChange={(e) => setMemberForm({ ...memberForm, phone: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              <Plus className="h-4 w-4" /> Create Member & Tag
            </button>
            {memberMsg && (
              <div className="rounded-lg bg-emerald-50 p-2.5 text-xs font-semibold text-emerald-800">{memberMsg}</div>
            )}
          </div>
        </form>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <UserCheck className="h-4 w-4 text-blue-600" />
            All Tagged Members ({members.length})
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Click <b>Edit</b> on any row to rename starter members, change their Tag, Role, Phone, Color, or PIN. (Default PINs: <b>M-01</b>=1234, <b>M-02</b>=2222, <b>M-03</b>=3333)
          </p>
          {editError && (
            <div className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{editError}</div>
          )}
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-2 font-semibold">Tag</th>
                  <th className="px-3 py-2 font-semibold">Name</th>
                  <th className="px-3 py-2 font-semibold">Role</th>
                  <th className="px-3 py-2 font-semibold">Live Presence</th>
                  <th className="px-3 py-2 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {members.map((m) => {
                  const isEditing = editingMemberId === m.id;
                  if (isEditing) {
                    return (
                      <tr key={m.id} className="bg-emerald-50/40">
                        <td className="px-2 py-2">
                          <div className="flex items-center gap-1">
                            <input
                              type="color"
                              value={editForm.color}
                              onChange={(e) => setEditForm({ ...editForm, color: e.target.value })}
                              className="h-7 w-7 cursor-pointer rounded border border-slate-200 p-0.5"
                            />
                            <input
                              value={editForm.tagCode}
                              onChange={(e) => setEditForm({ ...editForm, tagCode: e.target.value.toUpperCase() })}
                              className="w-16 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-bold"
                            />
                          </div>
                        </td>
                        <td className="px-2 py-2">
                          <input
                            value={editForm.name}
                            onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                            placeholder="Name"
                            className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                          />
                          <input
                            value={editForm.phone}
                            onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                            placeholder="Phone (optional)"
                            className="mt-1 w-full rounded border border-slate-200 bg-white px-2 py-1 text-[11px]"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <select
                            value={editForm.role}
                            onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}
                            className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                          >
                            <option value="ADMIN">ADMIN</option>
                            <option value="TREASURER">TREASURER</option>
                            <option value="COLLECTOR">COLLECTOR</option>
                            <option value="AUCTIONEER">AUCTIONEER</option>
                            <option value="SCORER">SCORER</option>
                            <option value="COORDINATOR">COORDINATOR</option>
                          </select>
                        </td>
                        <td className="px-2 py-2">
                          <input
                            type="password"
                            value={editForm.pin}
                            onChange={(e) => setEditForm({ ...editForm, pin: e.target.value })}
                            placeholder="New PIN (optional)"
                            maxLength={6}
                            className="w-28 rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                          />
                        </td>
                        <td className="px-2 py-2 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleSaveEditMember(m.id)}
                              className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2 py-1 text-[11px] font-bold text-white hover:bg-emerald-700"
                            >
                              <Check className="h-3 w-3" /> Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingMemberId(null)}
                              className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  }

                  return (
                    <tr key={m.id}>
                      <td className="px-3 py-2.5">
                        <span
                          className="rounded px-2 py-0.5 text-[11px] font-bold text-white"
                          style={{ backgroundColor: m.color }}
                        >
                          {m.tagCode}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-slate-900">{m.name}</div>
                        {m.phone && <div className="text-[10px] text-slate-500">{m.phone}</div>}
                      </td>
                      <td className="px-3 py-2.5">{m.role}</td>
                      <td className="px-3 py-2.5">
                        {m.isOnline ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                            ● Live ({m.currentView})
                          </span>
                        ) : (
                          <span className="text-slate-400">Offline</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => startEditMember(m)}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Pencil className="h-3 w-3" /> Edit
                          </button>
                          {(!activeMember || activeMember.id !== m.id) && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleToggleActive(m.id, m.isActive)}
                                className={`rounded px-2 py-1 text-[10px] font-bold ${
                                  m.isActive ? "bg-emerald-50 text-emerald-700" : "bg-slate-200 text-slate-600"
                                }`}
                              >
                                {m.isActive ? "Active" : "Disabled"}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteMember(m.id, m.tagCode)}
                                className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                title="Delete Member"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Configurable Society, Scoring & Auction Rules */}
      <form onSubmit={handleSaveConfig} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Settings className="h-4 w-4 text-emerald-600" />
            Society Info, Scoring Rules & Auction Parameters (Update Anytime)
          </h3>
          <button
            type="submit"
            disabled={savingRules}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" /> {savingRules ? "Saving..." : "Save Rules & Config"}
          </button>
        </div>

        {rulesError && (
          <div className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
            {rulesError}
          </div>
        )}
        {rulesMsg && (
          <div className="mt-3 flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
            <ShieldCheck className="h-4 w-4" /> {rulesMsg}
          </div>
        )}

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
          {/* Society Config */}
          <div className="space-y-2.5 rounded-lg border border-slate-100 bg-slate-50/70 p-3.5">
            <div className="text-xs font-bold uppercase text-slate-600">Society & Registration</div>
            <label className="block text-xs">
              Society Name
              <input
                value={cfgForm.societyName}
                onChange={(e) => updateCfg({ societyName: e.target.value })}
                className="mt-1 w-full rounded border border-slate-200 bg-white px-2.5 py-1.5"
              />
            </label>
            <label className="block text-xs">
              Tournament Name
              <input
                value={cfgForm.tournamentName}
                onChange={(e) => updateCfg({ tournamentName: e.target.value })}
                className="mt-1 w-full rounded border border-slate-200 bg-white px-2.5 py-1.5"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block text-xs">
                Fixed Entry Fee (₹)
                <input
                  type="number"
                  value={cfgForm.defaultEntryFee}
                  onChange={(e) => updateCfg({ defaultEntryFee: e.target.value })}
                  className="mt-1 w-full rounded border border-slate-200 bg-white px-2.5 py-1.5"
                />
              </label>
              <label className="block text-xs">
                Season
                <input
                  value={cfgForm.season}
                  onChange={(e) => updateCfg({ season: e.target.value })}
                  className="mt-1 w-full rounded border border-slate-200 bg-white px-2.5 py-1.5"
                />
              </label>
            </div>
            <label className="block text-xs">
              Wings / Towers (comma-separated)
              <input
                value={cfgForm.wingsText}
                onChange={(e) => updateCfg({ wingsText: e.target.value })}
                className="mt-1 w-full rounded border border-slate-200 bg-white px-2.5 py-1.5"
              />
            </label>
            <div className="border-t border-slate-200 pt-2">
              <div className="text-[11px] font-bold uppercase text-blue-700">UPI & Dynamic QR Code</div>
              <label className="mt-1.5 block text-xs">
                UPI ID / VPA (generates Dynamic Amount QR)
                <input
                  placeholder="e.g. society@okaxis"
                  value={cfgForm.upiId}
                  onChange={(e) => updateCfg({ upiId: e.target.value })}
                  className="mt-1 w-full rounded border border-slate-200 bg-white px-2.5 py-1.5"
                />
              </label>
              <label className="mt-1.5 block text-xs">
                Payee Display Name
                <input
                  placeholder="e.g. Society Cricket Committee"
                  value={cfgForm.upiPayeeName}
                  onChange={(e) => updateCfg({ upiPayeeName: e.target.value })}
                  className="mt-1 w-full rounded border border-slate-200 bg-white px-2.5 py-1.5"
                />
              </label>
              <div className="mt-2">
                <label className="block text-xs">
                  Upload QR Image (optional backup/static QR)
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => {
                        const img = new Image();
                        img.onload = () => {
                          const canvas = document.createElement("canvas");
                          const maxDim = 360;
                          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
                          canvas.width = Math.round(img.width * scale);
                          canvas.height = Math.round(img.height * scale);
                          const ctx = canvas.getContext("2d");
                          ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
                          updateCfg({ upiQrImage: canvas.toDataURL("image/png", 0.85) });
                        };
                        img.src = String(reader.result);
                      };
                      reader.readAsDataURL(file);
                    }}
                    className="mt-1 block w-full text-[11px] text-slate-600"
                  />
                </label>
                {cfgForm.upiQrImage && (
                  <div className="mt-2 flex items-center gap-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={cfgForm.upiQrImage} alt="Uploaded QR" className="h-14 w-14 rounded border bg-white object-contain" />
                    <button
                      type="button"
                      onClick={() => updateCfg({ upiQrImage: "" })}
                      className="text-[11px] font-semibold text-rose-600 hover:underline"
                    >
                      Remove QR
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Cricket Scoring Rules */}
          <div className="space-y-2.5 rounded-lg border border-slate-100 bg-slate-50/70 p-3.5">
            <div className="text-xs font-bold uppercase text-slate-600">Cricket / Box Rules</div>
            <div className="grid grid-cols-2 gap-2">
              <label className="block text-xs">
                Overs / Innings
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={cfgForm.oversPerInnings}
                  onChange={(e) => updateCfg({ oversPerInnings: e.target.value })}
                  className="mt-1 w-full rounded border border-slate-200 bg-white px-2.5 py-1.5"
                />
              </label>
              <label className="block text-xs">
                Max Overs / Bowler
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={cfgForm.maxOversPerBowler}
                  onChange={(e) => updateCfg({ maxOversPerBowler: e.target.value })}
                  className="mt-1 w-full rounded border border-slate-200 bg-white px-2.5 py-1.5"
                />
              </label>
              <label className="block text-xs">
                Wide Extra Runs
                <input
                  type="number"
                  min={0}
                  value={cfgForm.wideRuns}
                  onChange={(e) => updateCfg({ wideRuns: e.target.value })}
                  className="mt-1 w-full rounded border border-slate-200 bg-white px-2.5 py-1.5"
                />
              </label>
              <label className="block text-xs">
                No-Ball Extra Runs
                <input
                  type="number"
                  min={0}
                  value={cfgForm.noBallRuns}
                  onChange={(e) => updateCfg({ noBallRuns: e.target.value })}
                  className="mt-1 w-full rounded border border-slate-200 bg-white px-2.5 py-1.5"
                />
              </label>
              <label className="block text-xs">
                Negative Runs on Out
                <input
                  type="number"
                  min={0}
                  value={cfgForm.negativeRunsOnOut}
                  onChange={(e) => updateCfg({ negativeRunsOnOut: e.target.value })}
                  className="mt-1 w-full rounded border border-slate-200 bg-white px-2.5 py-1.5"
                />
              </label>
              <label className="block text-xs">
                Wall Run Value
                <input
                  type="number"
                  min={0}
                  value={cfgForm.wallRunsValue}
                  onChange={(e) => updateCfg({ wallRunsValue: e.target.value })}
                  className="mt-1 w-full rounded border border-slate-200 bg-white px-2.5 py-1.5"
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-3 pt-1 text-xs">
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={cfgForm.wideReball}
                  onChange={(e) => updateCfg({ wideReball: e.target.checked })}
                />
                Re-ball Wide
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={cfgForm.noBallReball}
                  onChange={(e) => updateCfg({ noBallReball: e.target.checked })}
                />
                Re-ball No-Ball
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={cfgForm.lbwEnabled}
                  onChange={(e) => updateCfg({ lbwEnabled: e.target.checked })}
                />
                LBW Enabled
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={cfgForm.lastManBatting}
                  onChange={(e) => updateCfg({ lastManBatting: e.target.checked })}
                />
                Last-Man Batting
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={cfgForm.wallRunsEnabled}
                  onChange={(e) => updateCfg({ wallRunsEnabled: e.target.checked })}
                />
                Box Wall Runs
              </label>
            </div>
          </div>

          {/* Points & Auction Rules */}
          <div className="space-y-2.5 rounded-lg border border-slate-100 bg-slate-50/70 p-3.5">
            <div className="text-xs font-bold uppercase text-slate-600">Points & Auction Guardrails</div>
            <div className="grid grid-cols-3 gap-2">
              <label className="block text-xs">
                Win Pts
                <input
                  type="number"
                  value={cfgForm.pointsWin}
                  onChange={(e) => updateCfg({ pointsWin: e.target.value })}
                  className="mt-1 w-full rounded border border-slate-200 bg-white px-2 py-1.5"
                />
              </label>
              <label className="block text-xs">
                Tie Pts
                <input
                  type="number"
                  value={cfgForm.pointsTie}
                  onChange={(e) => updateCfg({ pointsTie: e.target.value })}
                  className="mt-1 w-full rounded border border-slate-200 bg-white px-2 py-1.5"
                />
              </label>
              <label className="block text-xs">
                NR Pts
                <input
                  type="number"
                  value={cfgForm.pointsNR}
                  onChange={(e) => updateCfg({ pointsNR: e.target.value })}
                  className="mt-1 w-full rounded border border-slate-200 bg-white px-2 py-1.5"
                />
              </label>
            </div>
            <label className="block text-xs">
              Default Team Purse (₹)
              <input
                type="number"
                value={cfgForm.auctionDefaultPurse}
                onChange={(e) => updateCfg({ auctionDefaultPurse: e.target.value })}
                className="mt-1 w-full rounded border border-slate-200 bg-white px-2.5 py-1.5"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block text-xs">
                Min Squad Size
                <input
                  type="number"
                  min={1}
                  value={cfgForm.auctionMinSquad}
                  onChange={(e) => updateCfg({ auctionMinSquad: e.target.value })}
                  className="mt-1 w-full rounded border border-slate-200 bg-white px-2.5 py-1.5"
                />
              </label>
              <label className="block text-xs">
                Max Squad Size
                <input
                  type="number"
                  min={1}
                  value={cfgForm.auctionMaxSquad}
                  onChange={(e) => updateCfg({ auctionMaxSquad: e.target.value })}
                  className="mt-1 w-full rounded border border-slate-200 bg-white px-2.5 py-1.5"
                />
              </label>
            </div>
          </div>
        </div>
        <div className="mt-4 flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
          {rulesMsg && <span className="text-xs font-semibold text-emerald-700">{rulesMsg}</span>}
          <button
            type="submit"
            disabled={savingRules}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" /> {savingRules ? "Saving..." : "Save Rules & Config"}
          </button>
        </div>
      </form>
    </div>
  );
}
