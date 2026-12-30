/* ═══════════════════════════════════════════════════════════
 * PORTAL QUALITY VIEW — الجودة والامتثال (QMS/CMS) داخل بوابة الطاقم
 * Renders the new ICAO/EASA/IOSA ComplianceModule by default,
 * with a clean toggle to open the full QualityDashboardModule
 * (customizable dashboards, legacy audits, compliance matrix).
 * ═══════════════════════════════════════════════════════════ */
import React, { useState } from "react";
import { ShieldCheck, LayoutGrid, Maximize2 } from "lucide-react";
import { useBiText } from "../contexts";
import { QualityDashboardModule } from "../modules/QualityDashboardModule";
import { ComplianceModule } from "./compliance/ComplianceModule";

export function PortalQualityView({
  flights = [],
  crew = [],
  fleet = [],
  camoList = [],
  melList = [],
  users = [],
  roles = [],
  leave = [],
  roster = [],
  standby = [],
  training = [],
  auditLogs = [],
  loginHistory = [],
  settings = {},
  onRefresh,
  THEME,
}) {
  const lbl = useBiText();
  const [viewMode, setViewMode] = useState("compliance"); // compliance | full

  const cBg = THEME?.card || "var(--bg-card)";
  const sBg = THEME?.surfaceSubtle || "var(--bg-app)";
  const bdr = THEME?.borderLight || "var(--border-default)";
  const muted = THEME?.textMuted || "var(--text-muted)";

  return (
    <div className="space-y-3">
      {/* Switcher */}
      <div
        className="rounded-xl border p-2 flex flex-wrap items-center justify-between gap-2"
        style={{ backgroundColor: cBg, borderColor: bdr }}
      >
        <div className="flex items-center gap-2 text-xs font-bold px-1" style={{ color: THEME?.text || "var(--text-primary)" }}>
          <ShieldCheck className="w-4 h-4 text-sky-500 shrink-0" />
          <span>{lbl("الجودة والامتثال", "Quality & Compliance")}</span>
        </div>

        <div
          className="inline-flex items-center p-0.5 rounded-lg border gap-0.5"
          style={{ backgroundColor: sBg, borderColor: bdr }}
        >
          <button
            type="button"
            onClick={() => setViewMode("compliance")}
            className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
              viewMode === "compliance" ? "bg-[#16325c] text-white" : ""
            }`}
            style={viewMode === "compliance" ? undefined : { color: muted }}
          >
            <LayoutGrid className="w-3 h-3" />
            <span>{lbl("منظومة QMS/CMS", "QMS/CMS")}</span>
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
            <span>{lbl("المصفوفة والداشبورد", "Matrix & Dashboards")}</span>
          </button>
        </div>
      </div>

      {viewMode === "full" ? (
        <QualityDashboardModule
          flights={flights}
          crew={crew}
          fleet={fleet}
          camoList={camoList}
          melList={melList}
          users={users}
          roles={roles}
          leave={leave}
          roster={roster}
          standby={standby}
          training={training}
          auditLogs={auditLogs}
          loginHistory={loginHistory}
          settings={settings}
          onRefresh={onRefresh}
        />
      ) : (
        <ComplianceModule users={users} />
      )}
    </div>
  );
}

export default PortalQualityView;
