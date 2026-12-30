/* ═══════════════════════════════════════════════════════════
 * TRAINING MODULE — Crew Training Records, Scoped Tracks & Position Editor
 * Features:
 * 1. Dedicated Customizable Training Dashboard (Multi-Named + Drag & Drop + RBAC)
 * 2. Department Track Separation: All / Flight Crew / Cabin Crew / Engineers / Custom RBAC
 * 3. Position-Based Member Training Interface (Inline Quick-Update & Required Curriculum)
 * ═══════════════════════════════════════════════════════════ */
import { showToast, confirmAction, openPreviewModal } from "../utils/dialog";
import React, { useState, useMemo, useCallback, useRef, useEffect } from "react";
import {
  Plus,
  Edit,
  Trash2,
  Save,
  X,
  Search,
  GraduationCap,
  Gauge,
  ClipboardList,
  Upload,
  Eye,
  Download,
  Loader2,
  Briefcase,
  Shield,
  Users,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Sparkles,
} from "lucide-react";
import { useT, useBiText, useLangMode } from "../contexts";
import { useAuth } from "../contexts/AuthContext";
import {
  trainingAPI,
  uploadFile,
  toPreviewFileUrl,
  toDownloadFileUrl,
} from "../api";
import { can as checkPerm, ROLE_TEMPLATES, ALL_PERMISSIONS } from "../config/permissions";
import { fmtDate, daysUntil } from "../utils/helpers";
import {
  TRAINING_TYPES,
  TRAINING_RESULT,
  TRAINING_TRACKS,
  getPositionOptions,
  getAllowedRoles,
  resolvePositionTrack,
  resolveCrewTrainingTrack,
  getDefaultTrainingTypesForPosition,
  getCrewAssignedAircrafts,
} from "../config/constants";
import {
  DEPARTMENTS_CHANGED_EVENT,
  getDepartments,
  getDepartmentLabel,
  getUserDepartmentOptions,
  departmentMatchesUser,
} from "../utils/departments";
import {
  UNITS_CHANGED_EVENT,
  getUnits,
  getUserUnitOptions,
  unitMatchesUser,
  resolveUnitDisplay,
  findUnitMatch,
} from "../utils/units";
import { EmbeddedSectionDashboard } from "../dashboard/EmbeddedSectionDashboard";

/* Expiry status evaluation */
const getExpiryStatus = (expiryDate) => {
  if (!expiryDate)
    return {
      status: "no-expiry",
      textClass: "text-slate-500 dark:text-slate-400",
      label: "No Expiry",
    };

  const daysLeft = daysUntil(expiryDate);

  if (daysLeft < 0)
    return {
      status: "expired",
      textClass: "text-rose-600 dark:text-rose-400 font-bold",
      label: "EXPIRED",
      daysLeft,
    };
  if (daysLeft < 30)
    return {
      status: "critical",
      textClass: "text-orange-600 dark:text-orange-400 font-bold",
      label: `${daysLeft}d left`,
      daysLeft,
    };
  if (daysLeft < 90)
    return {
      status: "warning",
      textClass: "text-amber-600 dark:text-amber-400 font-semibold",
      label: `${daysLeft}d left`,
      daysLeft,
    };
  return {
    status: "valid",
    textClass: "text-emerald-600 dark:text-emerald-400 font-semibold",
    label: "Valid",
    daysLeft,
  };
};

const getTrackBadgeMeta = (trackKey) =>
  TRAINING_TRACKS.find((t) => t.key === trackKey) || TRAINING_TRACKS[0];

const doesMemberMatchPosition = (member, posObj) => {
  if (!member || !posObj) return false;
  const posKey = String(posObj.key || "").toLowerCase().trim();
  const posShort = String(posObj.short || "").toLowerCase().trim();
  const allowed = getAllowedRoles(posObj.key).map((r) => String(r).toLowerCase().trim());

  const memberRoles = [
    member.position,
    member.role,
    ...(Array.isArray(member.secondaryRoles) ? member.secondaryRoles : []),
  ]
    .filter(Boolean)
    .map((x) => String(x).toLowerCase().trim());

  return memberRoles.some(
    (r) => r === posKey || (posShort && r === posShort) || allowed.includes(r)
  );
};

