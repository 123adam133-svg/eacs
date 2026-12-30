/* ═══════════════════════════════════════════════════════════
 * AUTO ROSTER MODAL — EASA ORO.FTL Automatic Crew Distribution
 * نافذة التوزيع الأوتوماتيكي للطاقم وفق لوائح الطيران (EASA ORO.FTL)
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useMemo, useEffect } from "react";
import {
  X,
  Wand2,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  CalendarDays,
  Clock,
  Sliders,
  Save,
  RefreshCw,
} from "lucide-react";
import { ROSTER_TYPES } from "../config/constants";
import { rosterAPI } from "../api";
import { sendNotification } from "../utils/notificationService";
import { generateEasaAutoRoster } from "../utils/autoRosterEngine";
import { showToast, confirmAction } from "../utils/dialog";
import { useBiText, useLangMode } from "../contexts";

export function AutoRosterModal({
  open,
  onClose,
  crewList = [],
  allRoster = [],
  setRoster,
  flights = [],
  standby = [],
  leave = [],
  activeGroup,
  activeGroupId = "",
  currentDate,
  setSyncStatus,
}) {
  const lbl = useBiText();
  const langMode = useLangMode();
  const engineIsAr = langMode !== "en";
  const getInitialDates = (baseDate) => {
    const d = new Date((baseDate || new Date().toISOString().slice(0, 10)) + "T00:00:00Z");
    const day = d.getUTCDay();
    const start = new Date(d);
    start.setUTCDate(start.getUTCDate() - day);
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 6);
    return {
      from: start.toISOString().slice(0, 10),
      to: end.toISOString().slice(0, 10),
    };
  };

  const [datePreset, setDatePreset] = useState("week"); // "week" | "two_weeks" | "month" | "custom"
  const [dateFrom, setDateFrom] = useState(() => getInitialDates(currentDate).from);
  const [dateTo, setDateTo] = useState(() => getInitialDates(currentDate).to);

  const [distributionStrategy, setDistributionStrategy] = useState("flights_standby_rest");
  const [balanceMode, setBalanceMode] = useState("fair_hours");
  const [minRestHours, setMinRestHours] = useState(12);
  const [maxConsecutiveWorkDays, setMaxConsecutiveWorkDays] = useState(5);
  const [minOffDaysPer7Days, setMinOffDaysPer7Days] = useState(2);
  const [dailyStandbyTarget, setDailyStandbyTarget] = useState(1);
  const [standbyStartTime, setStandbyStartTime] = useState("06:00");
  const [standbyEndTime, setStandbyEndTime] = useState("14:00");
  const [defaultDutyStartTime, setDefaultDutyStartTime] = useState("08:00");
  const [defaultDutyEndTime, setDefaultDutyEndTime] = useState("16:00");
  const [overwriteExisting, setOverwriteExisting] = useState(false);

  const [previewTab, setPreviewTab] = useState("compliance"); // "compliance" | "matrix"
  const [saving, setSaving] = useState(false);
  const [saveProgress, setSaveProgress] = useState({ done: 0, total: 0 });

  // Sync preset when opened or currentDate changes
  useEffect(() => {
    if (!open) return;
    applyPreset(datePreset);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const applyPreset = (preset) => {
    setDatePreset(preset);
    const base = currentDate || new Date().toISOString().slice(0, 10);
    const d = new Date(base + "T00:00:00Z");
    if (preset === "week") {
      const start = new Date(d);
      start.setUTCDate(start.getUTCDate() - start.getUTCDay());
      const end = new Date(start);
      end.setUTCDate(end.getUTCDate() + 6);
      setDateFrom(start.toISOString().slice(0, 10));
      setDateTo(end.toISOString().slice(0, 10));
    } else if (preset === "two_weeks") {
      const start = new Date(d);
      start.setUTCDate(start.getUTCDate() - start.getUTCDay());
      const end = new Date(start);
      end.setUTCDate(end.getUTCDate() + 13);
      setDateFrom(start.toISOString().slice(0, 10));
      setDateTo(end.toISOString().slice(0, 10));
    } else if (preset === "month") {
      const y = d.getUTCFullYear();
      const m = d.getUTCMonth();
      const start = new Date(Date.UTC(y, m, 1));
      const end = new Date(Date.UTC(y, m + 1, 0));
      setDateFrom(start.toISOString().slice(0, 10));
      setDateTo(end.toISOString().slice(0, 10));
    }
  };

  const simulation = useMemo(() => {
    if (!open) return null;
    return generateEasaAutoRoster({
      dateFrom,
      dateTo,
      crewList,
      existingRoster: allRoster,
      existingFlights: flights,
      existingStandby: standby,
      existingLeave: leave,
      activeGroupId,
      options: {
        overwriteExisting,
        minRestHours: Number(minRestHours) || 12,
        maxConsecutiveWorkDays: Number(maxConsecutiveWorkDays) || 5,
        minOffDaysPer7Days: Number(minOffDaysPer7Days) || 2,
        dailyStandbyTarget: Number(dailyStandbyTarget) || 0,
        standbyStartTime,
        standbyEndTime,
        defaultDutyStartTime,
        defaultDutyEndTime,
        distributionStrategy,
        balanceMode,
        isAr: engineIsAr,
      },
    });
  }, [
    open,
    dateFrom,
    dateTo,
    crewList,
    allRoster,
    flights,
    standby,
    leave,
    activeGroupId,
    overwriteExisting,
    minRestHours,
    maxConsecutiveWorkDays,
    minOffDaysPer7Days,
    dailyStandbyTarget,
    standbyStartTime,
    standbyEndTime,
    defaultDutyStartTime,
    defaultDutyEndTime,
    distributionStrategy,
    balanceMode,
    engineIsAr,
  ]);

  if (!open) return null;

  const entryLookup = new Map();
  (simulation?.entries || []).forEach((e) => {
    entryLookup.set(`${e.crewId}|${e.date}`, e);
  });

  const changesCount =
    (simulation?.stats?.toCreate || 0) + (simulation?.stats?.toUpdate || 0);

  const handleApplyAndSave = async () => {
    if (!simulation || changesCount === 0) {
      showToast(
        lbl("لا توجد تغييرات جديدة لتطبيقها", "No new changes to apply"),
        "info"
      );
      return;
    }

    const ok = await confirmAction(
      lbl(
        `سيتم إنشاء ${simulation.stats.toCreate} وتحديث ${simulation.stats.toUpdate} إدخال في الروستر وفق لوائح EASA ORO.FTL. هل تريد المتابعة؟`,
        `Apply ${simulation.stats.toCreate} new and ${simulation.stats.toUpdate} updated roster entries following EASA ORO.FTL?`
      )
    );
    if (!ok) return;

    const toProcess = simulation.entries.filter(
      (e) => e.action === "create" || e.action === "update"
    );

    setSaving(true);
    setSaveProgress({ done: 0, total: toProcess.length });
    setSyncStatus?.("syncing");

    let nextRoster = [...allRoster];
    let successCount = 0;
    let failCount = 0;
    const affectedCrewMap = new Map();

    try {
      const nowIso = new Date().toISOString();
      for (let i = 0; i < toProcess.length; i += 1) {
        const item = toProcess[i];
        const payload = {
          date: item.date,
          crewId: item.crewId,
          crewName: item.crewName,
          groupId: item.groupId || "",
          type: item.type,
          flightIds: item.flightIds || [],
          startTime: item.startTime || "",
          endTime: item.endTime || "",
          notes: item.notes || "",
          status: "published",
          publishedAt: nowIso,
        };

        try {
          if (item.action === "update" && item.existingId) {
            await rosterAPI.update(item.existingId, payload, {
              silentNotification: true,
            });
            nextRoster = nextRoster.map((r) =>
              String(r.id) === String(item.existingId)
                ? { ...payload, id: item.existingId }
                : r
            );
          } else {
            const created = await rosterAPI.create(payload, {
              silentNotification: true,
            });
            nextRoster.push({
              ...payload,
              id: created?.id || `rst_${Date.now()}_${i}`,
            });
          }
          successCount += 1;
          if (item.crewId) {
            affectedCrewMap.set(
              String(item.crewId),
              (affectedCrewMap.get(String(item.crewId)) || 0) + 1
            );
          }
        } catch {
          failCount += 1;
        }
        setSaveProgress({ done: i + 1, total: toProcess.length });
      }

      setRoster(nextRoster);
      setSyncStatus?.(failCount === 0 ? "synced" : "error");

      // Dispatch 1 concise summary notification per affected crew member
      affectedCrewMap.forEach((cnt, cid) => {
        const member = crewList.find((c) => String(c.id) === String(cid));
        Promise.resolve().then(() =>
          sendNotification(
            String(cid),
            {
              ar: `📅 تم اعتماد ونشر جدول الروستر الأوتوماتيكي (${dateFrom} → ${dateTo}): ${cnt} أيام مجدولة وفق لوائح EASA`,
              en: `📅 Auto-generated EASA roster published (${dateFrom} → ${dateTo}): ${cnt} scheduled days`,
            },
            {
              type: "FLIGHT_ASSIGNED",
              recipientEmail: member?.email || "",
              recipientUsername: member?.empNo || "",
              crewName: member?.fullName || "",
            }
          ).catch(() => {})
        );
      });

      showToast(
        lbl(
          `✅ تم توزيع وحفظ ${successCount} مناوبة وفق لوائح EASA بنجاح${failCount > 0 ? ` (${failCount} فشل)` : ""}`,
          `✅ Saved ${successCount} FTL-compliant roster shifts${failCount > 0 ? ` (${failCount} failed)` : ""}`
        ),
        failCount > 0 ? "warning" : "success"
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/65 backdrop-blur-xs z-50 flex items-center justify-center p-2 sm:p-4"
      onClick={() => !saving && onClose()}
    >
      <div
        className="rounded-2xl max-w-6xl w-full max-h-[94vh] flex flex-col shadow-2xl border overflow-hidden"
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border-default)",
          color: "var(--text-primary)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div
          className="px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
          style={{ borderColor: "var(--border-default)" }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0 shadow-xs"
              style={{ background: "var(--brand-gradient)" }}
            >
              <Wand2 className="w-4.5 h-4.5" />
            </div>
            <div>
              <h3 className="font-bold text-sm sm:text-base flex items-center gap-2">
                <span>
                  {lbl(
                    "التوزيع الأوتوماتيكي للطاقم (حسب لوائح الطيران EASA ORO.FTL)",
                    "Automatic Crew Roster Distribution (EASA ORO.FTL)"
                  )}
                </span>
              </h3>
              <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                {lbl(
                  `المجموعة المستهدفة: ${activeGroup ? activeGroup.nameAr || activeGroup.name : "جميع الطاقم"} · ${crewList.length} عضو طاقم`,
                  `Target Group: ${activeGroup ? activeGroup.name || activeGroup.nameAr : "All Crew"} · ${crewList.length} crew members`
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="p-1.5 rounded-lg border transition hover:opacity-80 disabled:opacity-50"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
            }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-3">
          {/* Parameters Panel */}
          <div
            className="rounded-xl border p-3 space-y-3"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold">
                <Sliders className="w-3.5 h-3.5 text-sky-500" />
                <span>
                  {lbl(
                    "إعدادات التوزيع والقيود التنظيمية (EASA FTL Rules)",
                    "Distribution Scope & EASA ORO.FTL Constraints"
                  )}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {[
                  { id: "week", label: lbl("هذا الأسبوع (7أيام)", "7 Days (Week)") },
                  { id: "two_weeks", label: lbl("أسبوعين (14يوم)", "14 Days") },
                  { id: "month", label: lbl("الشهر الحالي", "Current Month") },
                  { id: "custom", label: lbl("فترة مخصصة", "Custom") },
                ].map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPreset(p.id)}
                    className="px-2.5 py-1 rounded-md text-[11px] font-semibold border transition whitespace-nowrap"
                    style={
                      datePreset === p.id
                        ? {
                            backgroundColor: "var(--brand-primary)",
                            color: "#fff",
                            borderColor: "var(--brand-primary)",
                          }
                        : {
                            backgroundColor: "var(--bg-card)",
                            color: "var(--text-primary)",
                            borderColor: "var(--border-default)",
                          }
                    }
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 text-xs">
              <div>
                <label className="text-[10px] font-bold block mb-1" style={{ color: "var(--text-muted)" }}>
                  {lbl("من تاريخ", "From Date")}
                </label>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => {
                    setDatePreset("custom");
                    setDateFrom(e.target.value);
                  }}
                  className="w-full px-2 py-1.5 rounded-lg border text-xs font-mono"
                  style={{
                    backgroundColor: "var(--bg-card)",
                    borderColor: "var(--border-default)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>

              <div>
                <label className="text-[10px] font-bold block mb-1" style={{ color: "var(--text-muted)" }}>
                  {lbl("إلى تاريخ", "To Date")}
                </label>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => {
                    setDatePreset("custom");
                    setDateTo(e.target.value);
                  }}
                  className="w-full px-2 py-1.5 rounded-lg border text-xs font-mono"
                  style={{
                    backgroundColor: "var(--bg-card)",
                    borderColor: "var(--border-default)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>

              <div>
                <label className="text-[10px] font-bold block mb-1" style={{ color: "var(--text-muted)" }}>
                  {lbl("أقل راحة يومية (ساعة)", "Min Daily Rest (h)")}
                </label>
                <input
                  type="number"
                  min={10}
                  max={24}
                  value={minRestHours}
                  onChange={(e) => setMinRestHours(Number(e.target.value) || 12)}
                  className="w-full px-2 py-1.5 rounded-lg border text-xs font-mono"
                  style={{
                    backgroundColor: "var(--bg-card)",
                    borderColor: "var(--border-default)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>

              <div>
                <label className="text-[10px] font-bold block mb-1" style={{ color: "var(--text-muted)" }}>
                  {lbl("أقصى أيام عمل متتالية", "Max Consecutive Work")}
                </label>
                <input
                  type="number"
                  min={3}
                  max={6}
                  value={maxConsecutiveWorkDays}
                  onChange={(e) => setMaxConsecutiveWorkDays(Number(e.target.value) || 5)}
                  className="w-full px-2 py-1.5 rounded-lg border text-xs font-mono"
                  style={{
                    backgroundColor: "var(--bg-card)",
                    borderColor: "var(--border-default)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>

              <div>
                <label className="text-[10px] font-bold block mb-1" style={{ color: "var(--text-muted)" }}>
                  {lbl("راحة كل 7 أيام (أيام)", "Min OFF / 7 Days")}
                </label>
                <input
                  type="number"
                  min={1}
                  max={3}
                  value={minOffDaysPer7Days}
                  onChange={(e) => setMinOffDaysPer7Days(Number(e.target.value) || 2)}
                  className="w-full px-2 py-1.5 rounded-lg border text-xs font-mono"
                  style={{
                    backgroundColor: "var(--bg-card)",
                    borderColor: "var(--border-default)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>

              <div>
                <label className="text-[10px] font-bold block mb-1" style={{ color: "var(--text-muted)" }}>
                  {lbl("عدد الاحتياطي يومياً", "Daily Standby Target")}
                </label>
                <input
                  type="number"
                  min={0}
                  max={8}
                  value={dailyStandbyTarget}
                  onChange={(e) => setDailyStandbyTarget(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-2 py-1.5 rounded-lg border text-xs font-mono"
                  style={{
                    backgroundColor: "var(--bg-card)",
                    borderColor: "var(--border-default)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs pt-1">
              <div>
                <label className="text-[10px] font-bold block mb-1" style={{ color: "var(--text-muted)" }}>
                  {lbl("استراتيجية التوزيع", "Distribution Mode")}
                </label>
                <select
                  value={distributionStrategy}
                  onChange={(e) => setDistributionStrategy(e.target.value)}
                  className="w-full px-2 py-1.5 rounded-lg border text-xs"
                  style={{
                    backgroundColor: "var(--bg-card)",
                    borderColor: "var(--border-default)",
                    color: "var(--text-primary)",
                  }}
                >
                  <option value="flights_standby_rest">
                    {lbl(
                      "رحلات + احتياطي + راحة متوازنة (5/2 FTL)",
                      "Flights + Standby + Balanced 5/2 FTL"
                    )}
                  </option>
                  <option value="flights_and_off_only">
                    {lbl(
                      "الرحلات المجدولة + الاحتياطي + الباقي OFF",
                      "Scheduled Flights + Standby + OFF"
                    )}
                  </option>
                </select>
              </div>

              <div>
                <label className="text-[10px] font-bold block mb-1" style={{ color: "var(--text-muted)" }}>
                  {lbl("معيار العدالة في الساعات", "Workload Fairness")}
                </label>
                <select
                  value={balanceMode}
                  onChange={(e) => setBalanceMode(e.target.value)}
                  className="w-full px-2 py-1.5 rounded-lg border text-xs"
                  style={{
                    backgroundColor: "var(--bg-card)",
                    borderColor: "var(--border-default)",
                    color: "var(--text-primary)",
                  }}
                >
                  <option value="fair_hours">
                    {lbl(
                      "الأقل ساعات خدمة (28D/7D EASA Fair)",
                      "Lowest Duty Hours First (28D/7D Fair)"
                    )}
                  </option>
                  <option value="round_robin">
                    {lbl("تدوير متتابع (Round-Robin)", "Round-Robin Staggered Rotation")}
                  </option>
                </select>
              </div>

              <div>
                <label className="text-[10px] font-bold block mb-1" style={{ color: "var(--text-muted)" }}>
                  {lbl("أوقات الاحتياطي (UTC)", "Standby Window (UTC)")}
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="time"
                    value={standbyStartTime}
                    onChange={(e) => setStandbyStartTime(e.target.value)}
                    className="w-full px-2 py-1 rounded-lg border text-xs font-mono"
                    style={{
                      backgroundColor: "var(--bg-card)",
                      borderColor: "var(--border-default)",
                      color: "var(--text-primary)",
                    }}
                  />
                  <input
                    type="time"
                    value={standbyEndTime}
                    onChange={(e) => setStandbyEndTime(e.target.value)}
                    className="w-full px-2 py-1 rounded-lg border text-xs font-mono"
                    style={{
                      backgroundColor: "var(--bg-card)",
                      borderColor: "var(--border-default)",
                      color: "var(--text-primary)",
                    }}
                  />
                </div>
              </div>

              <div>
                <label className="text-[10px] font-bold block mb-1" style={{ color: "var(--text-muted)" }}>
                  {lbl("ساعات واجب الطيران الافتراضية", "Default Flight Duty (UTC)")}
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="time"
                    value={defaultDutyStartTime}
                    onChange={(e) => setDefaultDutyStartTime(e.target.value)}
                    className="w-full px-2 py-1 rounded-lg border text-xs font-mono"
                    style={{
                      backgroundColor: "var(--bg-card)",
                      borderColor: "var(--border-default)",
                      color: "var(--text-primary)",
                    }}
                  />
                  <input
                    type="time"
                    value={defaultDutyEndTime}
                    onChange={(e) => setDefaultDutyEndTime(e.target.value)}
                    className="w-full px-2 py-1 rounded-lg border text-xs font-mono"
                    style={{
                      backgroundColor: "var(--bg-card)",
                      borderColor: "var(--border-default)",
                      color: "var(--text-primary)",
                    }}
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t" style={{ borderColor: "var(--border-default)" }}>
              <label className="flex items-center gap-2 text-xs cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={overwriteExisting}
                  onChange={(e) => setOverwriteExisting(e.target.checked)}
                  className="rounded accent-sky-600"
                />
                <span className="font-semibold">
                  {lbl(
                    "إعادة توزيع الخانات الممتلئة مسبقاً (ما عدا الإجازات تظل محمية)",
                    "Overwrite existing non-leave roster entries in range"
                  )}
                </span>
              </label>

              <span className="text-[11px] font-mono tabular-nums flex items-center gap-1" style={{ color: "var(--text-muted)" }}>
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                {lbl(
                  "سقوف EASA النشطة: 60س/7أيام · 110س/14يوم · 190س/28يوم · 100س طيران/28يوم",
                  "Active EASA Caps: 60h/7d · 110h/14d · 190h/28d · 100h Flight/28d"
                )}
              </span>
            </div>
          </div>

          {/* Preview Stats Bar */}
          {simulation && (
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
              {[
                {
                  label: lbl("إدخالات جديدة", "To Create"),
                  val: simulation.stats.toCreate,
                  tone: "text-emerald-600 dark:text-emerald-400",
                },
                {
                  label: lbl("سيتم تحديثها", "To Update"),
                  val: simulation.stats.toUpdate,
                  tone: "text-sky-600 dark:text-sky-400",
                },
                {
                  label: lbl("رحلات طيران", "Flight Duties"),
                  val: simulation.stats.flightShifts,
                  tone: "text-sky-600 dark:text-sky-400",
                },
                {
                  label: lbl("مناوبات احتياطي", "Standby"),
                  val: simulation.stats.standbyShifts,
                  tone: "text-indigo-600 dark:text-indigo-400",
                },
                {
                  label: lbl("أيام راحة OFF", "Days Off"),
                  val: simulation.stats.offDays,
                  tone: "text-emerald-600 dark:text-emerald-400",
                },
                {
                  label: lbl("إجازات محمية", "Leave Locked"),
                  val: simulation.stats.leaveDays,
                  tone: "text-amber-600 dark:text-amber-400",
                },
                {
                  label: lbl("تنبيهات FTL", "FTL Alerts"),
                  val: simulation.stats.violationsCount,
                  tone:
                    simulation.stats.violationsCount > 0
                      ? "text-rose-600 dark:text-rose-400"
                      : "text-emerald-600 dark:text-emerald-400",
                },
              ].map((s, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border px-2.5 py-2"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-default)",
                  }}
                >
                  <div className="text-[10px] font-bold truncate" style={{ color: "var(--text-muted)" }}>
                    {s.label}
                  </div>
                  <div className={`text-lg font-bold font-mono tabular-nums ${s.tone}`}>
                    {s.val}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Switch Preview Sub-View */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex rounded-lg overflow-hidden border" style={{ borderColor: "var(--border-default)" }}>
              <button
                type="button"
                onClick={() => setPreviewTab("compliance")}
                className="px-3 py-1.5 text-xs font-bold transition"
                style={
                  previewTab === "compliance"
                    ? { backgroundColor: "var(--brand-primary)", color: "#fff" }
                    : { backgroundColor: "var(--bg-app)", color: "var(--text-muted)" }
                }
              >
                {lbl("ملخص الامتثال وساعات EASA", "EASA FTL Compliance Summary")}
              </button>
              <button
                type="button"
                onClick={() => setPreviewTab("matrix")}
                className="px-3 py-1.5 text-xs font-bold transition"
                style={
                  previewTab === "matrix"
                    ? { backgroundColor: "var(--brand-primary)", color: "#fff" }
                    : { backgroundColor: "var(--bg-app)", color: "var(--text-muted)" }
                }
              >
                {lbl(
                  `معاينة الجدول اليومي (${simulation?.dates?.length || 0} يوم)`,
                  `Day-by-Day Preview (${simulation?.dates?.length || 0}d)`
                )}
              </button>
            </div>

            <span className="text-[11px] font-mono tabular-nums" style={{ color: "var(--text-muted)" }}>
              {dateFrom} → {dateTo}
            </span>
          </div>

          {/* Preview Tab 1: Compliance Summary */}
          {previewTab === "compliance" && simulation && (
            <div
              className="rounded-xl border overflow-x-auto"
              style={{ borderColor: "var(--border-default)" }}
            >
              <table className="w-full text-xs">
                <thead
                  className="border-b"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-default)",
                  }}
                >
                  <tr>
                    <th className="px-3 py-2 text-start font-bold">{lbl("عضو الطاقم", "Crew Member")}</th>
                    <th className="px-2 py-2 text-center font-bold">{lbl("طيران", "FLT")}</th>
                    <th className="px-2 py-2 text-center font-bold">{lbl("احتياطي", "SBY")}</th>
                    <th className="px-2 py-2 text-center font-bold">{lbl("راحة", "OFF")}</th>
                    <th className="px-2 py-2 text-center font-bold">{lbl("إجازة", "LVE")}</th>
                    <th className="px-2 py-2 text-center font-bold font-mono">7D / 60h</th>
                    <th className="px-2 py-2 text-center font-bold font-mono">14D / 110h</th>
                    <th className="px-2 py-2 text-center font-bold font-mono">28D / 190h</th>
                    <th className="px-3 py-2 text-start font-bold">{lbl("حالة اللوائح", "EASA Status")}</th>
                  </tr>
                </thead>
                <tbody>
                  {simulation.crewSummaries.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="p-6 text-center" style={{ color: "var(--text-muted)" }}>
                        {lbl("لا يوجد أفراد طاقم متاحون للتوزيع", "No eligible crew in active group")}
                      </td>
                    </tr>
                  ) : (
                    simulation.crewSummaries.map((cs) => (
                      <tr
                        key={cs.crewId}
                        className="border-b hover:bg-slate-500/5"
                        style={{ borderColor: "var(--border-default)" }}
                      >
                        <td className="px-3 py-2">
                          <div className="font-bold">{cs.fullName}</div>
                          <div className="text-[10px] font-mono" style={{ color: "var(--text-muted)" }}>
                            {cs.empNo || "—"} · {cs.role}
                          </div>
                        </td>
                        <td className="px-2 py-2 text-center font-mono tabular-nums font-bold text-sky-600 dark:text-sky-400">
                          {cs.flightDays}
                        </td>
                        <td className="px-2 py-2 text-center font-mono tabular-nums font-bold text-indigo-600 dark:text-indigo-400">
                          {cs.standbyDays}
                        </td>
                        <td className="px-2 py-2 text-center font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                          {cs.offDays}
                        </td>
                        <td className="px-2 py-2 text-center font-mono tabular-nums text-amber-600 dark:text-amber-400">
                          {cs.leaveDays}
                        </td>
                        <td className="px-2 py-2 text-center font-mono tabular-nums">
                          {cs.afterDuty7h}h
                        </td>
                        <td className="px-2 py-2 text-center font-mono tabular-nums">
                          {cs.afterDuty14h}h
                        </td>
                        <td className="px-2 py-2 text-center font-mono tabular-nums">
                          {cs.afterDuty28h}h
                        </td>
                        <td className="px-3 py-2">
                          {cs.complianceOk ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              {lbl("متوافق EASA", "Compliant")}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 dark:text-rose-400">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              {cs.warnings.join(" · ")}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* Preview Tab 2: Day-by-Day Matrix */}
          {previewTab === "matrix" && simulation && (
            <div
              className="rounded-xl border overflow-x-auto"
              style={{ borderColor: "var(--border-default)" }}
            >
              <table className="w-full text-[11px]">
                <thead
                  className="border-b"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-default)",
                  }}
                >
                  <tr>
                    <th className="px-3 py-2 text-start font-bold sticky start-0 z-10 min-w-[150px]" style={{ backgroundColor: "var(--bg-app)" }}>
                      {lbl("الطاقم", "Crew")}
                    </th>
                    {simulation.dates.map((d) => (
                      <th key={d} className="px-2 py-2 text-center font-mono border-s min-w-[72px]" style={{ borderColor: "var(--border-default)" }}>
                        {d.slice(5)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {simulation.crewSummaries.map((cs) => (
                    <tr
                      key={cs.crewId}
                      className="border-b"
                      style={{ borderColor: "var(--border-default)" }}
                    >
                      <td className="px-3 py-1.5 font-bold sticky start-0 z-10 border-e truncate" style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}>
                        {cs.fullName}
                      </td>
                      {simulation.dates.map((d) => {
                        const cell = entryLookup.get(`${cs.crewId}|${d}`);
                        const rt = cell ? ROSTER_TYPES[cell.type] : null;
                        return (
                          <td
                            key={d}
                            className="p-1 border-s text-center"
                            style={{ borderColor: "var(--border-default)" }}
                            title={
                              cell
                                ? `${cell.type} · ${cell.ftlNote || cell.notes || ""}${cell.startTime ? ` (${cell.startTime}-${cell.endTime})` : ""}`
                                : ""
                            }
                          >
                            {cell ? (
                              <div
                                className={`px-1 py-1 rounded border text-[10px] font-bold font-mono ${rt?.color || ""}`}
                              >
                                {cell.type.slice(0, 3)}
                                {cell.action !== "keep" && (
                                  <span className="ms-0.5 text-[9px] opacity-75">
                                    {cell.action === "create" ? "+" : "*"}
                                  </span>
                                )}
                              </div>
                            ) : (
                              "—"
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className="px-4 py-3 border-t flex flex-wrap items-center justify-between gap-2 shrink-0"
          style={{ borderColor: "var(--border-default)" }}
        >
          <div className="text-xs flex items-center gap-2" style={{ color: "var(--text-muted)" }}>
            {saving ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-sky-500" />
                <span className="font-mono tabular-nums font-bold">
                  {lbl(
                    `جاري حفظ الروستر... ${saveProgress.done} / ${saveProgress.total}`,
                    `Saving roster... ${saveProgress.done} / ${saveProgress.total}`
                  )}
                </span>
              </>
            ) : (
              <>
                <CalendarDays className="w-3.5 h-3.5 text-sky-500" />
                <span>
                  {lbl(
                    `إجمالي التغييرات الجاهزة للحفظ: ${changesCount} خانة`,
                    `Ready to save: ${changesCount} entries`
                  )}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="px-4 py-2 rounded-lg border text-xs font-semibold transition disabled:opacity-50"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "var(--border-default)",
                color: "var(--text-primary)",
              }}
            >
              {lbl("إلغاء", "Cancel")}
            </button>
            <button
              type="button"
              disabled={saving || changesCount === 0}
              onClick={handleApplyAndSave}
              className="px-4 py-2 rounded-lg text-xs font-bold text-white shadow-sm flex items-center gap-1.5 transition hover:opacity-90 disabled:opacity-50 whitespace-nowrap"
              style={{ backgroundColor: "var(--brand-primary)" }}
            >
              <Save className="w-3.5 h-3.5" />
              <span>
                {lbl(
                  `اعتماد وحفظ التوزيع (${changesCount})`,
                  `Apply & Save Roster (${changesCount})`
                )}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default AutoRosterModal;
