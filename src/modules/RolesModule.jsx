/* ═══════════════════════════════════════════════════════════
 * ROLES MODULE — Full-Page Role Creation, Editing & Info View
 * v4.0 — Full-page input workspace + full-page role details + Firestore ACL sync
 * ═══════════════════════════════════════════════════════════ */
import React, { useMemo, useState } from "react";
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
} from "firebase/firestore";
import {
  Plus,
  Edit,
  Trash2,
  Save,
  Key,
  Shield,
  Smartphone,
  Monitor,
  CheckSquare,
  Copy,
  RefreshCw,
  Star,
  ArrowRight,
  ArrowLeft,
  Eye,
  Users,
  Search,
  X,
  Cloud,
  CheckCircle2,
  XCircle,
  Layers,
  FolderTree,
} from "lucide-react";
import { useT, useAuth, useBiText, useLangMode } from "../contexts";
import { db, useFirebase } from "../contexts/FirebaseProvider";
import { PermissionsMatrix } from "../components/PermissionsMatrix";
import { rolesAPI, readSheetCache } from "../api";
import { logSafe } from "../utils/audit";
import { safeArray } from "../utils/helpers";
import { showToast, confirmAction } from "../utils/dialog";
import { handleFirestoreError, OperationType } from "../utils/firebaseUtils";
import {
  ALL_PERMISSIONS,
  ROLE_TEMPLATES,
  PERMISSION_DOMAINS,
  TOTAL_PERMS_COUNT,
  setGlobalRoles,
  upgradeLegacyPortalPerms,
  markPortalSchemaSaved,
  stripInternalPermMarkers,
  getPermissionsWithNamedDashboards,
  isReadPermissionKey,
  can as checkPerm,
} from "../config/permissions";

function sanitizeRoleId(raw) {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-zA-Z0-9_\-]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 64);
}