export function TrainingModule({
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
  syncStatus = "idle",
  onRefresh,
  setTab,
  user: propUser,
  lang: langProp,
  setSyncStatus,
}) {
  const t = useT();
  const lbl = useBiText();
  const langMode = useLangMode();
  const { user: authUser } = useAuth();
  const activeUser = propUser || authUser;
  const lang = langProp || (langMode === "en" ? "en" : "ar");

  const can = useCallback(
    (perm) => {
      if (!activeUser || !perm) return false;
      try {
        return checkPerm(activeUser, perm);
      } catch {
        return false;
      }
    },
    [activeUser]
  );

  const canViewDashboard =
    can("training.dashboard_view") || can("training.view");
  const canCreate = can("training.create") || can("training.edit");
  const canEdit = can("training.edit");
  const canDelete = can("training.delete");
  const canManagePositions = can("training.manage_positions") || canEdit;
  const canViewAllTracks = can("training.view_all");

  const allowedTracks = useMemo(() => {
    const allowed = new Set();
    if (canViewAllTracks) {
      TRAINING_TRACKS.forEach((tr) => allowed.add(tr.key));
      return allowed;
    }
    if (can("training.scope_flight_crew")) allowed.add("flight_crew");
    if (can("training.scope_cabin_crew")) allowed.add("cabin_crew");
    if (can("training.scope_engineers")) allowed.add("engineers");
    if (can("training.scope_custom")) allowed.add("custom");
    // Fallback if role only has generic training.view and no scope keys
    if (allowed.size === 0 && can("training.view")) {
      TRAINING_TRACKS.forEach((tr) => allowed.add(tr.key));
    } else if (allowed.size > 1) {
      allowed.add("all");
    }
    return allowed;
  }, [canViewAllTracks, can]);

  const initialTrack = useMemo(() => {
    if (canViewAllTracks || allowedTracks.has("all")) return "all";
    for (const tr of TRAINING_TRACKS) {
      if (tr.key !== "all" && allowedTracks.has(tr.key)) return tr.key;
    }
    return "all";
  }, [canViewAllTracks, allowedTracks]);

  const [subView, setSubView] = useState(() =>
    canViewDashboard ? "dashboard" : "records"
  );
  const [activeTrack, setActiveTrack] = useState(initialTrack);

  useEffect(() => {
    if (!allowedTracks.has(activeTrack)) {
      setActiveTrack(initialTrack);
    }
  }, [allowedTracks, activeTrack, initialTrack]);

  const [search, setSearch] = useState("");
  const [crewFilter, setCrewFilter] = useState("");
  const [deptFilter, setDeptFilter] = useState("");
  const [unitFilter, setUnitFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [resultFilter, setResultFilter] = useState("");
  const [expiryFilter, setExpiryFilter] = useState("all");
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState({});
  const [uploadingCert, setUploadingCert] = useState(false);
  const certFileRef = useRef(null);
  const [deptVersion, setDeptVersion] = useState(0);
  const [unitVersion, setUnitVersion] = useState(0);

  useEffect(() => {
    const onDept = () => setDeptVersion((v) => v + 1);
    const onUnit = () => setUnitVersion((v) => v + 1);
    window.addEventListener(DEPARTMENTS_CHANGED_EVENT, onDept);
    window.addEventListener(UNITS_CHANGED_EVENT, onUnit);
    return () => {
      window.removeEventListener(DEPARTMENTS_CHANGED_EVENT, onDept);
      window.removeEventListener(UNITS_CHANGED_EVENT, onUnit);
    };
  }, []);

  const configuredDepts = useMemo(
    () => getDepartments(settings),
    [settings, deptVersion]
  );

  const configuredUnits = useMemo(
    () => getUnits(settings),
    [settings, unitVersion]
  );

  const departmentOptions = useMemo(
    () => getUserDepartmentOptions(settings, [...(users || []), ...(crew || [])], langMode),
    [settings, users, crew, langMode, deptVersion]
  );

  const unitOptions = useMemo(
    () => getUserUnitOptions(settings, users, crew, langMode),
    [settings, users, crew, langMode, unitVersion]
  );

  /* Position-Based Update State */
  const positionsList = useMemo(() => getPositionOptions(settings), [settings]);
  const [selectedPositionKey, setSelectedPositionKey] = useState("");
  const [selectedMemberId, setSelectedMemberId] = useState("");
  const [positionSearch, setPositionSearch] = useState("");
  const [rowDrafts, setRowDrafts] = useState({});
  const [savingRowId, setSavingRowId] = useState(null);
  const inlineFileRef = useRef(null);
  const [uploadingInlineId, setUploadingInlineId] = useState(null);

  const crewMap = useMemo(() => {
    const map = {};
    crew.forEach((c) => {
      map[c.id] = c;
    });
    return map;
  }, [crew]);

  const linkedUserByCrewId = useMemo(() => {
    const map = {};
    (users || []).forEach((u) => {
      if (u?.crewId) map[String(u.crewId)] = u;
    });
    return map;
  }, [users]);

  const resolveCrewDepartment = useCallback(
    (c) => {
      if (!c) return "";
      const linked = linkedUserByCrewId[String(c.id)];
      return String(c.department || linked?.department || "").trim();
    },
    [linkedUserByCrewId]
  );

  const resolveCrewUnit = useCallback(
    (c) => {
      if (!c) return "";
      const linked = linkedUserByCrewId[String(c.id)];
      const raw = String(c.unit || linked?.unit || "").trim();
      if (!raw) return "";
      const match = findUnitMatch(raw, configuredUnits);
      return match ? match.id : raw;
    },
    [linkedUserByCrewId, configuredUnits]
  );

  const normalizeDepartmentValue = useCallback(
    (rawVal) => {
      const raw = String(rawVal || "").trim();
      if (!raw) return "";
      const lower = raw.toLowerCase();
      const opt = departmentOptions.find((d) => {
        const cfg = configuredDepts.find((c) => c.id === d.id);
        const aliases = [
          d.id,
          d.value,
          d.label,
          d.ar,
          d.en,
          d.code,
          cfg?.id,
          cfg?.ar,
          cfg?.en,
          cfg?.code,
        ]
          .map((v) => String(v || "").trim().toLowerCase())
          .filter(Boolean);
        return aliases.includes(lower);
      });
      return opt ? opt.value : raw;
    },
    [departmentOptions, configuredDepts]
  );

  const resolveDepartmentDisplay = useCallback(
    (rawVal) => {
      const raw = String(rawVal || "").trim();
      if (!raw) return "";
      const match = configuredDepts.find((d) =>
        [d.id, d.ar, d.en, d.code]
          .map((v) => String(v || "").trim().toLowerCase())
          .filter(Boolean)
          .includes(raw.toLowerCase())
      );
      return match ? getDepartmentLabel(match, langMode) : raw;
    },
    [configuredDepts, langMode]
  );

  const doesCrewMatchDepartment = useCallback(
    (c, deptVal) => {
      if (!deptVal) return true;
      if (!c) return false;
      const effDept = resolveCrewDepartment(c);
      if (effDept && departmentMatchesUser(effDept, deptVal, configuredDepts)) {
        return true;
      }
      const effUnit = resolveCrewUnit(c);
      const unitObj = effUnit ? findUnitMatch(effUnit, configuredUnits) : null;
      if (
        unitObj?.departmentId &&
        departmentMatchesUser(unitObj.departmentId, deptVal, configuredDepts)
      ) {
        return true;
      }
      if (!effDept && !unitObj?.departmentId) {
        const track = resolveCrewTrainingTrack(c);
        const trackDeptMap = {
          flight_crew: "flight_crew",
          cabin_crew: "cabin_crew",
          engineers: "camo_maintenance",
        };
        const mappedDeptId = trackDeptMap[track];
        if (
          mappedDeptId &&
          departmentMatchesUser(mappedDeptId, deptVal, configuredDepts)
        ) {
          return true;
        }
      }
      return false;
    },
    [resolveCrewDepartment, resolveCrewUnit, configuredDepts, configuredUnits]
  );

  /* Resolve effective department track of a training record */
  const resolveRecordTrack = useCallback(
    (tr) => {
      if (tr?.targetGroup && tr.targetGroup !== "all") {
        return tr.targetGroup;
      }
      if (tr?.positionCode) {
        const pt = resolvePositionTrack(tr.positionCode);
        if (pt !== "all") return pt;
      }
      const member = crewMap[tr?.crewId];
      if (member) {
        return resolveCrewTrainingTrack(member);
      }
      return "all";
    },
    [crewMap]
  );

  /* Check if user is allowed to see a specific training record */
  const canUserAccessRecord = useCallback(
    (tr) => {
      if (canViewAllTracks) return true;
      const tg = tr?.targetGroup || "all";
      if (tg === "custom") {
        if (!allowedTracks.has("custom")) return false;
        const rList = Array.isArray(tr.allowedRoles) ? tr.allowedRoles : [];
        const pList = Array.isArray(tr.allowedPerms) ? tr.allowedPerms : [];
        if (rList.length === 0 && pList.length === 0) return true;
        const userRoleNorm = String(activeUser?.role || "").toLowerCase().trim();
        const roleMatch = rList.some(
          (r) => String(r).toLowerCase().trim() === userRoleNorm
        );
        const permMatch = pList.some((p) => can(p));
        const selfMatch =
          activeUser?.crewId && String(activeUser.crewId) === String(tr.crewId);
        return roleMatch || permMatch || selfMatch;
      }
      const effectiveTrack = resolveRecordTrack(tr);
      if (effectiveTrack === "all") return true;
      return allowedTracks.has(effectiveTrack);
    },
    [canViewAllTracks, allowedTracks, activeUser, can, resolveRecordTrack]
  );

  /* Track-scoped visible records */
  const accessibleTraining = useMemo(
    () => training.filter(canUserAccessRecord),
    [training, canUserAccessRecord]
  );

  /* Counts per Track */
  const trackCounts = useMemo(() => {
    const counts = {
      all: accessibleTraining.length,
      flight_crew: 0,
      cabin_crew: 0,
      engineers: 0,
      custom: 0,
    };
    accessibleTraining.forEach((tr) => {
      const eff = resolveRecordTrack(tr);
      if (counts[eff] !== undefined) counts[eff] += 1;
    });
    return counts;
  }, [accessibleTraining, resolveRecordTrack]);

  /* All crew allowed by user's RBAC scopes */
  const permittedCrew = useMemo(() => {
    return crew.filter((c) => {
      const cTrack = resolveCrewTrainingTrack(c);
      if (!canViewAllTracks && cTrack !== "all" && !allowedTracks.has(cTrack)) {
        return false;
      }
      return true;
    });
  }, [crew, canViewAllTracks, allowedTracks]);

  /* Visible crew matching active track & user scopes */
  const scopedCrew = useMemo(() => {
    return permittedCrew.filter((c) => {
      const cTrack = resolveCrewTrainingTrack(c);
      if (activeTrack === "all" || activeTrack === "custom") return true;
      return cTrack === activeTrack || cTrack === "all";
    });
  }, [permittedCrew, activeTrack]);

  /* Modal unit options narrowed by chosen department (if any) */
  const modalUnitOptions = useMemo(() => {
    if (!draft.department) return unitOptions;
    return unitOptions.filter((u) => {
      const cfg = configuredUnits.find((cu) => cu.id === u.id);
      if (!cfg?.departmentId) return true;
      return departmentMatchesUser(cfg.departmentId, draft.department, configuredDepts);
    });
  }, [unitOptions, draft.department, configuredUnits, configuredDepts]);

  /* Modal crew list filtered by selected Department & Unit */
  const modalFilteredCrew = useMemo(() => {
    const base = draft.department || draft.unit ? permittedCrew : scopedCrew;
    return base.filter((c) => {
      if (draft.department && !doesCrewMatchDepartment(c, draft.department)) {
        return false;
      }
      if (draft.unit) {
        const effUnit = resolveCrewUnit(c);
        if (!unitMatchesUser(effUnit, draft.unit, configuredUnits)) {
          return false;
        }
      }
      return true;
    });
  }, [
    draft.department,
    draft.unit,
    permittedCrew,
    scopedCrew,
    doesCrewMatchDepartment,
    resolveCrewUnit,
    configuredUnits,
  ]);

  const handleCertUpload = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setUploadingCert(true);
    try {
      const r = await uploadFile(f, "certificates");
      setDraft((prev) => ({ ...prev, certificate: r.fileUrl }));
      showToast(
        lbl(
          "تم رفع الشهادة بنجاح",
          "Certificate uploaded successfully"
        ),
        "success"
      );
    } catch (err) {
      showToast(
        lbl("فشل رفع الشهادة: ", "Upload failed: ") + err.message,
        "error"
      );
    } finally {
      setUploadingCert(false);
      e.target.value = "";
    }
  };

  /* Filtering for Records view */
  const filtered = useMemo(() => {
    return accessibleTraining
      .filter((tr) => {
        if (activeTrack !== "all") {
          if (activeTrack === "custom") {
            if (tr.targetGroup !== "custom") return false;
          } else {
            const eff = resolveRecordTrack(tr);
            if (eff !== activeTrack) return false;
          }
        }
        if (search) {
          const q = search.toLowerCase();
          const member = crewMap[tr.crewId];
          const trUnit = resolveUnitDisplay(tr.unit || resolveCrewUnit(member), configuredUnits, langMode).toLowerCase();
          const trDept = resolveDepartmentDisplay(tr.department || resolveCrewDepartment(member)).toLowerCase();
          if (
            !tr.crewName?.toLowerCase().includes(q) &&
            !tr.title?.toLowerCase().includes(q) &&
            !tr.instructor?.toLowerCase().includes(q) &&
            !tr.location?.toLowerCase().includes(q) &&
            !tr.positionCode?.toLowerCase().includes(q) &&
            !trUnit.includes(q) &&
            !trDept.includes(q)
          )
            return false;
        }
        if (crewFilter && tr.crewId !== crewFilter) return false;
        if (deptFilter) {
          const member = crewMap[tr.crewId];
          const effDept = tr.department || resolveCrewDepartment(member);
          if (!departmentMatchesUser(effDept, deptFilter, configuredDepts)) return false;
        }
        if (unitFilter) {
          const member = crewMap[tr.crewId];
          const effUnit = tr.unit || resolveCrewUnit(member);
          if (!unitMatchesUser(effUnit, unitFilter, configuredUnits)) return false;
        }
        if (typeFilter && tr.type !== typeFilter) return false;
        if (resultFilter && tr.result !== resultFilter) return false;

        if (expiryFilter !== "all") {
          const exp = getExpiryStatus(tr.expiryDate);
          if (expiryFilter === "expired" && exp.status !== "expired")
            return false;
          if (expiryFilter === "critical" && exp.status !== "critical")
            return false;
          if (expiryFilter === "warning" && exp.status !== "warning")
            return false;
          if (expiryFilter === "valid" && exp.status !== "valid") return false;
        }

        return true;
      })
      .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  }, [
    accessibleTraining,
    activeTrack,
    resolveRecordTrack,
    search,
    crewFilter,
    deptFilter,
    unitFilter,
    typeFilter,
    resultFilter,
    expiryFilter,
    crewMap,
    resolveCrewUnit,
    resolveCrewDepartment,
    configuredUnits,
    configuredDepts,
    langMode,
    resolveDepartmentDisplay,
  ]);

  /* Stats for active track */
  const stats = useMemo(() => {
    const base =
      activeTrack === "all"
        ? accessibleTraining
        : accessibleTraining.filter((tr) =>
            activeTrack === "custom"
              ? tr.targetGroup === "custom"
              : resolveRecordTrack(tr) === activeTrack
          );
    const s = {
      total: base.length,
      passed: base.filter((tr) => tr.result === "PASS").length,
      failed: base.filter((tr) => tr.result === "FAIL").length,
      expired: base.filter(
        (tr) => getExpiryStatus(tr.expiryDate).status === "expired"
      ).length,
      critical: base.filter(
        (tr) => getExpiryStatus(tr.expiryDate).status === "critical"
      ).length,
    };
    return s;
  }, [accessibleTraining, activeTrack, resolveRecordTrack]);

  /* Crew Summary */
  const crewSummary = useMemo(() => {
    const summary = {};
    crew.forEach((c) => {
      const myTraining = accessibleTraining.filter((tr) => tr.crewId === c.id);
      const expired = myTraining.filter(
        (tr) => getExpiryStatus(tr.expiryDate).status === "expired"
      ).length;
      const critical = myTraining.filter(
        (tr) => getExpiryStatus(tr.expiryDate).status === "critical"
      ).length;
      summary[c.id] = { total: myTraining.length, expired, critical };
    });
    return summary;
  }, [crew, accessibleTraining]);

  /* Available roles for Custom RBAC picker */
  const availableRoleOptions = useMemo(() => {
    const map = new Map();
    Object.entries(ROLE_TEMPLATES).forEach(([k, v]) => {
      map.set(k, {
        key: k,
        label_en: v.label_en,
        label_ar: v.label_ar,
      });
    });
    (Array.isArray(roles) ? roles : []).forEach((r) => {
      const key = r.key || r.id || r.name;
      if (!key) return;
      map.set(key, {
        key,
        label_en: r.label_en || r.name || key,
        label_ar: r.label_ar || r.name || key,
      });
    });
    return Array.from(map.values());
  }, [roles]);

  /* Key Training & Dept Permissions for Custom RBAC picker */
  const availableCustomPerms = useMemo(() => {
    const keys = [
      ...(ALL_PERMISSIONS.training?.perms || []),
      { key: "camo.view", en: "CAMO Access", ar: "قسم CAMO" },
      { key: "camo.edit", en: "CAMO Edit", ar: "تعديل CAMO" },
      { key: "schedule.view", en: "Schedule Access", ar: "قسم الجدول" },
      { key: "crew.view", en: "Crew Access", ar: "قسم الطاقم" },
      { key: "quality.view", en: "Quality Access", ar: "قسم الجودة" },
    ];
    return keys;
  }, []);

  /* CRUD */
  const openNew = (prefill = {}) => {
    if (!canCreate) return;
    const preCrew = prefill.crewId ? crewMap[prefill.crewId] : null;
    const defaultGroup =
      prefill.targetGroup ||
      (activeTrack !== "all"
        ? activeTrack
        : preCrew
        ? resolveCrewTrainingTrack(preCrew)
        : "all");
    const defaultPos =
      prefill.positionCode || preCrew?.position || preCrew?.role || "";
    const defaultUnit =
      prefill.unit !== undefined ? prefill.unit : resolveCrewUnit(preCrew);
    const defaultDepartment = normalizeDepartmentValue(
      prefill.department !== undefined
        ? prefill.department
        : resolveCrewDepartment(preCrew)
    );
    setDraft({
      crewId: prefill.crewId || "",
      crewName: prefill.crewName || preCrew?.fullName || "",
      type: prefill.type || "SIMULATOR",
      title: prefill.title || "",
      date: new Date().toISOString().slice(0, 10),
      expiryDate: "",
      instructor: "",
      location: "",
      result: "PASS",
      score: "",
      notes: "",
      certificate: "",
      targetGroup: defaultGroup,
      positionCode: defaultPos,
      unit: defaultUnit,
      department: defaultDepartment,
      allowedRoles: Array.isArray(prefill.allowedRoles) ? prefill.allowedRoles : [],
      allowedPerms: Array.isArray(prefill.allowedPerms) ? prefill.allowedPerms : [],
    });
    setEditing("new");
  };

  const openEdit = (tr) => {
    if (!canEdit) return;
    const member = tr?.crewId ? crewMap[tr.crewId] : null;
    const rawUnit = tr.unit || resolveCrewUnit(member);
    const unitMatch = rawUnit ? findUnitMatch(rawUnit, configuredUnits) : null;
    setDraft({
      ...tr,
      targetGroup: tr.targetGroup || resolveRecordTrack(tr) || "all",
      positionCode: tr.positionCode || "",
      unit: unitMatch ? unitMatch.id : rawUnit,
      department: normalizeDepartmentValue(
        tr.department || resolveCrewDepartment(member)
      ),
      allowedRoles: Array.isArray(tr.allowedRoles) ? tr.allowedRoles : [],
      allowedPerms: Array.isArray(tr.allowedPerms) ? tr.allowedPerms : [],
    });
    setEditing(tr.id);
  };

  const save = async () => {
    if (!draft.crewId || !draft.date) {
      showToast(
        lbl("يرجى اختيار الطاقم والتاريخ", "Crew and date are required"),
        "warning"
      );
      return;
    }
    setSyncStatus?.("syncing");
    try {
      if (editing === "new") {
        const created = await trainingAPI.create(draft);
        setTraining([...training, { ...draft, id: created.id }]);
      } else {
        await trainingAPI.update(editing, draft);
        setTraining(
          training.map((tr) =>
            tr.id === editing ? { ...draft, id: editing } : tr
          )
        );
      }
      setEditing(null);
      setSyncStatus?.("synced");
      showToast(lbl("تم الحفظ بنجاح", "Saved successfully"), "success");
    } catch (e) {
      showToast("Save failed: " + e.message, "error");
      setSyncStatus?.("error");
    }
  };

  const remove = async (id) => {
    if (!canDelete) return;
    if (!(await confirmAction(t.confirmDelete))) return;
    try {
      await trainingAPI.remove(id);
      setTraining(training.filter((tr) => tr.id !== id));
    } catch (e) {
      showToast("Delete failed: " + e.message, "error");
    }
  };

  /* ═══ POSITION-BASED MEMBER TRAINING VIEW HELPERS ═══ */
  const visiblePositions = useMemo(() => {
    return positionsList.filter((pos) => {
      const pt = resolvePositionTrack(pos.key);
      if (!canViewAllTracks && pt !== "all" && !allowedTracks.has(pt)) {
        return false;
      }
      if (activeTrack === "all" || activeTrack === "custom") return true;
      return pt === activeTrack || pt === "all";
    });
  }, [positionsList, canViewAllTracks, allowedTracks, activeTrack]);

  useEffect(() => {
    if (
      selectedPositionKey &&
      !visiblePositions.some((p) => p.key === selectedPositionKey)
    ) {
      setSelectedPositionKey("");
    }
  }, [visiblePositions, selectedPositionKey]);

  const positionMembers = useMemo(() => {
    const selectedPosObj = visiblePositions.find(
      (p) => p.key === selectedPositionKey
    );
    const baseList = selectedPosObj
      ? scopedCrew.filter((m) => doesMemberMatchPosition(m, selectedPosObj))
      : scopedCrew;

    if (!positionSearch.trim()) return baseList;
    const q = positionSearch.toLowerCase().trim();
    return baseList.filter(
      (m) =>
        m.fullName?.toLowerCase().includes(q) ||
        m.empNo?.toLowerCase().includes(q) ||
        m.role?.toLowerCase().includes(q)
    );
  }, [scopedCrew, visiblePositions, selectedPositionKey, positionSearch]);

  useEffect(() => {
    if (positionMembers.length === 0) {
      setSelectedMemberId("");
      return;
    }
    if (!positionMembers.some((m) => m.id === selectedMemberId)) {
      setSelectedMemberId(positionMembers[0].id);
    }
  }, [positionMembers, selectedMemberId]);

  const selectedMember = useMemo(
    () => crewMap[selectedMemberId] || null,
    [crewMap, selectedMemberId]
  );

  const selectedMemberRecords = useMemo(() => {
    if (!selectedMember) return [];
    return accessibleTraining
      .filter((tr) => tr.crewId === selectedMember.id)
      .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  }, [accessibleTraining, selectedMember]);

  const selectedMemberTrack = useMemo(
    () =>
      selectedMember
        ? resolveCrewTrainingTrack(selectedMember)
        : activeTrack !== "all"
        ? activeTrack
        : "all",
    [selectedMember, activeTrack]
  );

  const requiredCurriculumTypes = useMemo(() => {
    if (!selectedMember) return [];
    const posKey =
      selectedPositionKey || selectedMember.position || selectedMember.role;
    return getDefaultTrainingTypesForPosition(posKey, selectedMemberTrack);
  }, [selectedMember, selectedPositionKey, selectedMemberTrack]);

  const getInlineDraft = (tr) => rowDrafts[tr.id] || tr;

  const setInlineField = (tr, field, value) => {
    setRowDrafts((prev) => ({
      ...prev,
      [tr.id]: { ...(prev[tr.id] || tr), [field]: value },
    }));
  };

  const saveInlineRow = async (tr) => {
    if (!canManagePositions) return;
    const payload = rowDrafts[tr.id] || tr;
    setSavingRowId(tr.id);
    setSyncStatus?.("syncing");
    try {
      await trainingAPI.update(tr.id, payload);
      setTraining(
        training.map((item) =>
          item.id === tr.id ? { ...payload, id: tr.id } : item
        )
      );
      setRowDrafts((prev) => {
        const next = { ...prev };
        delete next[tr.id];
        return next;
      });
      setSyncStatus?.("synced");
      showToast(lbl("تم تحديث سجل التدريب", "Training record updated"), "success");
    } catch (e) {
      showToast("Update failed: " + e.message, "error");
      setSyncStatus?.("error");
    } finally {
      setSavingRowId(null);
    }
  };

  const handleInlineCertUpload = async (e) => {
    const f = e.target.files?.[0];
    const targetId = uploadingInlineId;
    if (!f || !targetId) return;
    try {
      const r = await uploadFile(f, "certificates");
      const orig = training.find((x) => x.id === targetId);
      if (orig) {
        const updated = { ...(rowDrafts[targetId] || orig), certificate: r.fileUrl };
        setRowDrafts((prev) => ({ ...prev, [targetId]: updated }));
      }
      showToast(
        lbl("تم رفع الشهادة، اضغط حفظ لتثبيت التغيير", "Certificate uploaded, press Save to apply"),
        "success"
      );
    } catch (err) {
      showToast(lbl("فشل الرفع: ", "Upload failed: ") + err.message, "error");
    } finally {
      setUploadingInlineId(null);
      e.target.value = "";
    }
  };

  return (
    <div className="space-y-2.5 fade-in">
      {/* ═══ COMPACT HEADER + SUB-VIEW SWITCHER ═══ */}
      <div
        className="rounded-xl px-3.5 py-2.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5"
        style={{
          backgroundColor: "var(--bg-card)",
          border: "1px solid var(--border-default)",
        }}
      >
        <div className="flex items-center gap-2.5">
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0"
            style={{ background: "var(--brand-gradient)" }}
          >
            <GraduationCap className="w-4 h-4" />
          </div>
          <div>
            <h2
              className="text-sm sm:text-base font-bold leading-tight"
              style={{ color: "var(--text-primary)" }}
            >
              {t.trainingTitle || lbl("إدارة التدريب والتأهيل", "Crew Training & Qualifications")}
            </h2>
            <p
              className="text-[11px] font-mono tabular-nums"
              style={{ color: "var(--text-muted)" }}
            >
              {stats.total} {t.totalRecords} · {stats.passed} {t.passed} ·{" "}
              {stats.expired} {t.expired}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div
            className="flex items-center rounded-lg p-0.5 text-xs gap-0.5"
            style={{
              backgroundColor: "var(--bg-app)",
              border: "1px solid var(--border-default)",
            }}
          >
            {canViewDashboard && (
              <button
                type="button"
                onClick={() => setSubView("dashboard")}
                className="px-2.5 py-1.5 rounded-md font-semibold flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
                style={
                  subView === "dashboard"
                    ? {
                        backgroundColor: "var(--bg-card)",
                        color: "var(--brand-primary)",
                        boxShadow: "var(--shadow-sm)",
                      }
                    : { color: "var(--text-muted)" }
                }
              >
                <Gauge className="w-3.5 h-3.5" />
                {lbl("الداشبورد", "Dashboard")}
              </button>
            )}

            <button
              type="button"
              onClick={() => setSubView("records")}
              className="px-2.5 py-1.5 rounded-md font-semibold flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
              style={
                subView === "records"
                  ? {
                      backgroundColor: "var(--bg-card)",
                      color: "var(--brand-primary)",
                      boxShadow: "var(--shadow-sm)",
                    }
                  : { color: "var(--text-muted)" }
              }
            >
              <ClipboardList className="w-3.5 h-3.5" />
              {lbl("السجلات", "Records")}
              <span className="font-mono tabular-nums text-[10px] opacity-80">
                ({stats.total})
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSubView("by_position")}
              className="px-2.5 py-1.5 rounded-md font-semibold flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
              style={
                subView === "by_position"
                  ? {
                      backgroundColor: "var(--bg-card)",
                      color: "var(--brand-primary)",
                      boxShadow: "var(--shadow-sm)",
                    }
                  : { color: "var(--text-muted)" }
              }
            >
              <Briefcase className="w-3.5 h-3.5" />
              {lbl("التحديث حسب البوزشن", "By Position")}
            </button>
          </div>

          {canCreate && (
            <button
              type="button"
              onClick={() => openNew()}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold text-white transition hover:opacity-90 whitespace-nowrap shrink-0"
              style={{ background: "var(--brand-gradient)" }}
            >
              <Plus className="w-3.5 h-3.5" /> {t.newTraining}
            </button>
          )}
        </div>
      </div>

      {/* ═══ DEPARTMENT / TRACK SEPARATION BAR (Scoped by RBAC) ═══ */}
      {subView !== "dashboard" && (
        <div
          className="rounded-xl px-2.5 py-2 flex flex-wrap items-center justify-between gap-2"
          style={{
            backgroundColor: "var(--bg-card)",
            border: "1px solid var(--border-default)",
          }}
        >
          <div className="flex items-center gap-1.5 flex-wrap">
            <span
              className="text-[11px] font-bold px-1.5 flex items-center gap-1"
              style={{ color: "var(--text-muted)" }}
            >
              <Shield className="w-3.5 h-3.5" />
              {lbl("القسم / التخصص:", "Track:")}
            </span>
            {TRAINING_TRACKS.map((tr) => {
              const isPermitted = allowedTracks.has(tr.key);
              if (!isPermitted) return null;
              const active = activeTrack === tr.key;
              return (
                <button
                  key={tr.key}
                  type="button"
                  onClick={() => {
                    setActiveTrack(tr.key);
                    setCrewFilter("");
                  }}
                  title={lbl(tr.desc_ar, tr.desc_en)}
                  className="px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap"
                  style={
                    active
                      ? {
                          backgroundColor: tr.color,
                          color: "#ffffff",
                        }
                      : {
                          backgroundColor: "var(--bg-app)",
                          color: "var(--text-primary)",
                          border: "1px solid var(--border-default)",
                        }
                  }
                >
                  <span>{lbl(tr.label_ar, tr.label_en)}</span>
                  <span
                    className={`font-mono tabular-nums text-[10px] px-1 rounded ${
                      active ? "bg-white/20 text-white" : "opacity-75"
                    }`}
                  >
                    {trackCounts[tr.key] ?? 0}
                  </span>
                </button>
              );
            })}
          </div>

          {!canViewAllTracks && (
            <span
              className="text-[10px] font-semibold flex items-center gap-1 px-2 py-0.5 rounded"
              style={{
                backgroundColor: "var(--bg-app)",
                color: "var(--text-muted)",
              }}
            >
              <Lock className="w-3 h-3" />
              {lbl("عرض مخصص حسب صلاحياتك", "Scoped to your RBAC tracks")}
            </span>
          )}
        </div>
      )}

      {/* ═══ SUB-VIEW 1: Dedicated Customizable Training Dashboard ═══ */}
      {subView === "dashboard" && canViewDashboard ? (
        <EmbeddedSectionDashboard
          scope="training"
          defaultPresetKey="training"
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
          training={accessibleTraining}
          auditLogs={auditLogs}
          loginHistory={loginHistory}
          settings={settings}
          syncStatus={syncStatus}
          onRefresh={onRefresh}
          setTab={setTab}
          lang={lang}
        />
      ) : subView === "by_position" ? (
        /* ═══ SUB-VIEW 3: POSITION-BASED MEMBER TRAINING UPDATE WORKSPACE ═══ */
        <div className="space-y-2.5">
          {/* Position Filter Pills */}
          <div
            className="rounded-xl p-2.5 flex items-center gap-1.5 flex-wrap"
            style={{
              backgroundColor: "var(--bg-card)",
              border: "1px solid var(--border-default)",
            }}
          >
            <button
              type="button"
              onClick={() => setSelectedPositionKey("")}
              className="px-2.5 py-1 rounded-lg text-xs font-bold transition whitespace-nowrap"
              style={
                selectedPositionKey === ""
                  ? {
                      background: "var(--brand-gradient)",
                      color: "#fff",
                    }
                  : {
                      backgroundColor: "var(--bg-app)",
                      color: "var(--text-muted)",
                      border: "1px solid var(--border-default)",
                    }
              }
            >
              {lbl("جميع البوزشنات", "All Positions")} ({scopedCrew.length})
            </button>
            {visiblePositions.map((pos) => {
              const cnt = scopedCrew.filter((m) =>
                doesMemberMatchPosition(m, pos)
              ).length;
              const active = selectedPositionKey === pos.key;
              return (
                <button
                  key={pos.key}
                  type="button"
                  onClick={() => setSelectedPositionKey(pos.key)}
                  className="px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition whitespace-nowrap"
                  style={
                    active
                      ? {
                          backgroundColor: "var(--brand-primary)",
                          color: "#fff",
                        }
                      : {
                          backgroundColor: "var(--bg-app)",
                          color: "var(--text-primary)",
                          border: "1px solid var(--border-default)",
                        }
                  }
                >
                  <span className="font-mono font-bold text-[10px]">
                    {pos.short || pos.key}
                  </span>
                  <span>{lbl(pos.ar, pos.en)}</span>
                  <span className="font-mono tabular-nums text-[10px] opacity-80">
                    ({cnt})
                  </span>
                </button>
              );
            })}
          </div>

          <input
            ref={inlineFileRef}
            type="file"
            accept=".pdf,image/*"
            onChange={handleInlineCertUpload}
            className="hidden"
          />

          {/* Split Master-Detail Panel */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-start">
            {/* Left: Member List in Selected Position */}
            <div
              className="lg:col-span-4 rounded-xl p-2.5 space-y-2"
              style={{
                backgroundColor: "var(--bg-card)",
                border: "1px solid var(--border-default)",
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div
                  className="text-xs font-bold flex items-center gap-1.5"
                  style={{ color: "var(--text-primary)" }}
                >
                  <Users className="w-3.5 h-3.5 text-sky-500" />
                  <span>{lbl("الأعضاء حسب البوزشن", "Members by Position")}</span>
                </div>
                <span
                  className="text-[11px] font-mono tabular-nums"
                  style={{ color: "var(--text-muted)" }}
                >
                  {positionMembers.length}
                </span>
              </div>

              <div className="relative">
                <Search
                  className="w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 start-2.5"
                  style={{ color: "var(--text-muted)" }}
                />
                <input
                  value={positionSearch}
                  onChange={(e) => setPositionSearch(e.target.value)}
                  placeholder={lbl("بحث بالاسم أو الرقم الوظيفي...", "Search member...")}
                  className="w-full ps-8 pe-2.5 py-1.5 rounded-lg text-xs outline-none"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    border: "1px solid var(--border-default)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>

              <div className="space-y-1 max-h-[540px] overflow-y-auto pe-0.5">
                {positionMembers.length === 0 ? (
                  <div
                    className="p-6 text-center text-xs"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {lbl("لا يوجد أعضاء مطابقون لهذا البوزشن", "No members match this position")}
                  </div>
                ) : (
                  positionMembers.map((m) => {
                    const s = crewSummary[m.id] || {
                      total: 0,
                      expired: 0,
                      critical: 0,
                    };
                    const active = selectedMemberId === m.id;
                    const mTrack = getTrackBadgeMeta(resolveCrewTrainingTrack(m));
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSelectedMemberId(m.id)}
                        className="w-full text-start p-2 rounded-lg text-xs transition flex items-center justify-between gap-2"
                        style={
                          active
                            ? {
                                backgroundColor: "var(--bg-app)",
                                border: "1.5px solid var(--brand-primary)",
                              }
                            : {
                                backgroundColor: "var(--bg-app)",
                                border: "1px solid var(--border-default)",
                              }
                        }
                      >
                        <div className="min-w-0 flex-1">
                          <div
                            className="font-bold truncate"
                            style={{ color: "var(--text-primary)" }}
                          >
                            {m.fullName}
                          </div>
                          <div
                            className="text-[10px] font-mono tabular-nums flex items-center gap-1.5 mt-0.5"
                            style={{ color: "var(--text-muted)" }}
                          >
                            <span>{m.empNo || "—"}</span>
                            <span>·</span>
                            <span className="uppercase">{m.role || m.position || "—"}</span>
                            <span>·</span>
                            <span style={{ color: mTrack.color }}>
                              {lbl(mTrack.label_ar, mTrack.label_en)}
                            </span>
                          </div>
                        </div>
                        <div className="text-end shrink-0 font-mono tabular-nums text-[10px]">
                          <div style={{ color: "var(--text-primary)" }} className="font-bold">
                            {s.total} {lbl("دورة", "tr")}
                          </div>
                          {s.expired > 0 ? (
                            <span className="text-rose-600 dark:text-rose-400 font-bold">
                              {s.expired} {lbl("منتهي", "exp")}
                            </span>
                          ) : s.critical > 0 ? (
                            <span className="text-amber-600 dark:text-amber-400 font-bold">
                              {s.critical} {lbl("حرج", "crit")}
                            </span>
                          ) : (
                            <span className="text-emerald-600 dark:text-emerald-400">
                              ✓ {lbl("مؤهل", "OK")}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right: Selected Member Training & Position Update Workspace */}
            <div
              className="lg:col-span-8 rounded-xl p-3 space-y-2.5"
              style={{
                backgroundColor: "var(--bg-card)",
                border: "1px solid var(--border-default)",
              }}
            >
              {!selectedMember ? (
                <div
                  className="p-12 text-center text-xs"
                  style={{ color: "var(--text-muted)" }}
                >
                  {lbl("اختر عضواً من القائمة لعرض وتحديث تدريباته حسب البوزشن", "Select a member to inspect & update position training")}
                </div>
              ) : (
                <>
                  {/* Member Info Header */}
                  <div
                    className="p-2.5 rounded-lg flex flex-wrap items-center justify-between gap-2"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      border: "1px solid var(--border-default)",
                    }}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className="text-sm font-bold"
                          style={{ color: "var(--text-primary)" }}
                        >
                          {selectedMember.fullName}
                        </span>
                        <span
                          className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold text-white"
                          style={{
                            backgroundColor:
                              getTrackBadgeMeta(selectedMemberTrack).color,
                          }}
                        >
                          {lbl(
                            getTrackBadgeMeta(selectedMemberTrack).label_ar,
                            getTrackBadgeMeta(selectedMemberTrack).label_en
                          )}
                        </span>
                        <span
                          className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold"
                          style={{
                            backgroundColor: "var(--bg-card)",
                            border: "1px solid var(--border-default)",
                            color: "var(--text-primary)",
                          }}
                        >
                          {selectedMember.role || selectedMember.position || "CREW"}
                        </span>
                      </div>
                      <div
                        className="text-[11px] font-mono tabular-nums mt-0.5 flex items-center gap-2 flex-wrap"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <span>ID: {selectedMember.empNo || selectedMember.id}</span>
                        <span>·</span>
                        <span>Base: {selectedMember.base || "—"}</span>
                        {resolveCrewUnit(selectedMember) && (
                          <>
                            <span>·</span>
                            <span>
                              {resolveUnitDisplay(
                                resolveCrewUnit(selectedMember),
                                configuredUnits,
                                langMode
                              )}
                            </span>
                          </>
                        )}
                        {resolveCrewDepartment(selectedMember) && (
                          <>
                            <span>·</span>
                            <span>
                              {resolveDepartmentDisplay(
                                resolveCrewDepartment(selectedMember)
                              )}
                            </span>
                          </>
                        )}
                        {getCrewAssignedAircrafts(selectedMember).length > 0 && (
                          <>
                            <span>·</span>
                            <span>
                              ACFT: {getCrewAssignedAircrafts(selectedMember).join(", ")}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    {canCreate && (
                      <button
                        type="button"
                        onClick={() =>
                          openNew({
                            crewId: selectedMember.id,
                            crewName: selectedMember.fullName,
                            targetGroup: selectedMemberTrack,
                            positionCode:
                              selectedPositionKey ||
                              selectedMember.position ||
                              selectedMember.role ||
                              "",
                          })
                        }
                        className="px-2.5 py-1.5 rounded-lg text-xs font-bold text-white flex items-center gap-1 shrink-0"
                        style={{ background: "var(--brand-gradient)" }}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {lbl("إضافة تدريب للعضو", "Add Member Training")}
                      </button>
                    )}
                  </div>

                  {/* Required Position Curriculum Checklist */}
                  <div>
                    <div
                      className="text-[11px] font-bold mb-1.5 flex items-center justify-between"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <span className="flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                        {lbl(
                          "الدورات الأساسية المطلوبة لهذا البوزشن (انقر للإضافة أو التجديد):",
                          "Required Curriculum for Position (click to add/renew):"
                        )}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5">
                      {requiredCurriculumTypes.map((courseKey) => {
                        const courseMeta = TRAINING_TYPES[courseKey] || {
                          label_ar: courseKey,
                          label_en: courseKey,
                        };
                        const latest = selectedMemberRecords.find(
                          (r) => r.type === courseKey
                        );
                        const exp = latest ? getExpiryStatus(latest.expiryDate) : null;
                        const isExpiredOrMissing =
                          !latest || exp?.status === "expired";
                        const isCrit = exp?.status === "critical";

                        return (
                          <button
                            key={courseKey}
                            type="button"
                            onClick={() => {
                              if (!latest) {
                                openNew({
                                  crewId: selectedMember.id,
                                  crewName: selectedMember.fullName,
                                  type: courseKey,
                                  title: lbl(courseMeta.label_ar, courseMeta.label_en),
                                  targetGroup: selectedMemberTrack,
                                  positionCode:
                                    selectedPositionKey ||
                                    selectedMember.position ||
                                    selectedMember.role ||
                                    "",
                                });
                              } else {
                                openEdit(latest);
                              }
                            }}
                            className="p-2 rounded-lg text-start text-[11px] transition hover:opacity-90 flex flex-col justify-between gap-1"
                            style={{
                              backgroundColor: "var(--bg-app)",
                              border: isExpiredOrMissing
                                ? "1px solid rgba(225, 29, 72, 0.35)"
                                : isCrit
                                ? "1px solid rgba(217, 119, 6, 0.45)"
                                : "1px solid rgba(16, 185, 129, 0.35)",
                            }}
                          >
                            <div
                              className="font-bold truncate"
                              style={{ color: "var(--text-primary)" }}
                            >
                              {lbl(courseMeta.label_ar, courseMeta.label_en)}
                            </div>
                            <div className="flex items-center justify-between gap-1 font-mono tabular-nums text-[10px]">
                              {latest ? (
                                <span className={exp?.textClass || ""}>
                                  {latest.expiryDate
                                    ? fmtDate(latest.expiryDate)
                                    : latest.result}
                                </span>
                              ) : (
                                <span className="text-rose-600 dark:text-rose-400 font-semibold">
                                  {lbl("غير مسجل +", "Missing +")}
                                </span>
                              )}
                              {latest ? (
                                exp?.status === "expired" ? (
                                  <AlertTriangle className="w-3 h-3 text-rose-500 shrink-0" />
                                ) : (
                                  <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" />
                                )
                              ) : (
                                <Plus className="w-3 h-3 text-sky-500 shrink-0" />
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Direct Inline Edit Table for Member Records */}
                  <div
                    className="rounded-lg overflow-hidden"
                    style={{ border: "1px solid var(--border-default)" }}
                  >
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs border-collapse">
                        <thead>
                          <tr
                            style={{
                              backgroundColor: "var(--bg-app)",
                              borderBottom: "1px solid var(--border-default)",
                              color: "var(--text-muted)",
                            }}
                          >
                            <th className="px-2.5 py-2 text-start font-bold">
                              {lbl("الدورة والتخصص", "Course & Track")}
                            </th>
                            <th className="px-2 py-2 text-start font-bold">
                              {t.date}
                            </th>
                            <th className="px-2 py-2 text-start font-bold">
                              {t.trainingExpiry}
                            </th>
                            <th className="px-2 py-2 text-start font-bold">
                              {t.result}
                            </th>
                            <th className="px-2 py-2 text-start font-bold">
                              {t.score}
                            </th>
                            <th className="px-2 py-2 text-start font-bold">
                              {t.instructor}
                            </th>
                            <th className="px-2 py-2 text-start font-bold">
                              {t.actions}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border-default)]">
                          {selectedMemberRecords.length === 0 ? (
                            <tr>
                              <td
                                colSpan={7}
                                className="p-6 text-center"
                                style={{ color: "var(--text-muted)" }}
                              >
                                {lbl(
                                  "لا توجد سجلات تدريب مسجلة لهذا العضو بعد — استخدم البطاقات أعلاه للإضافة السريعة",
                                  "No training records yet — click any required course above to add"
                                )}
                              </td>
                            </tr>
                          ) : (
                            selectedMemberRecords.map((tr) => {
                              const rowVal = getInlineDraft(tr);
                              const dirty = Boolean(rowDrafts[tr.id]);
                              const typeMeta =
                                TRAINING_TYPES[tr.type] || TRAINING_TYPES.SIMULATOR;
                              const trackMeta = getTrackBadgeMeta(
                                resolveRecordTrack(tr)
                              );

                              return (
                                <tr key={tr.id} className="hover:bg-slate-500/5">
                                  <td className="px-2.5 py-2 min-w-[170px]">
                                    <div
                                      className="font-bold"
                                      style={{ color: "var(--text-primary)" }}
                                    >
                                      {lbl(typeMeta.label_ar, typeMeta.label_en)}
                                    </div>
                                    <div
                                      className="text-[10px] truncate max-w-[180px]"
                                      style={{ color: "var(--text-muted)" }}
                                    >
                                      {tr.title || "—"}
                                    </div>
                                    <div className="flex items-center gap-1 mt-0.5">
                                      <span
                                        className="text-[9px] font-bold px-1 rounded text-white"
                                        style={{ backgroundColor: trackMeta.color }}
                                      >
                                        {lbl(trackMeta.label_ar, trackMeta.label_en)}
                                      </span>
                                      {tr.positionCode && (
                                        <span className="text-[9px] font-mono opacity-75">
                                          {tr.positionCode}
                                        </span>
                                      )}
                                    </div>
                                  </td>

                                  <td className="px-2 py-2">
                                    <input
                                      type="date"
                                      disabled={!canManagePositions}
                                      value={rowVal.date || ""}
                                      onChange={(e) =>
                                        setInlineField(tr, "date", e.target.value)
                                      }
                                      className="px-1.5 py-1 rounded text-[11px] font-mono outline-none w-[124px]"
                                      style={{
                                        backgroundColor: "var(--bg-app)",
                                        border: "1px solid var(--border-default)",
                                        color: "var(--text-primary)",
                                      }}
                                    />
                                  </td>

                                  <td className="px-2 py-2">
                                    <input
                                      type="date"
                                      disabled={!canManagePositions}
                                      value={rowVal.expiryDate || ""}
                                      onChange={(e) =>
                                        setInlineField(
                                          tr,
                                          "expiryDate",
                                          e.target.value
                                        )
                                      }
                                      className="px-1.5 py-1 rounded text-[11px] font-mono outline-none w-[124px]"
                                      style={{
                                        backgroundColor: "var(--bg-app)",
                                        border: "1px solid var(--border-default)",
                                        color: "var(--text-primary)",
                                      }}
                                    />
                                  </td>

                                  <td className="px-2 py-2">
                                    <select
                                      disabled={!canManagePositions}
                                      value={rowVal.result || "PASS"}
                                      onChange={(e) =>
                                        setInlineField(tr, "result", e.target.value)
                                      }
                                      className="px-1.5 py-1 rounded text-[11px] font-semibold outline-none"
                                      style={{
                                        backgroundColor: "var(--bg-app)",
                                        border: "1px solid var(--border-default)",
                                        color: "var(--text-primary)",
                                      }}
                                    >
                                      <option value="PASS">{t.pass}</option>
                                      <option value="FAIL">{t.fail}</option>
                                      <option value="PENDING">{t.pending}</option>
                                    </select>
                                  </td>

                                  <td className="px-2 py-2">
                                    <input
                                      disabled={!canManagePositions}
                                      value={rowVal.score || ""}
                                      onChange={(e) =>
                                        setInlineField(tr, "score", e.target.value)
                                      }
                                      placeholder="95%"
                                      className="px-1.5 py-1 rounded text-[11px] font-mono outline-none w-16"
                                      style={{
                                        backgroundColor: "var(--bg-app)",
                                        border: "1px solid var(--border-default)",
                                        color: "var(--text-primary)",
                                      }}
                                    />
                                  </td>

                                  <td className="px-2 py-2">
                                    <input
                                      disabled={!canManagePositions}
                                      value={rowVal.instructor || ""}
                                      onChange={(e) =>
                                        setInlineField(
                                          tr,
                                          "instructor",
                                          e.target.value
                                        )
                                      }
                                      placeholder={t.instructor}
                                      className="px-1.5 py-1 rounded text-[11px] outline-none w-24"
                                      style={{
                                        backgroundColor: "var(--bg-app)",
                                        border: "1px solid var(--border-default)",
                                        color: "var(--text-primary)",
                                      }}
                                    />
                                  </td>

                                  <td className="px-2 py-2 whitespace-nowrap">
                                    <div className="flex items-center gap-1">
                                      {canManagePositions && (
                                        <>
                                          <button
                                            type="button"
                                            disabled={!dirty || savingRowId === tr.id}
                                            onClick={() => saveInlineRow(tr)}
                                            className={`px-2 py-1 rounded text-[11px] font-bold flex items-center gap-1 transition ${
                                              dirty
                                                ? "text-white"
                                                : "opacity-40 cursor-not-allowed"
                                            }`}
                                            style={
                                              dirty
                                                ? { backgroundColor: "#16a34a" }
                                                : {
                                                    backgroundColor: "var(--bg-app)",
                                                    color: "var(--text-muted)",
                                                  }
                                            }
                                            title={lbl("حفظ التعديلات", "Save changes")}
                                          >
                                            {savingRowId === tr.id ? (
                                              <Loader2 className="w-3 h-3 animate-spin" />
                                            ) : (
                                              <Save className="w-3 h-3" />
                                            )}
                                            <span>{lbl("حفظ", "Save")}</span>
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setUploadingInlineId(tr.id);
                                              inlineFileRef.current?.click();
                                            }}
                                            className="p-1.5 rounded bg-sky-500/10 hover:bg-sky-500/20 text-sky-600 dark:text-sky-400"
                                            title={lbl("رفع شهادة", "Upload Certificate")}
                                          >
                                            <Upload className="w-3.5 h-3.5" />
                                          </button>
                                        </>
                                      )}
                                      {rowVal.certificate &&
                                        (/^https?:\/\//i.test(rowVal.certificate) ||
                                          String(rowVal.certificate).startsWith("/api/")) && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              openPreviewModal({
                                                title: `${selectedMember.fullName} — ${tr.title || typeMeta.label_en}`,
                                                blobUrl: toPreviewFileUrl(
                                                  rowVal.certificate,
                                                  `${tr.title || "certificate"}.pdf`
                                                ),
                                                fileName: `${tr.title || "certificate"}.pdf`,
                                              })
                                            }
                                            className="p-1.5 rounded bg-purple-500/10 hover:bg-purple-500/20 text-purple-600 dark:text-purple-400"
                                            title={lbl("معاينة الشهادة", "Preview")}
                                          >
                                            <Eye className="w-3.5 h-3.5" />
                                          </button>
                                        )}
                                      {canEdit && (
                                        <button
                                          type="button"
                                          onClick={() => openEdit(tr)}
                                          className="p-1.5 rounded hover:opacity-80"
                                          style={{
                                            backgroundColor: "var(--bg-app)",
                                            color: "var(--text-primary)",
                                          }}
                                          title={lbl("تعديل متقدم والصلاحيات", "Full Edit & RBAC")}
                                        >
                                          <Edit className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* ═══ SUB-VIEW 2: Training Records & Crew Qualifications ═══ */
        <div className="space-y-2.5">
          {/* Compact KPIs */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
            {[
              {
                label: t.totalRecords,
                val: stats.total,
                tone: "var(--brand-primary)",
              },
              {
                label: t.passed,
                val: stats.passed,
                tone: "#16A34A",
              },
              {
                label: t.failed,
                val: stats.failed,
                tone: stats.failed > 0 ? "#DC2626" : "var(--text-muted)",
              },
              {
                label: t.criticalTraining,
                val: stats.critical,
                tone: stats.critical > 0 ? "#D97706" : "var(--text-muted)",
              },
              {
                label: t.expiredTraining,
                val: stats.expired,
                tone: stats.expired > 0 ? "#DC2626" : "#16A34A",
              },
            ].map((k, idx) => (
              <div
                key={idx}
                className="rounded-xl px-3 py-2 flex items-center justify-between"
                style={{
                  backgroundColor: "var(--bg-card)",
                  border: "1px solid var(--border-default)",
                }}
              >
                <div
                  className="text-xs font-semibold truncate"
                  style={{ color: "var(--text-muted)" }}
                >
                  {k.label}
                </div>
                <div
                  className="text-lg font-bold font-mono tabular-nums"
                  style={{ color: k.tone }}
                >
                  {k.val}
                </div>
              </div>
            ))}
          </div>

          {/* Crew Qualification Summary */}
          <div
            className="rounded-xl p-2.5"
            style={{
              backgroundColor: "var(--bg-card)",
              border: "1px solid var(--border-default)",
            }}
          >
            <div className="flex items-center justify-between mb-2">
              <div
                className="text-xs font-bold"
                style={{ color: "var(--text-primary)" }}
              >
                {t.trainingStatus}
              </div>
              {crewFilter && (
                <button
                  type="button"
                  onClick={() => setCrewFilter("")}
                  className="text-xs font-semibold hover:underline"
                  style={{ color: "var(--brand-primary)" }}
                >
                  {lbl("عرض كل الطاقم", "Show all crew")}
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-1.5 max-h-36 overflow-auto">
              {scopedCrew.map((c) => {
                const s = crewSummary[c.id] || {
                  total: 0,
                  expired: 0,
                  critical: 0,
                };
                const hasIssue = s.expired > 0 || s.critical > 0;
                const active = crewFilter === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() =>
                      setCrewFilter((prev) => (prev === c.id ? "" : c.id))
                    }
                    className="text-start p-2 rounded-lg text-xs transition hover:opacity-90"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      border: active
                        ? "1.5px solid var(--brand-primary)"
                        : hasIssue
                        ? "1px solid rgba(220, 38, 38, 0.35)"
                        : "1px solid var(--border-default)",
                    }}
                  >
                    <div
                      className="font-bold truncate"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {c.fullName}
                    </div>
                    <div
                      className="text-[10px] font-mono tabular-nums mt-0.5 flex items-center gap-1 flex-wrap"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <span>{c.empNo || "—"}</span>
                      <span>·</span>
                      <span>
                        {s.total} {lbl("سجل", "rec")}
                      </span>
                      {s.expired > 0 && (
                        <>
                          <span>·</span>
                          <span className="text-rose-600 dark:text-rose-400 font-bold">
                            {s.expired} {lbl("منتهي", "exp")}
                          </span>
                        </>
                      )}
                      {s.critical > 0 && (
                        <>
                          <span>·</span>
                          <span className="text-amber-600 dark:text-amber-400 font-semibold">
                            {s.critical} {lbl("حرج", "crit")}
                          </span>
                        </>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Compact Filters */}
          <div
            className="rounded-xl p-2 flex flex-wrap gap-1.5 items-center"
            style={{
              backgroundColor: "var(--bg-card)",
              border: "1px solid var(--border-default)",
            }}
          >
            <div className="relative flex-1 min-w-[180px]">
              <Search
                className="w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 start-2.5"
                style={{ color: "var(--text-muted)" }}
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.search}
                className="w-full ps-8 pe-2.5 py-1.5 rounded-lg text-xs outline-none"
                style={{
                  backgroundColor: "var(--bg-app)",
                  border: "1px solid var(--border-default)",
                  color: "var(--text-primary)",
                }}
              />
            </div>

            <select
              value={crewFilter}
              onChange={(e) => setCrewFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg text-xs outline-none"
              style={{
                backgroundColor: "var(--bg-app)",
                border: "1px solid var(--border-default)",
                color: "var(--text-primary)",
              }}
            >
              <option value="">{t.allCrew}</option>
              {scopedCrew.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName}
                </option>
              ))}
            </select>

            <select
              value={unitFilter}
              onChange={(e) => setUnitFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg text-xs outline-none max-w-[165px]"
              style={{
                backgroundColor: "var(--bg-app)",
                border: "1px solid var(--border-default)",
                color: "var(--text-primary)",
              }}
              title={lbl("الوحدة التشغيلية", "Operational Unit")}
            >
              <option value="">{lbl("كل الوحدات", "All Units")}</option>
              {unitOptions.map((u) => (
                <option key={u.id} value={u.value}>
                  {u.label}
                </option>
              ))}
            </select>

            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg text-xs outline-none max-w-[165px]"
              style={{
                backgroundColor: "var(--bg-app)",
                border: "1px solid var(--border-default)",
                color: "var(--text-primary)",
              }}
              title={lbl("القسم / الإدارة", "Department")}
            >
              <option value="">{lbl("كل الأقسام", "All Departments")}</option>
              {departmentOptions.map((d) => (
                <option key={d.id} value={d.value}>
                  {d.label}
                </option>
              ))}
            </select>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg text-xs outline-none"
              style={{
                backgroundColor: "var(--bg-app)",
                border: "1px solid var(--border-default)",
                color: "var(--text-primary)",
              }}
            >
              <option value="">{t.all}</option>
              {Object.entries(TRAINING_TYPES).map(([k, v]) => (
                <option key={k} value={k}>
                  {lbl(v.label_ar, v.label_en)}
                </option>
              ))}
            </select>

            <select
              value={resultFilter}
              onChange={(e) => setResultFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg text-xs outline-none"
              style={{
                backgroundColor: "var(--bg-app)",
                border: "1px solid var(--border-default)",
                color: "var(--text-primary)",
              }}
            >
              <option value="">{t.all}</option>
              <option value="PASS">{t.pass}</option>
              <option value="FAIL">{t.fail}</option>
              <option value="PENDING">{t.pending}</option>
            </select>

            <select
              value={expiryFilter}
              onChange={(e) => setExpiryFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg text-xs outline-none"
              style={{
                backgroundColor: "var(--bg-app)",
                border: "1px solid var(--border-default)",
                color: "var(--text-primary)",
              }}
            >
              <option value="all">{t.all}</option>
              <option value="valid">{t.valid}</option>
              <option value="warning">{t.warning}</option>
              <option value="critical">{t.critical}</option>
              <option value="expired">{t.expired}</option>
            </select>
          </div>

          {/* Table */}
          <div
            className="rounded-xl overflow-hidden"
            style={{
              backgroundColor: "var(--bg-card)",
              border: "1px solid var(--border-default)",
            }}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr
                    style={{
                      backgroundColor: "var(--bg-app)",
                      borderBottom: "1px solid var(--border-default)",
                      color: "var(--text-muted)",
                    }}
                  >
                    {[
                      t.date,
                      t.crew,
                      lbl("الوحدة والقسم", "Unit & Dept"),
                      lbl("المسار / البوزشن", "Track / Pos"),
                      t.trainingType,
                      t.trainingTitleField,
                      t.instructor,
                      t.result,
                      t.trainingExpiry,
                      ...(canEdit || canDelete ? [t.actions] : []),
                    ].map((h, idx) => (
                      <th
                        key={`${h}-${idx}`}
                        className="px-2.5 py-2 text-start font-bold whitespace-nowrap"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-default)]">
                  {filtered.length === 0 ? (
                    <tr>
                      <td
                        colSpan={canEdit || canDelete ? 10 : 9}
                        className="p-8 text-center"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {t.noData}
                      </td>
                    </tr>
                  ) : (
                    filtered.map((tr) => {
                      const type =
                        TRAINING_TYPES[tr.type] || TRAINING_TYPES.SIMULATOR;
                      const result =
                        TRAINING_RESULT[tr.result] || TRAINING_RESULT.PENDING;
                      const expiry = getExpiryStatus(tr.expiryDate);
                      const trackMeta = getTrackBadgeMeta(resolveRecordTrack(tr));
                      const member = crewMap[tr.crewId];
                      const trUnitLabel = resolveUnitDisplay(
                        tr.unit || resolveCrewUnit(member),
                        configuredUnits,
                        langMode
                      );
                      const trDeptLabel = resolveDepartmentDisplay(
                        tr.department || resolveCrewDepartment(member)
                      );

                      return (
                        <tr
                          key={tr.id}
                          className="hover:bg-slate-500/5 transition"
                        >
                          <td
                            className="px-2.5 py-2 font-mono tabular-nums whitespace-nowrap"
                            style={{ color: "var(--text-primary)" }}
                          >
                            {fmtDate(tr.date)}
                          </td>
                          <td
                            className="px-2.5 py-2 font-bold whitespace-nowrap"
                            style={{ color: "var(--text-primary)" }}
                          >
                            {tr.crewName}
                          </td>
                          <td className="px-2.5 py-2 whitespace-nowrap">
                            {trUnitLabel || trDeptLabel ? (
                              <div className="leading-tight">
                                <div
                                  className="text-[11px] font-semibold truncate max-w-[170px]"
                                  style={{ color: "var(--text-primary)" }}
                                >
                                  {trUnitLabel || "—"}
                                </div>
                                {trDeptLabel && (
                                  <div
                                    className="text-[10px] truncate max-w-[170px]"
                                    style={{ color: "var(--text-muted)" }}
                                  >
                                    {trDeptLabel}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span style={{ color: "var(--text-muted)" }}>—</span>
                            )}
                          </td>
                          <td className="px-2.5 py-2 whitespace-nowrap">
                            <div className="flex items-center gap-1">
                              <span
                                className="px-1.5 py-0.5 rounded text-[10px] font-bold text-white"
                                style={{ backgroundColor: trackMeta.color }}
                              >
                                {lbl(trackMeta.label_ar, trackMeta.label_en)}
                              </span>
                              {tr.positionCode && (
                                <span
                                  className="text-[10px] font-mono uppercase"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  {tr.positionCode}
                                </span>
                              )}
                            </div>
                          </td>
                          <td
                            className="px-2.5 py-2 font-medium whitespace-nowrap"
                            style={{ color: "var(--brand-primary)" }}
                          >
                            {lbl(type.label_ar, type.label_en)}
                          </td>
                          <td
                            className="px-2.5 py-2 truncate max-w-[200px]"
                            style={{ color: "var(--text-primary)" }}
                          >
                            {tr.title || "—"}
                          </td>
                          <td
                            className="px-2.5 py-2 truncate max-w-[120px]"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {tr.instructor || "—"}
                          </td>
                          <td className="px-2.5 py-2 font-semibold whitespace-nowrap">
                            <span
                              className={
                                tr.result === "PASS"
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : tr.result === "FAIL"
                                  ? "text-rose-600 dark:text-rose-400"
                                  : "text-amber-600 dark:text-amber-400"
                              }
                            >
                              {lbl(result.label_ar, result.label_en)}
                            </span>
                          </td>
                          <td className="px-2.5 py-2 font-mono tabular-nums whitespace-nowrap">
                            {tr.expiryDate ? (
                              <span className={expiry.textClass}>
                                {fmtDate(tr.expiryDate)} · {expiry.label}
                              </span>
                            ) : (
                              <span style={{ color: "var(--text-muted)" }}>
                                —
                              </span>
                            )}
                          </td>
                          {(canEdit || canDelete) && (
                            <td className="px-2.5 py-2 whitespace-nowrap">
                              <div className="flex gap-1">
                                {tr.certificate &&
                                  (/^https?:\/\//i.test(tr.certificate) ||
                                    String(tr.certificate).startsWith("/api/")) && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openPreviewModal({
                                          title: `${tr.crewName || ""} — ${
                                            tr.title || t.certificate
                                          }`,
                                          blobUrl: toPreviewFileUrl(
                                            tr.certificate,
                                            `${tr.title || "certificate"}.pdf`
                                          ),
                                          fileName: `${
                                            tr.title || "certificate"
                                          }.pdf`,
                                        })
                                      }
                                      className="p-1.5 rounded bg-sky-500/10 hover:bg-sky-500/20 text-sky-600 dark:text-sky-400"
                                      title={lbl("معاينة الشهادة", "Preview Certificate")}
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                {canEdit && (
                                  <button
                                    type="button"
                                    onClick={() => openEdit(tr)}
                                    className="p-1.5 rounded hover:opacity-80"
                                    style={{
                                      backgroundColor: "var(--bg-app)",
                                      color: "var(--text-primary)",
                                    }}
                                  >
                                    <Edit className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                {canDelete && (
                                  <button
                                    type="button"
                                    onClick={() => remove(tr.id)}
                                    className="p-1.5 rounded bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ═══ EDIT / CREATE MODAL ═══ */}
      {editing && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-3"
          onClick={() => setEditing(null)}
        >
          <div
            className="rounded-xl max-w-xl w-full p-4 max-h-[92vh] overflow-auto shadow-2xl border"
            style={{
              backgroundColor: "var(--bg-card)",
              borderColor: "var(--border-default)",
              color: "var(--text-primary)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center mb-3">
              <h3 className="font-bold text-sm sm:text-base">
                {editing === "new" ? t.newTraining : t.editTraining}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1.5 rounded-lg"
                style={{
                  backgroundColor: "var(--bg-app)",
                  color: "var(--text-muted)",
                }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              {/* Step 1: Choose Department & Operational Unit to filter concerned crew */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="font-bold block mb-1">
                    {lbl("القسم / الإدارة", "Department")}
                  </label>
                  <select
                    value={draft.department || ""}
                    onChange={(e) => {
                      const nextDept = e.target.value;
                      let nextUnit = draft.unit || "";
                      if (nextDept && nextUnit) {
                        const unitObj = configuredUnits.find((u) => u.id === nextUnit);
                        if (
                          unitObj?.departmentId &&
                          !departmentMatchesUser(
                            unitObj.departmentId,
                            nextDept,
                            configuredDepts
                          )
                        ) {
                          nextUnit = "";
                        }
                      }
                      const currentMember = draft.crewId ? crewMap[draft.crewId] : null;
                      const keepCrew =
                        currentMember &&
                        (!nextDept || doesCrewMatchDepartment(currentMember, nextDept)) &&
                        (!nextUnit ||
                          unitMatchesUser(
                            resolveCrewUnit(currentMember),
                            nextUnit,
                            configuredUnits
                          ));
                      setDraft({
                        ...draft,
                        department: nextDept,
                        unit: nextUnit,
                        crewId: keepCrew ? draft.crewId : "",
                        crewName: keepCrew ? draft.crewName : "",
                      });
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg outline-none"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      border: "1px solid var(--border-default)",
                      color: "var(--text-primary)",
                    }}
                  >
                    <option value="">
                      {lbl("كل الأقسام (عرض جميع الطاقم)", "All Departments (Show All Crew)")}
                    </option>
                    {departmentOptions.map((d) => {
                      const deptCrewCount = permittedCrew.filter((c) =>
                        doesCrewMatchDepartment(c, d.value)
                      ).length;
                      return (
                        <option key={d.id} value={d.value}>
                          {d.label} ({deptCrewCount})
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label className="font-bold block mb-1">
                    {lbl("الوحدة التشغيلية", "Operational Unit")}
                  </label>
                  <select
                    value={draft.unit || ""}
                    onChange={(e) => {
                      const nextUnit = e.target.value;
                      const unitObj = configuredUnits.find((u) => u.id === nextUnit);
                      const autoDept =
                        !draft.department && unitObj?.departmentId
                          ? normalizeDepartmentValue(unitObj.departmentId)
                          : draft.department || "";
                      const currentMember = draft.crewId ? crewMap[draft.crewId] : null;
                      const keepCrew =
                        currentMember &&
                        (!autoDept || doesCrewMatchDepartment(currentMember, autoDept)) &&
                        (!nextUnit ||
                          unitMatchesUser(
                            resolveCrewUnit(currentMember),
                            nextUnit,
                            configuredUnits
                          ));
                      setDraft({
                        ...draft,
                        unit: nextUnit,
                        department: autoDept,
                        crewId: keepCrew ? draft.crewId : "",
                        crewName: keepCrew ? draft.crewName : "",
                      });
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg outline-none"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      border: "1px solid var(--border-default)",
                      color: "var(--text-primary)",
                    }}
                  >
                    <option value="">{lbl("كل الوحدات", "All Units")}</option>
                    {modalUnitOptions.map((u) => (
                      <option key={u.id} value={u.value}>
                        {u.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Step 2: Concerned Crew (filtered by Department/Unit) & Training Track */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="font-bold flex items-center justify-between mb-1">
                    <span>{t.crew} *</span>
                    <span
                      className="text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded"
                      style={{
                        backgroundColor: "var(--bg-app)",
                        color: "var(--text-muted)",
                      }}
                    >
                      {modalFilteredCrew.length}{" "}
                      {lbl("متاح", "avail")}
                    </span>
                  </label>
                  <select
                    value={draft.crewId || ""}
                    onChange={(e) => {
                      const c = crew.find((x) => x.id === e.target.value);
                      const autoTrack = c ? resolveCrewTrainingTrack(c) : draft.targetGroup || "all";
                      const autoUnit = c ? resolveCrewUnit(c) : "";
                      const autoDept = c
                        ? normalizeDepartmentValue(resolveCrewDepartment(c))
                        : "";
                      setDraft({
                        ...draft,
                        crewId: e.target.value,
                        crewName: c?.fullName || "",
                        positionCode: draft.positionCode || c?.position || c?.role || "",
                        unit: autoUnit || draft.unit || "",
                        department: autoDept || draft.department || "",
                        targetGroup:
                          draft.targetGroup && draft.targetGroup !== "all"
                            ? draft.targetGroup
                            : autoTrack,
                      });
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg outline-none"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      border: "1px solid var(--border-default)",
                      color: "var(--text-primary)",
                    }}
                  >
                    <option value="">
                      {modalFilteredCrew.length === 0
                        ? lbl("لا يوجد طاقم في هذا القسم", "No crew in this department")
                        : t.selectCrew}
                    </option>
                    {modalFilteredCrew.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.fullName} ({c.empNo || c.role || "—"})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-bold block mb-1">
                    {lbl("المسار التدريبي", "Training Track")}
                  </label>
                  <select
                    value={draft.targetGroup || "all"}
                    onChange={(e) =>
                      setDraft({ ...draft, targetGroup: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg outline-none"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      border: "1px solid var(--border-default)",
                      color: "var(--text-primary)",
                    }}
                  >
                    {TRAINING_TRACKS.filter((tr) => allowedTracks.has(tr.key)).map(
                      (tr) => (
                        <option key={tr.key} value={tr.key}>
                          {lbl(tr.label_ar, tr.label_en)}
                        </option>
                      )
                    )}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="font-bold block mb-1">
                    {lbl("البوزشن", "Position")}
                  </label>
                  <select
                    value={draft.positionCode || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, positionCode: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg outline-none"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      border: "1px solid var(--border-default)",
                      color: "var(--text-primary)",
                    }}
                  >
                    <option value="">{lbl("الكل / تلقائي", "All / Auto")}</option>
                    {positionsList.map((pos) => (
                      <option key={pos.key} value={pos.key}>
                        {pos.short ? `${pos.short} — ` : ""}
                        {lbl(pos.ar, pos.en)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-bold block mb-1">
                    {t.trainingType} *
                  </label>
                  <select
                    value={draft.type || "SIMULATOR"}
                    onChange={(e) =>
                      setDraft({ ...draft, type: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg outline-none"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      border: "1px solid var(--border-default)",
                      color: "var(--text-primary)",
                    }}
                  >
                    {Object.entries(TRAINING_TYPES).map(([k, v]) => (
                      <option key={k} value={k}>
                        {lbl(v.label_ar, v.label_en)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-bold block mb-1">{t.result}</label>
                  <select
                    value={draft.result || "PASS"}
                    onChange={(e) =>
                      setDraft({ ...draft, result: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg outline-none"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      border: "1px solid var(--border-default)",
                      color: "var(--text-primary)",
                    }}
                  >
                    <option value="PASS">{t.pass}</option>
                    <option value="FAIL">{t.fail}</option>
                    <option value="PENDING">{t.pending}</option>
                  </select>
                </div>
              </div>

              {/* Custom RBAC Role & Permission Selector */}
              {draft.targetGroup === "custom" && (
                <div
                  className="p-2.5 rounded-lg space-y-2"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    border: "1px solid var(--border-default)",
                  }}
                >
                  <div className="font-bold text-[11px] flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                    <Shield className="w-3.5 h-3.5" />
                    <span>
                      {lbl(
                        "تخصيص الوصول حسب الأدوار والصلاحيات:",
                        "Restrict Visibility by Roles & Permissions:"
                      )}
                    </span>
                  </div>
                  <div>
                    <div
                      className="text-[10px] font-semibold mb-1"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {lbl("الأدوار المسموح لها:", "Allowed Roles:")}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {availableRoleOptions.map((r) => {
                        const checked = (draft.allowedRoles || []).includes(r.key);
                        return (
                          <label
                            key={r.key}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] cursor-pointer"
                            style={{
                              backgroundColor: checked
                                ? "var(--brand-primary)"
                                : "var(--bg-card)",
                              color: checked ? "#fff" : "var(--text-primary)",
                              border: "1px solid var(--border-default)",
                            }}
                          >
                            <input
                              type="checkbox"
                              className="hidden"
                              checked={checked}
                              onChange={() => {
                                const cur = draft.allowedRoles || [];
                                setDraft({
                                  ...draft,
                                  allowedRoles: checked
                                    ? cur.filter((x) => x !== r.key)
                                    : [...cur, r.key],
                                });
                              }}
                            />
                            <span>{lbl(r.label_ar, r.label_en)}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div
                      className="text-[10px] font-semibold mb-1"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {lbl("أو حسب الصلاحيات:", "Or by Permissions:")}
                    </div>
                    <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
                      {availableCustomPerms.map((p) => {
                        const checked = (draft.allowedPerms || []).includes(p.key);
                        return (
                          <label
                            key={p.key}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] cursor-pointer"
                            style={{
                              backgroundColor: checked
                                ? "#059669"
                                : "var(--bg-card)",
                              color: checked ? "#fff" : "var(--text-muted)",
                              border: "1px solid var(--border-default)",
                            }}
                          >
                            <input
                              type="checkbox"
                              className="hidden"
                              checked={checked}
                              onChange={() => {
                                const cur = draft.allowedPerms || [];
                                setDraft({
                                  ...draft,
                                  allowedPerms: checked
                                    ? cur.filter((x) => x !== p.key)
                                    : [...cur, p.key],
                                });
                              }}
                            />
                            <span>{lbl(p.ar, p.en)}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="font-bold block mb-1">
                  {t.trainingTitleField}
                </label>
                <input
                  value={draft.title || ""}
                  onChange={(e) =>
                    setDraft({ ...draft, title: e.target.value })
                  }
                  placeholder="e.g. B1/B2 Part-66 Continuation Training"
                  className="w-full px-2.5 py-1.5 rounded-lg outline-none"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    border: "1px solid var(--border-default)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold block mb-1">{t.date} *</label>
                  <input
                    type="date"
                    value={draft.date || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, date: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg font-mono outline-none"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      border: "1px solid var(--border-default)",
                      color: "var(--text-primary)",
                    }}
                  />
                </div>
                <div>
                  <label className="font-bold block mb-1">
                    {t.trainingExpiry}
                  </label>
                  <input
                    type="date"
                    value={draft.expiryDate || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, expiryDate: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg font-mono outline-none"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      border: "1px solid var(--border-default)",
                      color: "var(--text-primary)",
                    }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold block mb-1">{t.instructor}</label>
                  <input
                    value={draft.instructor || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, instructor: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg outline-none"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      border: "1px solid var(--border-default)",
                      color: "var(--text-primary)",
                    }}
                  />
                </div>
                <div>
                  <label className="font-bold block mb-1">{t.location}</label>
                  <input
                    value={draft.location || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, location: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg outline-none"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      border: "1px solid var(--border-default)",
                      color: "var(--text-primary)",
                    }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold block mb-1">{t.score}</label>
                  <input
                    value={draft.score || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, score: e.target.value })
                    }
                    placeholder="e.g. 95/100"
                    className="w-full px-2.5 py-1.5 rounded-lg font-mono outline-none"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      border: "1px solid var(--border-default)",
                      color: "var(--text-primary)",
                    }}
                  />
                </div>
                <div>
                  <label className="font-bold block mb-1">
                    {t.certificate}
                  </label>
                  <div className="flex items-center gap-1">
                    <input
                      value={draft.certificate || ""}
                      onChange={(e) =>
                        setDraft({ ...draft, certificate: e.target.value })
                      }
                      placeholder={lbl("رقم أو رابط الشهادة...", "Cert # or link...")}
                      className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg outline-none"
                      style={{
                        backgroundColor: "var(--bg-app)",
                        border: "1px solid var(--border-default)",
                        color: "var(--text-primary)",
                      }}
                    />
                    <input
                      ref={certFileRef}
                      type="file"
                      accept=".pdf,image/*"
                      onChange={handleCertUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploadingCert}
                      onClick={() => certFileRef.current?.click()}
                      className="px-2 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-bold flex items-center gap-1 shrink-0 disabled:opacity-50"
                      title={lbl("رفع الشهادة", "Upload Certificate")}
                    >
                      {uploadingCert ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                    </button>
                    {draft.certificate &&
                      (/^https?:\/\//i.test(draft.certificate) ||
                        String(draft.certificate).startsWith("/api/")) && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              openPreviewModal({
                                title: draft.title || t.certificate,
                                blobUrl: toPreviewFileUrl(
                                  draft.certificate,
                                  `${draft.title || "certificate"}.pdf`
                                ),
                                fileName: `${draft.title || "certificate"}.pdf`,
                              })
                            }
                            className="p-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 shrink-0"
                            title={lbl("معاينة", "Preview")}
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <a
                            href={toDownloadFileUrl(
                              draft.certificate,
                              `${draft.title || "certificate"}.pdf`
                            )}
                            target="_blank"
                            rel="noreferrer"
                            download={`${draft.title || "certificate"}.pdf`}
                            className="p-1.5 rounded-lg bg-emerald-600 text-white shrink-0"
                            title={lbl("تحميل", "Download")}
                          >
                            <Download className="w-3.5 h-3.5" />
                          </a>
                        </>
                      )}
                  </div>
                </div>
              </div>

              <div>
                <label className="font-bold block mb-1">{t.notes}</label>
                <textarea
                  value={draft.notes || ""}
                  onChange={(e) =>
                    setDraft({ ...draft, notes: e.target.value })
                  }
                  rows={2}
                  className="w-full px-2.5 py-1.5 rounded-lg outline-none"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    border: "1px solid var(--border-default)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>
            </div>

            <div
              className="flex justify-end gap-2 mt-3 pt-3"
              style={{ borderTop: "1px solid var(--border-default)" }}
            >
              {editing !== "new" && canDelete && (
                <button
                  type="button"
                  onClick={() => {
                    remove(draft.id);
                    setEditing(null);
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-bold whitespace-nowrap shrink-0"
                >
                  {t.delete}
                </button>
              )}
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-3.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: "var(--bg-app)",
                  border: "1px solid var(--border-default)",
                  color: "var(--text-muted)",
                }}
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={save}
                className="px-3.5 py-1.5 rounded-lg text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                style={{ background: "var(--brand-gradient)" }}
              >
                <Save className="w-3.5 h-3.5" /> {t.save}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default TrainingModule;
