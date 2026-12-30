/* ═══════════════════════════════════════════════════════════
 * PHONE DIRECTORY MODAL
 * Operational contact directory for crew & departments
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useMemo, useEffect } from "react";
import {
  PhoneCall,
  Search,
  Users,
  X,
  Phone,
  MessageCircle,
  Mail,
  Layers,
} from "lucide-react";
import { Modal } from "./ui/Modal";
import { toDisplayImageUrl } from "../api";
import { useBiText, useLangMode } from "../contexts";
import {
  UNITS_CHANGED_EVENT,
  getUnits,
  getUnitLabel,
  findUnitMatch,
  inferLegacyUnitId,
} from "../utils/units";

/** Helper function for Arabic & English normalized search */
function normalizeSearchText(str) {
  if (!str) return "";
  return String(str)
    .toLowerCase()
    .trim()
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[\u064B-\u0652]/g, "");
}

/**
 * @param {{ isOpen: boolean; onClose: () => void; crew?: any[]; users?: any[]; settings?: any; lang?: string; langMode?: string }} props
 */
export function PhoneDirectoryModal({
  isOpen,
  onClose,
  crew = [],
  users = [],
  settings = null,
  lang = "en",
  langMode = null,
}) {
  const lbl = useBiText();
  const ctxLangMode = useLangMode();
  const activeLangMode = langMode || ctxLangMode || lang || "en";
  const [search, setSearch] = useState("");
  const [selectedUnit, setSelectedUnit] = useState("all");
  const [unitVersion, setUnitVersion] = useState(0);

  useEffect(() => {
    const onUnitChange = () => setUnitVersion((v) => v + 1);
    window.addEventListener(UNITS_CHANGED_EVENT, onUnitChange);
    return () => window.removeEventListener(UNITS_CHANGED_EVENT, onUnitChange);
  }, []);

  const configuredUnits = useMemo(
    () => getUnits(settings).filter((u) => u.active !== false),
    [settings, unitVersion]
  );

  /* Merge and group crew and users into clean directory entries */
  const directoryEntries = useMemo(() => {
    const list = [];
    const seenEmails = new Set();
    const seenCrewIds = new Set();

    // Add crew members
    crew.forEach((c) => {
      if (!c) return;
      if (c.id !== undefined && c.id !== null) seenCrewIds.add(String(c.id));
      const email = String(c.email || "").toLowerCase().trim();
      if (email) seenEmails.add(email);

      const matchedUnit = findUnitMatch(c.unit, configuredUnits);
      const unitId = matchedUnit ? matchedUnit.id : inferLegacyUnitId(c, configuredUnits);
      const unitObj = configuredUnits.find((u) => u.id === unitId) || matchedUnit;
      const unitLabel = unitObj ? getUnitLabel(unitObj, activeLangMode) : String(c.unit || "");

      const fullName = c.fullName || c.name || c.arabicName || c.englishName || "Crew Member";
      list.push({
        id: `crew_${c.id}`,
        fullName,
        arabicName: c.arabicName || "",
        englishName: c.englishName || "",
        role: c.role || c.rank || c.position || "Crew",
        empNo: c.empNo || c.code || c.crewCode || "",
        phone: c.phone || c.mobile || "",
        email: c.email || "",
        base: c.base || c.station || "",
        department: c.department || c.dept || "",
        unitId,
        unitLabel,
        unitCode: unitObj?.code || "",
        avatar: c.avatar || null,
      });
    });

    // Add users not already in crew
    users.forEach((u) => {
      if (!u) return;
      if (u.crewId && seenCrewIds.has(String(u.crewId))) return;
      const email = String(u.email || "").toLowerCase().trim();
      if (email && seenEmails.has(email)) return;

      const matchedUnit = findUnitMatch(u.unit, configuredUnits);
      const unitId = matchedUnit ? matchedUnit.id : inferLegacyUnitId(u, configuredUnits);
      const unitObj = configuredUnits.find((uItem) => uItem.id === unitId) || matchedUnit;
      const unitLabel = unitObj ? getUnitLabel(unitObj, activeLangMode) : String(u.unit || "");

      const fullName = u.fullName || u.username || u.name || "User";
      list.push({
        id: `user_${u.id}`,
        fullName,
        arabicName: u.nameAr || u.arabicName || "",
        englishName: u.nameEn || u.englishName || "",
        role: u.jobTitle || u.role || "User",
        empNo: u.empNo || u.code || "",
        phone: u.phone || u.mobile || "",
        email: u.email || "",
        base: u.base || "",
        department: u.department || "",
        unitId,
        unitLabel,
        unitCode: unitObj?.code || "",
        avatar: u.avatar || null,
      });
    });

    return list;
  }, [crew, users, configuredUnits, activeLangMode]);

  const unitTabs = useMemo(() => {
    const counts = {};
    directoryEntries.forEach((e) => {
      counts[e.unitId] = (counts[e.unitId] || 0) + 1;
    });
    return [
      { id: "all", label: lbl("الكل", "All"), count: directoryEntries.length, phone: "" },
      ...configuredUnits
        .filter((u) => (counts[u.id] || 0) > 0 || Boolean(u.phone))
        .map((u) => ({
          id: u.id,
          label: getUnitLabel(u, activeLangMode),
          count: counts[u.id] || 0,
          phone: u.phone || "",
        })),
    ];
  }, [configuredUnits, directoryEntries, activeLangMode, lbl]);

  const activeUnitObj = useMemo(
    () => (selectedUnit === "all" ? null : configuredUnits.find((u) => u.id === selectedUnit) || null),
    [selectedUnit, configuredUnits]
  );

  /* Advanced Arabic/English Name & Multi-field Search Filter */
  const filteredEntries = useMemo(() => {
    const rawQ = search.trim();
    const qNorm = normalizeSearchText(rawQ);

    return directoryEntries.filter((item) => {
      const matchUnit = selectedUnit === "all" || item.unitId === selectedUnit;
      if (!matchUnit) return false;
      if (!rawQ) return true;

      const nameNorm = normalizeSearchText(item.fullName);
      const arNorm = normalizeSearchText(item.arabicName);
      const enNorm = normalizeSearchText(item.englishName);
      const roleNorm = normalizeSearchText(item.role);
      const deptNorm = normalizeSearchText(item.department);
      const unitNorm = normalizeSearchText(`${item.unitLabel} ${item.unitCode}`);
      const rawPhone = String(item.phone || "").toLowerCase();
      const cleanPhone = rawPhone.replace(/[^\d+]/g, "");
      const rawEmail = String(item.email || "").toLowerCase();
      const rawEmpNo = String(item.empNo || "").toLowerCase();

      const words = qNorm.split(/\s+/).filter(Boolean);
      const matchesAllWords = words.every(
        (w) =>
          nameNorm.includes(w) ||
          arNorm.includes(w) ||
          enNorm.includes(w) ||
          roleNorm.includes(w) ||
          deptNorm.includes(w) ||
          unitNorm.includes(w) ||
          rawEmpNo.includes(w) ||
          rawEmail.includes(w)
      );

      return (
        matchesAllWords ||
        cleanPhone.includes(rawQ) ||
        rawPhone.includes(rawQ.toLowerCase())
      );
    });
  }, [directoryEntries, search, selectedUnit]);

  if (!isOpen) return null;

  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      wide={true}
      title={
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 bg-blue-500/15 text-blue-600 dark:text-blue-400 rounded-lg flex items-center justify-center shrink-0 shadow-xs">
            <PhoneCall className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-base">
                {lbl("دليل اتصالات الكادر والأقسام", "Operational Directory")}
              </h3>
              <span className="px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-600 dark:text-blue-400 text-[10px] font-mono font-bold">
                {filteredEntries.length} {lbl("جهة اتصال", "contacts")}
              </span>
            </div>
            <p className="text-xs text-muted-foreground font-normal mt-0.5">
              {lbl(
                "دليل الاتصال المباشر بطواقم العمليات، طاقم القيادة، والضيافة وصيانة الطائرات",
                "Operational phone & contact directory for crew, ops, maintenance & admin"
              )}
            </p>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Search Input Bar & Department Selector */}
        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute start-3 top-3 text-muted-foreground pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={lbl(
                "ابحث بالاسم العربي/الإنجليزي، رقم الهاتف، الكود، أو الصفة الوظيفية...",
                "Search by name, phone, employee code, rank, or department..."
              )}
              className="w-full ps-9 pe-9 py-2 text-xs rounded-xl border bg-transparent focus:ring-2 focus:ring-blue-500 outline-none transition"
              style={{ borderColor: "var(--border-default)" }}
              autoFocus
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute end-2.5 top-2.5 p-0.5 rounded-md hover:bg-slate-200 dark:hover:bg-slate-700 text-muted-foreground transition"
                title={lbl("مسح البحث", "Clear search")}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 scrollbar-none">
            {unitTabs.map((unit) => {
              const isActive = selectedUnit === unit.id;
              return (
                <button
                  key={unit.id}
                  type="button"
                  onClick={() => setSelectedUnit(unit.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 transition cursor-pointer ${
                    isActive
                      ? "bg-blue-600 text-white shadow-xs"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>{unit.label}</span>
                  <span className="text-[10px] font-mono opacity-80 tabular-nums">{unit.count}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Direct Unit Phone / Hotline Strip (when selected unit has a phone) */}
        {activeUnitObj && activeUnitObj.phone && (
          <div
            className="rounded-xl border px-3 py-2 flex flex-wrap items-center justify-between gap-2"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
            }}
          >
            <div className="flex items-center gap-2 text-xs font-bold" style={{ color: "var(--text-primary)" }}>
              <PhoneCall className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              <span>{getUnitLabel(activeUnitObj, activeLangMode)}</span>
              <span className="font-mono text-sky-600 dark:text-sky-400" dir="ltr">
                {activeUnitObj.phone}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <a
                href={`tel:${String(activeUnitObj.phone).replace(/[^\d+]/g, "")}`}
                className="px-2.5 py-1 rounded-lg bg-blue-500/15 text-blue-600 dark:text-blue-400 text-[11px] font-bold hover:bg-blue-500/25 inline-flex items-center gap-1"
              >
                <Phone className="w-3 h-3" />
                {lbl("اتصال بالوحدة", "Call Unit")}
              </a>
              <a
                href={`https://wa.me/${String(activeUnitObj.phone).replace(/[^\d+]/g, "")}`}
                target="_blank"
                rel="noreferrer"
                className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[11px] font-bold hover:bg-emerald-500/25 inline-flex items-center gap-1"
              >
                <MessageCircle className="w-3 h-3" />
                {lbl("واتساب", "WhatsApp")}
              </a>
            </div>
          </div>
        )}

        {/* Directory Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[60vh] overflow-y-auto p-1">
          {filteredEntries.length === 0 ? (
            <div className="col-span-full py-12 text-center text-muted-foreground text-xs space-y-2">
              <Users className="w-8 h-8 mx-auto opacity-30" />
              <div>
                {lbl(
                  "لم يتم العثور على أي كادر أو جهة اتصال تظابق بحثك",
                  "No matching contacts found"
                )}
              </div>
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="px-3 py-1 text-[11px] rounded-lg bg-blue-500/10 text-blue-600 font-bold hover:bg-blue-500/20 transition"
                >
                  {lbl("إلغاء تصفية البحث", "Reset search filter")}
                </button>
              )}
            </div>
          ) : (
            filteredEntries.map((item) => {
              const cleanPhone = String(item.phone || "").replace(/[^\d+]/g, "");
              const avatarUrl = toDisplayImageUrl(item.avatar);

              return (
                <div
                  key={item.id}
                  className="p-3.5 rounded-2xl border transition hover:shadow-md flex flex-col justify-between"
                  style={{
                    backgroundColor: "var(--bg-card)",
                    borderColor: "var(--border-default)",
                  }}
                >
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800 border shrink-0 flex items-center justify-center">
                      {avatarUrl ? (
                        <img
                          src={avatarUrl}
                          alt={item.fullName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Users className="w-4 h-4 text-slate-400" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <div
                          className="font-bold text-xs truncate"
                          style={{ color: "var(--text-primary)" }}
                        >
                          {item.fullName}
                        </div>
                        {item.empNo && (
                          <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 shrink-0">
                            #{item.empNo}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 mt-1 flex-wrap text-[10px]">
                        <span className="font-semibold text-sky-600 dark:text-sky-400 truncate">
                          {item.role}
                        </span>
                        {item.unitLabel && (
                          <span className="truncate" style={{ color: "var(--text-muted)" }}>
                            · {item.unitLabel}
                          </span>
                        )}
                        {item.base && (
                          <span className="font-mono text-muted-foreground truncate">
                            · {item.base}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div
                    className="mt-3 pt-2.5 border-t flex items-center justify-between gap-2"
                    style={{ borderColor: "var(--border-default)" }}
                  >
                    <div className="min-w-0">
                      {item.phone ? (
                        <span className="font-mono text-xs font-bold text-foreground block truncate">
                          {item.phone}
                        </span>
                      ) : (
                        <span className="text-[10px] text-muted-foreground italic">
                          {lbl("بدون رقم مسجل", "No phone")}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {item.phone && (
                        <>
                          <a
                            href={`tel:${cleanPhone}`}
                            className="p-1.5 rounded-lg bg-blue-500/15 text-blue-600 dark:text-blue-400 hover:bg-blue-500/25 transition"
                            title={lbl("اتصال تلفوني", "Call")}
                          >
                            <Phone className="w-3.5 h-3.5" />
                          </a>
                          <a
                            href={`https://wa.me/${cleanPhone}`}
                            target="_blank"
                            rel="noreferrer"
                            className="p-1.5 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/25 transition"
                            title={lbl("واتساب", "WhatsApp")}
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                          </a>
                        </>
                      )}
                      {item.email && (
                        <a
                          href={`mailto:${item.email}`}
                          className="p-1.5 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-amber-500/25 transition"
                          title={lbl("إرسال بريد", "Email")}
                        >
                          <Mail className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </Modal>
  );
}

