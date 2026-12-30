/* ═══════════════════════════════════════════════════════════
 * POSITIONS SETTINGS TAB — Theme-aware (CSS Variables)
 * v2.0 — إدارة الوظائف + يتبع الثيم
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useEffect, useMemo } from "react";
import {
  Plus,
  Trash2,
  Save,
  Edit,
  X,
  Lock,
  GripVertical,
  RotateCcw,
  Info,
  ArrowUp,
  ArrowDown,
  Plane,
  Copy,
  DollarSign,
  Coins,
  CheckCircle2,
} from "lucide-react";
import { Field } from "../components/ui/Field";
import { Input } from "../components/ui/Input";
import {
  DEFAULT_POSITION_OPTIONS,
  getPositionOptions,
  getCrewAllowanceRateForPosition,
  moveArrayItem,
  normalizeAircraftDefaultPositionsMap,
  resolveCanonicalPosKey,
} from "../config/constants";
import { settingsAPI } from "../api";
import { showToast, confirmAction } from "../utils/dialog";
import { useBiText, useLangMode } from "../contexts";

const EMPTY_POSITION = {
  key: "",
  en: "",
  short: "",
  ar: "",
  defaultPlace: "",
  allowanceRate: 150,
  locked: false,
  custom: true,
};

export function PositionsSettingsTab({
  settings,
  setSettings,
  fleet = [],
  t,
  setSyncStatus,
}) {
  const lbl = useBiText();
  const langMode = useLangMode();
  const [positions, setPositions] = useState([]);
  const [editingIndex, setEditingIndex] = useState(null);
  const [draft, setDraft] = useState(EMPTY_POSITION);
  const [saving, setSaving] = useState(false);
  const [currency, setCurrency] = useState(() => settings?.crewAllowanceCurrency || "$");
  const [defaultNights, setDefaultNights] = useState(() => Number(settings?.crewDefaultNightStops) || 1);
  const [aircraftDefaultsMap, setAircraftDefaultsMap] = useState(() =>
    normalizeAircraftDefaultPositionsMap(settings?.aircraftDefaultPositions)
  );
  const [selectedAcftTarget, setSelectedAcftTarget] = useState("__default");
  const [customAcftRegInput, setCustomAcftRegInput] = useState("");

  useEffect(() => {
    setPositions(getPositionOptions(settings));
    const parsedMap = normalizeAircraftDefaultPositionsMap(settings?.aircraftDefaultPositions);
    if (Object.keys(parsedMap).length > 0) {
      setAircraftDefaultsMap(parsedMap);
    }
  }, [settings]);

  const fleetAircraftTargets = useMemo(() => {
    const seen = new Set();
    const list = [];
    (fleet || []).forEach((a) => {
      const reg = String(a?.reg || "").trim().toUpperCase();
      if (!reg || seen.has(reg)) return;
      seen.add(reg);
      list.push({ reg, type: String(a?.type || "").trim() });
    });
    Object.keys(aircraftDefaultsMap || {}).forEach((k) => {
      if (k === "__default" || k.startsWith("__TYPE:") || seen.has(k)) return;
      seen.add(k);
      list.push({ reg: k, type: "" });
    });
    return list;
  }, [fleet, aircraftDefaultsMap]);

  const activeDefaultKeys = useMemo(() => {
    const fallback =
      aircraftDefaultsMap.__default && aircraftDefaultsMap.__default.length > 0
        ? aircraftDefaultsMap.__default
        : ["captain", "firstOfficer"];
    const targetList =
      selectedAcftTarget === "__default"
        ? fallback
        : aircraftDefaultsMap[selectedAcftTarget] || fallback;
    const validKeySet = new Set(positions.map((p) => String(p.key)));
    const cleaned = [];
    targetList.forEach((rawKey) => {
      const canon = resolveCanonicalPosKey(rawKey, { positions });
      if (validKeySet.has(canon) && !cleaned.includes(canon)) {
        cleaned.push(canon);
      }
    });
    return cleaned;
  }, [aircraftDefaultsMap, selectedAcftTarget, positions]);

  const setTargetDefaultKeys = (nextKeys) => {
    setAircraftDefaultsMap((prev) => ({
      ...prev,
      [selectedAcftTarget]: nextKeys,
    }));
  };

  const addPositionToTarget = (posKey) => {
    if (!posKey || activeDefaultKeys.includes(posKey)) return;
    setTargetDefaultKeys([...activeDefaultKeys, posKey]);
  };

  const removePositionFromTarget = (posKey) => {
    if (activeDefaultKeys.length <= 1) {
      showToast(
        lbl("يجب إبقاء وظيفة واحدة على الأقل في القائمة الافتراضية", "At least one default position must remain"),
        "warning"
      );
      return;
    }
    setTargetDefaultKeys(activeDefaultKeys.filter((k) => k !== posKey));
  };

  const moveTargetPosition = (idx, delta) => {
    setTargetDefaultKeys(moveArrayItem(activeDefaultKeys, idx, delta));
  };

  const clearCustomTargetOverride = () => {
    if (selectedAcftTarget === "__default") {
      setTargetDefaultKeys(["captain", "firstOfficer"]);
      return;
    }
    setAircraftDefaultsMap((prev) => {
      const next = { ...prev };
      delete next[selectedAcftTarget];
      return next;
    });
    showToast(
      lbl("تمت استعادة استخدام الافتراضي العام لهذه الطائرة", "Aircraft reset to inherit General Default"),
      "info"
    );
  };

  const handleMoveGlobalPosition = (idx, delta) => {
    setPositions((prev) => moveArrayItem(prev, idx, delta));
  };

  const startEdit = (idx) => {
    if (positions[idx].locked) return;
    setEditingIndex(idx);
    setDraft({ ...positions[idx] });
  };

  const cancelEdit = () => {
    setEditingIndex(null);
    setDraft(EMPTY_POSITION);
  };

  const saveEdit = () => {
    if (!draft.short || !draft.key) {
      showToast("⚠️ يجب إدخال المفتاح (key) والاختصار (short)", "warning");
      return;
    }
    const duplicate = positions.some(
      (p, i) =>
        i !== editingIndex && p.key.toLowerCase() === draft.key.toLowerCase()
    );
    if (duplicate) {
      showToast("⚠️ هذا المفتاح مستخدم بالفعل", "warning");
      return;
    }
    const updated = [...positions];
    updated[editingIndex] = {
      ...updated[editingIndex],
      ...draft,
      key: draft.key.toLowerCase().trim(),
      short: draft.short.toUpperCase().trim(),
      en: draft.en || draft.short,
      ar: draft.ar || draft.short,
      allowanceRate: Number(draft.allowanceRate) >= 0 ? Number(draft.allowanceRate) : 150,
    };
    setPositions(updated);
    cancelEdit();
  };

  const addNew = () => {
    setEditingIndex(-1);
    setDraft({ ...EMPTY_POSITION });
  };

  const saveNew = () => {
    if (!draft.key || !draft.short) {
      showToast("⚠️ يجب إدخال المفتاح (key) والاختصار (short)", "warning");
      return;
    }
    const duplicate = positions.some(
      (p) => p.key.toLowerCase() === draft.key.toLowerCase()
    );
    if (duplicate) {
      showToast("⚠️ هذا المفتاح مستخدم بالفعل", "warning");
      return;
    }
    const newPos = {
      ...draft,
      key: draft.key.toLowerCase().trim(),
      short: draft.short.toUpperCase().trim(),
      en: draft.en || `${draft.short} (${draft.short})`,
      ar: draft.ar || draft.short,
      allowanceRate: Number(draft.allowanceRate) >= 0 ? Number(draft.allowanceRate) : 150,
      custom: true,
      locked: false,
    };
    setPositions([...positions, newPos]);
    cancelEdit();
  };

  const remove = async (idx) => {
    if (positions[idx].locked) return;
    const ok = await confirmAction(`حذف وظيفة "${positions[idx].short}"?`);
    if (!ok) return;
    setPositions(positions.filter((_, i) => i !== idx));
  };

  const resetToDefault = async () => {
    const ok = await confirmAction(
      "استعادة الوظائف الافتراضية؟ سيتم فقدان أي وظائف مخصصة."
    );
    if (!ok) return;
    setPositions(DEFAULT_POSITION_OPTIONS);
  };

  const applyTemplatePresets = () => {
    const next = positions.map((p) => {
      const key = String(p.key || "").toLowerCase();
      const s = String(p.short || "").toLowerCase();
      let rate = 150;
      if (key.includes("captain") || s === "cpt" || key.includes("tri")) rate = 200;
      else if (key.includes("firstofficer") || s === "fo") rate = 200;
      else if (key.includes("engineer") || s === "eng") rate = 200;
      else if (key.includes("fa") || s.includes("fa") || s === "as" || s === "a/s") rate = 150;
      else if (key.includes("security") || s === "sec" || s === "cc") rate = 150;
      return { ...p, allowanceRate: rate };
    });
    setPositions(next);
    setCurrency("$");
    setDefaultNights(1);
    showToast(
      lbl(
        "✅ تم تطبيق أسعار النموذج الرسمي (200$ للطيارين والمهندس، 150$ للضيافة والأمن)",
        "Applied official template rates: $200 for Pilots/Engineer, $150 for Cabin/Security"
      ),
      "success"
    );
  };

  const updatePositionRate = (idx, newRate) => {
    const val = Number(newRate);
    setPositions((prev) =>
      prev.map((p, i) => (i === idx ? { ...p, allowanceRate: isNaN(val) ? 0 : val } : p))
    );
  };

  const saveAll = async () => {
    if (!setSettings) {
      showToast("⚠️ لا يمكن الحفظ — setSettings غير متاح", "warning");
      return;
    }
    setSaving(true);
    try {
      setSyncStatus?.("syncing");
      const ratesMap = {};
      positions.forEach((p) => {
        const rate = Number(p.allowanceRate) || 150;
        if (p.key) ratesMap[p.key] = rate;
        if (p.short) ratesMap[p.short] = rate;
      });

      const cleanedAircraftDefaults = normalizeAircraftDefaultPositionsMap(aircraftDefaultsMap);
      const payload = {
        positions: positions,
        crewAllowanceRates: ratesMap,
        crewAllowanceCurrency: currency,
        crewDefaultNightStops: defaultNights,
        aircraftDefaultPositions: cleanedAircraftDefaults,
      };
      await settingsAPI.save(payload);
      const fresh = await settingsAPI.get();
      if (fresh) setSettings(fresh);
      else setSettings({ ...settings, ...payload });
      setSyncStatus?.("synced");
      showToast(
        lbl("✅ تم حفظ الوظائف وقيم العلاوة والوظائف الافتراضية للطائرات بنجاح", "✅ Positions, allowance rates & aircraft defaults saved"),
        "success"
      );
    } catch (e) {
      showToast(lbl("❌ فشل الحفظ: ", "❌ Save failed: ") + e.message, "error");
      setSyncStatus?.("error");
    } finally {
      setSaving(false);
    }
  };

  const lockedCount = positions.filter((p) => p.locked).length;
  const customCount = positions.filter((p) => p.custom).length;

  const cardStyle = {
    backgroundColor: "var(--bg-card)",
    border: "1px solid var(--border-default)",
    boxShadow: "var(--shadow-sm)",
  };

  return (
    <div
      dir={langMode === "en" ? "ltr" : "rtl"}
      className="w-full grid grid-cols-1 lg:grid-cols-12 gap-3 items-start fade-in"
    >
      {/* ═══ Compact Header + Actions ═══ */}
      <div
        className="lg:col-span-12 p-3 rounded-xl text-white shadow-md-theme flex flex-wrap items-center justify-between gap-2.5"
        style={{ background: "var(--brand-gradient)" }}
      >
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 bg-white/20 rounded-lg flex items-center justify-center backdrop-blur-sm shrink-0">
            <GripVertical className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold leading-tight">
              {lbl("إدارة الوظائف", "Positions Management")}
            </h3>
            <div className="text-[11px] opacity-85">
              {positions.length} {lbl("وظيفة", "positions")} ·{" "}
              {customCount} {lbl("مخصصة", "custom")} · {lockedCount}{" "}
              {lbl("مقفلة", "locked")}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={resetToDefault}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-white/15 hover:bg-white/25 text-white transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {lbl("استعادة الافتراضي", "Reset Defaults")}
          </button>
          <button
            onClick={addNew}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-white text-slate-900 hover:bg-slate-100 transition shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            {lbl("إضافة وظيفة", "Add Position")}
          </button>
        </div>
      </div>

      {/* ═══ Table (9 cols) ═══ */}
      <div className="lg:col-span-9 rounded-xl overflow-x-auto" style={cardStyle}>
        <table className="w-full text-xs">
          <thead
            style={{
              backgroundColor: "var(--bg-app)",
              borderBottom: "1px solid var(--border-default)",
            }}
          >
            <tr style={{ color: "var(--text-primary)" }}>
              <th className="px-2 py-2 text-center font-bold w-16">
                {lbl("ترتيب", "Order")}
              </th>
              <th className="px-3 py-2 text-start font-bold">Short</th>
              <th className="px-3 py-2 text-start font-bold">Key</th>
              <th className="px-3 py-2 text-start font-bold">
                {lbl("الاسم (EN)", "Name (EN)")}
              </th>
              <th className="px-3 py-2 text-start font-bold">
                {lbl("الاسم (AR)", "Name (AR)")}
              </th>
              <th className="px-3 py-2 text-center font-bold">GenDec</th>
              <th className="px-3 py-2 text-center font-bold text-amber-600 dark:text-amber-400">
                {lbl("العلاوة اليومية", "Per Diem")}
              </th>
              <th className="px-3 py-2 text-center font-bold">
                {lbl("إجراءات", "Actions")}
              </th>
            </tr>
          </thead>
          <tbody>
            {positions.map((p, idx) => {
              const isEditing = editingIndex === idx;
              if (isEditing) {
                return (
                  <tr
                    key={idx}
                    style={{
                      backgroundColor: "rgba(99, 102, 241, 0.12)",
                      borderBottom: "1px solid var(--border-default)",
                    }}
                  >
                    <td className="px-2 py-2 text-center text-[11px] font-mono text-slate-400">
                      #{idx + 1}
                    </td>
                    <td className="px-3 py-2">
                      <Input
                        value={draft.short || ""}
                        onChange={(e) =>
                          setDraft({ ...draft, short: e.target.value })
                        }
                        placeholder="CPT"
                        maxLength={6}
                      />
                    </td>
                    <td className="px-3 py-2">
                      <Input
                        value={draft.key || ""}
                        onChange={(e) =>
                          setDraft({ ...draft, key: e.target.value })
                        }
                        placeholder="captain"
                        disabled={p.locked}
                      />
                    </td>
                    <td className="px-3 py-2">
                      <Input
                        value={draft.en || ""}
                        onChange={(e) =>
                          setDraft({ ...draft, en: e.target.value })
                        }
                        placeholder="Captain (CPT)"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <Input
                        value={draft.ar || ""}
                        onChange={(e) =>
                          setDraft({ ...draft, ar: e.target.value })
                        }
                        placeholder="كابتن"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <Input
                        value={draft.defaultPlace || ""}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            defaultPlace: e.target.value,
                          })
                        }
                        placeholder="PIC"
                        maxLength={6}
                      />
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-1 justify-center">
                        <span className="text-xs font-bold text-amber-600 dark:text-amber-400">{currency}</span>
                        <input
                          type="number"
                          min="0"
                          step="10"
                          value={draft.allowanceRate ?? 150}
                          onChange={(e) =>
                            setDraft({ ...draft, allowanceRate: Number(e.target.value) || 0 })
                          }
                          className="w-18 px-1.5 py-1 text-center text-xs font-mono font-bold rounded border border-amber-500/40 bg-amber-500/5 focus:outline-none focus:ring-1 focus:ring-amber-500"
                        />
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          onClick={saveEdit}
                          className="p-1.5 rounded bg-emerald-500/15 text-emerald-500 hover:bg-emerald-500/25 transition cursor-pointer"
                          title="حفظ"
                        >
                          <Save className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={cancelEdit}
                          className="p-1.5 rounded bg-slate-500/15 text-slate-400 hover:bg-slate-500/25 transition cursor-pointer"
                          title="إلغاء"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              }
              return (
                <tr
                  key={idx}
                  style={{
                    borderBottom: "1px solid var(--border-default)",
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = "var(--bg-app)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = "transparent";
                  }}
                >
                  <td className="px-2 py-2 text-center">
                    <div className="inline-flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => handleMoveGlobalPosition(idx, -1)}
                        disabled={idx === 0}
                        className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-25 text-slate-500 transition cursor-pointer"
                        title={lbl("تحريك للأعلى", "Move Up")}
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveGlobalPosition(idx, 1)}
                        disabled={idx === positions.length - 1}
                        className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-25 text-slate-500 transition cursor-pointer"
                        title={lbl("تحريك للأسفل", "Move Down")}
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                    </div>
                  </td>
                  <td
                    className="px-3 py-2 font-mono font-bold"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {p.short}
                    {p.locked && (
                      <Lock className="w-3 h-3 inline ms-1 text-amber-500" />
                    )}
                  </td>
                  <td
                    className="px-3 py-2 font-mono text-xs"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {p.key}
                  </td>
                  <td
                    className="px-3 py-2"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {p.en}
                  </td>
                  <td
                    className="px-3 py-2"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {p.ar}
                  </td>
                  <td
                    className="px-3 py-2 text-center font-mono text-xs"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {p.defaultPlace || "—"}
                  </td>
                  <td className="px-3 py-2 text-center">
                    <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 font-mono font-bold text-xs">
                      <span>{currency}</span>
                      <input
                        type="number"
                        min="0"
                        step="10"
                        value={p.allowanceRate ?? 150}
                        onChange={(e) => updatePositionRate(idx, e.target.value)}
                        className="w-14 text-center bg-transparent border-0 focus:outline-none focus:ring-0 p-0 font-mono font-bold text-xs"
                        title={lbl("تعديل قيمة العلاوة اليومية", "Edit Daily Per Diem")}
                      />
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex items-center justify-center gap-1">
                      <button
                        onClick={() => startEdit(idx)}
                        disabled={p.locked}
                        className="p-1.5 rounded bg-sky-500/15 text-sky-500 hover:bg-sky-500/25 disabled:opacity-30 transition cursor-pointer"
                        title="تعديل"
                      >
                        <Edit className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => remove(idx)}
                        disabled={p.locked}
                        className="p-1.5 rounded bg-rose-500/15 text-rose-500 hover:bg-rose-500/25 disabled:opacity-30 transition cursor-pointer"
                        title="حذف"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}

            {editingIndex === -1 && (
              <tr
                style={{
                  backgroundColor: "rgba(34, 197, 94, 0.08)",
                  borderBottom: "1px solid var(--border-default)",
                }}
              >
                <td className="px-2 py-2 text-center text-[11px] font-mono text-emerald-500">
                  +
                </td>
                <td className="px-3 py-2">
                  <Input
                    value={draft.short || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, short: e.target.value })
                    }
                    placeholder="PUR"
                    maxLength={6}
                  />
                </td>
                <td className="px-3 py-2">
                  <Input
                    value={draft.key || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, key: e.target.value })
                    }
                    placeholder="purser"
                  />
                </td>
                <td className="px-3 py-2">
                  <Input
                    value={draft.en || ""}
                    onChange={(e) => setDraft({ ...draft, en: e.target.value })}
                    placeholder="Purser"
                  />
                </td>
                <td className="px-3 py-2">
                  <Input
                    value={draft.ar || ""}
                    onChange={(e) => setDraft({ ...draft, ar: e.target.value })}
                    placeholder="مدير مقصورة"
                  />
                </td>
                <td className="px-3 py-2">
                  <Input
                    value={draft.defaultPlace || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, defaultPlace: e.target.value })
                    }
                    placeholder="PUR"
                    maxLength={6}
                  />
                </td>
                <td className="px-3 py-2">
                  <div className="flex items-center gap-1 justify-center">
                    <span className="text-xs font-bold text-amber-600 dark:text-amber-400">{currency}</span>
                    <input
                      type="number"
                      min="0"
                      step="10"
                      value={draft.allowanceRate ?? 150}
                      onChange={(e) =>
                        setDraft({ ...draft, allowanceRate: Number(e.target.value) || 0 })
                      }
                      className="w-18 px-1.5 py-1 text-center text-xs font-mono font-bold rounded border border-amber-500/40 bg-amber-500/5 focus:outline-none focus:ring-1 focus:ring-amber-500"
                    />
                  </div>
                </td>
                <td className="px-3 py-2">
                  <div className="flex items-center justify-center gap-1">
                    <button
                      onClick={saveNew}
                      className="p-1.5 rounded bg-emerald-500/15 text-emerald-500 hover:bg-emerald-500/25 transition cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={cancelEdit}
                      className="p-1.5 rounded bg-slate-500/15 text-slate-400 hover:bg-slate-500/25 transition cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* ═══ Side Save & Summary Column (3 cols) ═══ */}
      <div className="lg:col-span-3 space-y-3">
        {/* ═══ Crew Allowance Receipt Per Diem Box ═══ */}
        <div className="p-3.5 rounded-xl space-y-3" style={cardStyle}>
          <div className="flex items-center gap-2 pb-2 border-b" style={{ borderColor: "var(--border-default)" }}>
            <Coins className="w-4 h-4 text-amber-500" />
            <div className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
              {lbl("إعدادات علاوة السفر والمبيت", "Per Diem / Allowance Settings")}
            </div>
          </div>

          <div className="space-y-2">
            <div>
              <label className="block text-[11px] font-bold mb-1" style={{ color: "var(--text-muted)" }}>
                {lbl("العملة الافتراضية للعلاوة", "Default Currency")}
              </label>
              <div className="grid grid-cols-4 gap-1">
                {["$", "USD", "EUR", "LYD"].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCurrency(c)}
                    className={`py-1 text-xs font-bold rounded border transition cursor-pointer text-center ${
                      currency === c
                        ? "bg-amber-500 text-slate-900 border-amber-600 shadow-2xs font-mono"
                        : "border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold mb-1" style={{ color: "var(--text-muted)" }}>
                {lbl("عدد الليالي الافتراضي", "Default Night Stops")}
              </label>
              <input
                type="number"
                min="0"
                max="30"
                value={defaultNights}
                onChange={(e) => setDefaultNights(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-2.5 py-1 text-xs font-mono font-bold rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
              />
            </div>

            <button
              type="button"
              onClick={applyTemplatePresets}
              className="w-full mt-1 px-2.5 py-2 rounded-lg border border-amber-500/35 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[11px] font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
              title={lbl("تطبيق أسعار نموذج الإيصال الرسمي: طيار 200$ · مهندس 200$ · مضيف 150$ · أمن 150$", "Apply official voucher preset: CPT/ENG $200, FA/SEC $150")}
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-amber-500" />
              <span>{lbl("تطبيق قيم النموذج المرفق", "Apply Voucher Presets")}</span>
            </button>
          </div>
        </div>

        <div className="p-3.5 rounded-xl space-y-3" style={cardStyle}>
          <div className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
            {lbl("حفظ واعتماد الوظائف والعلاوات", "Publish Positions & Rates")}
          </div>
          <button
            onClick={saveAll}
            disabled={saving}
            className="w-full px-4 py-2.5 disabled:opacity-50 text-white rounded-xl text-xs flex items-center justify-center gap-2 font-bold transition cursor-pointer"
            style={{
              background: "var(--brand-gradient)",
              boxShadow: "var(--shadow-md)",
            }}
          >
            <Save className="w-4 h-4" />
            {saving ? "…" : lbl("حفظ واعتماد التغييرات", "Save & Apply Changes")}
          </button>
        </div>

        <div
          className="p-3 rounded-xl text-xs flex items-start gap-2 leading-relaxed"
          style={{
            backgroundColor: "rgba(245, 158, 11, 0.12)",
            border: "1px solid rgba(245, 158, 11, 0.35)",
            color: "#d97706",
          }}
        >
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <b>{lbl("ملاحظة:", "Note:")}</b>{" "}
            {lbl(
              "الوظائف المضافة ستظهر فوراً في قائمة Add Position عند تعديل رحلة، وستُضاف كعمود في Table View عند تعيين عضو.",
              "New positions will appear immediately in the Add Position dropdown when editing a flight, and as a new column in Table View when assigned."
            )}
          </div>
        </div>
      </div>

      {/* ═══ Default Positions per Aircraft Section (12 cols) ═══ */}
      <div className="lg:col-span-12 rounded-xl p-4 space-y-3" style={cardStyle}>
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b" style={{ borderColor: "var(--border-default)" }}>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center">
              <Plane className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-xs font-extrabold" style={{ color: "var(--text-primary)" }}>
                {lbl("الوظائف الافتراضية لكل طائرة (تلقائياً عند إنشاء الرحلة)", "Default Crew Positions per Aircraft")}
              </h4>
              <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                {lbl(
                  "حدّد قائمة وترتيب الوظائف الافتراضية لكل طائرة. عند اختيار الطائرة في أي رحلة، ستظهر هذه الوظائف تلقائياً بالترتيب المحدد.",
                  "Configure the default positions and order for each aircraft. Selecting an aircraft on a flight automatically loads these ordered slots."
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={customAcftRegInput}
              onChange={(e) => setCustomAcftRegInput(e.target.value.toUpperCase())}
              placeholder={lbl("تسجيل طائرة مخصص (مثل 5A-XYZ)", "Custom Reg (e.g. 5A-XYZ)")}
              className="px-2.5 py-1 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 w-40 outline-none focus:border-sky-500"
            />
            <button
              type="button"
              onClick={() => {
                const reg = customAcftRegInput.trim().toUpperCase();
                if (!reg) return;
                if (!aircraftDefaultsMap[reg]) {
                  setAircraftDefaultsMap((prev) => ({
                    ...prev,
                    [reg]: [...activeDefaultKeys],
                  }));
                }
                setSelectedAcftTarget(reg);
                setCustomAcftRegInput("");
              }}
              className="px-2.5 py-1 rounded-lg text-xs font-bold bg-sky-600 text-white hover:bg-sky-700 transition cursor-pointer"
            >
              {lbl("+ إضافة", "+ Add")}
            </button>
          </div>
        </div>

        {/* Aircraft selector pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedAcftTarget("__default")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer flex items-center gap-1.5 ${
              selectedAcftTarget === "__default"
                ? "bg-sky-600 text-white border-sky-700 shadow-xs"
                : "border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 hover:border-sky-400"
            }`}
          >
            <span>🌐</span>
            <span>{lbl("الافتراضي العام", "General Default")}</span>
            <span className="text-[10px] opacity-80 font-mono">
              ({(aircraftDefaultsMap.__default || ["captain", "firstOfficer"]).length})
            </span>
          </button>

          {fleetAircraftTargets.map((ac) => {
            const hasCustom = Array.isArray(aircraftDefaultsMap[ac.reg]) && aircraftDefaultsMap[ac.reg].length > 0;
            const active = selectedAcftTarget === ac.reg;
            return (
              <button
                key={ac.reg}
                type="button"
                onClick={() => setSelectedAcftTarget(ac.reg)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-mono font-bold border transition cursor-pointer flex items-center gap-1.5 ${
                  active
                    ? "bg-indigo-600 text-white border-indigo-700 shadow-xs"
                    : hasCustom
                    ? "border-emerald-400/70 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300"
                    : "border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-indigo-400"
                }`}
              >
                <span>✈️ {ac.reg}</span>
                {ac.type && <span className="text-[10px] opacity-75">({ac.type})</span>}
                {hasCustom && (
                  <span className="px-1 rounded text-[9px] bg-emerald-600 text-white">
                    {aircraftDefaultsMap[ac.reg].length}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
          {/* Active ordered default positions for selected aircraft */}
          <div className="rounded-xl border p-3 space-y-2" style={{ borderColor: "var(--border-default)", backgroundColor: "var(--bg-app)" }}>
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-extrabold" style={{ color: "var(--text-primary)" }}>
                {selectedAcftTarget === "__default"
                  ? lbl("قائمة الوظائف الافتراضية العامة (بالترتيب)", "General Default Ordered Slots")
                  : lbl(`الوظائف الافتراضية للطائرة ${selectedAcftTarget}`, `Default Slots for ${selectedAcftTarget}`)}
              </div>
              <div className="flex items-center gap-1.5">
                {selectedAcftTarget !== "__default" && !aircraftDefaultsMap[selectedAcftTarget] && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-bold">
                    {lbl("يرث الافتراضي العام", "Inherits General")}
                  </span>
                )}
                {selectedAcftTarget !== "__default" && aircraftDefaultsMap[selectedAcftTarget] && (
                  <button
                    type="button"
                    onClick={clearCustomTargetOverride}
                    className="text-[10px] px-2 py-0.5 rounded bg-rose-500/15 text-rose-600 hover:bg-rose-500/25 font-bold cursor-pointer"
                  >
                    {lbl("استخدام الافتراضي العام", "Reset to General")}
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              {activeDefaultKeys.map((posKey, idx) => {
                const posObj = positions.find((p) => String(p.key) === String(posKey));
                if (!posObj) return null;
                return (
                  <div
                    key={posKey}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 shadow-2xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-5 h-5 rounded-md bg-sky-500/15 text-sky-700 dark:text-sky-300 text-[11px] font-mono font-extrabold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[11px] font-bold text-slate-700 dark:text-slate-200 shrink-0">
                        {posObj.short}
                      </span>
                      <span className="text-xs font-bold truncate" style={{ color: "var(--text-primary)" }}>
                        {lbl(posObj.ar || posObj.en, posObj.en || posObj.ar)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => moveTargetPosition(idx, -1)}
                        disabled={idx === 0}
                        className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-25 text-slate-600 dark:text-slate-300 cursor-pointer"
                        title={lbl("تحريك للأعلى", "Move Up")}
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveTargetPosition(idx, 1)}
                        disabled={idx === activeDefaultKeys.length - 1}
                        className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-25 text-slate-600 dark:text-slate-300 cursor-pointer"
                        title={lbl("تحريك للأسفل", "Move Down")}
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removePositionFromTarget(posKey)}
                        className="p-1 rounded hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-500 cursor-pointer"
                        title={lbl("إزالة من القائمة الافتراضية", "Remove")}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Add position chips */}
          <div className="rounded-xl border p-3 flex flex-col justify-between gap-2.5" style={{ borderColor: "var(--border-default)", backgroundColor: "var(--bg-app)" }}>
            <div className="space-y-2">
              <div className="text-xs font-extrabold" style={{ color: "var(--text-primary)" }}>
                {lbl("إضافة وظائف إلى هذه الطائرة:", "Add Positions to Selected Aircraft:")}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {positions.map((p) => {
                  const alreadyAdded = activeDefaultKeys.includes(p.key);
                  return (
                    <button
                      key={p.key}
                      type="button"
                      disabled={alreadyAdded}
                      onClick={() => addPositionToTarget(p.key)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition flex items-center gap-1.5 ${
                        alreadyAdded
                          ? "opacity-40 cursor-not-allowed bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400"
                          : "cursor-pointer bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 hover:border-sky-500 hover:bg-sky-50 dark:hover:bg-sky-950/30 text-slate-700 dark:text-slate-200"
                      }`}
                    >
                      <Plus className="w-3 h-3 text-sky-500" />
                      <span className="font-mono">{p.short}</span>
                      <span>· {lbl(p.ar || p.en, p.en || p.ar)}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t" style={{ borderColor: "var(--border-default)" }}>
              {selectedAcftTarget !== "__default" && (
                <button
                  type="button"
                  onClick={() => {
                    const base = aircraftDefaultsMap.__default || ["captain", "firstOfficer"];
                    setTargetDefaultKeys([...base]);
                    showToast(lbl("تم نسخ قائمة الافتراضي العام", "Copied General Default slots"), "info");
                  }}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-bold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5 text-sky-500" />
                  <span>{lbl("نسخ من الافتراضي العام", "Copy from General")}</span>
                </button>
              )}
              <button
                type="button"
                onClick={saveAll}
                disabled={saving}
                className="ms-auto px-3.5 py-1.5 rounded-lg text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                style={{ background: "var(--brand-gradient)" }}
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? "…" : lbl("حفظ إعدادات الطائرة", "Save Aircraft Defaults")}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ⭐ قيمة لون مساعدة (لاستخدام متسق) */
const THEME_ACCENT = "var(--brand-primary)";

export default PositionsSettingsTab;
