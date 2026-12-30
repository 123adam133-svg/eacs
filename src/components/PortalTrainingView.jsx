/* ═══════════════════════════════════════════════════════════
 * PORTAL TRAINING VIEW — داشبورد التدريب والمهام داخل بوابة الطاقم
 * Clean, mobile-friendly Training dashboard showing upcoming
 * tasks/renewals + seamless toggle into the full TrainingModule.
 * ═══════════════════════════════════════════════════════════ */
import React, { useMemo, useState } from "react";
import {
  GraduationCap,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ListTodo,
  Maximize2,
  LayoutGrid,
  Search,
} from "lucide-react";
import { useBiText } from "../contexts";
import { TrainingModule } from "../modules/TrainingModule";

const daysUntil = (dateStr) => {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return null;
  return Math.ceil((d.getTime() - Date.now()) / 86400000);
};

export function PortalTrainingView({
  crew = [],
  training = [],
  setTraining,
  flights = [],
  fleet = [],
  camoList = [],
  melList = [],
  users = [],
  roles = [],
  leave = [],
  roster = [],
  standby = [],
  auditLogs = [],
  loginHistory = [],
  settings = {},
  onRefresh,
  user,
  THEME,
}) {
  const lbl = useBiText();
  const [viewMode, setViewMode] = useState("summary"); // summary | full
  const [filter, setFilter] = useState("ALL"); // ALL | OVERDUE | SOON | VALID
  const [search, setSearch] = useState("");

  const crewMap = useMemo(() => {
    const m = new Map();
    (Array.isArray(crew) ? crew : []).forEach((c) => {
      if (c?.id) m.set(String(c.id), c.name || c.fullName || c.code || "Crew");
    });
    return m;
  }, [crew]);

  const statsAndTasks = useMemo(() => {
    const list = Array.isArray(training) ? training : [];
    const normalized = list.map((tr) => {
      const due = tr?.expiryDate || tr?.dueDate || tr?.nextDue || "";
      const days = daysUntil(due);
      const status =
        days !== null && days < 0
          ? "OVERDUE"
          : days !== null && days <= 60
          ? "SOON"
          : "VALID";
      const crewName =
        tr?.crewName ||
        crewMap.get(String(tr?.crewId)) ||
        tr?.employeeName ||
        lbl("عضو طاقم", "Crew Member");
      const course =
        tr?.course || tr?.courseName || tr?.title || tr?.type || lbl("دورة تدريبية", "Training");
      return { ...tr, _due: due, _days: days, _status: status, _crewName: crewName, _course: course };
    });

    const overdue = normalized.filter((x) => x._status === "OVERDUE").length;
    const soon = normalized.filter((x) => x._status === "SOON").length;
    const valid = normalized.filter((x) => x._status === "VALID").length;
    const total = normalized.length;
    const q = search.trim().toLowerCase();

    const filtered = normalized
      .filter((x) => filter === "ALL" || x._status === filter)
      .filter((x) => {
        if (!q) return true;
        return `${x._crewName} ${x._course} ${x._due}`.toLowerCase().includes(q);
      })
      .sort((a, b) => (a._days ?? 99999) - (b._days ?? 99999));

    return { total, overdue, soon, valid, filtered };
  }, [training, crewMap, filter, search, lbl]);

  const cBg = THEME?.card || "var(--bg-card)";
  const sBg = THEME?.surfaceSubtle || "var(--bg-app)";
  const bdr = THEME?.borderLight || "var(--border-default)";
  const txt = THEME?.text || "var(--text-primary)";
  const muted = THEME?.textMuted || "var(--text-muted)";

  return (
    <div className="space-y-3">
      {/* Compact Header Switcher */}
      <div
        className="rounded-xl border p-2.5 sm:p-3 flex flex-wrap items-center justify-between gap-2"
        style={{ backgroundColor: cBg, borderColor: bdr }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-white"
            style={{ background: THEME?.gradient || "var(--brand-gradient)" }}
          >
            <GraduationCap className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold truncate" style={{ color: txt }}>
              {lbl("التدريب والمهام", "Training & Tasks")}
            </h3>
            <p className="text-[10.5px] truncate" style={{ color: muted }}>
              {lbl("متابعة الدورات المستحقة والمهام التدريبية", "Upcoming courses & training tasks")}
            </p>
          </div>
        </div>

        <div className="inline-flex items-center p-0.5 rounded-lg border gap-0.5" style={{ backgroundColor: sBg, borderColor: bdr }}>
          <button
            type="button"
            onClick={() => setViewMode("summary")}
            className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
              viewMode === "summary" ? "bg-[#16325c] text-white" : ""
            }`}
            style={viewMode === "summary" ? undefined : { color: muted }}
          >
            <LayoutGrid className="w-3 h-3" />
            <span>{lbl("ملخص المهام", "Tasks")}</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode("full")}
            className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
              viewMode === "full" ? "bg-[#16325c] text-white" : ""
            }`}
            style={viewMode === "full" ? undefined : { color: muted }}
          >
            <Maximize2 className="w-3 h-3" />
            <span>{lbl("قسم التدريب الكامل", "Full Training")}</span>
          </button>
        </div>
      </div>

      {viewMode === "full" ? (
        <TrainingModule
          crew={crew}
          training={training}
          setTraining={setTraining}
          flights={flights}
          fleet={fleet}
          camoList={camoList}
          melList={melList}
          users={users}
          roles={roles}
          leave={leave}
          roster={roster}
          standby={standby}
          auditLogs={auditLogs}
          loginHistory={loginHistory}
          settings={settings}
          onRefresh={onRefresh}
          user={user}
        />
      ) : (
        <div className="space-y-3">
          {/* Clickable KPI Filter Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              { id: "ALL", label: lbl("إجمالي الدورات", "Total Courses"), val: statsAndTasks.total, icon: ListTodo, color: txt },
              { id: "VALID", label: lbl("سارية", "Valid"), val: statsAndTasks.valid, icon: CheckCircle2, color: "#059669" },
              { id: "SOON", label: lbl("مستحقة قريباً", "Due Soon"), val: statsAndTasks.soon, icon: Clock, color: "#d97706" },
              { id: "OVERDUE", label: lbl("متأخرة", "Overdue"), val: statsAndTasks.overdue, icon: AlertTriangle, color: "#e11d48" },
            ].map((k) => {
              const Icon = k.icon;
              const active = filter === k.id;
              return (
                <button
                  key={k.id}
                  type="button"
                  onClick={() => setFilter(k.id)}
                  className={`rounded-xl border p-3 text-start transition cursor-pointer space-y-1 ${
                    active ? "ring-2 ring-sky-500 border-sky-500" : "hover:bg-black/5 dark:hover:bg-white/5"
                  }`}
                  style={{
                    backgroundColor: active ? "rgba(2,132,199,0.08)" : cBg,
                    borderColor: active ? "#0284c7" : bdr,
                  }}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10.5px] font-semibold truncate" style={{ color: muted }}>
                      {k.label}
                    </span>
                    <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: k.color }} />
                  </div>
                  <div className="text-xl font-black font-mono tabular-nums" style={{ color: k.color }}>
                    {k.val}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Search & Task List */}
          <div
            className="rounded-xl border p-3 space-y-2.5"
            style={{ backgroundColor: cBg, borderColor: bdr }}
          >
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute start-2.5 top-1/2 -translate-y-1/2 opacity-45" style={{ color: muted }} />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={lbl("بحث بالاسم أو الدورة أو التاريخ...", "Search crew, course, or date...")}
                className="w-full ps-8 pe-3 py-2 rounded-lg border text-xs outline-none"
                style={{ backgroundColor: sBg, borderColor: bdr, color: txt }}
              />
            </div>

            {statsAndTasks.filtered.length === 0 ? (
              <div className="py-8 text-center text-xs" style={{ color: muted }}>
                {lbl("لا توجد مهام أو دورات مطابقة", "No matching training records")}
              </div>
            ) : (
              <div className="space-y-1.5 max-h-[480px] overflow-y-auto">
                {statsAndTasks.filtered.slice(0, 50).map((t, idx) => {
                  const badgeCls =
                    t._status === "OVERDUE"
                      ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                      : t._status === "SOON"
                      ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                      : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300";
                  const badgeTxt =
                    t._status === "OVERDUE"
                      ? lbl(`متأخرة ${Math.abs(t._days)}ي`, `-${Math.abs(t._days)}d`)
                      : t._status === "SOON"
                      ? lbl(`خلال ${t._days}ي`, `${t._days}d left`)
                      : lbl("سارية", "Valid");
                  return (
                    <div
                      key={t.id || idx}
                      className="p-2.5 rounded-lg border flex items-center justify-between gap-2"
                      style={{ backgroundColor: sBg, borderColor: bdr }}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold truncate" style={{ color: txt }}>
                          {t._course}
                        </div>
                        <div className="text-[10.5px] truncate" style={{ color: muted }}>
                          {t._crewName} {t._due ? `· ${String(t._due).slice(0, 10)}` : ""}
                        </div>
                      </div>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md font-mono shrink-0 ${badgeCls}`}>
                        {badgeTxt}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default PortalTrainingView;
