/* ═══════════════════════════════════════════════════════════
 * PERMISSIONS MATRIX — Simplified & Organized by Domain
 * Used exclusively inside Roles & Role Management
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useEffect, useMemo } from "react";
import {
  ChevronDown,
  ChevronRight,
  Search,
  X,
  FolderTree,
  ChevronsUpDown,
  Monitor,
  Smartphone,
  Layers,
  CheckSquare,
} from "lucide-react";
import {
  getPermissionsWithNamedDashboards,
  PERMISSION_DOMAINS,
  isReadPermissionKey,
} from "../config/permissions";
import { readSheetCache } from "../api";
import { safeArray } from "../utils/helpers";
import { useBiText } from "../contexts";

export function PermissionsMatrix({
  value,
  onChange,
  initialInterfaceScope = "all",
  fullPage = false,
}) {
  const safeValue = safeArray(value);
  const lbl = useBiText();
  const [searchQuery, setSearchQuery] = useState("");
  const [interfaceScope, setInterfaceScope] = useState(initialInterfaceScope); // 'all' | 'desktop' | 'portal'
  const [selectedDomain, setSelectedDomain] = useState("all");
  const [collapsed, setCollapsed] = useState({});

  const [namedDashboards, setNamedDashboards] = useState(() =>
    readSheetCache("NamedDashboards", [])
  );
  const [rosterGroups, setRosterGroups] = useState(() =>
    readSheetCache("RosterGroups", [])
  );

  useEffect(() => {
    const sync = (e) => {
      const sheet = e?.detail?.sheetName;
      if (!sheet || sheet === "NamedDashboards") {
        setNamedDashboards(readSheetCache("NamedDashboards", []));
      }
      if (!sheet || sheet === "RosterGroups") {
        setRosterGroups(readSheetCache("RosterGroups", []));
      }
    };
    window.addEventListener("aeroops:sheetCacheUpdated", sync);
    return () => window.removeEventListener("aeroops:sheetCacheUpdated", sync);
  }, []);

  const permissionsMap = useMemo(
    () => getPermissionsWithNamedDashboards(namedDashboards, rosterGroups),
    [namedDashboards, rosterGroups]
  );

  const togglePerm = (key) => {
    if (safeValue.includes(key)) {
      onChange(safeValue.filter((k) => k !== key));
    } else {
      onChange([...safeValue, key]);
    }
  };

  const toggleGroup = (group) => {
    const keys = group.perms.map((p) => p.key);
    const allOn = keys.every((k) => safeValue.includes(k));
    if (allOn) {
      onChange(safeValue.filter((k) => !keys.includes(k)));
    } else {
      onChange([...new Set([...safeValue, ...keys])]);
    }
  };

  const isAllOn = safeValue.includes("*");

  const isPortalKey = (k) => k === "crew.portal" || k.startsWith("portal.");

  const domainSections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const usedGroups = new Set();

    const buildDomain = (dom) => {
      const modules = [];
      let total = 0;
      let granted = 0;

      dom.groups.forEach((gk) => {
        const g = permissionsMap[gk];
        if (!g) return;
        usedGroups.add(gk);

        if (interfaceScope === "portal" && gk !== "portal" && gk !== "crew") {
          return;
        }
        if (interfaceScope === "desktop" && gk === "portal") {
          return;
        }

        const scopedPerms = g.perms.filter((p) => {
          if (interfaceScope === "portal") return isPortalKey(p.key);
          if (interfaceScope === "desktop") return !p.key.startsWith("portal.");
          return true;
        });
        if (scopedPerms.length === 0) return;

        const keys = scopedPerms.map((p) => p.key);
        total += keys.length;
        granted += isAllOn
          ? keys.length
          : keys.filter((k) => safeValue.includes(k)).length;

        const groupMatch =
          q &&
          ((g.label_ar || "").toLowerCase().includes(q) ||
            (g.label_en || "").toLowerCase().includes(q) ||
            gk.toLowerCase().includes(q));

        const perms = scopedPerms.filter(
          (p) =>
            !q ||
            groupMatch ||
            p.key.toLowerCase().includes(q) ||
            (p.ar || "").toLowerCase().includes(q) ||
            (p.en || "").toLowerCase().includes(q)
        );

        if (perms.length > 0) {
          modules.push({ gk, g, perms, keys });
        }
      });

      return { ...dom, modules, total, granted };
    };

    const list = PERMISSION_DOMAINS.map(buildDomain);
    const extras = Object.keys(permissionsMap).filter((k) => !usedGroups.has(k));
    if (extras.length > 0 && interfaceScope !== "portal") {
      const extraDom = buildDomain({
        id: "other_dynamic",
        label_ar: "صلاحيات ديناميكية إضافية",
        label_en: "Dynamic Permissions",
        groups: extras,
      });
      if (extraDom.modules.length > 0) list.push(extraDom);
    }
    return list;
  }, [permissionsMap, searchQuery, safeValue, isAllOn, interfaceScope]);

  const visibleDomains =
    selectedDomain === "all"
      ? domainSections.filter((d) => d.modules.length > 0)
      : domainSections.filter((d) => d.id === selectedDomain && d.modules.length > 0);

  const visiblePermKeys = useMemo(
    () =>
      Array.from(
        new Set(
          visibleDomains.flatMap((d) =>
            d.modules.flatMap((m) => m.perms.map((p) => p.key))
          )
        )
      ),
    [visibleDomains]
  );

  const grantVisibleScope = (mode) => {
    if (isAllOn) return;
    if (mode === "all") {
      onChange(Array.from(new Set([...safeValue, ...visiblePermKeys])));
    } else if (mode === "read") {
      const readKeys = visiblePermKeys.filter((k) => isReadPermissionKey(k));
      onChange(Array.from(new Set([...safeValue, ...readKeys])));
    } else if (mode === "clear") {
      const removeSet = new Set(visiblePermKeys);
      onChange(safeValue.filter((k) => !removeSet.has(k)));
    }
  };

  const collapseAll = () => {
    const next = {};
    Object.keys(permissionsMap).forEach((k) => {
      next[k] = true;
    });
    setCollapsed(next);
  };

  return (
    <div
      className={`space-y-2.5 rounded-xl ${fullPage ? "p-3" : "p-2"}`}
      style={{
        backgroundColor: "var(--bg-app)",
        border: "1px solid var(--border-default)",
      }}
    >
      {/* Dual-Interface Quick Scope Bar (Desktop vs Mobile Portal) */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b"
        style={{ borderColor: "var(--border-default)" }}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "all", icon: Layers, ar: "الكل", en: "All" },
            { id: "desktop", icon: Monitor, ar: "واجهة الكمبيوتر", en: "Desktop" },
            { id: "portal", icon: Smartphone, ar: "كرو بورتال (الهاتف)", en: "Crew Portal" },
          ].map((sc) => {
            const Icon = sc.icon;
            const active = interfaceScope === sc.id;
            return (
              <button
                key={sc.id}
                type="button"
                onClick={() => {
                  setInterfaceScope(sc.id);
                  setSelectedDomain("all");
                }}
                className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 border transition whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? sc.id === "portal"
                      ? "bg-emerald-600 text-white border-emerald-600 shadow-2xs"
                      : sc.id === "desktop"
                      ? "bg-sky-600 text-white border-sky-600 shadow-2xs"
                      : "bg-slate-900 text-white border-slate-900 dark:bg-sky-500 dark:text-slate-950 dark:border-sky-500"
                    : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{lbl(sc.ar, sc.en)}</span>
              </button>
            );
          })}
        </div>

        {!isAllOn && visiblePermKeys.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => grantVisibleScope("read")}
              className="px-2.5 py-1 rounded-lg border text-[10.5px] font-bold text-emerald-700 dark:text-emerald-300 border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {lbl("قراءة فقط", "Read Only")}
            </button>
            <button
              type="button"
              onClick={() => grantVisibleScope("all")}
              className="px-2.5 py-1 rounded-lg border text-[10.5px] font-bold text-sky-700 dark:text-sky-300 border-sky-500/30 bg-sky-500/10 hover:bg-sky-500/20 flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CheckSquare className="w-3 h-3" />
              {lbl("تحديد المعروض", "Select All")}
            </button>
            <button
              type="button"
              onClick={() => grantVisibleScope("clear")}
              className="px-2.5 py-1 rounded-lg border text-[10.5px] font-bold text-rose-600 dark:text-rose-300 border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {lbl("إلغاء المعروض", "Clear")}
            </button>
          </div>
        )}
      </div>

      {/* Top Toolbar: Domain Filter + Search + Expand/Collapse */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setSelectedDomain("all")}
            className={`px-2 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
              selectedDomain === "all"
                ? "bg-slate-900 text-white dark:bg-sky-500 dark:text-slate-950"
                : "bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
            }`}
          >
            <FolderTree className="w-3 h-3" />
            <span>{lbl("الكل", "All")}</span>
          </button>
          {domainSections.filter((d) => d.modules.length > 0).map((dom) => {
            const isSel = selectedDomain === dom.id;
            return (
              <button
                key={dom.id}
                type="button"
                onClick={() => setSelectedDomain(dom.id)}
                className={`px-2 py-1 rounded-md text-[10.5px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
                  isSel
                    ? "bg-slate-900 text-white dark:bg-sky-500 dark:text-slate-950"
                    : "bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                }`}
              >
                <span>{lbl(dom.label_ar, dom.label_en)}</span>
                <span className="font-mono tabular-nums opacity-75">
                  {dom.granted}/{dom.total}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <div className="relative w-44 sm:w-56">
            <Search className="w-3 h-3 absolute start-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={lbl("بحث في الصلاحيات...", "Search permissions...")}
              className="w-full ps-7 pe-6 py-1 rounded-md border text-[11px] outline-none"
              style={{
                backgroundColor: "var(--bg-card)",
                borderColor: "var(--border-default)",
                color: "var(--text-primary)",
              }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute end-1.5 top-1/2 -translate-y-1/2 text-slate-400 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setCollapsed({})}
            className="px-2 py-1 rounded-md border text-[10.5px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            style={{
              backgroundColor: "var(--bg-card)",
              borderColor: "var(--border-default)",
              color: "var(--text-primary)",
            }}
          >
            <ChevronsUpDown className="w-3 h-3" />
            {lbl("توسيع", "Expand")}
          </button>

          {fullPage && (
            <button
              type="button"
              onClick={collapseAll}
              className="px-2 py-1 rounded-md border text-[10.5px] font-bold whitespace-nowrap shrink-0 cursor-pointer"
              style={{
                backgroundColor: "var(--bg-card)",
                borderColor: "var(--border-default)",
                color: "var(--text-muted)",
              }}
            >
              {lbl("طي", "Collapse")}
            </button>
          )}
        </div>
      </div>

      {/* Domain Modules Container: Full-page flow when fullPage=true, modal scroll box otherwise */}
      <div className={fullPage ? "space-y-3" : "max-h-[58vh] overflow-y-auto space-y-2 pe-0.5"}>
        {visibleDomains.length === 0 ? (
          <div
            className="p-6 rounded-xl text-center text-xs"
            style={{
              backgroundColor: "var(--bg-card)",
              border: "1px solid var(--border-default)",
              color: "var(--text-muted)",
            }}
          >
            {lbl("لا توجد صلاحيات مطابقة للبحث أو النطاق المحدد.", "No permissions match the current search or filter.")}
          </div>
        ) : (
          visibleDomains.map((dom) => (
            <div key={dom.id} className="space-y-2">
              <div
                className="flex items-center justify-between px-2.5 py-1 rounded-lg bg-black/5 dark:bg-white/5 text-xs font-extrabold"
              >
                <span style={{ color: "var(--text-primary)" }}>
                  {lbl(dom.label_ar, dom.label_en)}
                </span>
                <span
                  className="font-mono tabular-nums text-[11px]"
                  style={{ color: "var(--text-muted)" }}
                >
                  {dom.granted}/{dom.total}
                </span>
              </div>

              <div
                className={`grid grid-cols-1 md:grid-cols-2 ${
                  fullPage ? "xl:grid-cols-3 gap-2" : "gap-1.5"
                }`}
              >
                {dom.modules.map(({ gk, g, perms, keys }) => {
                  const allOn = isAllOn || keys.every((k) => safeValue.includes(k));
                  const someOn = !isAllOn && keys.some((k) => safeValue.includes(k));
                  const open = !collapsed[gk];

                  return (
                    <div
                      key={gk}
                      className="rounded-lg overflow-hidden flex flex-col"
                      style={{
                        backgroundColor: "var(--bg-card)",
                        border: "1px solid var(--border-default)",
                      }}
                    >
                      <div
                        className="flex items-center justify-between px-2.5 py-2"
                        style={{
                          borderBottom: open
                            ? "1px solid var(--border-default)"
                            : "none",
                        }}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setCollapsed((e) => ({ ...e, [gk]: !e[gk] }))
                          }
                          className="flex items-center gap-1.5 text-xs font-bold flex-1 text-start min-w-0 cursor-pointer"
                          style={{ color: "var(--text-primary)" }}
                        >
                          {open ? (
                            <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span className="text-sm shrink-0">{g.icon}</span>
                          <span className="truncate">
                            {lbl(g.label_ar, g.label_en)}
                          </span>
                          <span
                            className="text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded shrink-0"
                            style={{
                              backgroundColor: allOn
                                ? "rgba(34, 197, 94, 0.15)"
                                : "var(--bg-app)",
                              color: allOn ? "#22c55e" : "var(--text-muted)",
                            }}
                          >
                            {isAllOn
                              ? `${keys.length}/${keys.length}`
                              : `${keys.filter((k) => safeValue.includes(k)).length}/${keys.length}`}
                          </span>
                        </button>

                        <label
                          className="flex items-center gap-1 text-[11px] font-bold cursor-pointer shrink-0"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <input
                            type="checkbox"
                            checked={allOn}
                            ref={(el) => {
                              if (el) el.indeterminate = !allOn && someOn;
                            }}
                            onChange={() => toggleGroup(g)}
                            disabled={isAllOn}
                            className="w-3.5 h-3.5 accent-sky-600"
                          />
                          {lbl("الكل", "All")}
                        </label>
                      </div>

                      {open && (
                        <div
                          className={`p-2 grid ${
                            fullPage
                              ? "grid-cols-1 gap-1.5"
                              : "grid-cols-1 sm:grid-cols-2 gap-1"
                          }`}
                        >
                          {perms.map((p) => {
                            const isSelected = isAllOn || safeValue.includes(p.key);
                            const isRead = isReadPermissionKey(p.key);
                            return (
                              <label
                                key={p.key}
                                className="min-h-[40px] flex items-center gap-2.5 px-2.5 py-2 rounded-lg cursor-pointer transition border"
                                style={{
                                  backgroundColor: isSelected
                                    ? "rgba(14, 165, 233, 0.09)"
                                    : "transparent",
                                  borderColor: isSelected
                                    ? "rgba(14, 165, 233, 0.35)"
                                    : "transparent",
                                }}
                                title={p.key}
                              >
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => togglePerm(p.key)}
                                  disabled={isAllOn}
                                  className="w-4 h-4 accent-sky-600 shrink-0"
                                />
                                <span
                                  className="flex-1 min-w-0 text-xs font-semibold leading-snug"
                                  style={{ color: "var(--text-primary)" }}
                                >
                                  {lbl(p.ar, p.en)}
                                </span>
                                <span
                                  className={`text-[10px] px-1.5 py-0.5 rounded font-bold shrink-0 ${
                                    isRead
                                      ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                                      : "bg-sky-500/12 text-sky-700 dark:text-sky-300"
                                  }`}
                                >
                                  {isRead ? lbl("عرض", "Read") : lbl("تحكم", "Write")}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export default PermissionsMatrix;
