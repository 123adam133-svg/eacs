/* ═══════════════════════════════════════════════════════════
 * UPDATE HISTORY MODAL — Flight-Style Timeline Audit Viewer
 * Matches TripHistoryModal timeline layout & lime-highlighted diffs
 * for Crew, Aircraft (Fleet/CAMO), Users, and Manuals records.
 * ═══════════════════════════════════════════════════════════ */
import React, { useMemo, useState } from "react";
import { X, History, ChevronUp, ChevronDown, FileText, ArrowRight } from "lucide-react";
import { useBiText, useLangMode } from "../contexts";
import { normalizeUpdateHistory } from "../utils/updateHistory";

const MONTHS_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function formatTimelineStamp(isoTs, tzMode) {
  const d = new Date(isoTs || Date.now());
  if (Number.isNaN(d.getTime())) {
    return { dateLine: "—", timeLine: "—" };
  }

  if (tzMode === "LT") {
    const day = String(d.getDate()).padStart(2, "0");
    const mon = MONTHS_SHORT[d.getMonth()] || "";
    const yr = d.getFullYear();
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    const ss = String(d.getSeconds()).padStart(2, "0");
    return {
      dateLine: `${day} ${mon} ${yr}`,
      timeLine: `${hh}:${mm}:${ss} LT`,
    };
  }

  const day = String(d.getUTCDate()).padStart(2, "0");
  const mon = MONTHS_SHORT[d.getUTCMonth()] || "";
  const yr = d.getUTCFullYear();
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  const ss = String(d.getUTCSeconds()).padStart(2, "0");
  return {
    dateLine: `${day} ${mon} ${yr}`,
    timeLine: `${hh}:${mm}:${ss} Z`,
  };
}

