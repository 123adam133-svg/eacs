/* ═══════════════════════════════════════════════════════════
 * EXECUTIVE DASHBOARD — View-Only Operational Display
 * Displays named dashboards configured & named exclusively inside
 * System Settings -> Dashboards & Layout.
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useEffect, useMemo, useCallback } from "react";
import { Layers } from "lucide-react";

import { useT, useBiText, useLangMode } from "../contexts/LangContext";
import { useAuth } from "../contexts/AuthContext";
import { can as checkPerm } from "../config/permissions";
import { manualsAPI, cateringOrdersAPI } from "../api";

import {
  WIDGETS_BY_ID,
  canUserSeeWidget,
} from "../dashboard/widgetRegistry";
import {
  useNamedDashboards,
  sanitizeNamedWidgetList,
} from "../dashboard/useNamedDashboards";
import { NamedDashboardBar } from "../dashboard/NamedDashboardBar";
import { SortableWidgetCard } from "../dashboard/SortableWidgetCard";

export function Dashboard({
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
  syncStatus = "idle",
  onRefresh,
  setTab,
  loading = false,
  lang: langProp,
}) {
  const t = useT();
  const lbl = useBiText();
  const langMode = useLangMode();
  const { user } = useAuth();
  const lang =
    langProp ||
    t?.code ||
    (langMode === "en" ? "en" : "ar");

  /* ── Permission Evaluator ── */
  const can = useCallback(
    (perm) => {
      if (!user || !perm) return false;
      try {
        return checkPerm(user, perm);
      } catch {
        return false;
      }
    },
    [user]
  );

  /* ── Supplemental Live Data (Manuals, Catering) ── */
  const [manuals, setManuals] = useState([]);
  const [cateringOrders, setCateringOrders] = useState([]);

  useEffect(() => {
    let cancelled = false;
    const loadExtras = async () => {
      const tasks = [
        can("manuals.view") || can("schedule.view")
          ? manualsAPI.list().catch(() => [])
          : Promise.resolve([]),
        can("catering.view")
          ? cateringOrdersAPI.list().catch(() => [])
          : Promise.resolve([]),
      ];
      const [mList, cList] = await Promise.all(tasks);
      if (!cancelled) {
        setManuals(mList || []);
        setCateringOrders(cList || []);
      }
    };
    loadExtras();
    return () => {
      cancelled = true;
    };
  }, [can]);

  /* ── Assigned Dashboards for Current User Only ── */
  const {
    scopedDashboards,
    visibleDashboards,
    selectedId,
    activeDashboard,
    selectDashboard,
  } = useNamedDashboards({
    scope: "main",
    user,
    can,
    allowPersonalOption: false,
    strictAssignedOnly: true,
  });

  const activeWidgets = useMemo(() => {
    if (!activeDashboard) return [];
    return sanitizeNamedWidgetList(activeDashboard.widgets, can);
  }, [activeDashboard, can]);

  /* ── Shared Props Passed to Every Widget ── */
  const widgetSharedProps = useMemo(
    () => ({
      flights,
      crew,
      fleet,
      camoList,
      melList,
      users,
      roles,
      leave,
      roster,
      standby,
      training,
      manuals,
      cateringOrders,
      auditLogs,
      loginHistory,
      settings,
      syncStatus,
      onRefresh,
      setTab,
      can,
      lang,
      t,
    }),
    [
      flights,
      crew,
      fleet,
      camoList,
      melList,
      users,
      roles,
      leave,
      roster,
      standby,
      training,
      manuals,
      cateringOrders,
      auditLogs,
      loginHistory,
      settings,
      syncStatus,
      onRefresh,
      setTab,
      can,
      lang,
      t,
    ]
  );

  if (loading) {
    return (
      <div className="space-y-4">
        <div
          className="h-24 rounded-xl animate-pulse"
          style={{
            backgroundColor: "var(--bg-card)",
            border: "1px solid var(--border-default)",
          }}
        />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-4">
          {[12, 6, 6, 4, 4, 4].map((span, idx) => (
            <div
              key={idx}
              className={`h-48 rounded-xl animate-pulse col-span-1 md:col-span-1 ${
                span === 12
                  ? "md:col-span-2 lg:col-span-12"
                  : span === 6
                  ? "lg:col-span-6"
                  : "lg:col-span-4"
              }`}
              style={{
                backgroundColor: "var(--bg-card)",
                border: "1px solid var(--border-default)",
              }}
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 fade-in">
      {/* ═══ Switcher only when multiple dashboards are assigned ═══ */}
      {visibleDashboards.length > 1 && (
        <NamedDashboardBar
          dashboards={visibleDashboards}
          selectedId={selectedId}
          onSelect={selectDashboard}
          allowPersonalOption={false}
          viewOnly={true}
          activeDashboard={activeDashboard}
          totalScopedCount={scopedDashboards.length}
          lang={lang}
        />
      )}

      {/* ═══ Assigned Widgets Grid ═══ */}
      {!activeDashboard || activeWidgets.length === 0 ? (
        <div
          className="rounded-xl p-10 text-center space-y-2"
          style={{
            backgroundColor: "var(--bg-card)",
            border: "1px dashed var(--border-default)",
          }}
        >
          <Layers
            className="w-10 h-10 mx-auto opacity-50"
            style={{ color: "var(--brand-primary)" }}
          />
          <div
            className="text-sm font-bold"
            style={{ color: "var(--text-primary)" }}
          >
            {!activeDashboard
              ? lbl(
                  "لا توجد لوحة تحكم مخصصة لحسابك حالياً",
                  "No dashboard assigned to your account yet"
                )
              : lbl(
                  "لا توجد بطاقات مخصصة في هذه اللوحة بعد",
                  "No assigned widgets in this dashboard yet"
                )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-4 items-stretch">
          {activeWidgets.map((item) => {
            const def = WIDGETS_BY_ID[item.id];
            if (!def || !canUserSeeWidget(def, can)) return null;
            return (
              <SortableWidgetCard
                key={item.id}
                widgetDef={def}
                size={item.size || def.defaultSize}
                editMode={false}
                canCustomize={false}
                lang={lang}
                widgetProps={widgetSharedProps}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

export default Dashboard;
