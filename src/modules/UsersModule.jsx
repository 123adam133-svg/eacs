/* ═══════════════════════════════════════════════════════════
 * USERS MODULE
 * User management with role assignment + individual overrides
 * ═══════════════════════════════════════════════════════════ */
import { showToast, confirmAction } from "../utils/dialog";
import React, { useState, useEffect, useMemo } from "react";
import {
  Plus,
  Edit,
  Trash2,
  Search,
  Save,
  User,
  Key,
  UserPlus,
  Lock,
  Shield,
  X,
  Star,
  Zap,
  Check,
  Monitor,
  Smartphone,
  ArrowLeftRight,
  RotateCcw,
  Eye,
  Paperclip,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Plane,
  Layers,
  History,
} from "lucide-react";
import { useT, useAuth, useBiText, useLangMode } from "../contexts";
import { Field } from "../components/ui/Field";
import { Input } from "../components/ui/Input";
import { Select } from "../components/ui/Select";
import { Modal } from "../components/ui/Modal";
import { Badge } from "../components/ui/Badge";
import { AvatarUpload } from "../components/AvatarUpload";
import { FullScreenDocumentManager } from "../components/FullScreenDocumentManager";
import { UserProfileModal } from "../components/UserProfileModal";
import { UpdateHistoryModal } from "../components/UpdateHistoryModal";
import { usersAPI, crewAPI, toDisplayImageUrl } from "../api";
import { syncCurrentUserSession } from "../utils/crewUserSync";
import { logSafe } from "../utils/audit";
import { notifyCrewChange } from "../utils/notifications";
import { safeArray, safeBool } from "../utils/helpers";
import {
  CREW_FIELD_LABELS,
  USER_FIELD_LABELS,
  computeRecordDiff,
  appendUpdateHistory,
  normalizeUpdateHistory,
} from "../utils/updateHistory";
import { getPositionOptions } from "../config/constants";
import {
  DEPARTMENTS_CHANGED_EVENT,
  getDepartments,
  getUserDepartmentOptions,
  departmentMatchesUser,
} from "../utils/departments";
import {
  UNITS_CHANGED_EVENT,
  getUnits,
  getUserUnitOptions,
  unitMatchesUser,
  resolveUnitDisplay,
} from "../utils/units";
import {
  can as checkPerm,
  getRoleLabel,
  getRoleColor,
  getRolePermissions,
  countPermissions,
  upgradeLegacyPortalPerms,
  markPortalSchemaSaved,
  stripInternalPermMarkers,
  USER_ACCESS_MODES,
  getUserAccessMode,
  stripAccessMarkers,
  setUserAccessModeInPerms,
  ALL_PERMISSIONS,
} from "../config/permissions";