export function UpdateHistoryModal({
  open,
  onClose,
  title = "",
  subtitle = "",
  record = null,
}) {
  const lbl = useBiText();
  const langMode = useLangMode();
  const [tzMode, setTzMode] = useState("UTC"); // "UTC" | "LT"
  const [collapsedMap, setCollapsedMap] = useState({});

  const history = useMemo(
    () => normalizeUpdateHistory(record?.updateHistory),
    [record?.updateHistory]
  );

  const entries = useMemo(() => {
    const sorted = [...history].sort(
      (a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime()
    );
    if (sorted.length > 0) return sorted;

    if (record && (record.lastUpdatedBy || record.lastUpdatedAt || record.lastUpdated)) {
      return [
        {
          id: "current_baseline",
          timestamp: record.lastUpdatedAt || record.lastUpdated || new Date().toISOString(),
          actionType: "CURRENT",
          updatedByName: record.lastUpdatedBy || "System",
          updatedByUsername: record.lastUpdatedByUsername || "",
          sourceModule: record.lastUpdatedSource || "",
          noteAr: "الحالة الحالية المسجلة في السجل — سيتم عرض كافة التعديلات القادمة هنا.",
          noteEn: "Current recorded state — upcoming updates and field diffs will appear here.",
          changes: [],
        },
      ];
    }

    return [];
  }, [history, record]);

  if (!open) return null;

  const toggleCard = (id) => {
    setCollapsedMap((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const displayName =
    subtitle ||
    record?.fullName ||
    record?.reg ||
    (record?.code ? `${record.code}${record.title_en ? ` — ${record.title_en}` : ""}` : "") ||
    "";

  const headerTitle =
    title || lbl("سجل التحديثات والبيانات", "Update History");

  return (
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center p-3 md:p-6 bg-black/55 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        dir="ltr"
        className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-md overflow-hidden shadow-2xl border bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Bar matching TripHistoryModal */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-white dark:bg-slate-900">
          <div className="flex items-center gap-2 min-w-0">
            <History className="w-4 h-4 text-sky-600 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 truncate">
                {headerTitle}
                {displayName && !headerTitle.includes(displayName) ? `: ${displayName}` : ""}
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden sm:inline-flex px-2 py-0.5 rounded bg-sky-500/12 text-sky-600 dark:text-sky-400 text-[11px] font-bold font-mono tabular-nums">
              {history.length} {lbl("تحديث", "Updates")}
            </span>

            {/* UTC | LT switcher */}
            <div className="inline-flex rounded overflow-hidden border border-slate-300 dark:border-slate-700 text-[11px] font-bold">
              {[
                { id: "UTC", label: "UTC" },
                { id: "LT", label: "LT" },
              ].map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setTzMode(btn.id)}
                  className={`px-2.5 py-1 transition cursor-pointer ${
                    tzMode === btn.id
                      ? "bg-sky-500 text-white"
                      : "bg-slate-400/80 dark:bg-slate-700 text-white hover:bg-slate-500"
                  }`}
                >
                  {btn.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition cursor-pointer"
              title={lbl("إغلاق", "Close")}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Vertical Timeline */}
        <div className="flex-1 overflow-y-auto px-5 py-4 bg-white dark:bg-slate-950">
          {entries.length === 0 ? (
            <div className="text-center py-12 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 text-slate-500 dark:text-slate-400">
              <History className="w-10 h-10 mx-auto mb-2 opacity-35" />
              <div className="text-xs font-semibold px-4" dir="auto">
                {lbl(
                  "لا توجد تحديثات مسجلة بعد — سيتم تسجيل أي تحديث جديد مع اسم المستخدم والتفاصيل تلقائياً.",
                  "No update history recorded yet — future updates will automatically log the actor and changed fields."
                )}
              </div>
            </div>
          ) : (
            <div className="relative space-y-4">
              {/* Vertical continuous line aligned with timeline dot */}
              <div
                className="absolute top-2 bottom-2 w-px bg-slate-200 dark:bg-slate-800"
                style={{ left: "105px" }}
              />

              {entries.map((entry, idx) => {
                const entryId = entry.id || `${entry.timestamp || "ts"}_${idx}`;
                const stamp = formatTimelineStamp(entry.timestamp, tzMode);
                const isCollapsed = Boolean(collapsedMap[entryId]);
                const changes = Array.isArray(entry.changes) ? entry.changes : [];
                const actionUpper = String(entry.actionType || "UPDATE").toUpperCase();
                const actorDisplay = String(entry.updatedByName || "SYSTEM").toUpperCase();

                return (
                  <div key={entryId} className="relative flex items-start gap-4">
                    {/* Date & Time Stamp */}
                    <div className="w-[92px] text-right shrink-0 pt-2 text-[11px] leading-tight text-slate-600 dark:text-slate-400 font-medium tabular-nums">
                      <div>{stamp.dateLine}</div>
                      <div className="mt-0.5">{stamp.timeLine}</div>
                    </div>

                    {/* Timeline Dot */}
                    <div className="relative z-10 pt-3 shrink-0">
                      <div className="w-2.5 h-2.5 rounded-full bg-slate-700 dark:bg-sky-400 ring-4 ring-white dark:ring-slate-950" />
                    </div>

                    {/* Revision Card */}
                    <div className="flex-1 min-w-0 border border-slate-200 dark:border-slate-800 rounded-[3px] bg-white dark:bg-slate-900 shadow-2xs">
                      <button
                        type="button"
                        onClick={() => toggleCard(entryId)}
                        className="w-full px-4 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition cursor-pointer"
                      >
                        <div className="flex items-center gap-2 flex-wrap min-w-0">
                          <span className="font-bold text-xs tracking-wide text-slate-800 dark:text-slate-100 truncate">
                            {actorDisplay}
                          </span>
                          {entry.updatedByUsername && (
                            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                              @{entry.updatedByUsername}
                            </span>
                          )}
                          <span
                            className={`text-[9.5px] px-1.5 py-0.5 rounded font-bold uppercase ${
                              actionUpper === "CREATE"
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                : actionUpper === "DELETE"
                                ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                                : actionUpper === "CURRENT"
                                ? "bg-slate-500/15 text-slate-700 dark:text-slate-300"
                                : "bg-sky-500/12 text-sky-700 dark:text-sky-300"
                            }`}
                          >
                            {actionUpper}
                          </span>
                          {entry.updatedByRole && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded font-semibold bg-indigo-500/10 text-indigo-700 dark:text-indigo-300">
                              {entry.updatedByRole}
                            </span>
                          )}
                          {entry.sourceModule && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                              {entry.sourceModule}
                            </span>
                          )}
                        </div>
                        {isCollapsed ? (
                          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                        ) : (
                          <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                      </button>

                      {!isCollapsed && (
                        <div className="px-4 pb-3.5 pt-0.5 text-[12px] leading-relaxed text-slate-700 dark:text-slate-300 space-y-2 border-t border-slate-100 dark:border-slate-800/80">
                          {(entry.reason || entry.noteAr || entry.noteEn) && (
                            <div
                              dir="auto"
                              className="mt-2 px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-800/60 text-[11.5px] flex items-start gap-1.5 text-slate-700 dark:text-slate-200"
                            >
                              <FileText className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                              <div>
                                {entry.reason ? (
                                  <span className="font-semibold">
                                    {lbl("السبب:", "Reason:")} {entry.reason}
                                  </span>
                                ) : (
                                  <span>
                                    {langMode === "ar"
                                      ? entry.noteAr || entry.noteEn
                                      : entry.noteEn || entry.noteAr}
                                  </span>
                                )}
                              </div>
                            </div>
                          )}

                          {changes.length > 0 ? (
                            <div className="mt-2 space-y-1.5">
                              {changes.map((ch, cIdx) => {
                                const fieldLabel =
                                  langMode === "ar"
                                    ? ch.labelAr || ch.labelEn || ch.key
                                    : ch.labelEn || ch.labelAr || ch.key;
                                return (
                                  <div
                                    key={`${ch.key || "f"}_${cIdx}`}
                                    dir="auto"
                                    className="flex flex-wrap items-baseline gap-x-2 gap-y-1 py-1 border-b last:border-b-0 border-dashed border-slate-200 dark:border-slate-800 text-[12px]"
                                  >
                                    <span className="font-semibold text-slate-800 dark:text-slate-200 shrink-0">
                                      {fieldLabel}:
                                    </span>
                                    <span className="font-mono text-[11.5px] text-slate-500 dark:text-slate-400 line-through decoration-rose-400/70 break-all">
                                      {ch.oldVal || "—"}
                                    </span>
                                    <ArrowRight className="w-3 h-3 text-slate-400 shrink-0 self-center" />
                                    <span className="bg-lime-300 text-slate-950 font-semibold px-1.5 py-0.2 rounded-[2px] font-mono text-[11.5px] break-all">
                                      {ch.newVal || "—"}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            !entry.reason &&
                            !entry.noteAr &&
                            !entry.noteEn && (
                              <div className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                                {actionUpper === "CREATE"
                                  ? lbl("تم إنشاء السجل الأولي", "Initial record created")
                                  : lbl("تم تسجيل التحديث بدون تغييرات حقلية", "Update logged without field diffs")}
                              </div>
                            )
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default UpdateHistoryModal;
