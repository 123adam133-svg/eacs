import React, { useEffect, useMemo, useRef } from "react";
import { AlertTriangle, CheckCircle2, ShieldCheck, ArrowRightLeft } from "lucide-react";
import { normalizeReg } from "../utils/fleetCamoSync";
import { useBiText } from "../contexts";

export function IntegrityDashboard({ fleet = [], camoList = [], syncAll }) {
  const lbl = useBiText();
  const autoFixedRef = useRef(false);

  const discrepancies = useMemo(() => {
    const fleetMap = new Map(fleet.map((f) => [normalizeReg(f.reg), f]));
    const camoMap = new Map(camoList.map((c) => [normalizeReg(c.reg), c]));

    const issues = [];
    const allRegs = new Set([...fleetMap.keys(), ...camoMap.keys()]);

    allRegs.forEach((reg) => {
      const f = fleetMap.get(reg);
      const c = camoMap.get(reg);

      if (!f) {
        issues.push({
          reg,
          type: "MISSING_FLEET",
          severity: "warning",
          msg: lbl(
            "الطائرة مسجلة في سجلات صيانة CAMO ولكنها غير موجودة في قائمة الأسطول الرئيسية",
            "Aircraft exists in CAMO records but is missing from Fleet Master List"
          ),
        });
      } else if (!c) {
        issues.push({
          reg,
          type: "MISSING_CAMO",
          severity: "warning",
          msg: lbl(
            "الطائرة موجودة في قائمة الأسطول ولكنها مفقودة من سجلات CAMO",
            "Aircraft exists in Fleet List but is missing from CAMO records"
          ),
        });
      } else {
        if (f.type && c.type && f.type !== c.type) {
          issues.push({
            reg,
            type: "MISMATCH_TYPE",
            severity: "error",
            msg: lbl(
              `اختلاف في الطراز: الأسطول (${f.type}) مقابل CAMO (${c.type})`,
              `Type mismatch: Fleet (${f.type}) vs CAMO (${c.type})`
            ),
          });
        }
        if (f.tah !== undefined && c.tah !== undefined && f.tah !== c.tah) {
          issues.push({
            reg,
            type: "MISMATCH_TAH",
            severity: "info",
            msg: lbl(
              `اختلاف في ساعات الطائرة TAH: الأسطول (${f.tah}) مقابل CAMO (${c.tah})`,
              `TAH mismatch: Fleet (${f.tah}) vs CAMO (${c.tah})`
            ),
          });
        }
        if (f.tac !== undefined && c.tac !== undefined && f.tac !== c.tac) {
          issues.push({
            reg,
            type: "MISMATCH_TAC",
            severity: "info",
            msg: lbl(
              `اختلاف في دورات الطائرة TAC: الأسطول (${f.tac}) مقابل CAMO (${c.tac})`,
              `TAC mismatch: Fleet (${f.tac}) vs CAMO (${c.tac})`
            ),
          });
        }
        if (f.status && c.status && f.status !== c.status) {
          issues.push({
            reg,
            type: "MISMATCH_STATUS",
            severity: "warning",
            msg: lbl(
              `اختلاف في الحالة التشغيلية: الأسطول (${f.status}) مقابل CAMO (${c.status})`,
              `Status mismatch: Fleet (${f.status}) vs CAMO (${c.status})`
            ),
          });
        }
      }
    });
    return issues;
  }, [fleet, camoList]);

  useEffect(() => {
    if (!autoFixedRef.current && discrepancies.length > 0 && typeof syncAll === "function") {
      autoFixedRef.current = true;
      Promise.resolve(syncAll()).catch(() => {});
    }
  }, [discrepancies.length, syncAll]);

  return (
    <div className="space-y-3">
      <div
        className="p-3 rounded-lg border shadow-sm"
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border-default)",
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3
              className="text-sm font-bold flex items-center gap-1.5"
              style={{ color: "var(--text-primary)" }}
            >
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              <span>{lbl("لوحة سلامة ومطابقة البيانات", "Data Integrity & Linking")}</span>
            </h3>
            <p className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
              {lbl(
                "مطابقة وربط تلقائي مستمر بين قائمة الأسطول الرئيسية (Fleet) وسجلات الصيانة (CAMO).",
                "Continuous automatic linking between Fleet Master List and CAMO airworthiness records."
              )}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mb-3">
          <div className="p-2.5 rounded-lg border" style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}>
            <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>{lbl("إجمالي الطائرات المقارنة", "Total Aircraft")}</div>
            <div className="text-base font-bold font-mono mt-0.5" style={{ color: "var(--text-primary)" }}>
              {new Set([...fleet.map((f) => normalizeReg(f.reg)), ...camoList.map((c) => normalizeReg(c.reg))]).size}
            </div>
          </div>
          <div className="p-2.5 rounded-lg border" style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}>
            <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>{lbl("حالة التطابق", "Integrity Status")}</div>
            <div className={`text-base font-bold font-mono mt-0.5 ${discrepancies.length === 0 ? "text-emerald-500" : "text-amber-500"}`}>
              {discrepancies.length === 0 ? lbl("100% متطابق", "100% Matched") : lbl(`${discrepancies.length} قيد المعالجة`, `${discrepancies.length} reconciling`)}
            </div>
          </div>
          <div className="p-2.5 rounded-lg border" style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}>
            <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>{lbl("الربط ثنائي الاتجاه", "Two-Way Link")}</div>
            <div className="text-xs font-bold text-emerald-500 mt-1 flex items-center gap-1">
              <ArrowRightLeft className="w-3.5 h-3.5" /> {lbl("تلقائي ونشط", "Automatic & Active")}
            </div>
          </div>
        </div>

        {discrepancies.length === 0 ? (
          <div
            className="flex items-center gap-2.5 p-3 rounded-lg border text-emerald-600 dark:text-emerald-400 font-bold text-xs"
            style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
          >
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            <div>
              <div>{lbl("جميع بيانات الأسطول وسجلات CAMO مترابطة ومتطابقة تماماً.", "All Fleet & CAMO records are automatically linked and consistent.")}</div>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            {discrepancies.map((d, i) => (
              <div
                key={i}
                className="flex items-start gap-2.5 p-2.5 rounded-lg border"
                style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
              >
                <div className="w-6 h-6 rounded-md bg-amber-500/15 text-amber-500 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <AlertTriangle className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-xs" style={{ color: "var(--text-primary)" }}>
                      {d.reg}
                    </span>
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-500/15 text-rose-500">
                      {d.type}
                    </span>
                  </div>
                  <div className="text-[11px] mt-0.5 leading-snug" style={{ color: "var(--text-muted)" }}>
                    {d.msg}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default IntegrityDashboard;