export function UsersModule({
  users,
  setUsers,
  roles = [],
  crew = [],
  setCrew = null,
  fleet = [],
  settings = null,
  lang = "en",
  langMode = null,
  setSyncStatus,
}) {
  const t = useT();
  const lbl = useBiText();
  const ctxLangMode = useLangMode();
  const activeLangMode = langMode || ctxLangMode || lang || "en";
  const { user: me, setUser } = useAuth();
  const safeMe = me || { id: null, role: null, username: null, fullName: null };
  const canViewHistory = checkPerm(safeMe, "users.history");

  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState({});
  const [updateReason, setUpdateReason] = useState("");
  const [historyUser, setHistoryUser] = useState(null);
  const [viewUser, setViewUser] = useState(null);
  const [docsUser, setDocsUser] = useState(null);
  const [docsSaving, setDocsSaving] = useState(false);
  const [showPersonalExtra, setShowPersonalExtra] = useState(true);
  const [pwdUser, setPwdUser] = useState(null);
  const [pwd, setPwd] = useState({ p1: "", p2: "" });
  const [err, setErr] = useState("");
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [deptFilter, setDeptFilter] = useState("");
  const [unitFilter, setUnitFilter] = useState("");
  const [interfaceFilter, setInterfaceFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [deptVersion, setDeptVersion] = useState(0);
  const [unitVersion, setUnitVersion] = useState(0);
  const [customAcftInput, setCustomAcftInput] = useState("");

  useEffect(() => {
    const onDeptChange = () => setDeptVersion((v) => v + 1);
    const onUnitChange = () => setUnitVersion((v) => v + 1);
    window.addEventListener(DEPARTMENTS_CHANGED_EVENT, onDeptChange);
    window.addEventListener(UNITS_CHANGED_EVENT, onUnitChange);
    return () => {
      window.removeEventListener(DEPARTMENTS_CHANGED_EVENT, onDeptChange);
      window.removeEventListener(UNITS_CHANGED_EVENT, onUnitChange);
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
    () => getUserDepartmentOptions(settings, users, activeLangMode),
    [settings, users, activeLangMode, deptVersion]
  );

  const unitOptions = useMemo(
    () => getUserUnitOptions(settings, users, crew, activeLangMode),
    [settings, users, crew, activeLangMode, unitVersion]
  );

  const dynamicPositions = useMemo(
    () => getPositionOptions(settings),
    [settings]
  );

  /* ⭐ Filter */
  const filtered = users.filter((u) => {
    const q = String(search || "").trim().toLowerCase();
    const unitDisplay = resolveUnitDisplay(u.unit, configuredUnits, activeLangMode).toLowerCase();
    const matchesSearch =
      !q ||
      String(u.fullName || "").toLowerCase().includes(q) ||
      String(u.username ?? "").toLowerCase().includes(q) ||
      String(u.email || "").toLowerCase().includes(q) ||
      String(u.jobTitle || "").toLowerCase().includes(q) ||
      String(u.department || "").toLowerCase().includes(q) ||
      String(u.unit || "").toLowerCase().includes(q) ||
      unitDisplay.includes(q) ||
      String(u.empNo || "").toLowerCase().includes(q) ||
      String(u.phone || "").toLowerCase().includes(q) ||
      String(u.base || "").toLowerCase().includes(q) ||
      String(u.nationalId || "").toLowerCase().includes(q) ||
      String(u.passportNo || "").toLowerCase().includes(q);
    const matchesRole = !roleFilter || u.role === roleFilter;
    const matchesDept =
      !deptFilter ||
      departmentMatchesUser(u.department, deptFilter, configuredDepts);
    const matchesUnit =
      !unitFilter ||
      unitMatchesUser(u.unit, unitFilter, configuredUnits);
    const matchesInterface =
      !interfaceFilter || getUserAccessMode(u) === interfaceFilter;
    const matchesStatus =
      !statusFilter ||
      (statusFilter === "active" ? Boolean(u.active) : !u.active);
    return matchesSearch && matchesRole && matchesDept && matchesUnit && matchesInterface && matchesStatus;
  });

  /* ⭐ Helpers */
  const getRole = (roleName) => roles.find((r) => r.name === roleName);

  const getRoleDefaultInterfaceFlags = (roleName) => {
    const rp = getRolePermissions(roleName);
    const norm = String(roleName || "").trim().toLowerCase();
    const isCrew = norm === "crewmember" || norm === "crew_member";
    if (rp.includes("*")) {
      return { hasStandard: true, hasPortal: true };
    }
    const hasPortal = isCrew || rp.includes("crew.portal");
    const hasStandard = !isCrew || rp.includes("dashboard.view");
    return { hasStandard, hasPortal };
  };

  const getDraftInterfaceFlags = () => {
    const mode = draft.portalAccessMode || USER_ACCESS_MODES.ROLE_DEFAULT;
    if (mode === USER_ACCESS_MODES.STANDARD_ONLY) {
      return { hasStandard: true, hasPortal: false, mode };
    }
    if (mode === USER_ACCESS_MODES.PORTAL_ONLY) {
      return { hasStandard: false, hasPortal: true, mode };
    }
    if (mode === USER_ACCESS_MODES.MOBILE_PORTAL || mode === USER_ACCESS_MODES.BOTH) {
      return { hasStandard: true, hasPortal: true, mode };
    }
    const defaults = getRoleDefaultInterfaceFlags(draft.role);
    return { ...defaults, mode };
  };

  const toggleDraftSystemAccess = (target) => {
    const { hasStandard, hasPortal, mode } = getDraftInterfaceFlags();
    let nextStandard = hasStandard;
    let nextPortal = hasPortal;

    if (target === "standard") {
      nextStandard = !hasStandard;
      if (!nextStandard && !nextPortal) nextPortal = true;
    } else {
      nextPortal = !hasPortal;
      if (!nextStandard && !nextPortal) nextStandard = true;
    }

    let nextMode = USER_ACCESS_MODES.STANDARD_ONLY;
    if (nextStandard && nextPortal) {
      nextMode =
        mode === USER_ACCESS_MODES.BOTH
          ? USER_ACCESS_MODES.BOTH
          : USER_ACCESS_MODES.MOBILE_PORTAL;
    } else if (nextPortal && !nextStandard) {
      nextMode = USER_ACCESS_MODES.PORTAL_ONLY;
    } else {
      nextMode = USER_ACCESS_MODES.STANDARD_ONLY;
    }
    setDraft({ ...draft, portalAccessMode: nextMode });
  };

  const renderAccessModeBadge = (u) => {
    const mode = getUserAccessMode(u);
    if (mode === USER_ACCESS_MODES.STANDARD_ONLY) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-700/70 text-slate-700 dark:text-slate-200 whitespace-nowrap">
          <Monitor className="w-3 h-3 text-slate-500 dark:text-slate-300" />
          {lbl("سطح المكتب فقط", "Desktop Only")}
        </span>
      );
    }
    if (
      mode === USER_ACCESS_MODES.MOBILE_PORTAL ||
      mode === USER_ACCESS_MODES.BOTH
    ) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border border-sky-300 dark:border-sky-700 bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 whitespace-nowrap">
          <ArrowLeftRight className="w-3 h-3" />
          {lbl("سطح المكتب + بورتال (تلقائي)", "Desktop + Portal (Auto)")}
        </span>
      );
    }
    if (mode === USER_ACCESS_MODES.PORTAL_ONLY) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 whitespace-nowrap">
          <Smartphone className="w-3 h-3" />
          {lbl("كرو بورتال فقط", "Crew Portal Only")}
        </span>
      );
    }
    return (
      <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
        {lbl("افتراضي الدور", "Role Default")}
      </span>
    );
  };

  /* ⭐ CRUD */
  const buildEmptyCrewFields = () => ({
    accountType: "user",
    crewRole: "captain",
    secondaryRoles: [],
    eNumber: "",
    assignedAircraft: [],
    licenseNo: "",
    licenseType: "",
    licenseExpiry: "",
    medicalClass: "Class 1",
    medicalExpiry: "",
    ftl28: 0,
    crewStatus: "active",
  });

  const openNew = () => {
    const defaultRole =
      roles.find((r) => r.active && r.name !== "superAdmin") || roles[0];
    setCustomAcftInput("");
    setDraft({
      username: "",
      password: "",
      fullName: "",
      role: defaultRole?.name || "dispatcher",
      email: "",
      phone: "",
      whatsapp: "",
      altPhone: "",
      jobTitle: "",
      department: "",
      unit: "",
      empNo: "",
      preferredLang: "system",
      base: "",
      nationality: "",
      dob: "",
      gender: "",
      nationalId: "",
      passportNo: "",
      passportExpiry: "",
      hireDate: "",
      contractType: "",
      bloodType: "",
      address: "",
      emergencyContact: "",
      emergencyPhone: "",
      emergencyRelation: "",
      notes: "",
      avatar: null,
      attachments: [],
      active: true,
      crewId: "",
      perms: [],
      portalAccessMode: USER_ACCESS_MODES.STANDARD_ONLY,
      ...buildEmptyCrewFields(),
    });
    setUpdateReason("");
    setShowPersonalExtra(true);
    setEditing("new");
  };

  const openEdit = (u) => {
    const rawUserPerms = stripAccessMarkers(safeArray(u.perms));
    const atts = safeArray(u.attachments);
    const linkedCrew = u.crewId
      ? (crew || []).find((c) => String(c.id) === String(u.crewId))
      : null;
    const isCrewAccount = Boolean(linkedCrew || u.crewId || u.accountType === "crew");
    const existingMode = getUserAccessMode(u);
    setCustomAcftInput("");
    setDraft({
      empNo: "",
      preferredLang: "system",
      department: "",
      unit: linkedCrew?.unit || "",
      base: "",
      nationality: "",
      dob: "",
      gender: "",
      nationalId: "",
      passportNo: "",
      passportExpiry: "",
      hireDate: "",
      contractType: "",
      whatsapp: "",
      altPhone: "",
      bloodType: "",
      address: "",
      emergencyContact: "",
      emergencyPhone: "",
      emergencyRelation: "",
      notes: "",
      ...u,
      unit: u.unit || linkedCrew?.unit || "",
      department: u.department || linkedCrew?.department || "",
      accountType: isCrewAccount ? "crew" : "user",
      crewRole: linkedCrew?.role || "captain",
      secondaryRoles: Array.isArray(linkedCrew?.secondaryRoles)
        ? linkedCrew.secondaryRoles
        : [],
      eNumber: linkedCrew?.eNumber || u.eNumber || "",
      assignedAircraft: Array.isArray(linkedCrew?.assignedAircraft)
        ? linkedCrew.assignedAircraft
        : [],
      licenseNo: linkedCrew?.licenseNo || "",
      licenseType: linkedCrew?.licenseType || "",
      licenseExpiry: linkedCrew?.licenseExpiry
        ? String(linkedCrew.licenseExpiry).slice(0, 10)
        : "",
      medicalClass: linkedCrew?.medicalClass || "Class 1",
      medicalExpiry: linkedCrew?.medicalExpiry
        ? String(linkedCrew.medicalExpiry).slice(0, 10)
        : "",
      ftl28: Number(linkedCrew?.ftl28 || 0),
      crewStatus: linkedCrew?.status || (u.active ? "active" : "inactive"),
      attachments: atts,
      portalAccessMode:
        existingMode === USER_ACCESS_MODES.ROLE_DEFAULT
          ? isCrewAccount
            ? USER_ACCESS_MODES.MOBILE_PORTAL
            : USER_ACCESS_MODES.STANDARD_ONLY
          : existingMode,
      perms:
        rawUserPerms.length > 0
          ? stripInternalPermMarkers(upgradeLegacyPortalPerms(rawUserPerms, u.role))
          : [],
    });
    setUpdateReason("");
    setShowPersonalExtra(true);
    setEditing(u.id);
  };

  const handleToggleAccountType = (nextType) => {
    setDraft((prev) => {
      const next = { ...prev, accountType: nextType };
      if (nextType === "crew") {
        // Auto-select Desktop + Crew Portal (automatic switch) when choosing Crew
        if (
          !prev.portalAccessMode ||
          prev.portalAccessMode === USER_ACCESS_MODES.ROLE_DEFAULT ||
          prev.portalAccessMode === USER_ACCESS_MODES.STANDARD_ONLY
        ) {
          next.portalAccessMode = USER_ACCESS_MODES.MOBILE_PORTAL;
        }
        if (!prev.crewRole) next.crewRole = "captain";
        if (!prev.jobTitle) {
          const matchedPos = dynamicPositions.find((p) => p.key === (prev.crewRole || "captain"));
          if (matchedPos) next.jobTitle = lbl(matchedPos.ar || matchedPos.short, matchedPos.en || matchedPos.short);
        }
      }
      return next;
    });
  };

  const toggleDraftAircraft = (reg) => {
    const clean = String(reg || "").trim().toUpperCase();
    if (!clean) return;
    const cur = Array.isArray(draft.assignedAircraft) ? draft.assignedAircraft : [];
    setDraft({
      ...draft,
      assignedAircraft: cur.includes(clean)
        ? cur.filter((x) => x !== clean)
        : [...cur, clean],
    });
  };

  const addDraftCustomAircraft = () => {
    const clean = customAcftInput.trim().toUpperCase();
    if (!clean) return;
    const cur = Array.isArray(draft.assignedAircraft) ? draft.assignedAircraft : [];
    if (!cur.includes(clean)) {
      setDraft({ ...draft, assignedAircraft: [...cur, clean] });
    }
    setCustomAcftInput("");
  };

  const toggleDraftSecondaryRole = (roleKey) => {
    const cur = Array.isArray(draft.secondaryRoles) ? draft.secondaryRoles : [];
    setDraft({
      ...draft,
      secondaryRoles: cur.includes(roleKey)
        ? cur.filter((x) => x !== roleKey)
        : [...cur, roleKey],
    });
  };

  const save = async () => {
    if (!draft.fullName || !draft.username) {
      showToast(lbl("الاسم الكامل واسم المستخدم مطلوبان", "Full name and username are required"), "warning");
      return;
    }

    const isCrewAccount = draft.accountType === "crew";
    const resolvedAccessMode =
      draft.portalAccessMode ||
      (isCrewAccount ? USER_ACCESS_MODES.MOBILE_PORTAL : USER_ACCESS_MODES.STANDARD_ONLY);

    const existingUserBefore =
      editing !== "new" ? users.find((u) => u.id === editing) : null;
    const roleChanged =
      existingUserBefore &&
      String(existingUserBefore.role || "").trim().toLowerCase() !==
        String(draft.role || "").trim().toLowerCase();
    const rawModulePerms =
      editing === "new" || roleChanged
        ? []
        : stripAccessMarkers(safeArray(draft.perms));
    const savedModulePerms =
      rawModulePerms.length > 0 ? markPortalSchemaSaved(rawModulePerms) : [];
    const finalPerms = setUserAccessModeInPerms(
      savedModulePerms,
      resolvedAccessMode
    );

    const {
      crewRole,
      secondaryRoles,
      eNumber,
      assignedAircraft,
      licenseNo,
      licenseType,
      licenseExpiry,
      medicalClass,
      medicalExpiry,
      ftl28,
      crewStatus,
      ...userFields
    } = draft;

    setSyncStatus?.("syncing");
    try {
      let linkedCrewId = String(draft.crewId || "").trim();

      if (isCrewAccount) {
        const crewPayload = {
          fullName: draft.fullName,
          role: crewRole || "captain",
          secondaryRoles: Array.isArray(secondaryRoles) ? secondaryRoles : [],
          empNo: draft.empNo || "",
          eNumber: eNumber || "",
          email: draft.email || "",
          phone: draft.phone || "",
          whatsapp: draft.whatsapp || draft.phone || "",
          department: draft.department || "",
          unit: draft.unit || "",
          nationality: draft.nationality || "",
          dob: draft.dob || "",
          gender: draft.gender || "male",
          base: draft.base || "",
          assignedAircraft: Array.isArray(assignedAircraft) ? assignedAircraft : [],
          licenseNo: licenseNo || "",
          licenseType: licenseType || "",
          licenseExpiry: licenseExpiry || "",
          medicalClass: medicalClass || "Class 1",
          medicalExpiry: medicalExpiry || "",
          passportNo: draft.passportNo || "",
          passportExpiry: draft.passportExpiry || "",
          hireDate: draft.hireDate || "",
          contractType: draft.contractType || "Full-Time",
          emergencyContact: draft.emergencyContact || "",
          emergencyPhone: draft.emergencyPhone || "",
          address: draft.address || "",
          notes: draft.notes || "",
          ftl28: Number(ftl28) || 0,
          avatar: draft.avatar || null,
          status: draft.active === false ? "inactive" : crewStatus || "active",
          attachments: safeArray(draft.attachments),
        };

        if (linkedCrewId && (crew || []).some((c) => String(c.id) === linkedCrewId)) {
          const existingCrew = (crew || []).find((c) => String(c.id) === linkedCrewId);
          const mergedAttachments =
            safeArray(crewPayload.attachments).length > 0
              ? crewPayload.attachments
              : safeArray(existingCrew?.attachments);
          const crewDiffInput = { ...crewPayload, attachments: mergedAttachments };
          const crewChanges = computeRecordDiff(
            existingCrew || {},
            crewDiffInput,
            CREW_FIELD_LABELS
          );
          const crewHist = appendUpdateHistory({
            existingHistory: existingCrew?.updateHistory || [],
            user: safeMe,
            sourceModule: "Users -> Crew",
            reason: updateReason,
            changes: crewChanges,
            actionType: "UPDATE",
            noteAr: crewChanges.length ? "" : "تحديث بيانات عضو الطاقم من المستخدمين",
            noteEn: crewChanges.length ? "" : "Updated crew member from Users",
          });
          const mergedCrew = {
            ...existingCrew,
            ...crewPayload,
            attachments: mergedAttachments,
            ...crewHist.metaFields,
            lastUpdatedSource: "Users",
          };
          await crewAPI.update(linkedCrewId, mergedCrew);
          if (typeof setCrew === "function") {
            setCrew((prev) =>
              (prev || []).map((c) =>
                String(c.id) === linkedCrewId ? { ...mergedCrew, id: linkedCrewId } : c
              )
            );
          }
          notifyCrewChange(crewPayload.fullName, "update", {
            ar: `تحديث بيانات عضو الطاقم من المستخدمين (${crewPayload.role})`,
            en: `Updated crew member from Users (${crewPayload.role})`,
          });
        } else {
          const crewCreateChanges = computeRecordDiff({}, crewPayload, CREW_FIELD_LABELS);
          const crewCreateHist = appendUpdateHistory({
            existingHistory: [],
            user: safeMe,
            sourceModule: "Users -> Crew",
            reason: updateReason,
            changes: crewCreateChanges,
            actionType: "CREATE",
            noteAr: "إنشاء سجل طاقم جديد من المستخدمين",
            noteEn: "Created new crew member profile from Users",
          });
          const crewPayloadToCreate = {
            ...crewPayload,
            ...crewCreateHist.metaFields,
            lastUpdatedSource: "Users",
          };
          const createdCrew = await crewAPI.create(crewPayloadToCreate);
          linkedCrewId = String(createdCrew.id);
          if (typeof setCrew === "function") {
            setCrew((prev) => [
              ...(prev || []),
              { ...crewPayloadToCreate, id: createdCrew.id },
            ]);
          }
          notifyCrewChange(crewPayload.fullName, "create", {
            ar: `إضافة عضو طاقم جديد من المستخدمين (${crewPayload.role})`,
            en: `Added new crew member from Users (${crewPayload.role})`,
          });
        }
      }

      const basePayload = {
        ...userFields,
        accountType: isCrewAccount ? "crew" : "user",
        crewId: linkedCrewId,
        eNumber: isCrewAccount ? eNumber || "" : userFields.eNumber || "",
        portalAccessMode: resolvedAccessMode,
        perms: finalPerms,
      };

      if (editing === "new") {
        const createChanges = computeRecordDiff({}, basePayload, USER_FIELD_LABELS);
        const createHist = appendUpdateHistory({
          existingHistory: [],
          user: safeMe,
          sourceModule: "Users",
          reason: updateReason,
          changes: createChanges,
          actionType: "CREATE",
          noteAr: "إنشاء حساب مستخدم جديد",
          noteEn: "Created new user account",
        });
        const payload = {
          ...basePayload,
          ...createHist.metaFields,
          lastUpdatedSource: "Users",
        };
        const created = await usersAPI.create(payload);
        setUsers([...users, { ...payload, id: created.id }]);
        logSafe(safeMe, "CREATE", "User", created.id, payload.fullName, {
          username: payload.username,
          role: payload.role,
          accountType: payload.accountType,
          unit: payload.unit || "",
          crewId: payload.crewId || "",
        });
        showToast(
          isCrewAccount
            ? lbl("تم إنشاء الحساب وإضافة عضو الطاقم بنجاح", "User & Crew member created successfully")
            : lbl("تم إنشاء المستخدم بنجاح", "User created successfully"),
          "success"
        );
      } else {
        const before = users.find((u) => u.id === editing);
        const userChanges = computeRecordDiff(before || {}, basePayload, USER_FIELD_LABELS);
        const userHist = appendUpdateHistory({
          existingHistory: before?.updateHistory || [],
          user: safeMe,
          sourceModule: "Users",
          reason: updateReason,
          changes: userChanges,
          actionType: "UPDATE",
          noteAr: userChanges.length ? "" : "حفظ بيانات المستخدم",
          noteEn: userChanges.length ? "" : "Saved user profile",
        });
        const payload = {
          ...basePayload,
          ...userHist.metaFields,
          lastUpdatedSource: "Users",
        };
        await usersAPI.update(editing, payload);
        const savedUser = { ...payload, id: editing };
        setUsers(
          users.map((u) => (u.id === editing ? savedUser : u))
        );
        if (historyUser && String(historyUser.id) === String(editing)) {
          setHistoryUser(savedUser);
        }
        syncCurrentUserSession({
          updatedUser: savedUser,
          currentUser: me,
          setCurrentUser: setUser,
        });
        logSafe(safeMe, "UPDATE", "User", editing, payload.fullName, {
          before: { role: before?.role, unit: before?.unit || "", crewId: before?.crewId || "" },
          after: { role: payload.role, unit: payload.unit || "", crewId: payload.crewId || "" },
        });
        showToast(
          isCrewAccount
            ? lbl("تم تحديث الحساب وبيانات الطاقم بنجاح", "User & Crew member updated successfully")
            : lbl("تم تحديث بيانات المستخدم بنجاح", "User updated successfully"),
          "success"
        );
      }
      setEditing(null);
      setUpdateReason("");
      setSyncStatus?.("synced");
    } catch (e) {
      showToast(lbl("فشل الحفظ: ", "Save failed: ") + e.message, "error");
      setSyncStatus?.("error");
    }
  };

  const saveUserDocs = async (nextDocs, reason = "") => {
    if (!docsUser) return;
    if (docsUser.isDraftModal) {
      setDraft((prev) => ({ ...prev, attachments: nextDocs }));
      setDocsUser(null);
      showToast(lbl("تم تحديث مرفقات المستخدم — اضغط حفظ لتثبيت الحساب", "Attachments updated — click Save to commit user"), "success");
      return;
    }
    setDocsSaving(true);
    setSyncStatus?.("syncing");
    try {
      const docChanges = computeRecordDiff(
        docsUser,
        { ...docsUser, attachments: nextDocs },
        { attachments: USER_FIELD_LABELS.attachments }
      );
      const docHist = appendUpdateHistory({
        existingHistory: docsUser.updateHistory || [],
        user: safeMe,
        sourceModule: "Users (Documents)",
        reason,
        changes: docChanges,
        actionType: "UPDATE",
        noteAr: docChanges.length ? "" : "تحديث مستندات ومرفقات المستخدم",
        noteEn: docChanges.length ? "" : "Updated user documents & attachments",
      });
      const updatedUser = {
        ...docsUser,
        attachments: nextDocs,
        ...docHist.metaFields,
        lastUpdatedSource: "Users (Documents)",
      };
      await usersAPI.update(docsUser.id, updatedUser);
      setUsers((prev) =>
        (prev || []).map((u) =>
          String(u.id) === String(docsUser.id) ? updatedUser : u
        )
      );
      if (editing === docsUser.id) {
        setDraft((prev) => ({
          ...prev,
          attachments: nextDocs,
          ...docHist.metaFields,
        }));
      }
      if (historyUser && String(historyUser.id) === String(docsUser.id)) {
        setHistoryUser(updatedUser);
      }
      syncCurrentUserSession({
        updatedUser,
        currentUser: me,
        setCurrentUser: setUser,
      });
      logSafe(safeMe, "UPDATE", "User (Docs)", docsUser.id, docsUser.fullName, {
        count: nextDocs.length,
      });
      setDocsUser(null);
      setSyncStatus?.("synced");
      showToast(lbl("تم حفظ مستندات المستخدم بنجاح", "User documents saved successfully"), "success");
    } catch (e) {
      setSyncStatus?.("error");
      showToast(lbl("فشل الحفظ: ", "Save failed: ") + e.message, "error");
    } finally {
      setDocsSaving(false);
    }
  };

  const remove = async (id) => {
    if (id === safeMe.id) return showToast(t.cannotDeleteYourself);
    if (!(await confirmAction(t.confirmDelete))) return;
    const user = users.find((u) => u.id === id);
    try {
      await usersAPI.remove(id);
      setUsers(users.filter((u) => u.id !== id));
      logSafe(safeMe, "DELETE", "User", id, user?.fullName || "", {});
    } catch (e) {
      showToast(lbl("فشل الحذف: ", "Delete failed: ") + e.message, "error");
    }
  };

  const savePassword = async () => {
    if (pwd.p1.length < 6) return setErr(t.minChars);
    if (pwd.p1 !== pwd.p2) return setErr(t.passwordsDoNotMatch);
    try {
      const pwdChanges = [
        {
          key: "password",
          labelAr: USER_FIELD_LABELS.password.ar,
          labelEn: USER_FIELD_LABELS.password.en,
          oldVal: "••••••",
          newVal: "•••••• (تم التغيير / Changed)",
        },
      ];
      const pwdHist = appendUpdateHistory({
        existingHistory: pwdUser?.updateHistory || [],
        user: safeMe,
        sourceModule: "Users (Password)",
        reason: "",
        changes: pwdChanges,
        actionType: "UPDATE",
        noteAr: "تغيير كلمة المرور",
        noteEn: "Password changed",
      });
      const updatedPwdUser = {
        ...pwdUser,
        password: pwd.p1,
        ...pwdHist.metaFields,
        lastUpdatedSource: "Users (Password)",
      };
      await usersAPI.update(pwdUser.id, updatedPwdUser);
      setUsers(
        users.map((u) => (u.id === pwdUser.id ? updatedPwdUser : u))
      );
      if (historyUser && String(historyUser.id) === String(pwdUser.id)) {
        setHistoryUser(updatedPwdUser);
      }
      logSafe(
        safeMe,
        "UPDATE",
        "User (Password)",
        pwdUser.id,
        pwdUser.fullName,
        {
          action: "Password changed",
        }
      );
      setPwdUser(null);
      setPwd({ p1: "", p2: "" });
      setErr("");
    } catch (e) {
      setErr(e.message);
    }
  };

  const toggleActive = async (u) => {
    if (u.id === safeMe.id) return showToast(t.cannotDisableYourself);
    const nextActive = !u.active;
    const statusChanges = computeRecordDiff(
      u,
      { ...u, active: nextActive },
      { active: USER_FIELD_LABELS.active }
    );
    const statusHist = appendUpdateHistory({
      existingHistory: u.updateHistory || [],
      user: safeMe,
      sourceModule: "Users (Status)",
      reason: "",
      changes: statusChanges,
      actionType: "UPDATE",
    });
    const updated = {
      ...u,
      active: nextActive,
      ...statusHist.metaFields,
      lastUpdatedSource: "Users (Status)",
    };
    setUsers(users.map((x) => (x.id === u.id ? updated : x)));
    if (historyUser && String(historyUser.id) === String(u.id)) {
      setHistoryUser(updated);
    }
    try {
      await usersAPI.update(u.id, updated);
    } catch (e) {
      showToast("Toggle failed: " + e.message);
    }
  };

  return (
    <div className="space-y-3 fade-in">
      {/* ═══ Modern Single-Row Header & Filters ═══ */}
      <div
        className="rounded-2xl border p-3 space-y-2.5"
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border-default)",
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 text-white"
              style={{ background: "var(--brand-gradient)" }}
            >
              <Shield className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                className="text-sm font-bold leading-tight truncate"
                style={{ color: "var(--text-primary)" }}
              >
                {t.userMgmt}
              </h2>
              <div
                className="text-[11px] font-mono tabular-nums mt-0.5"
                style={{ color: "var(--text-muted)" }}
              >
                {filtered.length}/{users.length} {t.totalUsers} · {roles.length} {t.totalRoles}
              </div>
            </div>
          </div>

          {checkPerm(safeMe, "users.create") && (
            <button
              type="button"
              onClick={openNew}
              className="h-8 flex items-center gap-1.5 px-3.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{t.addUser}</span>
            </button>
          )}
        </div>

        {/* Clean Single-Row Filter Strip */}
        <div
          className="flex items-center gap-2 flex-nowrap overflow-x-auto pt-2 border-t"
          style={{ borderColor: "var(--border-default)" }}
        >
          <div className="relative min-w-[200px] flex-1 max-w-xs shrink-0">
            <Search
              className="w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 start-2.5 pointer-events-none"
              style={{ color: "var(--text-muted)" }}
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={lbl("بحث بالاسم، الرقم الوظيفي، الوحدة، القسم...", "Search name, Emp No, unit, dept...")}
              className="w-full h-8 ps-8 pe-3 border rounded-lg text-xs outline-none focus:ring-1 focus:ring-sky-500"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "var(--border-default)",
                color: "var(--text-primary)",
              }}
            />
          </div>

          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="h-8 px-2.5 border rounded-lg text-[11.5px] outline-none shrink-0"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
              color: "var(--text-primary)",
            }}
            title={t.role}
          >
            <option value="">{lbl("كل الأدوار", "All Roles")}</option>
            {roles.map((r) => (
              <option key={r.id} value={r.name}>
                {lbl(r.nameAr, r.name)}
              </option>
            ))}
          </select>

          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="h-8 px-2.5 border rounded-lg text-[11.5px] outline-none shrink-0 max-w-[170px]"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
              color: "var(--text-primary)",
            }}
            title={lbl("القسم / الإدارة", "Department")}
          >
            <option value="">{lbl("كل الأقسام", "All Departments")}</option>
            {departmentOptions.map((dept) => (
              <option key={dept.id} value={dept.value}>
                {dept.label}
              </option>
            ))}
          </select>

          <select
            value={unitFilter}
            onChange={(e) => setUnitFilter(e.target.value)}
            className="h-8 px-2.5 border rounded-lg text-[11.5px] outline-none shrink-0 max-w-[170px]"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
              color: "var(--text-primary)",
            }}
            title={lbl("الوحدة التشغيلية", "Unit")}
          >
            <option value="">{lbl("كل الوحدات", "All Units")}</option>
            {unitOptions.map((unit) => (
              <option key={unit.id} value={unit.value}>
                {unit.label}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-8 px-2.5 border rounded-lg text-[11.5px] outline-none shrink-0"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
              color: "var(--text-primary)",
            }}
            title={t.status}
          >
            <option value="">{lbl("كل الحالات", "All Statuses")}</option>
            <option value="active">{t.active}</option>
            <option value="inactive">{t.inactive}</option>
          </select>

          {(search || roleFilter || deptFilter || unitFilter || statusFilter) && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setRoleFilter("");
                setDeptFilter("");
                setUnitFilter("");
                setInterfaceFilter("");
                setStatusFilter("");
              }}
              className="h-8 inline-flex items-center gap-1 px-2.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-[11.5px] font-bold shrink-0 cursor-pointer"
              title={t.clear}
            >
              <X className="w-3.5 h-3.5" />
              <span>{t.clear}</span>
            </button>
          )}
        </div>
      </div>

      {/* ═══ Modern Users List (No Interface Column) ═══ */}
      <div
        className="overflow-x-auto rounded-2xl border"
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border-default)",
        }}
      >
        <table className="w-full text-xs">
          <thead>
            <tr
              className="border-b text-[11px]"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "var(--border-default)",
                color: "var(--text-muted)",
              }}
            >
              <th className="px-3 py-2.5 text-start font-semibold w-10">#</th>
              <th className="px-3 py-2.5 text-start font-semibold">{lbl("المستخدم", "User")}</th>
              <th className="px-3 py-2.5 text-start font-semibold w-28">{lbl("الرقم الوظيفي", "Emp No")}</th>
              <th className="px-3 py-2.5 text-start font-semibold">{lbl("المسمى / الوحدة / القسم", "Position / Unit / Dept")}</th>
              <th className="px-3 py-2.5 text-start font-semibold">{t.role}</th>
              <th className="px-3 py-2.5 text-center font-semibold w-24">{t.status}</th>
              <th className="px-3 py-2.5 text-end font-semibold w-36">{t.actions}</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td
                  colSpan="7"
                  className="p-10 text-center text-xs"
                  style={{ color: "var(--text-muted)" }}
                >
                  {t.noData}
                </td>
              </tr>
            ) : (
              filtered.map((u, idx) => {
                const hasOverride =
                  stripAccessMarkers(safeArray(u.perms)).length > 0;
                const isSelf = safeMe.id && u.id === safeMe.id;
                const permCount = countPermissions(u);
                const isCrewAccount = Boolean(u.crewId || u.accountType === "crew");
                const unitDisplay = u.unit
                  ? resolveUnitDisplay(u.unit, configuredUnits, activeLangMode)
                  : "";
                const langTag =
                  u.preferredLang === "ar"
                    ? "AR"
                    : u.preferredLang === "en"
                    ? "EN"
                    : u.preferredLang === "bi"
                    ? "AR/EN"
                    : "";

                return (
                  <tr
                    key={u.id}
                    className={`border-b last:border-b-0 transition-colors hover:bg-sky-500/[0.035] ${
                      !u.active ? "opacity-55" : ""
                    }`}
                    style={{ borderColor: "var(--border-default)" }}
                  >
                    <td
                      className="px-3 py-2.5 text-[11px] font-mono tabular-nums"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {idx + 1}
                    </td>

                    {/* User Identity */}
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className="w-8 h-8 rounded-full overflow-hidden border shrink-0 flex items-center justify-center"
                          style={{
                            backgroundColor: "var(--bg-app)",
                            borderColor: "var(--border-default)",
                          }}
                        >
                          {toDisplayImageUrl(u.avatar) ? (
                            <img
                              src={toDisplayImageUrl(u.avatar)}
                              alt={u.fullName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <User className="w-4 h-4 opacity-45" style={{ color: "var(--text-muted)" }} />
                          )}
                        </div>
                        <div className="min-w-0 leading-tight">
                          <div
                            className="font-bold flex items-center gap-1.5 text-xs truncate"
                            style={{ color: "var(--text-primary)" }}
                          >
                            <span className="truncate">{u.fullName}</span>
                            {isCrewAccount && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                                <Plane className="w-2.5 h-2.5" />
                                {lbl("طاقم", "Crew")}
                              </span>
                            )}
                            {isSelf && (
                              <span className="text-[10px] font-semibold text-sky-600 dark:text-sky-400 shrink-0">
                                ({t.you})
                              </span>
                            )}
                          </div>
                          <div
                            className="text-[11px] font-mono truncate flex items-center gap-1.5 mt-0.5"
                            style={{ color: "var(--text-muted)" }}
                          >
                            <span>@{u.username}</span>
                            {langTag && (
                              <span className="opacity-75">· {langTag}</span>
                            )}
                            {u.phone && (
                              <span className="hidden xl:inline opacity-75 tabular-nums">
                                · {u.phone}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Employee No */}
                    <td
                      className="px-3 py-2.5 font-mono text-[11.5px] font-semibold tabular-nums"
                      style={{ color: u.empNo ? "var(--text-primary)" : "var(--text-muted)" }}
                    >
                      {u.empNo ? `#${u.empNo}` : "—"}
                    </td>

                    {/* Job title, Unit & Department */}
                    <td className="px-3 py-2.5 text-[11.5px]">
                      <div
                        className="font-semibold truncate max-w-[240px]"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {u.jobTitle || "—"}
                      </div>
                      {(unitDisplay || u.department || u.base) && (
                        <div
                          className="text-[10.5px] truncate max-w-[240px] mt-0.5"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {[unitDisplay, u.department, u.base].filter(Boolean).join(" · ")}
                        </div>
                      )}
                    </td>

                    {/* Role */}
                    <td className="px-3 py-2.5">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10.5px] font-semibold border whitespace-nowrap ${getRoleColor(
                          u.role,
                          lang
                        )}`}
                      >
                        <Key className="w-2.5 h-2.5" />
                        {getRoleLabel(u.role, lang)}
                      </span>
                    </td>

                    {/* Status */}
                    <td className="px-3 py-2.5 text-center">
                      <button
                        type="button"
                        onClick={() => toggleActive(u)}
                        disabled={isSelf}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10.5px] font-semibold transition ${
                          u.active
                            ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                            : "bg-slate-500/12 text-slate-600 dark:text-slate-400"
                        } ${
                          !isSelf
                            ? "hover:opacity-80 cursor-pointer"
                            : "cursor-not-allowed"
                        }`}
                      >
                        {u.active ? (
                          <>
                            <Check className="w-2.5 h-2.5" /> {t.active}
                          </>
                        ) : (
                          <>
                            <X className="w-2.5 h-2.5" /> {t.inactive}
                          </>
                        )}
                      </button>
                    </td>

                    {/* Actions */}
                    <td className="px-3 py-2.5">
                      <div className="flex gap-1 justify-end">
                        <button
                          type="button"
                          onClick={() => setViewUser(u)}
                          className="p-1.5 rounded-lg hover:bg-sky-500/10 text-sky-600 dark:text-sky-400 transition cursor-pointer"
                          title={lbl("عرض الملف الكامل", "View Full Profile")}
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDocsUser(u)}
                          className="p-1.5 rounded-lg hover:bg-purple-500/10 text-purple-600 dark:text-purple-400 transition cursor-pointer inline-flex items-center gap-0.5"
                          title={lbl("إدارة المستندات بالشاشة الكاملة", "Full-Screen Document Manager")}
                        >
                          <Paperclip className="w-3.5 h-3.5" />
                          {safeArray(u.attachments).length > 0 && (
                            <span className="font-mono tabular-nums text-[10px] font-bold">
                              {safeArray(u.attachments).length}
                            </span>
                          )}
                        </button>
                        {canViewHistory && (
                          <button
                            type="button"
                            onClick={() => setHistoryUser(u)}
                            className="p-1.5 rounded-lg hover:bg-sky-500/10 text-sky-600 dark:text-sky-400 transition cursor-pointer inline-flex items-center gap-0.5"
                            title={lbl("سجل التحديثات", "Update History")}
                          >
                            <History className="w-3.5 h-3.5" />
                            {normalizeUpdateHistory(u.updateHistory).length > 0 && (
                              <span className="font-mono tabular-nums text-[10px] font-bold">
                                {normalizeUpdateHistory(u.updateHistory).length}
                              </span>
                            )}
                          </button>
                        )}
                        {checkPerm(safeMe, "users.edit") && (
                          <button
                            type="button"
                            onClick={() => openEdit(u)}
                            className="p-1.5 rounded-lg hover:bg-amber-500/10 text-amber-600 dark:text-amber-400 transition cursor-pointer"
                            title={t.edit}
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {checkPerm(safeMe, "users.password") && (
                          <button
                            type="button"
                            onClick={() => {
                              setPwdUser(u);
                              setPwd({ p1: "", p2: "" });
                              setErr("");
                            }}
                            className="p-1.5 rounded-lg hover:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 transition cursor-pointer"
                            title={t.changePassword}
                          >
                            <Key className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {checkPerm(safeMe, "users.delete") && !isSelf && (
                          <button
                            type="button"
                            onClick={() => remove(u.id)}
                            className="p-1.5 rounded-lg hover:bg-rose-500/10 text-rose-600 dark:text-rose-400 transition cursor-pointer"
                            title={t.delete}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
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

      {/* ═══ SINGLE-PAGE COMPACT ADD / EDIT USER MODAL ═══ */}
      <Modal
        open={!!editing}
        title={editing === "new" ? t.addUser : t.editUser}
        onClose={() => setEditing(null)}
        size="full"
        footer={
          <div className="flex items-center justify-between gap-2 w-full">
            <div>
              {editing !== "new" && canViewHistory && (
                <button
                  type="button"
                  onClick={() => {
                    const target = users.find((u) => u.id === editing);
                    if (target) setHistoryUser(target);
                  }}
                  className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-600 text-xs font-bold flex items-center gap-1 text-sky-600 dark:text-sky-400 hover:bg-sky-500/10 cursor-pointer"
                >
                  <History className="w-3.5 h-3.5" />
                  {lbl("الهستوري", "History")}
                  {(() => {
                    const target = users.find((u) => u.id === editing);
                    const cnt = normalizeUpdateHistory(target?.updateHistory).length;
                    return cnt > 0 ? <span className="font-mono text-[10px]">({cnt})</span> : null;
                  })()}
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-600 text-xs text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={save}
                className="px-3.5 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                {t.save}
              </button>
            </div>
          </div>
        }
      >
        <div className="space-y-2">
          {/* 0. Unified Account Type Selector (User vs Crew Member) */}
          <div
            className="rounded-lg border p-2 flex flex-wrap items-center justify-between gap-2"
            style={{
              backgroundColor: "var(--bg-card)",
              borderColor: "var(--border-default)",
            }}
          >
            <div className="min-w-0">
              <div className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
                {lbl("نوع الحساب", "Account Type")}
              </div>
              <div className="text-[10.5px]" style={{ color: "var(--text-muted)" }}>
                {draft.accountType === "crew"
                  ? lbl(
                      "يظهر تلقائياً في قائمة الأطقم وتُفتح بيانات الطاقم والتراخيص أدناه",
                      "Appears automatically in the Crew list with full aviation profile fields below"
                    )
                  : lbl(
                      "حساب مستخدم للنظام فقط (إداري / تشغيلي / عمليات)",
                      "Standard system user account (Admin / Operations / Dispatch)"
                    )}
              </div>
            </div>
            <div
              className="inline-flex items-center p-0.5 rounded-lg border shrink-0"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "var(--border-default)",
              }}
            >
              <button
                type="button"
                onClick={() => handleToggleAccountType("user")}
                className={`h-8 px-3 rounded-md text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                  draft.accountType !== "crew"
                    ? "bg-sky-600 text-white shadow-2xs"
                    : "hover:opacity-80"
                }`}
                style={draft.accountType !== "crew" ? undefined : { color: "var(--text-muted)" }}
              >
                <User className="w-3.5 h-3.5" />
                <span>{lbl("مستخدم", "User")}</span>
              </button>
              <button
                type="button"
                onClick={() => handleToggleAccountType("crew")}
                className={`h-8 px-3 rounded-md text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                  draft.accountType === "crew"
                    ? "bg-emerald-600 text-white shadow-2xs"
                    : "hover:opacity-80"
                }`}
                style={draft.accountType === "crew" ? undefined : { color: "var(--text-muted)" }}
              >
                <Plane className="w-3.5 h-3.5" />
                <span>{lbl("طاقم", "Crew Member")}</span>
              </button>
            </div>
          </div>

          {/* 1. Account, Photo & Core Employment Grid */}
          <section
            className="rounded-lg border p-2 space-y-2"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
            }}
          >
            <div
              className="flex items-center justify-between gap-2 pb-1 border-b"
              style={{ borderColor: "var(--border-default)" }}
            >
              <div
                className="text-[11px] font-bold flex items-center gap-1.5"
                style={{ color: "var(--text-primary)" }}
              >
                <User className="w-3.5 h-3.5 text-sky-500" />
                <span>
                  {lbl(
                    "بيانات الحساب والهوية الوظيفية",
                    "Account & Employment Identity"
                  )}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {(() => {
                  const rp = getRolePermissions(draft.role);
                  return rp.includes("*") ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-600 dark:text-rose-400">
                      <Star className="w-3 h-3" /> {t.allPermissions}
                    </span>
                  ) : (
                    <span className="text-[10px] font-mono tabular-nums text-sky-600 dark:text-sky-400 font-bold">
                      {rp.length} {lbl("صلاحية دور", "role perms")}
                    </span>
                  );
                })()}
                <span className="text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-600 dark:text-sky-400 font-bold">
                  {editing === "new"
                    ? lbl("مستخدم جديد", "NEW")
                    : draft.empNo
                    ? `#${draft.empNo}`
                    : `@${draft.username || editing}`}
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-start gap-2.5">
              <AvatarUpload
                compact
                value={draft.avatar}
                onChange={(url) => setDraft({ ...draft, avatar: url })}
                name={draft.fullName}
              />

              <div className="flex-1 w-full grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5">
                <Field compact label={`${t.fullName} *`}>
                  <Input
                    className="h-7 px-2 py-0.5 text-xs"
                    value={draft.fullName || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, fullName: e.target.value })
                    }
                  />
                </Field>
                <Field compact label={`${t.username} *`}>
                  <Input
                    className="h-7 px-2 py-0.5 text-xs font-mono"
                    value={draft.username || ""}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        username: e.target.value.toLowerCase().replace(/\s+/g, ""),
                      })
                    }
                  />
                </Field>
                <Field
                  compact
                  label={
                    editing === "new"
                      ? t.assignPassword
                      : `${t.assignPassword} (${lbl("اختياري", "optional")})`
                  }
                >
                  <Input
                    className="h-7 px-2 py-0.5 text-xs"
                    value={draft.password || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, password: e.target.value })
                    }
                  />
                </Field>
                <Field compact label={t.role}>
                  <Select
                    className="h-7 px-2 py-0 text-xs"
                    value={draft.role || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, role: e.target.value, perms: [] })
                    }
                  >
                    {roles
                      .filter((r) => r.active)
                      .map((r) => (
                        <option key={r.id} value={r.name}>
                          {lbl(r.nameAr, r.name)}
                          {safeArray(r.perms).includes("*")
                            ? " (ALL)"
                            : ` (${getRolePermissions(r.name).length})`}
                        </option>
                      ))}
                  </Select>
                </Field>
                <Field compact label={t.status}>
                  <Select
                    className="h-7 px-2 py-0 text-xs"
                    value={String(draft.active)}
                    onChange={(e) =>
                      setDraft({ ...draft, active: e.target.value === "true" })
                    }
                  >
                    <option value="true">{t.active}</option>
                    <option value="false">{t.inactive}</option>
                  </Select>
                </Field>

                <Field compact label={t.jobTitle}>
                  <Input
                    className="h-7 px-2 py-0.5 text-xs"
                    value={draft.jobTitle || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, jobTitle: e.target.value })
                    }
                  />
                </Field>
                <Field compact label={lbl("القسم / الإدارة", "Department")}>
                  <Input
                    list="aero-user-departments"
                    className="h-7 px-2 py-0.5 text-xs"
                    placeholder={lbl("مثال: قسم خدمات ركاب / العمليات...", "e.g. Passenger Services / Ops...")}
                    value={draft.department || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, department: e.target.value })
                    }
                  />
                </Field>
                <Field compact label={lbl("الوحدة التشغيلية", "Operational Unit")}>
                  <Select
                    className="h-7 px-2 py-0 text-xs"
                    value={draft.unit || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, unit: e.target.value })
                    }
                  >
                    <option value="">{lbl("— اختر الوحدة —", "— Select Unit —")}</option>
                    {unitOptions.map((unit) => (
                      <option key={unit.id} value={unit.value}>
                        {unit.label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field compact label={lbl("الرقم الوظيفي", "Employee No")}>
                  <Input
                    className="h-7 px-2 py-0.5 text-xs font-mono tabular-nums"
                    placeholder="e.g. 1024"
                    value={draft.empNo || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, empNo: e.target.value })
                    }
                  />
                </Field>
                <Field compact label={lbl("المحطة / القاعدة", "Base / Station")}>
                  <Input
                    className="h-7 px-2 py-0.5 text-xs font-mono uppercase"
                    placeholder="HLLM / HLLT"
                    value={draft.base || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, base: e.target.value.toUpperCase() })
                    }
                  />
                </Field>
                <Field compact label={lbl("تحديد اللغة", "Language")}>
                  <Select
                    className="h-7 px-2 py-0 text-xs"
                    value={draft.preferredLang || "system"}
                    onChange={(e) =>
                      setDraft({ ...draft, preferredLang: e.target.value })
                    }
                  >
                    <option value="system">{lbl("حسب إعدادات النظام", "System Default")}</option>
                    <option value="ar">{lbl("العربية", "Arabic (AR)")}</option>
                    <option value="en">{lbl("الإنجليزية", "English (EN)")}</option>
                    <option value="bi">{lbl("ثنائي اللغة (AR / EN)", "Bilingual (AR / EN)")}</option>
                  </Select>
                </Field>
              </div>
            </div>

            <datalist id="aero-user-departments">
              {departmentOptions.map((dept) => (
                <option key={dept.id} value={dept.label} />
              ))}
            </datalist>
          </section>

          {/* 1B. Extended Crew Profile Section (shown when Account Type = Crew) */}
          {draft.accountType === "crew" && (
            <section
              className="rounded-lg border p-2.5 space-y-2.5"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "rgba(16, 185, 129, 0.4)",
              }}
            >
              <div
                className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b"
                style={{ borderColor: "var(--border-default)" }}
              >
                <div
                  className="text-[11px] font-bold flex items-center gap-1.5"
                  style={{ color: "var(--text-primary)" }}
                >
                  <Plane className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    {lbl(
                      "بيانات الطاقم والتراخيص والمؤهلات (تُضاف وتُحدّث في قائمة الأطقم تلقائياً)",
                      "Crew Profile, Licenses & Qualifications (synced automatically to Crew list)"
                    )}
                  </span>
                </div>
                {draft.crewId && (
                  <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                    {lbl("مرتبط بطاقم:", "Linked Crew:")} #{draft.crewId}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5">
                <Field compact label={lbl("الوظيفة الجوية *", "Aviation Position *")}>
                  <Select
                    className="h-7 px-2 py-0 text-xs"
                    value={draft.crewRole || "captain"}
                    onChange={(e) => {
                      const val = e.target.value;
                      const pos = dynamicPositions.find((p) => p.key === val);
                      setDraft({
                        ...draft,
                        crewRole: val,
                        jobTitle: pos
                          ? lbl(pos.ar || pos.short, pos.en || pos.short)
                          : draft.jobTitle,
                      });
                    }}
                  >
                    {dynamicPositions.map((p) => (
                      <option key={p.key} value={p.key}>
                        {lbl(p.ar || p.short, p.en || p.short)}
                      </option>
                    ))}
                  </Select>
                </Field>

                <Field compact label={lbl("رمز الطاقم (E-No)", "E-Number / Code")}>
                  <Input
                    className="h-7 px-2 py-0.5 text-xs font-mono uppercase"
                    placeholder="e.g. E-104"
                    value={draft.eNumber || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, eNumber: e.target.value.toUpperCase() })
                    }
                  />
                </Field>

                <Field compact label={lbl("حالة الطاقم", "Crew Status")}>
                  <Select
                    className="h-7 px-2 py-0 text-xs"
                    value={draft.crewStatus || "active"}
                    onChange={(e) =>
                      setDraft({ ...draft, crewStatus: e.target.value })
                    }
                  >
                    <option value="active">{lbl("نشط", "Active")}</option>
                    <option value="on_leave">{lbl("في إجازة", "On Leave")}</option>
                    <option value="training">{lbl("تدريب", "Training")}</option>
                    <option value="suspended">{lbl("موقوف", "Suspended")}</option>
                    <option value="inactive">{lbl("غير نشط", "Inactive")}</option>
                  </Select>
                </Field>

                <Field compact label={lbl("رقم الرخصة", "License No")}>
                  <Input
                    className="h-7 px-2 py-0.5 text-xs font-mono uppercase"
                    placeholder="ATPL / CPL..."
                    value={draft.licenseNo || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, licenseNo: e.target.value.toUpperCase() })
                    }
                  />
                </Field>

                <Field compact label={lbl("نوع الرخصة", "License Type")}>
                  <Input
                    className="h-7 px-2 py-0.5 text-xs font-mono"
                    placeholder="ATPL / CC / FOO"
                    value={draft.licenseType || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, licenseType: e.target.value })
                    }
                  />
                </Field>

                <Field compact label={lbl("انتهاء الرخصة", "License Expiry")}>
                  <Input
                    type="date"
                    className="h-7 px-1.5 py-0 text-xs font-mono tabular-nums"
                    value={draft.licenseExpiry || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, licenseExpiry: e.target.value })
                    }
                  />
                </Field>

                <Field compact label={lbl("الفحص الطبي", "Medical Class")}>
                  <Select
                    className="h-7 px-2 py-0 text-xs"
                    value={draft.medicalClass || "Class 1"}
                    onChange={(e) =>
                      setDraft({ ...draft, medicalClass: e.target.value })
                    }
                  >
                    <option value="Class 1">Class 1</option>
                    <option value="Class 2">Class 2</option>
                    <option value="Class 3">Class 3</option>
                    <option value="Cabin Crew">Cabin Crew</option>
                  </Select>
                </Field>

                <Field compact label={lbl("انتهاء الطبي", "Medical Expiry")}>
                  <Input
                    type="date"
                    className="h-7 px-1.5 py-0 text-xs font-mono tabular-nums"
                    value={draft.medicalExpiry || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, medicalExpiry: e.target.value })
                    }
                  />
                </Field>

                <Field compact label={lbl("ساعات FTL (28 يوم)", "FTL 28d Hours")}>
                  <Input
                    type="number"
                    step="0.5"
                    min="0"
                    className="h-7 px-2 py-0.5 text-xs font-mono tabular-nums"
                    value={draft.ftl28 ?? 0}
                    onChange={(e) =>
                      setDraft({ ...draft, ftl28: Number(e.target.value) || 0 })
                    }
                  />
                </Field>
              </div>

              {/* Assigned Aircraft */}
              <div className="space-y-1">
                <div className="text-[10.5px] font-semibold" style={{ color: "var(--text-muted)" }}>
                  {lbl("الطائرات المعيّنة (اختياري)", "Assigned Aircraft (optional)")}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(fleet || []).map((a) => {
                    const reg = String(a?.reg || "").trim().toUpperCase();
                    if (!reg) return null;
                    const selected = safeArray(draft.assignedAircraft).includes(reg);
                    return (
                      <button
                        key={reg}
                        type="button"
                        onClick={() => toggleDraftAircraft(reg)}
                        className={`px-2 py-0.5 rounded-md border text-[11px] font-mono font-bold transition cursor-pointer ${
                          selected
                            ? "bg-emerald-600 text-white border-emerald-600"
                            : "hover:border-emerald-500/60"
                        }`}
                        style={
                          selected
                            ? undefined
                            : {
                                backgroundColor: "var(--bg-card)",
                                borderColor: "var(--border-default)",
                                color: "var(--text-primary)",
                              }
                        }
                      >
                        {reg}
                      </button>
                    );
                  })}
                  {safeArray(draft.assignedAircraft)
                    .filter((reg) => !(fleet || []).some((a) => String(a?.reg || "").toUpperCase() === reg))
                    .map((reg) => (
                      <button
                        key={reg}
                        type="button"
                        onClick={() => toggleDraftAircraft(reg)}
                        className="px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[11px] font-mono font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        {reg}
                        <X className="w-2.5 h-2.5" />
                      </button>
                    ))}
                  <div className="inline-flex items-center gap-1">
                    <input
                      type="text"
                      value={customAcftInput}
                      onChange={(e) => setCustomAcftInput(e.target.value.toUpperCase())}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addDraftCustomAircraft();
                        }
                      }}
                      placeholder={lbl("إضافة تسجيل...", "Add reg...")}
                      className="h-6 w-24 px-2 rounded-md border text-[11px] font-mono uppercase focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      style={{
                        backgroundColor: "var(--bg-card)",
                        borderColor: "var(--border-default)",
                        color: "var(--text-primary)",
                      }}
                    />
                    <button
                      type="button"
                      onClick={addDraftCustomAircraft}
                      className="h-6 px-2 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10.5px] font-bold hover:bg-emerald-500/25 cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              {/* Secondary Aviation Roles */}
              <div className="space-y-1">
                <div className="text-[10.5px] font-semibold" style={{ color: "var(--text-muted)" }}>
                  {lbl("مهام إضافية (اختياري)", "Secondary Roles (optional)")}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {dynamicPositions
                    .filter((p) => p.key !== (draft.crewRole || "captain"))
                    .map((p) => {
                      const selected = safeArray(draft.secondaryRoles).includes(p.key);
                      return (
                        <button
                          key={p.key}
                          type="button"
                          onClick={() => toggleDraftSecondaryRole(p.key)}
                          className={`px-2 py-0.5 rounded-md border text-[10.5px] font-semibold transition cursor-pointer ${
                            selected
                              ? "bg-sky-600 text-white border-sky-600"
                              : "hover:border-sky-500/60"
                          }`}
                          style={
                            selected
                              ? undefined
                              : {
                                  backgroundColor: "var(--bg-card)",
                                  borderColor: "var(--border-default)",
                                  color: "var(--text-muted)",
                                }
                          }
                        >
                          {lbl(p.ar || p.short, p.en || p.short)}
                        </button>
                      );
                    })}
                </div>
              </div>
            </section>
          )}

          {/* 2. Contact, Personal, Identity & Emergency Information */}
          <section
            className="rounded-lg border p-2 space-y-1.5"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
            }}
          >
            <button
              type="button"
              onClick={() => setShowPersonalExtra((v) => !v)}
              className="w-full flex items-center justify-between gap-2 pb-1 border-b text-start cursor-pointer"
              style={{ borderColor: "var(--border-default)" }}
            >
              <div
                className="text-[11px] font-bold flex items-center gap-1.5"
                style={{ color: "var(--text-primary)" }}
              >
                <CreditCard className="w-3.5 h-3.5 text-emerald-500" />
                <span>
                  {lbl(
                    "البيانات الشخصية والتواصل والهوية والطوارئ",
                    "Contact, Personal Identity, Contract & Emergency Info"
                  )}
                </span>
              </div>
              <div className="flex items-center gap-2 text-[10px] font-mono tabular-nums" style={{ color: "var(--text-muted)" }}>
                <span>
                  {[
                    draft.email,
                    draft.phone,
                    draft.whatsapp,
                    draft.nationality,
                    draft.dob,
                    draft.nationalId,
                    draft.passportNo,
                    draft.hireDate,
                    draft.emergencyPhone,
                    draft.address,
                  ].filter(Boolean).length}{" "}
                  {lbl("حقول معبأة", "filled")}
                </span>
                {showPersonalExtra ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </div>
            </button>

            {showPersonalExtra && (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5 pt-0.5">
                <Field compact label={t.email}>
                  <Input
                    type="email"
                    className="h-7 px-2 py-0.5 text-xs font-mono"
                    placeholder="name@company.com"
                    value={draft.email || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, email: e.target.value })
                    }
                  />
                </Field>
                <Field compact label={t.phone}>
                  <Input
                    className="h-7 px-2 py-0.5 text-xs font-mono tabular-nums"
                    placeholder="+218..."
                    value={draft.phone || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, phone: e.target.value })
                    }
                  />
                </Field>
                <Field compact label={lbl("واتساب / هاتف بديل", "WhatsApp / Alt Phone")}>
                  <Input
                    className="h-7 px-2 py-0.5 text-xs font-mono tabular-nums"
                    placeholder="+218..."
                    value={draft.whatsapp || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, whatsapp: e.target.value })
                    }
                  />
                </Field>
                <Field compact label={lbl("الجنسية", "Nationality")}>
                  <Input
                    className="h-7 px-2 py-0.5 text-xs"
                    value={draft.nationality || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, nationality: e.target.value })
                    }
                  />
                </Field>
                <Field compact label={lbl("تاريخ الميلاد", "Date of Birth")}>
                  <Input
                    type="date"
                    className="h-7 px-1.5 py-0 text-xs font-mono tabular-nums"
                    value={draft.dob || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, dob: e.target.value })
                    }
                  />
                </Field>
                <Field compact label={lbl("الجنس", "Gender")}>
                  <Select
                    className="h-7 px-2 py-0 text-xs"
                    value={draft.gender || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, gender: e.target.value })
                    }
                  >
                    <option value="">{lbl("— غير محدد —", "— Unspecified —")}</option>
                    <option value="male">{lbl("ذكر", "Male")}</option>
                    <option value="female">{lbl("أنثى", "Female")}</option>
                  </Select>
                </Field>

                <Field compact label={lbl("الرقم الوطني / الهوية", "National ID")}>
                  <Input
                    className="h-7 px-2 py-0.5 text-xs font-mono tabular-nums"
                    value={draft.nationalId || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, nationalId: e.target.value })
                    }
                  />
                </Field>
                <Field compact label={lbl("رقم جواز السفر", "Passport No")}>
                  <Input
                    className="h-7 px-2 py-0.5 text-xs font-mono uppercase"
                    value={draft.passportNo || ""}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        passportNo: e.target.value.toUpperCase(),
                      })
                    }
                  />
                </Field>
                <Field compact label={lbl("انتهاء الجواز", "Passport Expiry")}>
                  <Input
                    type="date"
                    className="h-7 px-1.5 py-0 text-xs font-mono tabular-nums"
                    value={draft.passportExpiry || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, passportExpiry: e.target.value })
                    }
                  />
                </Field>
                <Field compact label={lbl("تاريخ التعيين", "Hire Date")}>
                  <Input
                    type="date"
                    className="h-7 px-1.5 py-0 text-xs font-mono tabular-nums"
                    value={draft.hireDate || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, hireDate: e.target.value })
                    }
                  />
                </Field>
                <Field compact label={lbl("نوع العقد", "Contract Type")}>
                  <Select
                    className="h-7 px-2 py-0 text-xs"
                    value={draft.contractType || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, contractType: e.target.value })
                    }
                  >
                    <option value="">{lbl("اختر...", "Select...")}</option>
                    <option value="full_time">{lbl("دوام كامل", "Full-Time")}</option>
                    <option value="part_time">{lbl("دوام جزئي", "Part-Time")}</option>
                    <option value="contract">{lbl("عقد محدد", "Fixed Contract")}</option>
                    <option value="freelance">{lbl("متعاون / خطي", "Freelance / Line")}</option>
                  </Select>
                </Field>
                <Field compact label={lbl("فصيلة الدم", "Blood Type")}>
                  <Select
                    className="h-7 px-2 py-0 text-xs font-mono"
                    value={draft.bloodType || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, bloodType: e.target.value })
                    }
                  >
                    <option value="">—</option>
                    {["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"].map((bt) => (
                      <option key={bt} value={bt}>
                        {bt}
                      </option>
                    ))}
                  </Select>
                </Field>

                <Field compact label={lbl("جهة اتصال الطوارئ", "Emergency Contact")}>
                  <Input
                    className="h-7 px-2 py-0.5 text-xs"
                    value={draft.emergencyContact || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, emergencyContact: e.target.value })
                    }
                  />
                </Field>
                <Field compact label={lbl("هاتف الطوارئ", "Emergency Phone")}>
                  <Input
                    className="h-7 px-2 py-0.5 text-xs font-mono tabular-nums"
                    value={draft.emergencyPhone || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, emergencyPhone: e.target.value })
                    }
                  />
                </Field>
                <Field compact label={lbl("صلة القرابة", "Relation")}>
                  <Input
                    className="h-7 px-2 py-0.5 text-xs"
                    placeholder={lbl("أب / أخ / زوجة...", "Parent / Spouse...")}
                    value={draft.emergencyRelation || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, emergencyRelation: e.target.value })
                    }
                  />
                </Field>
                <Field compact label={lbl("العنوان / المدينة", "Address / City")}>
                  <Input
                    className="h-7 px-2 py-0.5 text-xs"
                    value={draft.address || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, address: e.target.value })
                    }
                  />
                </Field>
                <Field compact span label={lbl("ملاحظات إدارية", "Administrative Notes")}>
                  <Input
                    className="h-7 px-2 py-0.5 text-xs"
                    placeholder={lbl("ملاحظات إضافية عن الحساب أو الموظف...", "Additional HR or operational notes...")}
                    value={draft.notes || ""}
                    onChange={(e) =>
                      setDraft({ ...draft, notes: e.target.value })
                    }
                  />
                </Field>
              </div>
            )}
          </section>

          {/* 3. User Documents & Attachments (Full-Screen Manager Launch) */}
          <section
            className="rounded-lg border p-2.5 flex flex-wrap items-center justify-between gap-2"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
            }}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Paperclip className="w-4 h-4 text-purple-500 shrink-0" />
              <div className="min-w-0">
                <div
                  className="text-xs font-bold truncate"
                  style={{ color: "var(--text-primary)" }}
                >
                  {lbl(
                    "الوثائق والمرفقات (هوية / جواز / عقد / تفويض)",
                    "User Documents & Attachments (ID / Contract / Authorization)"
                  )}
                </div>
                <div
                  className="text-[11px] font-mono tabular-nums"
                  style={{ color: "var(--text-muted)" }}
                >
                  {safeArray(draft.attachments).length} {lbl("مستند مرفق", "attached documents")}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                setDocsUser({
                  ...draft,
                  id: editing,
                  isDraftModal: true,
                })
              }
              className="h-8 px-3 rounded-lg text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer shrink-0"
              style={{ background: "var(--brand-gradient)" }}
            >
              <Paperclip className="w-3.5 h-3.5" />
              <span>
                {lbl(
                  "فتح مدير المستندات بالشاشة الكاملة",
                  "Open Full-Screen Document Manager"
                )}
              </span>
            </button>
          </section>

          {/* Simplified Login Interface Selector (Permissions managed exclusively in Roles) */}
          {(() => {
            const { hasStandard, hasPortal, mode } = getDraftInterfaceFlags();
            const isCustomized = mode !== USER_ACCESS_MODES.ROLE_DEFAULT;

            const quickModeCards = [
              {
                id: USER_ACCESS_MODES.STANDARD_ONLY,
                active: isCustomized
                  ? mode === USER_ACCESS_MODES.STANDARD_ONLY
                  : hasStandard && !hasPortal,
                icon: Monitor,
                ar: "سطح المكتب فقط",
                en: "Desktop Only",
                desc_ar: "يفتح النظام الرئيسي على الكمبيوتر والهاتف",
                desc_en: "Opens the main system on all devices",
              },
              {
                id: USER_ACCESS_MODES.MOBILE_PORTAL,
                active:
                  mode === USER_ACCESS_MODES.MOBILE_PORTAL ||
                  mode === USER_ACCESS_MODES.BOTH ||
                  (!isCustomized && hasStandard && hasPortal),
                icon: ArrowLeftRight,
                ar: "سطح المكتب + كرو بورتال (تغيير تلقائي)",
                en: "Desktop + Crew Portal (Auto Switch)",
                desc_ar: "على الكمبيوتر يفتح النظام الرئيسي وعلى الهاتف يفتح كرو بورتال تلقائياً",
                desc_en: "Auto-opens Main System on desktop & Crew Portal on mobile",
              },
            ];

            return (
              <section
                className="rounded-lg border p-2.5 space-y-2.5"
                style={{
                  backgroundColor: "var(--bg-card)",
                  borderColor: "var(--border-default)",
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ArrowLeftRight className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                    <span className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
                      {lbl("واجهة الدخول", "Login Interface")}
                    </span>
                  </div>
                  <span
                    className="text-[11px] font-medium"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {lbl(
                      "تُدار الصلاحيات من قسم الأدوار (Roles) فقط",
                      "Permissions are managed inside Roles only"
                    )}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {quickModeCards.map((card) => {
                    const Icon = card.icon;
                    return (
                      <button
                        key={card.id}
                        type="button"
                        onClick={() => setDraft({ ...draft, portalAccessMode: card.id })}
                        className={`flex items-start gap-2.5 px-3 py-2.5 rounded-xl border text-start transition cursor-pointer ${
                          card.active
                            ? "border-sky-500 bg-sky-500/10"
                            : "border-slate-200 dark:border-slate-700 hover:border-slate-400"
                        }`}
                      >
                        <span
                          className={`mt-0.5 w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                            card.active ? "border-sky-600" : "border-slate-400"
                          }`}
                        >
                          {card.active && <span className="w-1.5 h-1.5 rounded-full bg-sky-600" />}
                        </span>
                        <Icon className={`mt-0.5 w-4 h-4 shrink-0 ${card.active ? "text-sky-600 dark:text-sky-400" : "text-slate-400"}`} />
                        <div className="min-w-0">
                          <div className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
                            {lbl(card.ar, card.en)}
                          </div>
                          <div className="text-[10.5px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                            {lbl(card.desc_ar, card.desc_en)}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })()}

          {editing && editing !== "new" && (
            <section
              className="rounded-lg border p-2.5"
              style={{
                backgroundColor: "var(--bg-card)",
                borderColor: "var(--border-default)",
              }}
            >
              <Field
                compact
                label={lbl(
                  "سبب التحديث / ملاحظة للسجل (اختياري)",
                  "Update Reason / Audit Note (Optional)"
                )}
              >
                <Input
                  value={updateReason}
                  onChange={(e) => setUpdateReason(e.target.value)}
                  placeholder={lbl(
                    "مثال: تعديل الصلاحيات، تحديث الهاتف، أو رفع مرفق...",
                    "e.g. Role adjustment, phone update, or file upload..."
                  )}
                  className="h-8 text-xs"
                />
              </Field>
            </section>
          )}
        </div>
      </Modal>

      {/* ═══ PASSWORD MODAL ═══ */}
      <Modal
        open={!!pwdUser}
        title={`${t.changePassword} — ${pwdUser?.fullName || ""}`}
        onClose={() => setPwdUser(null)}
        footer={
          <>
            <button
              onClick={() => setPwdUser(null)}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-600 text-sm text-slate-700 dark:text-slate-200"
            >
              {t.cancel}
            </button>
            <button
              onClick={savePassword}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
            >
              {t.save}
            </button>
          </>
        }
      >
        {err && (
          <div className="mb-3 p-2 rounded bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300 text-sm">
            {err}
          </div>
        )}
        <div className="space-y-3">
          <Field label={t.newPassword}>
            <Input
              type="password"
              value={pwd.p1}
              onChange={(e) => setPwd({ ...pwd, p1: e.target.value })}
            />
          </Field>
          <Field label={t.confirmPassword}>
            <Input
              type="password"
              value={pwd.p2}
              onChange={(e) => setPwd({ ...pwd, p2: e.target.value })}
            />
          </Field>
        </div>
      </Modal>

      {/* ═══ FULL PROFILE PREVIEW MODAL ═══ */}
      {viewUser && (
        <UserProfileModal
          user={viewUser}
          crew={crew}
          onClose={() => setViewUser(null)}
        />
      )}

      {/* ═══ FULL-SCREEN USER DOCUMENT MANAGER ═══ */}
      <FullScreenDocumentManager
        open={!!docsUser}
        onClose={() => setDocsUser(null)}
        title={
          docsUser
            ? `${lbl("مستندات ومرفقات المستخدم", "User Documents & Attachments")} — ${docsUser.fullName || docsUser.username || ""}`
            : ""
        }
        subtitle={
          docsUser
            ? `${docsUser.jobTitle || docsUser.role || ""}${docsUser.empNo ? ` · #${docsUser.empNo}` : ""}${docsUser.email ? ` · ${docsUser.email}` : ""}`
            : ""
        }
        entityType="user"
        docs={safeArray(docsUser?.attachments)}
        canEdit={checkPerm(safeMe, "users.edit") || checkPerm(safeMe, "users.create")}
        saving={docsSaving}
        folder="documents"
        showReason={true}
        onSave={({ docs: nextDocs, reason }) => saveUserDocs(nextDocs, reason)}
      />

      {/* ═══ USER UPDATE HISTORY TIMELINE MODAL ═══ */}
      <UpdateHistoryModal
        open={!!historyUser}
        onClose={() => setHistoryUser(null)}
        title={lbl("سجل تحديثات المستخدم", "User Update History")}
        subtitle={
          historyUser
            ? `${historyUser.fullName || historyUser.username || ""}${
                historyUser.username ? ` (@${historyUser.username})` : ""
              }`
            : ""
        }
        record={historyUser}
      />
    </div>
  );
}

export default UsersModule;