export function RolesModule({ roles = [], setRoles, setSyncStatus, users = [] }) {
  const t = useT();
  const lbl = useBiText();
  const langMode = useLangMode();
  const lang = langMode === "en" ? "en" : "ar";
  const { user } = useAuth();
  const { firebaseUser } = useFirebase();
  const safeUser = user || { id: null, role: null };

  // 'list' | 'create' | 'edit' | 'view'
  const [viewMode, setViewMode] = useState("list");
  const [editingId, setEditingId] = useState(null);
  const [viewingRoleId, setViewingRoleId] = useState(null);
  const [draft, setDraft] = useState({});
  const [saving, setSaving] = useState(false);

  // List & Detail filters
  const [listSearch, setListSearch] = useState("");
  const [detailSearch, setDetailSearch] = useState("");
  const [detailFilter, setDetailFilter] = useState("granted"); // 'granted' | 'all' | 'missing' | 'read' | 'write'
  const [detailScope, setDetailScope] = useState("all"); // 'all' | 'desktop' | 'portal'

  const canEdit = checkPerm(safeUser, "users.perms");
  const BackArrow = lang === "en" ? ArrowLeft : ArrowRight;

  const permissionsMap = useMemo(
    () =>
      getPermissionsWithNamedDashboards(
        readSheetCache("NamedDashboards", []),
        readSheetCache("RosterGroups", [])
      ),
    []
  );

  const allPermKeysList = useMemo(
    () =>
      Array.from(
        new Set(
          Object.values(permissionsMap).flatMap((g) =>
            (g?.perms || []).map((p) => p.key)
          )
        )
      ),
    [permissionsMap]
  );

  const countUsersForRole = (roleName) => {
    if (!roleName || !Array.isArray(users)) return 0;
    const target = String(roleName).trim().toLowerCase();
    return users.filter(
      (u) => String(u?.role || "").trim().toLowerCase() === target
    ).length;
  };

  const getUsersForRole = (roleName) => {
    if (!roleName || !Array.isArray(users)) return [];
    const target = String(roleName).trim().toLowerCase();
    return users.filter(
      (u) => String(u?.role || "").trim().toLowerCase() === target
    );
  };

  const computeRoleStats = (permsInput) => {
    const clean = stripInternalPermMarkers(safeArray(permsInput));
    const isAll = clean.includes("*");
    const totalAvailable = allPermKeysList.length || TOTAL_PERMS_COUNT;
    const totalGranted = isAll
      ? totalAvailable
      : clean.filter((p) => allPermKeysList.includes(p)).length;
    const desktopCount = isAll
      ? allPermKeysList.filter((p) => !p.startsWith("portal.") && p !== "crew.portal").length
      : clean.filter((p) => !p.startsWith("portal.") && p !== "crew.portal").length;
    const portalList = ALL_PERMISSIONS.portal?.perms || [];
    const portalCount = isAll
      ? portalList.length
      : clean.filter((p) => p.startsWith("portal.")).length;
    const hasPortal = isAll || clean.includes("crew.portal");
    const hasDesktop = isAll || desktopCount > 0;
    const readCount = isAll
      ? allPermKeysList.filter(isReadPermissionKey).length
      : clean.filter(isReadPermissionKey).length;
    const writeCount = isAll
      ? totalAvailable - readCount
      : Math.max(0, clean.filter((p) => p !== "crew.portal").length - readCount);

    return {
      isAll,
      totalAvailable,
      totalGranted,
      desktopCount,
      portalCount,
      portalTotal: portalList.length,
      hasPortal,
      hasDesktop,
      readCount,
      writeCount,
    };
  };

  const draftStats = useMemo(() => computeRoleStats(draft.perms), [draft.perms, allPermKeysList]);
  const isAllPerms = draftStats.isAll;
  const hasCrewPortal = draftStats.hasPortal;
  const hasDesktopStandard = draftStats.hasDesktop;

  const toggleDesktopStandard = () => {
    const current = safeArray(draft.perms);
    if (current.includes("*")) return;
    if (hasDesktopStandard) {
      setDraft({
        ...draft,
        perms: current.filter((p) => p === "crew.portal" || p.startsWith("portal.")),
      });
    } else {
      setDraft({
        ...draft,
        perms: Array.from(
          new Set([
            ...current,
            "dashboard.view",
            "schedule.view",
            "fleet.view",
            "crew.view",
            "reports.view",
            "settings.view",
          ])
        ),
      });
    }
  };

  const applyPortalPreset = (mode) => {
    const current = safeArray(draft.perms).filter((p) => p !== "*");
    const allPortalKeys = (ALL_PERMISSIONS.portal?.perms || []).map((p) => p.key);
    const nonPortal = current.filter(
      (p) => p !== "crew.portal" && !p.startsWith("portal.")
    );
    if (mode === "none") {
      setDraft({ ...draft, perms: nonPortal });
      return;
    }
    if (mode === "basic") {
      const basicPortal = allPortalKeys.filter(
        (k) =>
          !k.endsWith("_edit") &&
          !k.endsWith("_manage") &&
          k !== "portal.print_with_stamp" &&
          k !== "portal.top_management"
      );
      setDraft({
        ...draft,
        perms: Array.from(new Set([...nonPortal, "crew.portal", ...basicPortal])),
      });
      return;
    }
    if (mode === "all") {
      setDraft({
        ...draft,
        perms: Array.from(new Set([...nonPortal, "crew.portal", ...allPortalKeys])),
      });
    }
  };

  const toggleCrewPortal = () => {
    const current = safeArray(draft.perms);
    const portalDefaultIcons = (ALL_PERMISSIONS.portal?.perms || [])
      .map((p) => p.key)
      .filter(
        (k) =>
          !k.endsWith("_edit") &&
          !k.endsWith("_manage") &&
          k !== "portal.print_with_stamp"
      );
    if (current.includes("crew.portal")) {
      setDraft({
        ...draft,
        perms: current.filter((p) => p !== "crew.portal"),
      });
    } else {
      const hasAnyPortalIcon = current.some((p) => p.startsWith("portal."));
      setDraft({
        ...draft,
        perms: hasAnyPortalIcon
          ? [...current, "crew.portal"]
          : Array.from(new Set([...current, "crew.portal", ...portalDefaultIcons])),
      });
    }
  };

  const togglePortalSubPerm = (permKey) => {
    const current = safeArray(draft.perms);
    if (current.includes("*")) return;
    if (current.includes(permKey)) {
      setDraft({
        ...draft,
        perms: current.filter((p) => p !== permKey),
      });
    } else {
      setDraft({
        ...draft,
        perms: Array.from(new Set([...current, "crew.portal", permKey])),
      });
    }
  };

  const openNew = () => {
    setDraft({
      name: "",
      nameAr: "",
      description: "",
      perms: [],
      active: true,
    });
    setEditingId("new");
    setViewingRoleId(null);
    setViewMode("create");
  };

  const openCloneFromRole = (r) => {
    const upgraded = upgradeLegacyPortalPerms(safeArray(r.perms), r.name);
    const baseKey = sanitizeRoleId(`${r.name}_copy`);
    setDraft({
      name: baseKey,
      nameAr: `${r.nameAr || r.name} (${lbl("نسخة", "Copy")})`,
      description: r.description || "",
      perms: stripInternalPermMarkers(upgraded),
      active: true,
    });
    setEditingId("new");
    setViewingRoleId(null);
    setViewMode("create");
  };

  const openEdit = (r) => {
    const upgraded = upgradeLegacyPortalPerms(safeArray(r.perms), r.name);
    setDraft({ ...r, perms: stripInternalPermMarkers(upgraded) });
    setEditingId(r.id);
    setViewingRoleId(null);
    setViewMode("edit");
  };

  const openViewDetails = (r) => {
    setViewingRoleId(r.id);
    setDetailSearch("");
    setDetailFilter("granted");
    setDetailScope("all");
    setViewMode("view");
  };

  const returnToList = () => {
    setViewMode("list");
    setEditingId(null);
    setViewingRoleId(null);
    setDraft({});
  };

  const applyTemplate = async (templateKey) => {
    const tpl = ROLE_TEMPLATES[templateKey];
    if (!tpl) return;
    if (
      safeArray(draft.perms).length > 0 &&
      !(await confirmAction(
        lbl(
          `سيتم استبدال الصلاحيات الحالية بقالب ${tpl.label_ar} — متابعة؟`,
          `This will replace current permissions with template ${tpl.label_en} — Continue?`
        )
      ))
    ) {
      return;
    }
    setDraft({
      ...draft,
      name:
        editingId === "new" && !draft.name
          ? `${templateKey}_custom`
          : draft.name || templateKey,
      nameAr: draft.nameAr || tpl.label_ar,
      description: draft.description || tpl.description_ar || tpl.description_en || "",
      perms: [...tpl.perms],
    });
  };

  const toggleAllPerms = () => {
    const current = safeArray(draft.perms);
    if (current.includes("*")) {
      setDraft({ ...draft, perms: [] });
    } else {
      setDraft({ ...draft, perms: ["*"] });
    }
  };

  const syncRoleToFirestore = async (rolePayload, isCreateMode) => {
    if (!firebaseUser || !firebaseUser.emailVerified) return false;
    const docId = sanitizeRoleId(rolePayload.name);
    if (!docId) return false;

    const roleDocRef = doc(db, "roles", docId);
    let exists = false;
    try {
      const snap = await getDoc(roleDocRef);
      exists = snap.exists();
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `roles/${docId}`);
    }

    const firestorePerms = safeArray(rolePayload.perms)
      .map((p) => String(p).slice(0, 64))
      .slice(0, 200);

    try {
      if (exists && !isCreateMode) {
        await updateDoc(roleDocRef, {
          nameAr: String(rolePayload.nameAr || "").slice(0, 64),
          description: String(rolePayload.description || "").slice(0, 256),
          perms: firestorePerms,
          active: Boolean(rolePayload.active),
          updatedBy: String(firebaseUser.uid).slice(0, 128),
          updatedAt: serverTimestamp(),
        });
      } else if (exists) {
        await updateDoc(roleDocRef, {
          nameAr: String(rolePayload.nameAr || "").slice(0, 64),
          description: String(rolePayload.description || "").slice(0, 256),
          perms: firestorePerms,
          active: Boolean(rolePayload.active),
          updatedBy: String(firebaseUser.uid).slice(0, 128),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(roleDocRef, {
          name: docId,
          nameAr: String(rolePayload.nameAr || "").slice(0, 64),
          description: String(rolePayload.description || "").slice(0, 256),
          perms: firestorePerms,
          active: Boolean(rolePayload.active),
          updatedBy: String(firebaseUser.uid).slice(0, 128),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      return true;
    } catch (err) {
      handleFirestoreError(
        err,
        exists ? OperationType.UPDATE : OperationType.CREATE,
        `roles/${docId}`
      );
      return false;
    }
  };

  const save = async () => {
    const cleanKey = sanitizeRoleId(draft.name);
    const cleanNameAr = String(draft.nameAr || "").trim();

    if (!cleanKey || !cleanNameAr) {
      return showToast(
        lbl("المعرّف الإنجليزي والاسم العربي للدور مطلوبان", "Role Key (EN) and Arabic Name are required")
      );
    }

    const dup = roles.find(
      (r) =>
        (String(r.name || "").toLowerCase() === cleanKey.toLowerCase() ||
          String(r.nameAr || "").trim() === cleanNameAr) &&
        r.id !== editingId
    );
    if (dup) {
      return showToast(lbl("اسم أو معرّف الدور مستخدم بالفعل", "Role name or key already exists"));
    }

    setSaving(true);
    setSyncStatus?.("syncing");

    const finalPayload = {
      ...draft,
      name: cleanKey,
      nameAr: cleanNameAr.slice(0, 64),
      description: String(draft.description || "").slice(0, 256),
      active: draft.active !== false,
      perms: markPortalSchemaSaved(safeArray(draft.perms)),
    };

    try {
      let savedRecord;
      if (editingId === "new") {
        const created = await rolesAPI.create(finalPayload);
        savedRecord = { ...finalPayload, id: created?.id || cleanKey };
        const nextRoles = [...roles, savedRecord];
        setRoles(nextRoles);
        setGlobalRoles(nextRoles);
        logSafe(safeUser, "CREATE", "Role", savedRecord.id, finalPayload.name, {
          name: finalPayload.name,
        });
      } else {
        await rolesAPI.update(editingId, finalPayload);
        savedRecord = { ...finalPayload, id: editingId };
        const nextRoles = roles.map((r) =>
          r.id === editingId ? savedRecord : r
        );
        setRoles(nextRoles);
        setGlobalRoles(nextRoles);
        logSafe(safeUser, "UPDATE", "Role", editingId, finalPayload.name, {
          name: finalPayload.name,
        });
      }

      const syncedCloud = await syncRoleToFirestore(
        finalPayload,
        editingId === "new"
      ).catch(() => false);

      setSyncStatus?.("synced");
      showToast(
        syncedCloud
          ? lbl("✅ تم حفظ الدور ومزامنته سحابياً", "✅ Role saved & synced to Cloud")
          : lbl("✅ تم حفظ الدور والصلاحيات بنجاح", "✅ Role saved successfully")
      );
      setViewingRoleId(savedRecord.id);
      setEditingId(null);
      setDraft({});
      setViewMode("view");
    } catch (e) {
      showToast(lbl("❌ فشل الحفظ: ", "❌ Save failed: ") + (e?.message || e));
      setSyncStatus?.("error");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id) => {
    const role = roles.find((r) => r.id === id);
    if (role?.name === "superAdmin") {
      return showToast(lbl("لا يمكن حذف Super Admin", "Cannot delete Super Admin"));
    }
    if (
      !(await confirmAction(
        t.confirmDelete || lbl("تأكيد حذف هذا الدور؟", "Confirm delete this role?")
      ))
    )
      return;

    try {
      await rolesAPI.remove(id);
      const next = roles.filter((r) => r.id !== id);
      setRoles(next);
      setGlobalRoles(next);
      logSafe(safeUser, "DELETE", "Role", id, role?.name || "", {});

      if (firebaseUser && firebaseUser.emailVerified && role?.name) {
        const docId = sanitizeRoleId(role.name);
        if (docId && docId !== "superAdmin") {
          deleteDoc(doc(db, "roles", docId)).catch((err) => {
            try {
              handleFirestoreError(err, OperationType.DELETE, `roles/${docId}`);
            } catch {}
          });
        }
      }

      if (viewingRoleId === id || editingId === id) {
        returnToList();
      }
      showToast(lbl("✅ تم حذف الدور", "✅ Role deleted"));
    } catch (e) {
      showToast(lbl("❌ فشل الحذف: ", "❌ Delete failed: ") + e.message);
    }
  };

  const toggleActive = (id) => {
    const role = roles.find((r) => r.id === id);
    if (!role) return;
    if (role.name === "superAdmin") {
      return showToast(
        lbl("لا يمكن تعطيل Super Admin", "Cannot disable Super Admin")
      );
    }
    const updated = { ...role, active: !role.active };
    const next = roles.map((r) => (r.id === id ? updated : r));
    setRoles(next);
    setGlobalRoles(next);
    rolesAPI.update(id, updated).catch(console.error);
  };

  const filteredRoles = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    if (!q) return roles;
    return roles.filter(
      (r) =>
        String(r.name || "").toLowerCase().includes(q) ||
        String(r.nameAr || "").toLowerCase().includes(q) ||
        String(r.description || "").toLowerCase().includes(q)
    );
  }, [roles, listSearch]);

  const cardStyle = {
    backgroundColor: "var(--bg-card)",
    border: "1px solid var(--border-default)",
  };

  /* ═══════════════════════════════════════════════════════════
   * VIEW 1: FULL-PAGE ADD / EDIT ROLE WORKSPACE
   * ═══════════════════════════════════════════════════════════ */
  if (viewMode === "create" || viewMode === "edit") {
    const matchedUsers = getUsersForRole(draft.name);
    const nameKeyNormalized = sanitizeRoleId(draft.name);
    const isDuplicateKey = Boolean(
      nameKeyNormalized &&
        roles.find(
          (r) =>
            String(r.name || "").toLowerCase() === nameKeyNormalized.toLowerCase() &&
            r.id !== editingId
        )
    );

    return (
      <div className="w-full flex-1 flex flex-col gap-3 fade-in">
        {/* Sticky Top Full-Page Action Command Header */}
        <div
          className="rounded-xl px-3 py-2.5 flex flex-wrap items-center justify-between gap-2.5 sticky top-0 z-20"
          style={{
            backgroundColor: "var(--bg-card)",
            border: "1px solid var(--border-default)",
            boxShadow: "var(--shadow-sm)",
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={returnToList}
              className="px-2.5 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 hover:opacity-85 whitespace-nowrap shrink-0 cursor-pointer"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "var(--border-default)",
                color: "var(--text-primary)",
              }}
            >
              <BackArrow className="w-3.5 h-3.5" />
              <span>{lbl("العودة للأدوار", "Back to Roles")}</span>
            </button>

            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-white"
              style={{ background: "var(--brand-gradient)" }}
            >
              <Key className="w-4 h-4" />
            </div>

            <div className="min-w-0">
              <h2
                className="text-sm font-extrabold leading-tight truncate"
                style={{ color: "var(--text-primary)" }}
              >
                {editingId === "new"
                  ? lbl("إضافة دور وصلاحيات جديدة — صفحة كاملة", "Create New Role — Full Page Workspace")
                  : lbl(`تعديل الدور: ${draft.nameAr || draft.name}`, `Edit Role: ${draft.name}`)}
              </h2>
              <p className="text-[11px] truncate" style={{ color: "var(--text-muted)" }}>
                {lbl(
                  "كامل تفاصيل التعريف، واجهة الكمبيوتر والهاتف، ومصفوفة الصلاحيات الشاملة",
                  "Complete role identity, desktop & crew portal switches, and full permissions matrix"
                )}
              </p>
            </div>
          </div>

          {/* Live Counters + Save / Cancel */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-lg border text-[11px] font-mono tabular-nums"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "var(--border-default)",
                color: "var(--text-primary)",
              }}
            >
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                {draftStats.totalGranted}/{draftStats.totalAvailable}
              </span>
              <span style={{ color: "var(--text-muted)" }}>·</span>
              <span className="text-sky-600 dark:text-sky-400">
                PC {draftStats.isAll ? "ALL" : draftStats.desktopCount}
              </span>
              <span style={{ color: "var(--text-muted)" }}>·</span>
              <span className="text-emerald-600 dark:text-emerald-400">
                Portal {draftStats.portalCount}/{draftStats.portalTotal}
              </span>
              <span style={{ color: "var(--text-muted)" }}>·</span>
              <span>
                R {draftStats.readCount} / W {draftStats.writeCount}
              </span>
            </div>

            <button
              type="button"
              onClick={returnToList}
              className="px-3 py-1.5 rounded-lg border text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "var(--border-default)",
                color: "var(--text-muted)",
              }}
            >
              {t.cancel || lbl("إلغاء", "Cancel")}
            </button>

            <button
              type="button"
              onClick={save}
              disabled={saving}
              className="px-4 py-1.5 rounded-lg text-xs font-bold text-white flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              style={{
                background: "var(--brand-gradient)",
                boxShadow: "var(--shadow-sm)",
              }}
            >
              {firebaseUser ? <Cloud className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
              <span>
                {saving
                  ? "…"
                  : editingId === "new"
                  ? lbl("إنشاء وحفظ الدور", "Create & Save Role")
                  : lbl("حفظ التعديلات", "Save Changes")}
              </span>
            </button>
          </div>
        </div>

        {/* Section 1: Template & Clone Strip */}
        <section className="rounded-xl p-3 space-y-2" style={cardStyle}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              className="text-xs font-bold flex items-center gap-1.5"
              style={{ color: "var(--text-primary)" }}
            >
              <RefreshCw className="w-3.5 h-3.5 text-sky-500" />
              <span>
                {lbl(
                  "ابدأ من قالب دور جاهز (اختياري — يملأ الصلاحيات تلقائياً ويمكنك تعديلها):",
                  "Start from a Role Template (Optional — auto-fills permissions you can customize):"
                )}
              </span>
            </div>
            <button
              type="button"
              onClick={toggleAllPerms}
              disabled={draft.name === "superAdmin"}
              className="px-2.5 py-1 rounded-lg text-xs font-bold border transition whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: isAllPerms ? "#dc2626" : "var(--bg-app)",
                color: isAllPerms ? "white" : "var(--text-primary)",
                borderColor: isAllPerms ? "#dc2626" : "var(--border-default)",
              }}
            >
              {isAllPerms ? (
                <span className="inline-flex items-center gap-1">
                  <Star className="w-3.5 h-3.5" />
                  {lbl("مفعل: كل صلاحيات النظام (*)", "Full System Access (*)")}
                </span>
              ) : (
                lbl("منح كل الصلاحيات (*)", "Grant All Permissions (*)")
              )}
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {Object.entries(ROLE_TEMPLATES).map(([key, tpl]) => (
              <button
                key={key}
                type="button"
                onClick={() => applyTemplate(key)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border transition hover:border-sky-500/60 cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-app)",
                  color: "var(--text-primary)",
                  borderColor: "var(--border-default)",
                }}
              >
                <Key className="w-3 h-3 text-sky-500 shrink-0" />
                <span>{lbl(tpl.label_ar, tpl.label_en)}</span>
                <span
                  className="text-[10px] font-mono tabular-nums opacity-70"
                  style={{ color: "var(--text-muted)" }}
                >
                  {safeArray(tpl.perms).includes("*") ? "ALL" : safeArray(tpl.perms).length}
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Section 2: Full-Page Role Identity & Input Details */}
        <section className="rounded-xl p-3.5 space-y-3" style={cardStyle}>
          <div
            className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b"
            style={{ borderColor: "var(--border-default)" }}
          >
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-sky-500" />
              <h3 className="text-xs font-extrabold" style={{ color: "var(--text-primary)" }}>
                {lbl("تفاصيل وهوية الدور الكاملة (Role Metadata & Inputs)", "Complete Role Identity & Metadata")}
              </h3>
            </div>
            {editingId === "edit" || (editingId && editingId !== "new") ? (
              <span className="text-[11px] font-mono" style={{ color: "var(--text-muted)" }}>
                ID: {editingId} · {matchedUsers.length} {lbl("مستخدم مرتبط", "assigned users")}
              </span>
            ) : null}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
            {/* Arabic Name */}
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
                  {t.roleNameAr || lbl("اسم الدور (بالعربية)", "Role Name (AR)")} *
                </label>
                <span className="text-[10px] font-mono tabular-nums" style={{ color: "var(--text-muted)" }}>
                  {(draft.nameAr || "").length}/64
                </span>
              </div>
              <input
                type="text"
                maxLength={64}
                value={draft.nameAr || ""}
                onChange={(e) => setDraft({ ...draft, nameAr: e.target.value })}
                placeholder={lbl("مثال: مدير العمليات الجوية", "e.g., Flight Operations Manager")}
                className="w-full px-3 py-2 rounded-lg border text-xs outline-none focus:ring-1 focus:ring-sky-500"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-default)",
                  color: "var(--text-primary)",
                }}
              />
            </div>

            {/* English Role Key */}
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
                  {t.roleNameEn || lbl("معرّف الدور (EN Key)", "Role Key (EN)")} *
                </label>
                <span className="text-[10px] font-mono tabular-nums" style={{ color: "var(--text-muted)" }}>
                  {nameKeyNormalized.length}/64
                </span>
              </div>
              <input
                type="text"
                maxLength={64}
                dir="ltr"
                value={draft.name || ""}
                disabled={draft.name === "superAdmin"}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    name: e.target.value.toLowerCase().replace(/\s+/g, "_"),
                  })
                }
                placeholder="e.g., ops_supervisor"
                className="w-full px-3 py-2 rounded-lg border text-xs font-mono outline-none focus:ring-1 focus:ring-sky-500 disabled:opacity-60"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: isDuplicateKey ? "#ef4444" : "var(--border-default)",
                  color: "var(--text-primary)",
                }}
              />
              {isDuplicateKey && (
                <p className="text-[10.5px] font-bold text-rose-600 dark:text-rose-400">
                  {lbl("هذا المعرّف مسجل بالفعل", "This role key already exists")}
                </p>
              )}
            </div>

            {/* Status */}
            <div className="space-y-1">
              <label className="text-xs font-bold block" style={{ color: "var(--text-primary)" }}>
                {t.status || lbl("حالة تفعيل الدور", "Role Status")}
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={draft.name === "superAdmin"}
                  onClick={() => setDraft({ ...draft, active: true })}
                  className={`py-2 px-2.5 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition ${
                    draft.active !== false
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : "opacity-75"
                  }`}
                  style={
                    draft.active === false
                      ? {
                          backgroundColor: "var(--bg-app)",
                          borderColor: "var(--border-default)",
                          color: "var(--text-muted)",
                        }
                      : undefined
                  }
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{t.active || lbl("نشط", "Active")}</span>
                </button>
                <button
                  type="button"
                  disabled={draft.name === "superAdmin"}
                  onClick={() => setDraft({ ...draft, active: false })}
                  className={`py-2 px-2.5 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition disabled:opacity-40 ${
                    draft.active === false
                      ? "bg-rose-600 text-white border-rose-600"
                      : "opacity-75"
                  }`}
                  style={
                    draft.active !== false
                      ? {
                          backgroundColor: "var(--bg-app)",
                          borderColor: "var(--border-default)",
                          color: "var(--text-muted)",
                        }
                      : undefined
                  }
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>{t.inactive || lbl("معطل", "Inactive")}</span>
                </button>
              </div>
            </div>

            {/* Live Access Overview Cell */}
            <div className="space-y-1">
              <label className="text-xs font-bold block" style={{ color: "var(--text-primary)" }}>
                {lbl("ملخص الصلاحيات المختارة", "Selected Access Summary")}
              </label>
              <div
                className="px-3 py-2 rounded-lg border text-xs flex items-center justify-between gap-2 font-mono tabular-nums"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-default)",
                  color: "var(--text-primary)",
                }}
              >
                <span className="font-bold">
                  {draftStats.totalGranted} / {draftStats.totalAvailable}
                </span>
                <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                  {hasDesktopStandard ? "PC ON" : "PC OFF"} ·{" "}
                  {hasCrewPortal ? "Portal ON" : "Portal OFF"}
                </span>
              </div>
            </div>

            {/* Full-Width Description */}
            <div className="md:col-span-2 xl:col-span-4 space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold" style={{ color: "var(--text-primary)" }}>
                  {t.description || lbl("الوصف التفصيلي ومهام الدور", "Role Description & Responsibilities")}
                </label>
                <span className="text-[10px] font-mono tabular-nums" style={{ color: "var(--text-muted)" }}>
                  {(draft.description || "").length}/256
                </span>
              </div>
              <textarea
                rows={2}
                maxLength={256}
                value={draft.description || ""}
                onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                placeholder={lbl(
                  "أدخل وصفاً واضحاً لمهام هذا الدور وحدود الصلاحيات الممنوحة للطاقم أو الإداريين...",
                  "Enter clear responsibilities, operational scope, and access boundaries for this role..."
                )}
                className="w-full px-3 py-2 rounded-lg border text-xs outline-none focus:ring-1 focus:ring-sky-500 resize-y"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-default)",
                  color: "var(--text-primary)",
                }}
              />
            </div>
          </div>

          {/* Assigned Users Preview if editing an existing role with matching users */}
          {matchedUsers.length > 0 && (
            <div
              className="pt-2.5 border-t flex flex-wrap items-center gap-2 text-xs"
              style={{ borderColor: "var(--border-default)" }}
            >
              <span className="font-bold flex items-center gap-1" style={{ color: "var(--text-muted)" }}>
                <Users className="w-3.5 h-3.5" />
                {lbl("المستخدمون المرتبطون بهذا الدور:", "Users assigned to this role:")}
              </span>
              {matchedUsers.map((u) => (
                <span
                  key={u.id || u.username}
                  className="px-2 py-0.5 rounded-md border text-[11px] font-medium"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-default)",
                    color: "var(--text-primary)",
                  }}
                >
                  {u.name || u.username}
                </span>
              ))}
            </div>
          )}
        </section>

        {/* Section 3: Dual-Interface Controls (Desktop Standard + Mobile Crew Portal) */}
        <section className="rounded-xl p-3.5 space-y-3" style={cardStyle}>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
            {/* Desktop Interface */}
            <div
              className="rounded-xl border p-3.5 flex flex-col justify-between gap-2.5"
              style={{
                backgroundColor: hasDesktopStandard
                  ? "rgba(14, 165, 233, 0.06)"
                  : "var(--bg-app)",
                borderColor: hasDesktopStandard ? "#0ea5e9" : "var(--border-default)",
              }}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: hasDesktopStandard ? "#0ea5e9" : "var(--bg-card)",
                      color: hasDesktopStandard ? "white" : "var(--text-muted)",
                    }}
                  >
                    <Monitor className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div
                      className="text-sm font-bold flex items-center gap-2"
                      style={{ color: "var(--text-primary)" }}
                    >
                      <span>{lbl("واجهة الكمبيوتر (النظام الكامل)", "Desktop System Interface")}</span>
                      <span className="text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-600 dark:text-sky-300">
                        {draftStats.isAll ? "ALL" : draftStats.desktopCount}
                      </span>
                    </div>
                    <div className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                      {lbl("تفعيل أقسام الشاشات الكاملة للكمبيوتر والعمليات", "Enable desktop tabs & operations screens")}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isAllPerms}
                  onClick={toggleDesktopStandard}
                  className="relative w-11 h-6 rounded-full transition-all shrink-0 disabled:opacity-50 cursor-pointer"
                  style={{
                    backgroundColor: hasDesktopStandard ? "#0ea5e9" : "var(--border-default)",
                  }}
                >
                  <span
                    className="absolute top-0.5 left-0 w-5 h-5 bg-white rounded-full shadow-sm transition-transform"
                    style={{
                      transform: hasDesktopStandard ? "translateX(22px)" : "translateX(2px)",
                    }}
                  />
                </button>
              </div>
              <div
                className="text-[11px] pt-2 border-t"
                style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}
              >
                {lbl(
                  "يمكنك تحديد صلاحيات كل قسم في واجهة الكمبيوتر بدقة من المصفوفة الكاملة بالأسفل",
                  "Customize granular desktop permissions per module in the full matrix below"
                )}
              </div>
            </div>

            {/* Mobile Crew Portal */}
            <div
              className="rounded-xl border p-3.5 space-y-2.5"
              style={{
                backgroundColor: hasCrewPortal
                  ? "rgba(16, 185, 129, 0.06)"
                  : "var(--bg-app)",
                borderColor: hasCrewPortal ? "#10b981" : "var(--border-default)",
              }}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 flex-1 min-w-0">
                  <div
                    className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: hasCrewPortal ? "#10b981" : "var(--bg-card)",
                      color: hasCrewPortal ? "white" : "var(--text-muted)",
                    }}
                  >
                    <Smartphone className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div
                      className="text-sm font-bold flex items-center gap-2"
                      style={{ color: "var(--text-primary)" }}
                    >
                      <span>{lbl("واجهة الهاتف (كرو بورتال)", "Crew Portal (Mobile)")}</span>
                      <span className="text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
                        {draftStats.portalCount}/{draftStats.portalTotal}
                      </span>
                    </div>
                    <div className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                      {lbl("تفعيل دخول الهاتف وتخصيص أيقوناته بضغطة واحدة", "Enable mobile portal and pick visible icons")}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isAllPerms}
                  onClick={toggleCrewPortal}
                  className="relative w-11 h-6 rounded-full transition-all shrink-0 disabled:opacity-50 cursor-pointer"
                  style={{
                    backgroundColor: hasCrewPortal ? "#10b981" : "var(--border-default)",
                  }}
                >
                  <span
                    className="absolute top-0.5 left-0 w-5 h-5 bg-white rounded-full shadow-sm transition-transform"
                    style={{
                      transform: hasCrewPortal ? "translateX(22px)" : "translateX(2px)",
                    }}
                  />
                </button>
              </div>

              {!isAllPerms && (
                <div
                  className="flex flex-wrap items-center gap-1.5 pt-2 border-t"
                  style={{ borderColor: "var(--border-default)" }}
                >
                  <button
                    type="button"
                    onClick={() => applyPortalPreset("basic")}
                    className="px-2.5 py-1 rounded-md border text-[11px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/20 cursor-pointer"
                  >
                    {lbl("الأساسية للطاقم", "Basic Crew")}
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPortalPreset("all")}
                    className="px-2.5 py-1 rounded-md border text-[11px] font-bold bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/30 hover:bg-sky-500/20 flex items-center gap-1 cursor-pointer"
                  >
                    <CheckSquare className="w-3 h-3" />
                    {lbl("كل أيقونات البورتال", "All Portal Icons")}
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPortalPreset("none")}
                    className="px-2.5 py-1 rounded-md border text-[11px] font-bold text-rose-600 dark:text-rose-300 border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 cursor-pointer"
                  >
                    {lbl("إيقاف البورتال", "Disable All")}
                  </button>
                </div>
              )}
            </div>
          </div>

        </section>

        {/* Section 4: Unified Simplified Permissions Matrix */}
        <section className="rounded-xl p-3.5 space-y-2.5" style={cardStyle}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold" style={{ color: "var(--text-primary)" }}>
                {lbl("الصلاحيات حسب الأقسام", "Permissions by Domain")}
              </h3>
              <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                {lbl(
                  "اختر واجهة الكمبيوتر أو كرو بورتال لتخصيص صلاحيات العرض والتحكم لهذا الدور",
                  "Switch between Desktop and Crew Portal to configure Read & Write permissions for this role"
                )}
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums font-bold text-sky-600 dark:text-sky-400">
              {draftStats.totalGranted} / {draftStats.totalAvailable}
            </span>
          </div>

          {isAllPerms ? (
            <div
              className="p-6 rounded-xl text-center space-y-2"
              style={{
                backgroundColor: "rgba(220, 38, 38, 0.08)",
                border: "1px solid #dc2626",
              }}
            >
              <Shield className="w-8 h-8 mx-auto text-rose-600" />
              <div className="inline-flex items-center gap-1.5 text-sm font-bold text-rose-700 dark:text-rose-300">
                <Star className="w-4 h-4" />
                {lbl("كل الصلاحيات ممنوحة بالكامل (*)", "All system permissions granted (*)")}
              </div>
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                {lbl(
                  "يمتلك هذا الدور وصولاً كاملاً للقراءة والكتابة في جميع شاشات الكمبيوتر وبوابة الطاقم.",
                  "This role holds unrestricted Read & Write access across Desktop & Crew Portal."
                )}
              </p>
            </div>
          ) : (
            <PermissionsMatrix
              fullPage
              value={draft.perms || []}
              onChange={(v) => setDraft({ ...draft, perms: v })}
            />
          )}
        </section>
      </div>
    );
  }

  /* ═══════════════════════════════════════════════════════════
   * VIEW 2: FULL-PAGE ROLE INFORMATION & DETAILS VIEW
   * ═══════════════════════════════════════════════════════════ */
  if (viewMode === "view") {
    const viewRole = roles.find((r) => r.id === viewingRoleId) || roles[0];
    if (!viewRole) {
      returnToList();
      return null;
    }

    const upgradedPerms = stripInternalPermMarkers(
      upgradeLegacyPortalPerms(safeArray(viewRole.perms), viewRole.name)
    );
    const stats = computeRoleStats(upgradedPerms);
    const assignedUsers = getUsersForRole(viewRole.name);
    const isSuper = viewRole.name === "superAdmin";
    const q = detailSearch.trim().toLowerCase();

    const domainBreakdown = PERMISSION_DOMAINS.map((dom) => {
      const modules = [];
      let domTotal = 0;
      let domGranted = 0;

      dom.groups.forEach((gk) => {
        const g = permissionsMap[gk];
        if (!g) return;
        if (detailScope === "portal" && gk !== "portal" && gk !== "crew") return;
        if (detailScope === "desktop" && gk === "portal") return;

        const scoped = g.perms.filter((p) => {
          if (detailScope === "portal") return p.key === "crew.portal" || p.key.startsWith("portal.");
          if (detailScope === "desktop") return !p.key.startsWith("portal.");
          return true;
        });
        if (scoped.length === 0) return;

        domTotal += scoped.length;
        domGranted += stats.isAll
          ? scoped.length
          : scoped.filter((p) => upgradedPerms.includes(p.key)).length;

        const perms = scoped.filter((p) => {
          const isGranted = stats.isAll || upgradedPerms.includes(p.key);
          const isRead = isReadPermissionKey(p.key);
          if (detailFilter === "granted" && !isGranted) return false;
          if (detailFilter === "missing" && isGranted) return false;
          if (detailFilter === "read" && !isRead) return false;
          if (detailFilter === "write" && isRead) return false;
          if (!q) return true;
          return (
            p.key.toLowerCase().includes(q) ||
            (p.ar || "").toLowerCase().includes(q) ||
            (p.en || "").toLowerCase().includes(q) ||
            (g.label_ar || "").toLowerCase().includes(q) ||
            (g.label_en || "").toLowerCase().includes(q)
          );
        });

        if (perms.length > 0) {
          modules.push({ gk, g, perms, totalInGroup: scoped.length });
        }
      });

      return { ...dom, modules, domTotal, domGranted };
    }).filter((d) => d.modules.length > 0);

    return (
      <div className="w-full flex-1 flex flex-col gap-3 fade-in">
        {/* Top Full-Page Details Header */}
        <div
          className="rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5"
          style={cardStyle}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={returnToList}
              className="px-2.5 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 hover:opacity-85 whitespace-nowrap shrink-0 cursor-pointer"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "var(--border-default)",
                color: "var(--text-primary)",
              }}
            >
              <BackArrow className="w-3.5 h-3.5" />
              <span>{lbl("العودة للأدوار", "Back to Roles")}</span>
            </button>

            <div
              className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 text-white"
              style={{ background: "var(--brand-gradient)" }}
            >
              <Key className="w-4 h-4" />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2
                  className="text-base font-extrabold leading-tight"
                  style={{ color: "var(--text-primary)" }}
                >
                  {lbl(viewRole.nameAr || viewRole.name, viewRole.name)}
                </h2>
                <span
                  className="text-xs font-mono"
                  style={{ color: "var(--text-muted)" }}
                >
                  {viewRole.name}
                </span>
                <span style={{ color: "var(--text-muted)" }}>·</span>
                <span
                  className={`text-xs font-bold ${
                    viewRole.active !== false
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-rose-600 dark:text-rose-400"
                  }`}
                >
                  {viewRole.active !== false
                    ? t.active || lbl("نشط", "Active")
                    : t.inactive || lbl("معطل", "Inactive")}
                </span>
              </div>
              <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
                {viewRole.description || lbl("لا يوجد وصف مسجل لهذا الدور", "No description recorded for this role")}
              </p>
            </div>
          </div>

          {canEdit && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => openCloneFromRole(viewRole)}
                className="px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 hover:opacity-85 whitespace-nowrap shrink-0 cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-default)",
                  color: "var(--text-primary)",
                }}
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{lbl("نسخ كدور جديد", "Clone as New")}</span>
              </button>

              <button
                type="button"
                onClick={() => openEdit(viewRole)}
                className="px-3.5 py-1.5 rounded-lg text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                style={{
                  background: "var(--brand-gradient)",
                  boxShadow: "var(--shadow-sm)",
                }}
              >
                <Edit className="w-3.5 h-3.5" />
                <span>{lbl("تعديل الدور والصلاحيات", "Edit Role & Permissions")}</span>
              </button>

              {!isSuper && (
                <button
                  type="button"
                  onClick={() => remove(viewRole.id)}
                  className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950 hover:bg-rose-100 dark:hover:bg-rose-900 text-rose-600 dark:text-rose-300 cursor-pointer"
                  title={lbl("حذف الدور", "Delete Role")}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Full-Page Overview Cards: Identity + Metrics + Assigned Users */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-2.5">
          <div className="rounded-xl p-3" style={cardStyle}>
            <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
              {lbl("إجمالي الصلاحيات الممنوحة", "Total Granted Permissions")}
            </div>
            <div className="text-xl font-extrabold font-mono tabular-nums mt-1 text-sky-600 dark:text-sky-400">
              {stats.totalGranted} / {stats.totalAvailable}
            </div>
          </div>

          <div className="rounded-xl p-3" style={cardStyle}>
            <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
              {lbl("واجهة الكمبيوتر (PC)", "Desktop System Interface")}
            </div>
            <div className="text-xl font-extrabold font-mono tabular-nums mt-1" style={{ color: "var(--text-primary)" }}>
              {stats.isAll ? "ALL" : stats.desktopCount}
              <span className="text-xs font-normal ms-2" style={{ color: "var(--text-muted)" }}>
                {stats.hasDesktop ? lbl("مفعّلة", "Enabled") : lbl("معطلة", "Off")}
              </span>
            </div>
          </div>

          <div className="rounded-xl p-3" style={cardStyle}>
            <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
              {lbl("واجهة الهاتف (Crew Portal)", "Mobile Crew Portal")}
            </div>
            <div className="text-xl font-extrabold font-mono tabular-nums mt-1 text-emerald-600 dark:text-emerald-400">
              {stats.portalCount} / {stats.portalTotal}
              <span className="text-xs font-normal ms-2" style={{ color: "var(--text-muted)" }}>
                {stats.hasPortal ? lbl("مفعّل", "Enabled") : lbl("معطل", "Off")}
              </span>
            </div>
          </div>

          <div className="rounded-xl p-3" style={cardStyle}>
            <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
              {lbl("قراءة مقابل تعديل (R / W)", "Read vs Write Split")}
            </div>
            <div className="text-xl font-extrabold font-mono tabular-nums mt-1" style={{ color: "var(--text-primary)" }}>
              R {stats.readCount} / W {stats.writeCount}
            </div>
          </div>

          <div className="rounded-xl p-3" style={cardStyle}>
            <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
              {lbl("المستخدمون المرتبطون", "Assigned System Users")}
            </div>
            <div className="text-xl font-extrabold font-mono tabular-nums mt-1 text-indigo-600 dark:text-indigo-400">
              {assignedUsers.length}
            </div>
          </div>
        </div>

        {/* Assigned Users Full-Width Section */}
        <section className="rounded-xl p-3.5 space-y-2.5" style={cardStyle}>
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold flex items-center gap-1.5" style={{ color: "var(--text-primary)" }}>
              <Users className="w-4 h-4 text-indigo-500" />
              <span>
                {lbl(
                  `المستخدمون الحاملون لهذا الدور (${assignedUsers.length})`,
                  `Users Assigned to This Role (${assignedUsers.length})`
                )}
              </span>
            </h3>
          </div>
          {assignedUsers.length === 0 ? (
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              {lbl(
                "لا يوجد مستخدمون مسند لهم هذا الدور حالياً. يمكنك تعيينه من قسم المستخدمين.",
                "No users are currently assigned to this role. Assign users from the Users module."
              )}
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              {assignedUsers.map((u) => (
                <div
                  key={u.id || u.username}
                  className="rounded-lg border px-3 py-2 flex items-center justify-between gap-2"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-default)",
                  }}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate" style={{ color: "var(--text-primary)" }}>
                      {u.name || u.username}
                    </div>
                    <div className="text-[10.5px] font-mono truncate" style={{ color: "var(--text-muted)" }}>
                      {u.username || u.email || "—"}
                    </div>
                  </div>
                  <span
                    className={`text-[10.5px] font-bold shrink-0 ${
                      u.active !== false ? "text-emerald-600 dark:text-emerald-400" : "text-rose-500"
                    }`}
                  >
                    {u.active !== false ? lbl("نشط", "Active") : lbl("معطل", "Off")}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Full-Page Detailed Permissions Breakdown */}
        <section className="rounded-xl p-3.5 space-y-3" style={cardStyle}>
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: "var(--border-default)" }}>
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: "all", icon: Layers, ar: "الواجهتان", en: "All Interfaces" },
                { id: "desktop", icon: Monitor, ar: "واجهة الكمبيوتر", en: "Desktop" },
                { id: "portal", icon: Smartphone, ar: "بوابة الطاقم", en: "Crew Portal" },
              ].map((sc) => {
                const ScIcon = sc.icon;
                const active = detailScope === sc.id;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => setDetailScope(sc.id)}
                    className={`px-2.5 py-1 rounded-lg border text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? "bg-slate-900 text-white border-slate-900 dark:bg-sky-500 dark:text-slate-950 dark:border-sky-500"
                        : "opacity-80"
                    }`}
                    style={
                      !active
                        ? {
                            backgroundColor: "var(--bg-app)",
                            borderColor: "var(--border-default)",
                            color: "var(--text-primary)",
                          }
                        : undefined
                    }
                  >
                    <ScIcon className="w-3.5 h-3.5" />
                    <span>{lbl(sc.ar, sc.en)}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <div className="relative w-48 sm:w-60">
                <Search className="w-3.5 h-3.5 absolute start-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  value={detailSearch}
                  onChange={(e) => setDetailSearch(e.target.value)}
                  placeholder={lbl("بحث في تفاصيل الصلاحيات...", "Search role permissions...")}
                  className="w-full ps-8 pe-6 py-1 rounded-lg border text-xs outline-none"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-default)",
                    color: "var(--text-primary)",
                  }}
                />
                {detailSearch && (
                  <button
                    type="button"
                    onClick={() => setDetailSearch("")}
                    className="absolute end-2 top-1/2 -translate-y-1/2 text-slate-400 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <select
                value={detailFilter}
                onChange={(e) => setDetailFilter(e.target.value)}
                className="px-2.5 py-1 rounded-lg border text-xs font-bold outline-none"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-default)",
                  color: "var(--text-primary)",
                }}
              >
                <option value="granted">{lbl("الممنوحة فقط ✓", "Granted Only ✓")}</option>
                <option value="all">{lbl("كامل الصلاحيات", "All Permissions")}</option>
                <option value="missing">{lbl("غير الممنوحة ✕", "Missing Only ✕")}</option>
                <option value="read">{lbl("صلاحيات القراءة (R)", "Read Only (R)")}</option>
                <option value="write">{lbl("صلاحيات الكتابة (W)", "Write / Edit (W)")}</option>
              </select>
            </div>
          </div>

          {domainBreakdown.length === 0 ? (
            <div className="p-6 text-center text-xs" style={{ color: "var(--text-muted)" }}>
              {lbl("لا توجد صلاحيات مطابقة للفلتر المحدد.", "No permissions match the active filter.")}
            </div>
          ) : (
            <div className="space-y-4">
              {domainBreakdown.map((dom) => (
                <div key={dom.id} className="space-y-2">
                  <div className="flex items-center justify-between px-2.5 py-1 rounded-lg bg-black/5 dark:bg-white/5 text-xs font-extrabold">
                    <span className="flex items-center gap-1.5" style={{ color: "var(--text-primary)" }}>
                      <FolderTree className="w-3.5 h-3.5 text-sky-500" />
                      {lbl(dom.label_ar, dom.label_en)}
                    </span>
                    <span className="font-mono tabular-nums text-[11px]" style={{ color: "var(--text-muted)" }}>
                      {dom.domGranted} / {dom.domTotal}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
                    {dom.modules.map(({ gk, g, perms, totalInGroup }) => (
                      <div
                        key={gk}
                        className="rounded-lg border p-2.5 space-y-2"
                        style={{
                          backgroundColor: "var(--bg-app)",
                          borderColor: "var(--border-default)",
                        }}
                      >
                        <div
                          className="flex items-center justify-between gap-2 pb-1.5 border-b"
                          style={{ borderColor: "var(--border-default)" }}
                        >
                          <div className="flex items-center gap-1.5 min-w-0 font-bold text-xs" style={{ color: "var(--text-primary)" }}>
                            <span>{g.icon}</span>
                            <span className="truncate">{lbl(g.label_ar, g.label_en)}</span>
                          </div>
                          <span className="text-[10.5px] font-mono tabular-nums shrink-0" style={{ color: "var(--text-muted)" }}>
                            {perms.length}/{totalInGroup}
                          </span>
                        </div>

                        <div className="space-y-1">
                          {perms.map((p) => {
                            const granted = stats.isAll || upgradedPerms.includes(p.key);
                            const isRead = isReadPermissionKey(p.key);
                            return (
                              <div
                                key={p.key}
                                className="flex items-center justify-between gap-2 px-2 py-1 rounded border text-[11px]"
                                style={{
                                  backgroundColor: granted ? "var(--bg-card)" : "transparent",
                                  borderColor: granted ? "var(--border-default)" : "transparent",
                                  opacity: granted ? 1 : 0.6,
                                }}
                              >
                                <div className="flex items-center gap-1.5 min-w-0">
                                  {granted ? (
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                                  ) : (
                                    <XCircle className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  )}
                                  <div className="min-w-0 leading-tight">
                                    <div className="font-semibold truncate" style={{ color: "var(--text-primary)" }}>
                                      {lbl(p.ar, p.en)}
                                    </div>
                                    <div className="text-[9.5px] font-mono truncate opacity-65" style={{ color: "var(--text-muted)" }}>
                                      {p.key}
                                    </div>
                                  </div>
                                </div>
                                <span
                                  className={`text-[9.5px] px-1.5 py-0.5 rounded font-bold shrink-0 ${
                                    isRead
                                      ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                                      : "bg-sky-500/15 text-sky-600 dark:text-sky-400"
                                  }`}
                                >
                                  {isRead ? "R" : "W"}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  }

  /* ═══════════════════════════════════════════════════════════
   * VIEW 3: FULL-WIDTH ROLES DIRECTORY LIST
   * ═══════════════════════════════════════════════════════════ */
  return (
    <div className="w-full space-y-3 fade-in">
      {/* Header */}
      <div
        className="flex items-center justify-between flex-wrap gap-2.5 p-3 rounded-xl"
        style={cardStyle}
      >
        <div className="flex items-center gap-2.5">
          <div
            className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
            style={{ background: "var(--brand-gradient)" }}
          >
            <Key className="w-4 h-4 text-white" />
          </div>
          <div>
            <h2
              className="text-base font-bold leading-tight"
              style={{ color: "var(--text-primary)" }}
            >
              {t.roles || lbl("الأدوار الوظيفية", "Roles")}
            </h2>
            <p className="text-[11px] font-mono tabular-nums" style={{ color: "var(--text-muted)" }}>
              {roles.length} {t.totalRoles || lbl("أدوار", "roles")} · {allPermKeysList.length || TOTAL_PERMS_COUNT}{" "}
              {lbl("صلاحية متاحة", "permissions available")}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-48 sm:w-60">
            <Search className="w-3.5 h-3.5 absolute start-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={listSearch}
              onChange={(e) => setListSearch(e.target.value)}
              placeholder={lbl("بحث في الأدوار...", "Search roles...")}
              className="w-full ps-8 pe-6 py-1.5 rounded-lg border text-xs outline-none"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "var(--border-default)",
                color: "var(--text-primary)",
              }}
            />
            {listSearch && (
              <button
                type="button"
                onClick={() => setListSearch("")}
                className="absolute end-2 top-1/2 -translate-y-1/2 text-slate-400 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {canEdit && (
            <button
              type="button"
              onClick={openNew}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
              style={{
                background: "var(--brand-gradient)",
                boxShadow: "var(--shadow-sm)",
              }}
            >
              <Plus className="w-4 h-4" />
              <span>{t.newRole || lbl("إضافة دور جديد", "New Role")}</span>
            </button>
          )}
        </div>
      </div>

      {/* Roles Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {filteredRoles.map((role) => {
          const isSuper = role.name === "superAdmin";
          const upgraded = stripInternalPermMarkers(
            upgradeLegacyPortalPerms(safeArray(role.perms), role.name)
          );
          const stats = computeRoleStats(upgraded);
          const usersCount = countUsersForRole(role.name);

          return (
            <div
              key={role.id}
              className="rounded-xl p-3.5 space-y-3 flex flex-col justify-between transition hover:border-sky-500/50"
              style={cardStyle}
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => openViewDetails(role)}
                    className="flex items-center gap-2.5 text-start min-w-0 group cursor-pointer"
                  >
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                        isSuper
                          ? "bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300"
                          : "bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300"
                      }`}
                    >
                      <Key className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div
                        className="text-sm font-extrabold leading-tight truncate group-hover:text-sky-600 dark:group-hover:text-sky-400 transition"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {lbl(role.nameAr || role.name, role.name)}
                      </div>
                      <div
                        className="text-[11px] font-mono truncate"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {role.name}
                      </div>
                    </div>
                  </button>

                  <span
                    className={`text-[11px] font-bold shrink-0 ${
                      role.active !== false
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-rose-600 dark:text-rose-400"
                    }`}
                  >
                    {role.active !== false ? t.active || lbl("نشط", "Active") : t.inactive || lbl("معطل", "Inactive")}
                  </span>
                </div>

                {role.description && (
                  <p className="text-xs line-clamp-2" style={{ color: "var(--text-muted)" }}>
                    {role.description}
                  </p>
                )}

                {/* Concise Single-Line Telemetry Summary */}
                <div
                  className="text-[11px] font-mono tabular-nums flex flex-wrap items-center gap-x-2 gap-y-1 pt-1"
                  style={{ color: "var(--text-muted)" }}
                >
                  <span className="font-bold" style={{ color: "var(--text-primary)" }}>
                    {stats.totalGranted}/{stats.totalAvailable} {lbl("صلاحية", "perms")}
                  </span>
                  <span>·</span>
                  <span>PC {stats.isAll ? "ALL" : stats.desktopCount}</span>
                  <span>·</span>
                  <span className={stats.hasPortal ? "text-emerald-600 dark:text-emerald-400 font-bold" : ""}>
                    Portal {stats.portalCount}/{stats.portalTotal}
                  </span>
                  <span>·</span>
                  <span>
                    {usersCount} {lbl("مستخدم", "users")}
                  </span>
                </div>
              </div>

              <div
                className="flex flex-wrap items-center gap-1.5 pt-2.5"
                style={{ borderTop: "1px solid var(--border-default)" }}
              >
                <button
                  type="button"
                  onClick={() => openViewDetails(role)}
                  className="flex-1 py-1.5 px-2.5 rounded-lg border text-xs font-bold flex items-center justify-center gap-1 hover:opacity-85 whitespace-nowrap cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: "var(--border-default)",
                    color: "var(--text-primary)",
                  }}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{lbl("عرض كامل", "Full Info")}</span>
                </button>

                {canEdit && (
                  <>
                    <button
                      type="button"
                      onClick={() => openEdit(role)}
                      className="flex-1 py-1.5 px-2.5 rounded-lg bg-amber-50 dark:bg-amber-950 hover:bg-amber-100 dark:hover:bg-amber-900 text-amber-700 dark:text-amber-300 text-xs font-bold flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer"
                    >
                      <Edit className="w-3.5 h-3.5" />
                      <span>{t.edit || lbl("تعديل", "Edit")}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openCloneFromRole(role)}
                      title={lbl("نسخ كدور جديد", "Clone as New")}
                      className="p-1.5 rounded-lg border hover:opacity-85 cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-app)",
                        borderColor: "var(--border-default)",
                        color: "var(--text-primary)",
                      }}
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>

                    {!isSuper && (
                      <>
                        <button
                          type="button"
                          onClick={() => toggleActive(role.id)}
                          className="py-1.5 px-2 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer"
                          style={{
                            backgroundColor: "var(--bg-app)",
                            color: "var(--text-muted)",
                          }}
                        >
                          {role.active !== false ? t.disabled || lbl("تعطيل", "Disable") : t.enabled || lbl("تفعيل", "Enable")}
                        </button>
                        <button
                          type="button"
                          onClick={() => remove(role.id)}
                          className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950 hover:bg-rose-100 dark:hover:bg-rose-900 text-rose-600 dark:text-rose-300 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default RolesModule;
