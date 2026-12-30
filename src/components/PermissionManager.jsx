import React, { useState, useEffect, useMemo } from 'react';
import {
  collection,
  getDocs,
  getDoc,
  setDoc,
  updateDoc,
  doc,
  limit,
  query,
  where,
  serverTimestamp,
} from 'firebase/firestore';
import {
  ShieldCheck,
  Save,
  Cloud,
  CheckCircle2,
  LogIn,
  Eye,
  Edit3,
  ChevronDown,
  ChevronRight,
  Key,
  Layers,
  Search,
  X,
  ChevronsUpDown,
  CheckSquare,
  Square,
  FolderTree,
  Plus,
  ArrowRight,
  ArrowLeft,
  Monitor,
  Smartphone,
  Users,
  RefreshCw,
  Copy,
  XCircle,
  Info,
  Star,
  Shield,
} from 'lucide-react';
import { db, useFirebase } from '../contexts/FirebaseProvider';
import {
  ALL_PERMISSIONS,
  ROLE_TEMPLATES,
  PERMISSION_DOMAINS,
  TOTAL_PERMS_COUNT,
  isReadPermissionKey,
  setGlobalRoles,
  upgradeLegacyPortalPerms,
  markPortalSchemaSaved,
  stripInternalPermMarkers,
  getPermissionsWithNamedDashboards,
  can as checkPerm,
} from '../config/permissions';
import PermissionsMatrix from './PermissionsMatrix';
import { useAuth, useBiText, useLangMode } from '../contexts';
import { rolesAPI, readSheetCache } from '../api';
import { logSafe } from '../utils/audit';
import { showToast, confirmAction } from '../utils/dialog';
import { safeArray } from '../utils/helpers';
import {
  handleFirestoreError,
  isFirestoreOfflineError,
  OperationType,
} from '../utils/firebaseUtils';

const BOOTSTRAPPED_ADMIN_EMAIL = '123adam133@gmail.com';

function sanitizeRoleId(raw) {
  return String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_\-]/g, '_')
    .slice(0, 64);
}

const DOMAIN_COLOR_CLASSES = {
  indigo: 'text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 border-indigo-500/30',
  sky: 'text-sky-600 dark:text-sky-400 bg-sky-500/10 border-sky-500/30',
  purple: 'text-purple-600 dark:text-purple-400 bg-purple-500/10 border-purple-500/30',
  emerald: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/30',
  amber: 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/30',
  rose: 'text-rose-600 dark:text-rose-400 bg-rose-500/10 border-rose-500/30',
};

export default function PermissionManager({
  roles = [],
  setRoles,
  setSyncStatus,
  users = [],
}) {
  const { user } = useAuth();
  const { firebaseUser, authReady, signInWithGoogle } = useFirebase();
  const langMode = useLangMode();
  const lbl = useBiText();
  const BackArrow = langMode === 'en' ? ArrowLeft : ArrowRight;

  const canManagePerms = checkPerm(user, 'users.perms');

  // 'matrix' | 'create' | 'role_info'
  const [viewMode, setViewMode] = useState('matrix');
  const [newRoleDraft, setNewRoleDraft] = useState({
    name: '',
    nameAr: '',
    description: '',
    perms: [],
    active: true,
  });
  const [infoDraft, setInfoDraft] = useState({
    name: '',
    nameAr: '',
    description: '',
    active: true,
  });
  const [infoSearch, setInfoSearch] = useState('');
  const [infoFilter, setInfoFilter] = useState('granted');

  const [cloudRolesMap, setCloudRolesMap] = useState({});
  const [selectedRoleKey, setSelectedRoleKey] = useState('dispatcher');
  const [draftPerms, setDraftPerms] = useState([]);
  const [selectedDomain, setSelectedDomain] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [accessFilter, setAccessFilter] = useState('all'); // 'all' | 'granted' | 'missing' | 'read' | 'write'
  const [collapsedModules, setCollapsedModules] = useState({});
  const [loadingCloud, setLoadingCloud] = useState(false);
  const [saving, setSaving] = useState(false);
  const [namedDashboards, setNamedDashboards] = useState(() =>
    readSheetCache('NamedDashboards', [])
  );
  const [rosterGroups, setRosterGroups] = useState(() =>
    readSheetCache('RosterGroups', [])
  );

  useEffect(() => {
    const sync = (e) => {
      const sheet = e?.detail?.sheetName;
      if (!sheet || sheet === 'NamedDashboards') {
        setNamedDashboards(readSheetCache('NamedDashboards', []));
      }
      if (!sheet || sheet === 'RosterGroups') {
        setRosterGroups(readSheetCache('RosterGroups', []));
      }
    };
    window.addEventListener('aeroops:sheetCacheUpdated', sync);
    return () => window.removeEventListener('aeroops:sheetCacheUpdated', sync);
  }, []);

  const permissionsMap = useMemo(
    () => getPermissionsWithNamedDashboards(namedDashboards, rosterGroups),
    [namedDashboards, rosterGroups]
  );

  const allTotalPermsCount = useMemo(
    () =>
      Object.values(permissionsMap).reduce(
        (acc, g) => acc + (g?.perms?.length || 0),
        0
      ),
    [permissionsMap]
  );

  // Merge database roles, ROLE_TEMPLATES, and Firestore overrides into a unified ACL list
  const unifiedRoles = useMemo(() => {
    const map = new Map();

    Object.entries(ROLE_TEMPLATES).forEach(([key, tpl]) => {
      map.set(key.toLowerCase(), {
        id: null,
        roleKey: key,
        name: key,
        nameAr: tpl.label_ar || key,
        labelEn: tpl.label_en || key,
        description: lbl(tpl.description_ar || '', tpl.description_en || ''),
        perms: safeArray(tpl.perms),
        active: true,
        icon: tpl.icon || '🔐',
      });
    });

    (Array.isArray(roles) ? roles : []).forEach((r) => {
      if (!r?.name) return;
      const k = String(r.name).trim().toLowerCase();
      const existing = map.get(k);
      const rawPerms = safeArray(r.perms);
      const resolvedPerms =
        rawPerms.length > 0
          ? stripInternalPermMarkers(upgradeLegacyPortalPerms(rawPerms, r.name))
          : existing?.perms || [];
      map.set(k, {
        id: r.id || existing?.id || null,
        roleKey: r.name,
        name: r.name,
        nameAr: r.nameAr || existing?.nameAr || r.name,
        labelEn: existing?.labelEn || r.name,
        description: r.description || existing?.description || '',
        perms: resolvedPerms,
        active: r.active !== false,
        icon: existing?.icon || '🔐',
      });
    });

    Object.values(cloudRolesMap).forEach((cr) => {
      if (!cr?.name) return;
      const k = String(cr.name).trim().toLowerCase();
      const existing = map.get(k);
      const rawPerms = safeArray(cr.perms);
      const resolvedPerms =
        rawPerms.length > 0
          ? stripInternalPermMarkers(
              upgradeLegacyPortalPerms(rawPerms, cr.name)
            )
          : existing?.perms || [];
      map.set(k, {
        id: existing?.id || null,
        cloudId: cr.cloudId,
        roleKey: existing?.roleKey || cr.name,
        name: existing?.name || cr.name,
        nameAr: cr.nameAr || existing?.nameAr || cr.name,
        labelEn: existing?.labelEn || cr.name,
        description: cr.description || existing?.description || '',
        perms: resolvedPerms,
        active: cr.active !== false,
        icon: existing?.icon || '🔐',
      });
    });

    return Array.from(map.values());
  }, [roles, cloudRolesMap, lbl]);

  // Fetch Cloud Firestore roles ONLY when authenticated with a verified Google account
  useEffect(() => {
    if (!authReady || !firebaseUser || !firebaseUser.emailVerified) {
      return;
    }

    let cancelled = false;
    setLoadingCloud(true);

    const fetchCloudRoles = async () => {
      try {
        const isBootstrappedAdmin =
          String(firebaseUser.email || '').toLowerCase() ===
          BOOTSTRAPPED_ADMIN_EMAIL;
        const q = isBootstrappedAdmin
          ? query(collection(db, 'roles'), limit(100))
          : query(collection(db, 'roles'), where('active', '==', true), limit(100));

        const snapshot = await getDocs(q);
        if (cancelled) return;
        const nextMap = {};
        snapshot.docs.forEach((d) => {
          const data = d.data();
          nextMap[d.id] = {
            cloudId: d.id,
            ...data,
            perms: safeArray(data.perms),
          };
        });
        setCloudRolesMap(nextMap);
      } catch (error) {
        if (!isFirestoreOfflineError(error)) {
          try {
            handleFirestoreError(error, OperationType.LIST, 'roles');
          } catch {
            // Logged via handleFirestoreError; keep local/API roles active
          }
        }
      } finally {
        if (!cancelled) setLoadingCloud(false);
      }
    };

    fetchCloudRoles();
    return () => {
      cancelled = true;
    };
  }, [authReady, firebaseUser?.uid, firebaseUser?.emailVerified]);

  const activeRole = useMemo(() => {
    return (
      unifiedRoles.find(
        (r) => r.name.toLowerCase() === selectedRoleKey.toLowerCase()
      ) || unifiedRoles[0]
    );
  }, [unifiedRoles, selectedRoleKey]);

  useEffect(() => {
    if (activeRole) {
      setDraftPerms(safeArray(activeRole.perms));
      setInfoDraft({
        name: activeRole.name || '',
        nameAr: activeRole.nameAr || activeRole.name || '',
        description: activeRole.description || '',
        active: activeRole.active !== false,
      });
    }
  }, [activeRole?.name, cloudRolesMap]);

  const isSuperRole =
    activeRole?.name === 'superAdmin' || draftPerms.includes('*');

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

  const getUsersForRole = (roleName) => {
    if (!roleName || !Array.isArray(users)) return [];
    const target = String(roleName).trim().toLowerCase();
    return users.filter(
      (u) => String(u?.role || '').trim().toLowerCase() === target
    );
  };

  const computePermsSummary = (permsInput) => {
    const clean = stripInternalPermMarkers(safeArray(permsInput));
    const isAll = clean.includes('*');
    const total = allPermKeysList.length || TOTAL_PERMS_COUNT;
    const granted = isAll
      ? total
      : clean.filter((k) => allPermKeysList.includes(k)).length;
    const desktopCount = isAll
      ? allPermKeysList.filter((p) => !p.startsWith('portal.') && p !== 'crew.portal').length
      : clean.filter((p) => !p.startsWith('portal.') && p !== 'crew.portal').length;
    const portalTotal = (ALL_PERMISSIONS.portal?.perms || []).length;
    const portalCount = isAll
      ? portalTotal
      : clean.filter((p) => p.startsWith('portal.')).length;
    const hasPortal = isAll || clean.includes('crew.portal');
    const hasDesktop = isAll || desktopCount > 0;
    const readCount = isAll
      ? allPermKeysList.filter(isReadPermissionKey).length
      : clean.filter(isReadPermissionKey).length;
    const writeCount = isAll
      ? total - readCount
      : Math.max(0, clean.filter((p) => p !== 'crew.portal').length - readCount);
    return {
      isAll,
      total,
      granted,
      desktopCount,
      portalCount,
      portalTotal,
      hasPortal,
      hasDesktop,
      readCount,
      writeCount,
    };
  };

  const openCreateRolePage = (seedRole = null) => {
    if (!canManagePerms) return;
    if (seedRole) {
      const upgraded = stripInternalPermMarkers(
        upgradeLegacyPortalPerms(safeArray(seedRole.perms), seedRole.name)
      );
      setNewRoleDraft({
        name: sanitizeRoleId(`${seedRole.name}_copy`),
        nameAr: `${seedRole.nameAr || seedRole.name} (${lbl('نسخة', 'Copy')})`,
        description: seedRole.description || '',
        perms: upgraded,
        active: true,
      });
    } else {
      setNewRoleDraft({
        name: '',
        nameAr: '',
        description: '',
        perms: [],
        active: true,
      });
    }
    setViewMode('create');
  };

  const applyTemplateToNewRole = async (templateKey) => {
    const tpl = ROLE_TEMPLATES[templateKey];
    if (!tpl) return;
    if (
      safeArray(newRoleDraft.perms).length > 0 &&
      !(await confirmAction(
        lbl(
          `سيتم استبدال الصلاحيات المختارة بقالب ${tpl.label_ar} — متابعة؟`,
          `This will replace selected permissions with template ${tpl.label_en} — Continue?`
        )
      ))
    ) {
      return;
    }
    setNewRoleDraft((prev) => ({
      ...prev,
      name: prev.name || sanitizeRoleId(`${templateKey}_custom`),
      nameAr: prev.nameAr || tpl.label_ar,
      description: prev.description || tpl.description_ar || tpl.description_en || '',
      perms: [...tpl.perms],
    }));
  };

  const toggleNewRoleDesktop = () => {
    const current = safeArray(newRoleDraft.perms);
    if (current.includes('*')) return;
    const hasPc = current.some((p) => !p.startsWith('portal.') && p !== 'crew.portal');
    if (hasPc) {
      setNewRoleDraft((prev) => ({
        ...prev,
        perms: current.filter((p) => p === 'crew.portal' || p.startsWith('portal.')),
      }));
    } else {
      setNewRoleDraft((prev) => ({
        ...prev,
        perms: Array.from(
          new Set([
            ...current,
            'dashboard.view',
            'schedule.view',
            'fleet.view',
            'crew.view',
            'reports.view',
            'settings.view',
          ])
        ),
      }));
    }
  };

  const toggleNewRolePortal = () => {
    const current = safeArray(newRoleDraft.perms);
    if (current.includes('*')) return;
    const portalDefaults = (ALL_PERMISSIONS.portal?.perms || [])
      .map((p) => p.key)
      .filter((k) => !k.endsWith('_edit') && !k.endsWith('_manage') && k !== 'portal.print_with_stamp');
    if (current.includes('crew.portal')) {
      setNewRoleDraft((prev) => ({
        ...prev,
        perms: current.filter((p) => p !== 'crew.portal'),
      }));
    } else {
      const hasAnyIcon = current.some((p) => p.startsWith('portal.'));
      setNewRoleDraft((prev) => ({
        ...prev,
        perms: hasAnyIcon
          ? [...current, 'crew.portal']
          : Array.from(new Set([...current, 'crew.portal', ...portalDefaults])),
      }));
    }
  };

  const applyNewRolePortalPreset = (mode) => {
    const current = safeArray(newRoleDraft.perms).filter((p) => p !== '*');
    const allPortalKeys = (ALL_PERMISSIONS.portal?.perms || []).map((p) => p.key);
    const nonPortal = current.filter((p) => p !== 'crew.portal' && !p.startsWith('portal.'));
    if (mode === 'none') {
      setNewRoleDraft((prev) => ({ ...prev, perms: nonPortal }));
    } else if (mode === 'basic') {
      const basicPortal = allPortalKeys.filter(
        (k) =>
          !k.endsWith('_edit') &&
          !k.endsWith('_manage') &&
          k !== 'portal.print_with_stamp' &&
          k !== 'portal.top_management'
      );
      setNewRoleDraft((prev) => ({
        ...prev,
        perms: Array.from(new Set([...nonPortal, 'crew.portal', ...basicPortal])),
      }));
    } else if (mode === 'all') {
      setNewRoleDraft((prev) => ({
        ...prev,
        perms: Array.from(new Set([...nonPortal, 'crew.portal', ...allPortalKeys])),
      }));
    }
  };

  const toggleNewRolePortalIcon = (permKey) => {
    const current = safeArray(newRoleDraft.perms);
    if (current.includes('*')) return;
    if (current.includes(permKey)) {
      setNewRoleDraft((prev) => ({
        ...prev,
        perms: current.filter((p) => p !== permKey),
      }));
    } else {
      setNewRoleDraft((prev) => ({
        ...prev,
        perms: Array.from(new Set([...current, 'crew.portal', permKey])),
      }));
    }
  };

  const handleCreateNewRoleSave = async () => {
    if (!canManagePerms) return;
    const cleanKey = sanitizeRoleId(newRoleDraft.name).toLowerCase();
    const cleanNameAr = String(newRoleDraft.nameAr || '').trim();
    if (!cleanKey || !cleanNameAr) {
      return showToast(
        lbl('المعرّف الإنجليزي والاسم العربي للدور مطلوبان', 'Role Key (EN) and Arabic Name are required')
      );
    }

    const dup = unifiedRoles.find(
      (r) =>
        String(r.name || '').toLowerCase() === cleanKey ||
        String(r.nameAr || '').trim() === cleanNameAr
    );
    if (dup) {
      return showToast(lbl('اسم أو معرّف الدور مستخدم بالفعل', 'Role name or key already exists'));
    }

    setSaving(true);
    setSyncStatus?.('syncing');

    const cleanPerms = markPortalSchemaSaved(safeArray(newRoleDraft.perms))
      .map((p) => String(p).slice(0, 120))
      .slice(0, 400);

    const payload = {
      name: cleanKey.slice(0, 64),
      nameAr: cleanNameAr.slice(0, 64),
      description: String(newRoleDraft.description || '').slice(0, 256),
      perms: cleanPerms,
      active: newRoleDraft.active !== false,
    };

    try {
      const created = await rolesAPI.create(payload);
      const savedId = created?.id || payload.name;
      const newRecord = { ...payload, id: savedId };
      const nextRoles = [...(Array.isArray(roles) ? roles : []), newRecord];
      setRoles?.(nextRoles);
      setGlobalRoles(nextRoles);
      logSafe(user, 'CREATE', 'Role', savedId, payload.name, { name: payload.name });

      let syncedToFirestore = false;
      if (firebaseUser && firebaseUser.emailVerified) {
        const docId = sanitizeRoleId(payload.name);
        const roleDocRef = doc(db, 'roles', docId);
        const firestorePerms = cleanPerms.map((p) => String(p).slice(0, 64)).slice(0, 200);
        try {
          await setDoc(roleDocRef, {
            name: docId,
            nameAr: payload.nameAr,
            description: payload.description,
            perms: firestorePerms,
            active: Boolean(payload.active),
            updatedBy: String(firebaseUser.uid).slice(0, 128),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setCloudRolesMap((prev) => ({
            ...prev,
            [docId]: { cloudId: docId, ...payload, name: docId },
          }));
          syncedToFirestore = true;
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `roles/${docId}`);
        }
      }

      setSyncStatus?.('synced');
      setSelectedRoleKey(payload.name);
      setViewMode('role_info');
      showToast(
        syncedToFirestore
          ? lbl('✅ تم إنشاء الدور الجديد وحفظه سحابياً', '✅ New role created and synced to Cloud Firestore')
          : lbl('✅ تم إنشاء الدور الجديد بنجاح', '✅ New role created successfully')
      );
    } catch (error) {
      setSyncStatus?.('error');
      showToast('❌ ' + (error?.message || String(error)), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRoleInfoMetadata = async () => {
    if (!activeRole || !canManagePerms) return;
    const cleanNameAr = String(infoDraft.nameAr || '').trim();
    if (!cleanNameAr) {
      return showToast(lbl('الاسم العربي للدور مطلوب', 'Arabic Role Name is required'));
    }

    setSaving(true);
    setSyncStatus?.('syncing');

    const cleanPerms = (
      activeRole.name === 'superAdmin' ? ['*'] : markPortalSchemaSaved(draftPerms)
    )
      .map((p) => String(p).slice(0, 120))
      .slice(0, 400);

    const rolePayload = {
      name: activeRole.name,
      nameAr: cleanNameAr.slice(0, 64),
      description: String(infoDraft.description || '').slice(0, 256),
      perms: cleanPerms,
      active: activeRole.name === 'superAdmin' ? true : Boolean(infoDraft.active),
    };

    try {
      let savedId = activeRole.id;
      if (savedId) {
        await rolesAPI.update(savedId, rolePayload);
      } else {
        const created = await rolesAPI.create(rolePayload);
        savedId = created?.id || activeRole.name;
      }

      const nextRoles = (() => {
        const list = Array.isArray(roles) ? [...roles] : [];
        const idx = list.findIndex(
          (r) =>
            (savedId && r.id === savedId) ||
            String(r.name).toLowerCase() === activeRole.name.toLowerCase()
        );
        const rec = { ...rolePayload, id: savedId || activeRole.name };
        if (idx >= 0) {
          list[idx] = rec;
          return list;
        }
        return [...list, rec];
      })();

      setRoles?.(nextRoles);
      setGlobalRoles(nextRoles);

      if (firebaseUser && firebaseUser.emailVerified) {
        const docId = sanitizeRoleId(activeRole.name);
        const roleDocRef = doc(db, 'roles', docId);
        let exists = false;
        try {
          const snap = await getDoc(roleDocRef);
          exists = snap.exists();
        } catch {}
        const firestorePerms = cleanPerms.map((p) => String(p).slice(0, 64)).slice(0, 200);
        try {
          if (exists) {
            await updateDoc(roleDocRef, {
              nameAr: rolePayload.nameAr,
              description: rolePayload.description,
              perms: firestorePerms,
              active: rolePayload.active,
              updatedBy: String(firebaseUser.uid).slice(0, 128),
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(roleDocRef, {
              name: docId,
              nameAr: rolePayload.nameAr,
              description: rolePayload.description,
              perms: firestorePerms,
              active: rolePayload.active,
              updatedBy: String(firebaseUser.uid).slice(0, 128),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          setCloudRolesMap((prev) => ({
            ...prev,
            [docId]: { cloudId: docId, ...rolePayload, name: docId },
          }));
        } catch (err) {
          handleFirestoreError(err, exists ? OperationType.UPDATE : OperationType.CREATE, `roles/${docId}`);
        }
      }

      setSyncStatus?.('synced');
      showToast(lbl('✅ تم حفظ تفاصيل الدور ومعلوماته', '✅ Role metadata saved'));
    } catch (error) {
      setSyncStatus?.('error');
      showToast('❌ ' + (error?.message || String(error)), 'error');
    } finally {
      setSaving(false);
    }
  };

  const togglePermList = (keysToAddOrRemove, turnOn) => {
    if (!canManagePerms || activeRole?.name === 'superAdmin') return;
    const base = draftPerms.includes('*')
      ? Object.values(permissionsMap).flatMap((g) => g.perms.map((p) => p.key))
      : [...draftPerms];

    if (turnOn) {
      setDraftPerms(Array.from(new Set([...base, ...keysToAddOrRemove])));
    } else {
      setDraftPerms(base.filter((k) => !keysToAddOrRemove.includes(k)));
    }
  };

  // Organize permissions into Domains -> Groups -> Filtered Perms
  const domainSections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const assignedGroups = new Set();

    const buildDomainEntry = (domain) => {
      const moduleEntries = [];
      let totalPermsInDomain = 0;
      let grantedPermsInDomain = 0;

      domain.groups.forEach((groupKey) => {
        const group = permissionsMap[groupKey];
        if (!group) return;
        assignedGroups.add(groupKey);

        const groupLabelMatch =
          q &&
          ((group.label_ar || '').toLowerCase().includes(q) ||
            (group.label_en || '').toLowerCase().includes(q) ||
            groupKey.toLowerCase().includes(q));

        const allKeys = group.perms.map((p) => p.key);
        totalPermsInDomain += allKeys.length;
        grantedPermsInDomain += isSuperRole
          ? allKeys.length
          : allKeys.filter((k) => draftPerms.includes(k)).length;

        const filteredPerms = group.perms.filter((p) => {
          const isGranted = isSuperRole || draftPerms.includes(p.key);
          const isRead = isReadPermissionKey(p.key);

          if (accessFilter === 'granted' && !isGranted) return false;
          if (accessFilter === 'missing' && isGranted) return false;
          if (accessFilter === 'read' && !isRead) return false;
          if (accessFilter === 'write' && isRead) return false;

          if (!q || groupLabelMatch) return true;
          return (
            p.key.toLowerCase().includes(q) ||
            (p.ar || '').toLowerCase().includes(q) ||
            (p.en || '').toLowerCase().includes(q)
          );
        });

        if (filteredPerms.length > 0) {
          moduleEntries.push({
            moduleKey: groupKey,
            group,
            filteredPerms,
            allKeys,
          });
        }
      });

      return {
        ...domain,
        modules: moduleEntries,
        totalPermsInDomain,
        grantedPermsInDomain,
      };
    };

    const built = PERMISSION_DOMAINS.map(buildDomainEntry);

    // Catch any uncategorized dynamic groups safely
    const extraModules = Object.keys(permissionsMap).filter(
      (gk) => !assignedGroups.has(gk)
    );
    if (extraModules.length > 0) {
      const extraDomain = buildDomainEntry({
        id: 'other_dynamic',
        label_ar: 'صلاحيات مخصصة وديناميكية',
        label_en: 'Custom & Dynamic Permissions',
        desc_ar: 'صلاحيات مضافة ديناميكياً للنظام',
        desc_en: 'Dynamically registered module permissions',
        color: 'indigo',
        groups: extraModules,
      });
      if (extraDomain.modules.length > 0) {
        built.push(extraDomain);
      }
    }

    return built;
  }, [permissionsMap, searchQuery, accessFilter, draftPerms, isSuperRole]);

  const visibleDomains = useMemo(
    () =>
      selectedDomain === 'all'
        ? domainSections.filter((d) => d.modules.length > 0)
        : domainSections.filter((d) => d.id === selectedDomain),
    [domainSections, selectedDomain]
  );

  const expandAllVisible = () => setCollapsedModules({});
  const collapseAllVisible = () => {
    const next = {};
    Object.keys(permissionsMap).forEach((k) => {
      next[k] = true;
    });
    setCollapsedModules(next);
  };

  const handleDomainBulkAction = (domain, mode) => {
    if (!canManagePerms || activeRole?.name === 'superAdmin') return;
    const keys = domain.groups.flatMap(
      (gk) => permissionsMap[gk]?.perms?.map((p) => p.key) || []
    );
    if (mode === 'all') {
      togglePermList(keys, true);
    } else if (mode === 'readonly') {
      const readKeys = keys.filter(isReadPermissionKey);
      const baseWithoutDomain = draftPerms.filter((k) => !keys.includes(k));
      setDraftPerms(Array.from(new Set([...baseWithoutDomain, ...readKeys])));
    } else if (mode === 'clear') {
      togglePermList(keys, false);
    }
  };

  const handleSaveRole = async () => {
    if (!activeRole || !canManagePerms) return;
    setSaving(true);
    setSyncStatus?.('syncing');

    const cleanPerms = (
      activeRole.name === 'superAdmin'
        ? ['*']
        : markPortalSchemaSaved(draftPerms)
    )
      .map((p) => String(p).slice(0, 120))
      .slice(0, 400);

    try {
      // 1) Update primary backend Roles table + global in-memory ACL immediately
      const rolePayload = {
        name: activeRole.name,
        nameAr: activeRole.nameAr || activeRole.name,
        description: activeRole.description || '',
        perms: cleanPerms,
        active: activeRole.active !== false,
      };

      let savedId = activeRole.id;
      if (savedId) {
        await rolesAPI.update(savedId, rolePayload);
      } else {
        const created = await rolesAPI.create(rolePayload);
        savedId = created?.id || savedId;
      }

      const nextRoles = (() => {
        const list = Array.isArray(roles) ? [...roles] : [];
        const idx = list.findIndex(
          (r) =>
            (savedId && r.id === savedId) ||
            String(r.name).toLowerCase() === activeRole.name.toLowerCase()
        );
        const updatedRecord = {
          ...rolePayload,
          id: savedId || activeRole.name,
        };
        if (idx >= 0) {
          list[idx] = updatedRecord;
          return list;
        }
        return [...list, updatedRecord];
      })();

      setRoles?.(nextRoles);
      setGlobalRoles(nextRoles);

      // 2) Sync to Cloud Firestore ACL when signed into Firebase Auth
      let syncedToFirestore = false;
      if (firebaseUser && firebaseUser.emailVerified) {
        const docId = sanitizeRoleId(activeRole.name);
        const roleDocRef = doc(db, 'roles', docId);
        let exists = false;
        try {
          const snap = await getDoc(roleDocRef);
          exists = snap.exists();
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `roles/${docId}`);
        }

        try {
          const firestorePerms = cleanPerms
            .map((p) => String(p).slice(0, 64))
            .slice(0, 200);
          if (exists) {
            await updateDoc(roleDocRef, {
              nameAr: String(rolePayload.nameAr || '').slice(0, 64),
              description: String(rolePayload.description || '').slice(0, 256),
              perms: firestorePerms,
              active: Boolean(rolePayload.active),
              updatedBy: String(firebaseUser.uid).slice(0, 128),
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(roleDocRef, {
              name: docId,
              nameAr: String(rolePayload.nameAr || '').slice(0, 64),
              description: String(rolePayload.description || '').slice(0, 256),
              perms: firestorePerms,
              active: Boolean(rolePayload.active),
              updatedBy: String(firebaseUser.uid).slice(0, 128),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          setCloudRolesMap((prev) => ({
            ...prev,
            [docId]: {
              cloudId: docId,
              ...rolePayload,
              name: docId,
            },
          }));
          syncedToFirestore = true;
        } catch (err) {
          handleFirestoreError(
            err,
            exists ? OperationType.UPDATE : OperationType.CREATE,
            `roles/${docId}`
          );
        }
      }

      setSyncStatus?.('synced');
      showToast(
        syncedToFirestore
          ? lbl('✅ تم تحديث مصفوفة الصلاحيات ومزامنتها سحابياً', '✅ Role permissions saved and synced to Cloud Firestore')
          : lbl('✅ تم تحديث صلاحيات الدور بنجاح', '✅ Role permissions updated successfully')
      );
    } catch (error) {
      setSyncStatus?.('error');
      let msg = error instanceof Error ? error.message : String(error);
      try {
        const parsed = JSON.parse(msg);
        if (parsed?.error) msg = parsed.error;
      } catch {}
      showToast('❌ ' + msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConnectGoogle = async () => {
    try {
      const fbUser = await signInWithGoogle();
      if (fbUser?.cloudSyncDisabled) {
        showToast('⚠️ ' + fbUser.cloudSyncReason, 'warning');
        return;
      }
      showToast(
        lbl('✅ تم ربط حساب Google لمزامنة الصلاحيات', '✅ Google account connected for Cloud ACL sync')
      );
    } catch (e) {
      if (e?.code !== 'auth/popup-closed-by-user') {
        showToast(
          lbl('❌ تعذر الربط: ', '❌ Sign-in cancelled: ') +
            (e?.message || '')
        );
      }
    }
  };

  const cardStyle = {
    backgroundColor: 'var(--bg-card)',
    border: '1px solid var(--border-default)',
    boxShadow: 'var(--shadow-sm)',
  };

  const activePermsCount = isSuperRole
    ? allTotalPermsCount
    : draftPerms.filter((k) =>
        Object.values(permissionsMap).some((g) =>
          g.perms.some((p) => p.key === k)
        )
      ).length;

  const newRoleStats = useMemo(
    () => computePermsSummary(newRoleDraft.perms),
    [newRoleDraft.perms, allPermKeysList]
  );

  const activeRoleStats = useMemo(
    () => computePermsSummary(draftPerms),
    [draftPerms, allPermKeysList]
  );

  const activeAssignedUsers = useMemo(
    () => getUsersForRole(activeRole?.name),
    [activeRole?.name, users]
  );

  /* ═══════════════════════════════════════════════════════════
   * FULL-PAGE ADD NEW ROLE WORKSPACE (Inside Permissions)
   * ═══════════════════════════════════════════════════════════ */
  if (viewMode === 'create') {
    const cleanNewKey = sanitizeRoleId(newRoleDraft.name).toLowerCase();
    const dupNewRole = Boolean(
      cleanNewKey &&
        unifiedRoles.find(
          (r) => String(r.name || '').toLowerCase() === cleanNewKey
        )
    );
    const isNewAll = newRoleStats.isAll;

    return (
      <div className="w-full flex-1 flex flex-col gap-3 fade-in">
        {/* Sticky Top Header */}
        <div
          className="rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 sticky top-0 z-20"
          style={cardStyle}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setViewMode('matrix')}
              className="px-2.5 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 hover:opacity-85 whitespace-nowrap shrink-0 cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-app)',
                borderColor: 'var(--border-default)',
                color: 'var(--text-primary)',
              }}
            >
              <BackArrow className="w-3.5 h-3.5" />
              <span>{lbl('العودة للصلاحيات', 'Back to Matrix')}</span>
            </button>

            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0"
              style={{ background: 'var(--brand-gradient)' }}
            >
              <Plus className="w-4 h-4" />
            </div>

            <div className="min-w-0">
              <h2 className="text-sm font-extrabold truncate" style={{ color: 'var(--text-primary)' }}>
                {lbl('إضافة دور جديد في الصلاحيات — عرض كامل التفاصيل', 'Add New Role in Permissions — Full Page')}
              </h2>
              <p className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                {lbl(
                  'أدخل كامل بيانات الدور وحدد صلاحيات واجهة الكمبيوتر والهاتف ومصفوفة الأقسام في صفحة كاملة',
                  'Enter complete role metadata, desktop & mobile portal controls, and granular ACL matrix'
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-lg border text-[11px] font-mono tabular-nums"
              style={{
                backgroundColor: 'var(--bg-app)',
                borderColor: 'var(--border-default)',
                color: 'var(--text-primary)',
              }}
            >
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                {newRoleStats.granted}/{newRoleStats.total}
              </span>
              <span style={{ color: 'var(--text-muted)' }}>·</span>
              <span className="text-sky-600 dark:text-sky-400">
                PC {isNewAll ? 'ALL' : newRoleStats.desktopCount}
              </span>
              <span style={{ color: 'var(--text-muted)' }}>·</span>
              <span className="text-emerald-600 dark:text-emerald-400">
                Portal {newRoleStats.portalCount}/{newRoleStats.portalTotal}
              </span>
              <span style={{ color: 'var(--text-muted)' }}>·</span>
              <span>
                R {newRoleStats.readCount} / W {newRoleStats.writeCount}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setViewMode('matrix')}
              className="px-3 py-1.5 rounded-lg border text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-app)',
                borderColor: 'var(--border-default)',
                color: 'var(--text-muted)',
              }}
            >
              {lbl('إلغاء', 'Cancel')}
            </button>

            <button
              type="button"
              onClick={handleCreateNewRoleSave}
              disabled={saving}
              className="px-4 py-1.5 rounded-lg text-xs font-bold text-white flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              style={{
                background: 'var(--brand-gradient)',
                boxShadow: 'var(--shadow-sm)',
              }}
            >
              {firebaseUser ? <Cloud className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
              <span>{saving ? '…' : lbl('إنشاء وحفظ الدور والصلاحيات', 'Create & Save Role')}</span>
            </button>
          </div>
        </div>

        {/* Templates & Grant All */}
        <section className="rounded-xl p-3 space-y-2" style={cardStyle}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
              <RefreshCw className="w-3.5 h-3.5 text-sky-500" />
              <span>{lbl('ابدأ من قالب جاهز أو خصص الصلاحيات من الصفر:', 'Start from a template or configure from scratch:')}</span>
            </div>

            <button
              type="button"
              onClick={() =>
                setNewRoleDraft((prev) => ({
                  ...prev,
                  perms: safeArray(prev.perms).includes('*') ? [] : ['*'],
                }))
              }
              className="px-2.5 py-1 rounded-lg border text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer"
              style={{
                backgroundColor: isNewAll ? '#dc2626' : 'var(--bg-app)',
                color: isNewAll ? 'white' : 'var(--text-primary)',
                borderColor: isNewAll ? '#dc2626' : 'var(--border-default)',
              }}
            >
              {isNewAll ? (
                <span className="inline-flex items-center gap-1">
                  <Star className="w-3.5 h-3.5" />
                  {lbl('مفعل: كل الصلاحيات (*)', 'All Permissions (*)')}
                </span>
              ) : (
                lbl('منح كل الصلاحيات (*)', 'Grant All (*)')
              )}
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {Object.entries(ROLE_TEMPLATES).map(([key, tpl]) => (
              <button
                key={key}
                type="button"
                onClick={() => applyTemplateToNewRole(key)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-bold hover:border-sky-500/60 transition cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-app)',
                  borderColor: 'var(--border-default)',
                  color: 'var(--text-primary)',
                }}
              >
                <Key className="w-3 h-3 text-sky-500 shrink-0" />
                <span>{lbl(tpl.label_ar, tpl.label_en)}</span>
                <span className="text-[10px] font-mono tabular-nums opacity-70" style={{ color: 'var(--text-muted)' }}>
                  {safeArray(tpl.perms).includes('*') ? 'ALL' : safeArray(tpl.perms).length}
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Full Role Identity Inputs */}
        <section className="rounded-xl p-3.5 space-y-3" style={cardStyle}>
          <div className="flex items-center gap-2 pb-2 border-b" style={{ borderColor: 'var(--border-default)' }}>
            <ShieldCheck className="w-4 h-4 text-sky-500" />
            <h3 className="text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
              {lbl('تفاصيل الإدخال الكاملة للدور الجديد', 'Complete New Role Input Details')}
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                  {lbl('اسم الدور (بالعربية) *', 'Role Name (AR) *')}
                </label>
                <span className="text-[10px] font-mono tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  {(newRoleDraft.nameAr || '').length}/64
                </span>
              </div>
              <input
                type="text"
                maxLength={64}
                value={newRoleDraft.nameAr}
                onChange={(e) => setNewRoleDraft((prev) => ({ ...prev, nameAr: e.target.value }))}
                placeholder={lbl('مثال: مشرف ترحيل جوي', 'e.g., Chief Flight Dispatcher')}
                className="w-full px-3 py-2 rounded-lg border text-xs outline-none focus:ring-1 focus:ring-sky-500"
                style={{
                  backgroundColor: 'var(--bg-app)',
                  borderColor: 'var(--border-default)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                  {lbl('معرّف الدور الإنجليزي (Key) *', 'Role Key (EN) *')}
                </label>
                <span className="text-[10px] font-mono tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  {cleanNewKey.length}/64
                </span>
              </div>
              <input
                type="text"
                dir="ltr"
                maxLength={64}
                value={newRoleDraft.name}
                onChange={(e) =>
                  setNewRoleDraft((prev) => ({
                    ...prev,
                    name: e.target.value.toLowerCase().replace(/\s+/g, '_'),
                  }))
                }
                placeholder="e.g., chief_dispatcher"
                className="w-full px-3 py-2 rounded-lg border text-xs font-mono outline-none focus:ring-1 focus:ring-sky-500"
                style={{
                  backgroundColor: 'var(--bg-app)',
                  borderColor: dupNewRole ? '#ef4444' : 'var(--border-default)',
                  color: 'var(--text-primary)',
                }}
              />
              {dupNewRole && (
                <p className="text-[10.5px] font-bold text-rose-600 dark:text-rose-400">
                  {lbl('هذا المعرّف مستخدم بالفعل', 'Role key already exists')}
                </p>
              )}
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold block" style={{ color: 'var(--text-primary)' }}>
                {lbl('حالة التفعيل', 'Active Status')}
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setNewRoleDraft((prev) => ({ ...prev, active: true }))}
                  className={`py-2 px-2.5 rounded-lg border text-xs font-bold flex items-center justify-center gap-1 cursor-pointer ${
                    newRoleDraft.active !== false
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'opacity-75'
                  }`}
                  style={
                    newRoleDraft.active === false
                      ? {
                          backgroundColor: 'var(--bg-app)',
                          borderColor: 'var(--border-default)',
                          color: 'var(--text-muted)',
                        }
                      : undefined
                  }
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{lbl('نشط', 'Active')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setNewRoleDraft((prev) => ({ ...prev, active: false }))}
                  className={`py-2 px-2.5 rounded-lg border text-xs font-bold flex items-center justify-center gap-1 cursor-pointer ${
                    newRoleDraft.active === false
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'opacity-75'
                  }`}
                  style={
                    newRoleDraft.active !== false
                      ? {
                          backgroundColor: 'var(--bg-app)',
                          borderColor: 'var(--border-default)',
                          color: 'var(--text-muted)',
                        }
                      : undefined
                  }
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>{lbl('معطل', 'Inactive')}</span>
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold block" style={{ color: 'var(--text-primary)' }}>
                {lbl('ملخص الواجهات المفعّلة', 'Interfaces Summary')}
              </label>
              <div
                className="px-3 py-2 rounded-lg border text-xs font-mono tabular-nums flex items-center justify-between"
                style={{
                  backgroundColor: 'var(--bg-app)',
                  borderColor: 'var(--border-default)',
                  color: 'var(--text-primary)',
                }}
              >
                <span className="font-bold">{newRoleStats.granted}/{newRoleStats.total}</span>
                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {newRoleStats.hasDesktop ? 'PC ON' : 'PC OFF'} · {newRoleStats.hasPortal ? 'Portal ON' : 'Portal OFF'}
                </span>
              </div>
            </div>

            <div className="md:col-span-2 xl:col-span-4 space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                  {lbl('الوصف التفصيلي ومهام الدور', 'Role Description & Responsibilities')}
                </label>
                <span className="text-[10px] font-mono tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  {(newRoleDraft.description || '').length}/256
                </span>
              </div>
              <textarea
                rows={2}
                maxLength={256}
                value={newRoleDraft.description}
                onChange={(e) => setNewRoleDraft((prev) => ({ ...prev, description: e.target.value }))}
                placeholder={lbl(
                  'أدخل تفاصيل ومسؤوليات هذا الدور ونطاق وصوله للعمليات والتقارير...',
                  'Enter role responsibilities, operational scope, and access notes...'
                )}
                className="w-full px-3 py-2 rounded-lg border text-xs outline-none focus:ring-1 focus:ring-sky-500 resize-y"
                style={{
                  backgroundColor: 'var(--bg-app)',
                  borderColor: 'var(--border-default)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>
          </div>
        </section>

        {/* Dual-Interface Switches + Crew Portal Icon Selector */}
        <section className="rounded-xl p-3.5 space-y-3" style={cardStyle}>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
            <div
              className="rounded-xl border p-3.5 flex items-center justify-between gap-3"
              style={{
                backgroundColor: newRoleStats.hasDesktop ? 'rgba(14, 165, 233, 0.06)' : 'var(--bg-app)',
                borderColor: newRoleStats.hasDesktop ? '#0ea5e9' : 'var(--border-default)',
              }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: newRoleStats.hasDesktop ? '#0ea5e9' : 'var(--bg-card)',
                    color: newRoleStats.hasDesktop ? 'white' : 'var(--text-muted)',
                  }}
                >
                  <Monitor className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                    <span>{lbl('واجهة الكمبيوتر (النظام العادي)', 'Desktop Standard Interface')}</span>
                    <span className="text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-600 dark:text-sky-300">
                      {isNewAll ? 'ALL' : newRoleStats.desktopCount}
                    </span>
                  </div>
                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {lbl('تفعيل أقسام وشاشات الكمبيوتر الكاملة', 'Enable full desktop operations & dashboards')}
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={isNewAll}
                onClick={toggleNewRoleDesktop}
                className="relative w-11 h-6 rounded-full transition-all shrink-0 disabled:opacity-50 cursor-pointer"
                style={{ backgroundColor: newRoleStats.hasDesktop ? '#0ea5e9' : 'var(--border-default)' }}
              >
                <span
                  className="absolute top-0.5 left-0 w-5 h-5 bg-white rounded-full shadow-sm transition-transform"
                  style={{ transform: newRoleStats.hasDesktop ? 'translateX(22px)' : 'translateX(2px)' }}
                />
              </button>
            </div>

            <div
              className="rounded-xl border p-3.5 space-y-2"
              style={{
                backgroundColor: newRoleStats.hasPortal ? 'rgba(16, 185, 129, 0.06)' : 'var(--bg-app)',
                borderColor: newRoleStats.hasPortal ? '#10b981' : 'var(--border-default)',
              }}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: newRoleStats.hasPortal ? '#10b981' : 'var(--bg-card)',
                      color: newRoleStats.hasPortal ? 'white' : 'var(--text-muted)',
                    }}
                  >
                    <Smartphone className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                      <span>{lbl('واجهة الهاتف (كرو بورتال)', 'Mobile Crew Portal')}</span>
                      <span className="text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
                        {newRoleStats.portalCount}/{newRoleStats.portalTotal}
                      </span>
                    </div>
                    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {lbl('تفعيل بوابة الهاتف وتحديد أيقوناتها', 'Enable mobile crew portal icons')}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isNewAll}
                  onClick={toggleNewRolePortal}
                  className="relative w-11 h-6 rounded-full transition-all shrink-0 disabled:opacity-50 cursor-pointer"
                  style={{ backgroundColor: newRoleStats.hasPortal ? '#10b981' : 'var(--border-default)' }}
                >
                  <span
                    className="absolute top-0.5 left-0 w-5 h-5 bg-white rounded-full shadow-sm transition-transform"
                    style={{ transform: newRoleStats.hasPortal ? 'translateX(22px)' : 'translateX(2px)' }}
                  />
                </button>
              </div>

              {!isNewAll && (
                <div className="flex flex-wrap gap-1.5 pt-2 border-t" style={{ borderColor: 'var(--border-default)' }}>
                  <button
                    type="button"
                    onClick={() => applyNewRolePortalPreset('basic')}
                    className="px-2 py-0.5 rounded border text-[10.5px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 cursor-pointer"
                  >
                    {lbl('الأساسية للطاقم', 'Basic Crew')}
                  </button>
                  <button
                    type="button"
                    onClick={() => applyNewRolePortalPreset('all')}
                    className="px-2 py-0.5 rounded border text-[10.5px] font-bold bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/30 cursor-pointer"
                  >
                    {lbl('كل الأيقونات', 'All Icons')}
                  </button>
                  <button
                    type="button"
                    onClick={() => applyNewRolePortalPreset('none')}
                    className="px-2 py-0.5 rounded border text-[10.5px] font-bold text-rose-600 dark:text-rose-300 border-rose-500/30 bg-rose-500/10 cursor-pointer"
                  >
                    {lbl('إيقاف', 'Disable')}
                  </button>
                </div>
              )}
            </div>
          </div>

          {(newRoleStats.hasPortal || isNewAll) && (
            <div className="rounded-xl border p-3" style={{ backgroundColor: 'var(--bg-app)', borderColor: 'var(--border-default)' }}>
              <div className="text-xs font-bold mb-2 flex items-center justify-between" style={{ color: 'var(--text-primary)' }}>
                <span>{lbl('أيقونات واجهة الهاتف (Crew Portal):', 'Mobile Portal Icon Access:')}</span>
                <span className="font-mono tabular-nums text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {newRoleStats.portalCount}/{newRoleStats.portalTotal}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-1.5">
                {(ALL_PERMISSIONS.portal?.perms || []).map((p) => {
                  const checked = isNewAll || safeArray(newRoleDraft.perms).includes(p.key);
                  return (
                    <label
                      key={p.key}
                      className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer"
                      style={{
                        backgroundColor: checked ? 'rgba(16, 185, 129, 0.1)' : 'var(--bg-card)',
                        borderColor: checked ? '#10b981' : 'var(--border-default)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={isNewAll}
                        onChange={() => toggleNewRolePortalIcon(p.key)}
                        className="w-3.5 h-3.5 accent-emerald-600 shrink-0"
                      />
                      <span className="flex-1 text-[11px] font-medium truncate">{lbl(p.ar, p.en)}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Full-Page Permissions Matrix Selector */}
        <section className="rounded-xl p-3.5 space-y-2.5" style={cardStyle}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                {lbl('تحديد الصلاحيات التفصيلية للدور الجديد (صفحة كاملة)', 'Assign Granular Permissions (Full Page)')}
              </h3>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {lbl('كل وحدات النظام معروضة بالكامل بدون نافذة منبثقة', 'All system modules displayed across full page')}
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums font-bold text-sky-600 dark:text-sky-400">
              {newRoleStats.granted} / {newRoleStats.total}
            </span>
          </div>

          {isNewAll ? (
            <div className="p-6 rounded-xl text-center space-y-2 bg-rose-500/10 border border-rose-500">
              <Shield className="w-8 h-8 mx-auto text-rose-600" />
              <div className="text-sm font-bold text-rose-700 dark:text-rose-300">
                {lbl('تم منح كافة صلاحيات النظام (*)', 'Full System Access Granted (*)')}
              </div>
            </div>
          ) : (
            <PermissionsMatrix
              fullPage
              value={newRoleDraft.perms}
              onChange={(v) => setNewRoleDraft((prev) => ({ ...prev, perms: v }))}
            />
          )}
        </section>
      </div>
    );
  }

  /* ═══════════════════════════════════════════════════════════
   * FULL-PAGE ROLE INFORMATION & METADATA WORKSPACE
   * ═══════════════════════════════════════════════════════════ */
  if (viewMode === 'role_info' && activeRole) {
    const qInfo = infoSearch.trim().toLowerCase();
    const infoDomains = PERMISSION_DOMAINS.map((dom) => {
      const modules = [];
      let domTotal = 0;
      let domGranted = 0;

      dom.groups.forEach((gk) => {
        const g = permissionsMap[gk];
        if (!g) return;
        domTotal += g.perms.length;
        domGranted += isSuperRole
          ? g.perms.length
          : g.perms.filter((p) => draftPerms.includes(p.key)).length;

        const perms = g.perms.filter((p) => {
          const isGranted = isSuperRole || draftPerms.includes(p.key);
          const isRead = isReadPermissionKey(p.key);
          if (infoFilter === 'granted' && !isGranted) return false;
          if (infoFilter === 'missing' && isGranted) return false;
          if (infoFilter === 'read' && !isRead) return false;
          if (infoFilter === 'write' && isRead) return false;
          if (!qInfo) return true;
          return (
            p.key.toLowerCase().includes(qInfo) ||
            (p.ar || '').toLowerCase().includes(qInfo) ||
            (p.en || '').toLowerCase().includes(qInfo) ||
            (g.label_ar || '').toLowerCase().includes(qInfo) ||
            (g.label_en || '').toLowerCase().includes(qInfo)
          );
        });
        if (perms.length > 0) modules.push({ gk, g, perms });
      });
      return { ...dom, modules, domTotal, domGranted };
    }).filter((d) => d.modules.length > 0);

    return (
      <div className="w-full flex-1 flex flex-col gap-3 fade-in">
        {/* Top Action Bar */}
        <div className="rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5" style={cardStyle}>
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setViewMode('matrix')}
              className="px-2.5 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 hover:opacity-85 whitespace-nowrap shrink-0 cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-app)',
                borderColor: 'var(--border-default)',
                color: 'var(--text-primary)',
              }}
            >
              <BackArrow className="w-3.5 h-3.5" />
              <span>{lbl('تعديل في المصفوفة', 'Edit in ACL Matrix')}</span>
            </button>

            <div className="w-9 h-9 rounded-lg flex items-center justify-center text-white shrink-0" style={{ background: 'var(--brand-gradient)' }}>
              <Info className="w-4 h-4" />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  {lbl(activeRole.nameAr || activeRole.name, activeRole.labelEn || activeRole.name)}
                </h2>
                <span className="text-xs font-mono" style={{ color: 'var(--text-muted)' }}>
                  {activeRole.name}
                </span>
                <span style={{ color: 'var(--text-muted)' }}>·</span>
                <span className={`text-xs font-bold ${activeRole.active !== false ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}`}>
                  {activeRole.active !== false ? lbl('نشط', 'Active') : lbl('معطل', 'Inactive')}
                </span>
              </div>
              <p className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
                {lbl('عرض كامل لمعلومات الدور، المستخدمين، وتفاصيل الصلاحيات في صفحة واحدة', 'Full-page role profile, assigned users, and permission breakdown')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {canManagePerms && (
              <>
                <button
                  type="button"
                  onClick={() => openCreateRolePage(activeRole)}
                  className="px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 hover:opacity-85 whitespace-nowrap shrink-0 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-app)',
                    borderColor: 'var(--border-default)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{lbl('نسخ كدور جديد', 'Clone as New')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => openCreateRolePage()}
                  className="px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 hover:opacity-85 whitespace-nowrap shrink-0 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-app)',
                    borderColor: 'var(--border-default)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{lbl('إضافة دور جديد', 'Add Role')}</span>
                </button>
                {activeRole.name !== 'superAdmin' && (
                  <button
                    type="button"
                    onClick={handleSaveRoleInfoMetadata}
                    disabled={saving}
                    className="px-3.5 py-1.5 rounded-lg text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    style={{ background: 'var(--brand-gradient)' }}
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{saving ? '…' : lbl('حفظ بيانات الدور', 'Save Metadata')}</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Full-Page KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-2.5">
          <div className="rounded-xl p-3" style={cardStyle}>
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>{lbl('إجمالي الصلاحيات', 'Total Granted')}</div>
            <div className="text-xl font-extrabold font-mono tabular-nums mt-1 text-sky-600 dark:text-sky-400">
              {activePermsCount} / {allTotalPermsCount}
            </div>
          </div>
          <div className="rounded-xl p-3" style={cardStyle}>
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>{lbl('واجهة الكمبيوتر (PC)', 'Desktop Standard')}</div>
            <div className="text-xl font-extrabold font-mono tabular-nums mt-1" style={{ color: 'var(--text-primary)' }}>
              {activeRoleStats.isAll ? 'ALL' : activeRoleStats.desktopCount}
            </div>
          </div>
          <div className="rounded-xl p-3" style={cardStyle}>
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>{lbl('بوابة الطاقم (Mobile)', 'Crew Portal')}</div>
            <div className="text-xl font-extrabold font-mono tabular-nums mt-1 text-emerald-600 dark:text-emerald-400">
              {activeRoleStats.portalCount} / {activeRoleStats.portalTotal}
            </div>
          </div>
          <div className="rounded-xl p-3" style={cardStyle}>
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>{lbl('قراءة / تعديل (R / W)', 'Read / Write')}</div>
            <div className="text-xl font-extrabold font-mono tabular-nums mt-1" style={{ color: 'var(--text-primary)' }}>
              R {activeRoleStats.readCount} / W {activeRoleStats.writeCount}
            </div>
          </div>
          <div className="rounded-xl p-3" style={cardStyle}>
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>{lbl('المستخدمون المرتبطون', 'Assigned Users')}</div>
            <div className="text-xl font-extrabold font-mono tabular-nums mt-1 text-indigo-600 dark:text-indigo-400">
              {activeAssignedUsers.length}
            </div>
          </div>
        </div>

        {/* Full Role Details Editor/Viewer */}
        <section className="rounded-xl p-3.5 space-y-3" style={cardStyle}>
          <h3 className="text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
            {lbl('البيانات التعريفية للدور', 'Role Identity & Configuration')}
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                {lbl('الاسم بالعربية', 'Arabic Name')}
              </label>
              <input
                type="text"
                maxLength={64}
                disabled={!canManagePerms || activeRole.name === 'superAdmin'}
                value={infoDraft.nameAr}
                onChange={(e) => setInfoDraft((p) => ({ ...p, nameAr: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border text-xs outline-none disabled:opacity-60"
                style={{
                  backgroundColor: 'var(--bg-app)',
                  borderColor: 'var(--border-default)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                {lbl('معرّف الدور (EN)', 'Role Key (EN)')}
              </label>
              <input
                type="text"
                disabled
                dir="ltr"
                value={infoDraft.name}
                className="w-full px-3 py-2 rounded-lg border text-xs font-mono opacity-75"
                style={{
                  backgroundColor: 'var(--bg-app)',
                  borderColor: 'var(--border-default)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                {lbl('الحالة', 'Status')}
              </label>
              <select
                disabled={!canManagePerms || activeRole.name === 'superAdmin'}
                value={String(infoDraft.active !== false)}
                onChange={(e) => setInfoDraft((p) => ({ ...p, active: e.target.value === 'true' }))}
                className="w-full px-3 py-2 rounded-lg border text-xs font-bold outline-none disabled:opacity-60"
                style={{
                  backgroundColor: 'var(--bg-app)',
                  borderColor: 'var(--border-default)',
                  color: 'var(--text-primary)',
                }}
              >
                <option value="true">{lbl('نشط ومفعل', 'Active')}</option>
                <option value="false">{lbl('معطل', 'Inactive')}</option>
              </select>
            </div>

            <div className="md:col-span-3 space-y-1">
              <label className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                {lbl('الوصف التفصيلي', 'Description')}
              </label>
              <textarea
                rows={2}
                maxLength={256}
                disabled={!canManagePerms || activeRole.name === 'superAdmin'}
                value={infoDraft.description}
                onChange={(e) => setInfoDraft((p) => ({ ...p, description: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border text-xs outline-none disabled:opacity-60"
                style={{
                  backgroundColor: 'var(--bg-app)',
                  borderColor: 'var(--border-default)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>
          </div>
        </section>

        {/* Assigned Users Full Section */}
        <section className="rounded-xl p-3.5 space-y-2" style={cardStyle}>
          <h3 className="text-xs font-extrabold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
            <Users className="w-4 h-4 text-indigo-500" />
            <span>{lbl(`المستخدمون الحاملون لهذا الدور (${activeAssignedUsers.length})`, `Users Assigned (${activeAssignedUsers.length})`)}</span>
          </h3>
          {activeAssignedUsers.length === 0 ? (
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {lbl('لا يوجد مستخدمون معينون على هذا الدور حالياً.', 'No users currently assigned to this role.')}
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              {activeAssignedUsers.map((u) => (
                <div
                  key={u.id || u.username}
                  className="rounded-lg border px-3 py-2 flex items-center justify-between gap-2"
                  style={{ backgroundColor: 'var(--bg-app)', borderColor: 'var(--border-default)' }}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>{u.name || u.username}</div>
                    <div className="text-[10.5px] font-mono truncate" style={{ color: 'var(--text-muted)' }}>{u.username || u.email || '—'}</div>
                  </div>
                  <span className={`text-[10.5px] font-bold shrink-0 ${u.active !== false ? 'text-emerald-600' : 'text-rose-500'}`}>
                    {u.active !== false ? lbl('نشط', 'Active') : lbl('معطل', 'Off')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Full-Page Domains & Permissions Summary */}
        <section className="rounded-xl p-3.5 space-y-3" style={cardStyle}>
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: 'var(--border-default)' }}>
            <h3 className="text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
              {lbl('تفاصيل الصلاحيات الموزعة على الأقسام', 'Full Domain-by-Domain Permissions Report')}
            </h3>
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="relative w-48 sm:w-60">
                <Search className="w-3.5 h-3.5 absolute start-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  value={infoSearch}
                  onChange={(e) => setInfoSearch(e.target.value)}
                  placeholder={lbl('بحث في الصلاحيات...', 'Search permissions...')}
                  className="w-full ps-8 pe-6 py-1 rounded-lg border text-xs outline-none"
                  style={{
                    backgroundColor: 'var(--bg-app)',
                    borderColor: 'var(--border-default)',
                    color: 'var(--text-primary)',
                  }}
                />
                {infoSearch && (
                  <button
                    type="button"
                    onClick={() => setInfoSearch('')}
                    className="absolute end-2 top-1/2 -translate-y-1/2 text-slate-400 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <select
                value={infoFilter}
                onChange={(e) => setInfoFilter(e.target.value)}
                className="px-2.5 py-1 rounded-lg border text-xs font-bold outline-none"
                style={{
                  backgroundColor: 'var(--bg-app)',
                  borderColor: 'var(--border-default)',
                  color: 'var(--text-primary)',
                }}
              >
                <option value="granted">{lbl('الممنوحة فقط ✓', 'Granted Only ✓')}</option>
                <option value="all">{lbl('الكل', 'All')}</option>
                <option value="missing">{lbl('غير الممنوحة ✕', 'Missing ✕')}</option>
                <option value="read">{lbl('قراءة فقط (R)', 'Read Only (R)')}</option>
                <option value="write">{lbl('كتابة وتعديل (W)', 'Write (W)')}</option>
              </select>
            </div>
          </div>

          <div className="space-y-4">
            {infoDomains.map((dom) => (
              <div key={dom.id} className="space-y-2">
                <div className="flex items-center justify-between px-2.5 py-1 rounded-lg bg-black/5 dark:bg-white/5 text-xs font-extrabold">
                  <span style={{ color: 'var(--text-primary)' }}>{lbl(dom.label_ar, dom.label_en)}</span>
                  <span className="font-mono tabular-nums text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {dom.domGranted}/{dom.domTotal}
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
                  {dom.modules.map(({ gk, g, perms }) => (
                    <div
                      key={gk}
                      className="rounded-lg border p-2.5 space-y-1.5"
                      style={{ backgroundColor: 'var(--bg-app)', borderColor: 'var(--border-default)' }}
                    >
                      <div className="flex items-center justify-between gap-2 pb-1.5 border-b font-bold text-xs" style={{ borderColor: 'var(--border-default)', color: 'var(--text-primary)' }}>
                        <span className="truncate">{g.icon} {lbl(g.label_ar, g.label_en)}</span>
                        <span className="text-[10px] font-mono tabular-nums" style={{ color: 'var(--text-muted)' }}>{perms.length}</span>
                      </div>
                      <div className="space-y-1">
                        {perms.map((p) => {
                          const granted = isSuperRole || draftPerms.includes(p.key);
                          const isRead = isReadPermissionKey(p.key);
                          return (
                            <div
                              key={p.key}
                              className="flex items-center justify-between gap-2 px-2 py-1 rounded border text-[11px]"
                              style={{
                                backgroundColor: granted ? 'var(--bg-card)' : 'transparent',
                                borderColor: granted ? 'var(--border-default)' : 'transparent',
                                opacity: granted ? 1 : 0.6,
                              }}
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                {granted ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" /> : <XCircle className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                                <div className="min-w-0 leading-tight">
                                  <div className="font-semibold truncate" style={{ color: 'var(--text-primary)' }}>{lbl(p.ar, p.en)}</div>
                                  <div className="text-[9.5px] font-mono truncate opacity-65" style={{ color: 'var(--text-muted)' }}>{p.key}</div>
                                </div>
                              </div>
                              <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold shrink-0 ${isRead ? 'bg-emerald-500/15 text-emerald-600' : 'bg-sky-500/15 text-sky-600'}`}>
                                {isRead ? 'R' : 'W'}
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
        </section>
      </div>
    );
  }

  return (
    <div className="w-full space-y-2.5 fade-in">
      {/* ═══ Compact Command Header ═══ */}
      <div
        className="rounded-xl px-3 py-2 text-white flex flex-wrap items-center justify-between gap-2"
        style={{ background: 'var(--brand-gradient)' }}
      >
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-white/20 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold leading-tight">
              {lbl('مصفوفة الصلاحيات التفصيلية المنظّمة حسب الأقسام (ACL)', 'Organized Domain-Grouped Permissions Matrix (ACL)')}
            </h3>
            <p className="text-[10.5px] opacity-85">
              {lbl(
                `${Object.keys(permissionsMap).length} وحدة و ${allTotalPermsCount} صلاحية مصنفة في ${PERMISSION_DOMAINS.length} نطاقات رئيسية`,
                `${Object.keys(permissionsMap).length} modules & ${allTotalPermsCount} permissions across ${PERMISSION_DOMAINS.length} domains`
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {!firebaseUser && (
            <button
              type="button"
              onClick={handleConnectGoogle}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white text-slate-900 text-[11px] font-bold shadow hover:opacity-95 transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              {lbl('ربط الحساب السحابي', 'Connect Cloud')}
            </button>
          )}

          {canManagePerms && (
            <button
              type="button"
              onClick={() => openCreateRolePage()}
              className="px-2.5 py-1 rounded-lg bg-white text-slate-900 hover:bg-slate-100 text-[11px] font-extrabold flex items-center gap-1 shadow transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{lbl('إضافة دور جديد', 'Add New Role')}</span>
            </button>
          )}

          {canManagePerms && activeRole && activeRole.name !== 'superAdmin' && (
            <button
              type="button"
              onClick={handleSaveRole}
              disabled={saving}
              className="px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-[11px] font-bold flex items-center gap-1 shadow transition disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {firebaseUser ? (
                <Cloud className="w-3.5 h-3.5" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              {saving ? '…' : lbl('حفظ الصلاحيات', 'Save Permissions')}
            </button>
          )}
        </div>
      </div>

      {/* ═══ Role Selector Strip + Active Role Full Details Bar ═══ */}
      <div className="p-2.5 rounded-xl space-y-2" style={cardStyle}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1">
            {unifiedRoles.map((r) => {
              const selected =
                activeRole?.name.toLowerCase() === r.name.toLowerCase();
              const isAll = r.name === 'superAdmin' || safeArray(r.perms).includes('*');
              const count = isAll ? 'ALL' : safeArray(r.perms).length;
              return (
                <button
                  key={r.name}
                  type="button"
                  onClick={() => setSelectedRoleKey(r.name)}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer"
                  style={
                    selected
                      ? {
                          background: 'var(--brand-gradient)',
                          color: 'white',
                          boxShadow: 'var(--shadow-sm)',
                        }
                      : {
                          backgroundColor: 'var(--bg-app)',
                          color: 'var(--text-primary)',
                          border: '1px solid var(--border-default)',
                        }
                  }
                >
                  <Key className="w-3 h-3 opacity-80" />
                  <span>{lbl(r.nameAr || r.name, r.labelEn || r.name)}</span>
                  <span
                    className="px-1 py-0.2 rounded text-[9.5px] font-mono tabular-nums"
                    style={{
                      backgroundColor: selected
                        ? 'rgba(255,255,255,0.22)'
                        : 'var(--bg-card)',
                      color: selected ? '#fff' : 'var(--text-muted)',
                    }}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {activeRole && (
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                {activePermsCount} / {allTotalPermsCount}
              </span>
              <span style={{ color: 'var(--text-muted)' }}>·</span>
              <button
                type="button"
                onClick={() => setViewMode('role_info')}
                className="px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 hover:opacity-85 whitespace-nowrap shrink-0 cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-app)',
                  borderColor: 'var(--border-default)',
                  color: 'var(--text-primary)',
                }}
              >
                <Info className="w-3.5 h-3.5 text-sky-500" />
                <span>{lbl('عرض تفاصيل الدور كاملة', 'View Full Role Info')}</span>
              </button>
            </div>
          )}
        </div>

        {/* Active Role Quick Summary Row */}
        {activeRole && (
          <div
            className="px-2.5 py-1.5 rounded-lg border flex flex-wrap items-center justify-between gap-2 text-[11px]"
            style={{
              backgroundColor: 'var(--bg-app)',
              borderColor: 'var(--border-default)',
              color: 'var(--text-muted)',
            }}
          >
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                {lbl(activeRole.nameAr || activeRole.name, activeRole.labelEn || activeRole.name)}
              </span>
              <span className="font-mono">({activeRole.name})</span>
              {activeRole.description && (
                <>
                  <span>·</span>
                  <span className="truncate max-w-xl">{activeRole.description}</span>
                </>
              )}
            </div>
            <div className="flex items-center gap-2 font-mono tabular-nums shrink-0">
              <span>PC {activeRoleStats.isAll ? 'ALL' : activeRoleStats.desktopCount}</span>
              <span>·</span>
              <span>Portal {activeRoleStats.portalCount}/{activeRoleStats.portalTotal}</span>
              <span>·</span>
              <span>{activeAssignedUsers.length} {lbl('مستخدم', 'users')}</span>
            </div>
          </div>
        )}

        {/* ═══ Domain Filter Tabs + Search + Read/Write Filter + Expand/Collapse ═══ */}
        <div
          className="pt-1.5 border-t flex flex-wrap items-center justify-between gap-1.5"
          style={{ borderColor: 'var(--border-default)' }}
        >
          {/* Domain Selector Tabs */}
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => setSelectedDomain('all')}
              className={`px-2 py-0.5 rounded-md text-[10.5px] font-bold transition flex items-center gap-1 cursor-pointer ${
                selectedDomain === 'all'
                  ? 'bg-slate-900 text-white dark:bg-sky-500 dark:text-slate-950'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              <FolderTree className="w-3 h-3" />
              <span>{lbl('كل النطاقات', 'All Domains')}</span>
            </button>
            {domainSections.map((dom) => {
              const isSel = selectedDomain === dom.id;
              return (
                <button
                  key={dom.id}
                  type="button"
                  onClick={() => setSelectedDomain(dom.id)}
                  className={`px-2 py-0.5 rounded-md text-[10.5px] font-bold transition flex items-center gap-1 cursor-pointer ${
                    isSel
                      ? 'bg-slate-900 text-white dark:bg-sky-500 dark:text-slate-950 shadow-2xs'
                      : 'bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <span>{lbl(dom.label_ar, dom.label_en)}</span>
                  <span
                    className={`text-[9px] px-1 rounded font-mono tabular-nums ${
                      isSel
                        ? 'bg-white/20 text-white dark:bg-black/20 dark:text-slate-950'
                        : 'bg-black/10 dark:bg-white/10 opacity-80'
                    }`}
                  >
                    {dom.grantedPermsInDomain}/{dom.totalPermsInDomain}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search + Access Type + Expand/Collapse */}
          <div className="flex flex-wrap items-center gap-1">
            <div className="relative w-40 sm:w-48">
              <Search className="w-3 h-3 absolute start-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={lbl('بحث في الصلاحيات...', 'Search permissions...')}
                className="w-full ps-7 pe-6 py-0.5 rounded-md border text-[10.5px] outline-none"
                style={{
                  backgroundColor: 'var(--bg-app)',
                  borderColor: 'var(--border-default)',
                  color: 'var(--text-primary)',
                }}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute end-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <select
              value={accessFilter}
              onChange={(e) => setAccessFilter(e.target.value)}
              className="px-2 py-0.5 rounded-md border text-[10.5px] font-bold outline-none"
              style={{
                backgroundColor: 'var(--bg-app)',
                borderColor: 'var(--border-default)',
                color: 'var(--text-primary)',
              }}
            >
              <option value="all">{lbl('كل الحالات', 'All States')}</option>
              <option value="granted">{lbl('الممنوحة فقط ✓', 'Granted Only ✓')}</option>
              <option value="missing">{lbl('غير الممنوحة ✕', 'Not Granted ✕')}</option>
              <option value="read">{lbl('قراءة فقط (R)', 'Read Only (R)')}</option>
              <option value="write">{lbl('كتابة وتعديل (W)', 'Write / Edit (W)')}</option>
            </select>

            <button
              type="button"
              onClick={expandAllVisible}
              className="px-2 py-0.5 rounded-md border text-[10.5px] font-bold flex items-center gap-1 hover:opacity-80 cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-app)',
                borderColor: 'var(--border-default)',
                color: 'var(--text-primary)',
              }}
              title={lbl('توسيع الكل', 'Expand All')}
            >
              <ChevronsUpDown className="w-3 h-3" />
              <span>{lbl('توسيع', 'Expand')}</span>
            </button>
            <button
              type="button"
              onClick={collapseAllVisible}
              className="px-2 py-0.5 rounded-md border text-[10.5px] font-bold flex items-center gap-1 hover:opacity-80 cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-app)',
                borderColor: 'var(--border-default)',
                color: 'var(--text-muted)',
              }}
              title={lbl('طي الكل', 'Collapse All')}
            >
              <span>{lbl('طي', 'Collapse')}</span>
            </button>
          </div>
        </div>
      </div>

      {activeRole?.name === 'superAdmin' && (
        <div className="px-2.5 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-[11px] font-semibold">
          {lbl(
            'يمتلك دور المدير العام (Super Admin) كافة صلاحيات القراءة والكتابة في جميع النطاقات بشكل دائم.',
            'Super Admin permanently holds full Read & Write access across all system domains.'
          )}
        </div>
      )}

      {/* ═══ Detailed Domain Sections (Full-Width Organized Cards) ═══ */}
      <div className="space-y-2">
        {visibleDomains.length === 0 ? (
          <div className="p-4 rounded-xl text-center text-xs" style={{ ...cardStyle, color: 'var(--text-muted)' }}>
            {lbl('لا توجد صلاحيات مطابقة لمرشحات البحث الحالية.', 'No permissions match the current search or filter.')}
          </div>
        ) : (
          visibleDomains.map((dom) => {
            const badgeCls = DOMAIN_COLOR_CLASSES[dom.color] || DOMAIN_COLOR_CLASSES.indigo;
            return (
              <section
                key={dom.id}
                className="rounded-xl p-2 space-y-1.5"
                style={cardStyle}
              >
                {/* Domain Banner Row */}
                <div
                  className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b"
                  style={{ borderColor: 'var(--border-default)' }}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className={`px-2 py-0.5 rounded-md text-[10.5px] font-extrabold border ${badgeCls}`}>
                      {lbl(dom.label_ar, dom.label_en)}
                    </span>
                    <span className="text-[10.5px] truncate hidden sm:inline" style={{ color: 'var(--text-muted)' }}>
                      {lbl(dom.desc_ar, dom.desc_en)}
                    </span>
                    <span className="text-[9.5px] font-mono tabular-nums font-bold px-1.5 py-0.2 rounded bg-black/5 dark:bg-white/5">
                      {dom.grantedPermsInDomain}/{dom.totalPermsInDomain}
                    </span>
                  </div>

                  {canManagePerms && activeRole?.name !== 'superAdmin' && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleDomainBulkAction(dom, 'all')}
                        className="px-2 py-0.5 rounded border text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/30 hover:bg-emerald-500/20 flex items-center gap-1 cursor-pointer"
                      >
                        <CheckSquare className="w-3 h-3" />
                        <span>{lbl('منح النطاق بالكامل', 'Grant Domain')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDomainBulkAction(dom, 'readonly')}
                        className="px-2 py-0.5 rounded border text-[10px] font-bold text-sky-700 dark:text-sky-300 bg-sky-500/10 border-sky-500/30 hover:bg-sky-500/20 flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3 h-3" />
                        <span>{lbl('قراءة فقط', 'Read Only')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDomainBulkAction(dom, 'clear')}
                        className="px-2 py-0.5 rounded border text-[10px] font-bold text-rose-700 dark:text-rose-300 bg-rose-500/10 border-rose-500/30 hover:bg-rose-500/20 flex items-center gap-1 cursor-pointer"
                      >
                        <Square className="w-3 h-3" />
                        <span>{lbl('إلغاء الكل', 'Clear')}</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Modules Grid Inside Domain (Full-Width Multi-Column) */}
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
                  {dom.modules.map(({ moduleKey, group, filteredPerms, allKeys }) => {
                    const readKeys = allKeys.filter(isReadPermissionKey);
                    const writeKeys = allKeys.filter((k) => !isReadPermissionKey(k));
                    const hasAllRead =
                      readKeys.length > 0 &&
                      (isSuperRole || readKeys.every((k) => draftPerms.includes(k)));
                    const hasAllWrite =
                      writeKeys.length > 0 &&
                      (isSuperRole || writeKeys.every((k) => draftPerms.includes(k)));
                    const isOpen = !collapsedModules[moduleKey];
                    const grantedInGroup = isSuperRole
                      ? allKeys.length
                      : allKeys.filter((k) => draftPerms.includes(k)).length;

                    return (
                      <div
                        key={moduleKey}
                        className="p-1.5 rounded-lg border flex flex-col gap-1"
                        style={{
                          backgroundColor: 'var(--bg-app)',
                          borderColor: 'var(--border-default)',
                        }}
                      >
                        {/* Module Sub-Header */}
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setCollapsedModules((prev) => ({
                                ...prev,
                                [moduleKey]: !prev[moduleKey],
                              }))
                            }
                            className="flex items-center gap-1 text-[11px] font-bold text-start flex-1 min-w-[140px] cursor-pointer"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {isOpen ? (
                              <ChevronDown className="w-3 h-3 shrink-0" />
                            ) : (
                              <ChevronRight className="w-3 h-3 shrink-0" />
                            )}
                            <Layers className="w-3 h-3 text-sky-500 shrink-0" />
                            <span className="truncate">
                              {lbl(group.label_ar, group.label_en)}
                            </span>
                            <span
                              className="text-[9.5px] font-mono tabular-nums px-1 py-0.2 rounded"
                              style={{
                                backgroundColor:
                                  grantedInGroup === allKeys.length
                                    ? 'rgba(16,185,129,0.15)'
                                    : 'var(--bg-card)',
                                color:
                                  grantedInGroup === allKeys.length
                                    ? '#10b981'
                                    : 'var(--text-muted)',
                              }}
                            >
                              {grantedInGroup}/{allKeys.length}
                            </span>
                          </button>

                          <div className="flex items-center gap-1">
                            {readKeys.length > 0 && (
                              <button
                                type="button"
                                disabled={!canManagePerms || activeRole?.name === 'superAdmin'}
                                onClick={() => togglePermList(readKeys, !hasAllRead)}
                                className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9.5px] font-bold border transition disabled:opacity-60 cursor-pointer ${
                                  hasAllRead
                                    ? 'bg-emerald-500/15 border-emerald-500 text-emerald-700 dark:text-emerald-300'
                                    : 'border-[var(--border-default)] text-[var(--text-muted)]'
                                }`}
                              >
                                <Eye className="w-2.5 h-2.5" />
                                {lbl('قراءة', 'R')}
                              </button>
                            )}

                            {writeKeys.length > 0 && (
                              <button
                                type="button"
                                disabled={!canManagePerms || activeRole?.name === 'superAdmin'}
                                onClick={() => togglePermList(writeKeys, !hasAllWrite)}
                                className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9.5px] font-bold border transition disabled:opacity-60 cursor-pointer ${
                                  hasAllWrite
                                    ? 'bg-sky-500/15 border-sky-500 text-sky-700 dark:text-sky-300'
                                    : 'border-[var(--border-default)] text-[var(--text-muted)]'
                                }`}
                              >
                                <Edit3 className="w-2.5 h-2.5" />
                                {lbl('كتابة', 'W')}
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Detailed Granular Checkboxes Visible Inline */}
                        {isOpen && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 pt-1 border-t border-[var(--border-default)]">
                            {filteredPerms.map((p) => {
                              const checked = isSuperRole || draftPerms.includes(p.key);
                              const isRead = isReadPermissionKey(p.key);
                              return (
                                <label
                                  key={p.key}
                                  className="flex items-center gap-1.5 px-1.5 py-1 rounded cursor-pointer text-[10.5px] border transition"
                                  style={{
                                    backgroundColor: checked ? 'var(--bg-card)' : 'transparent',
                                    borderColor: checked
                                      ? isRead
                                        ? 'rgba(16, 185, 129, 0.35)'
                                        : 'rgba(14, 165, 233, 0.35)'
                                      : 'transparent',
                                  }}
                                  title={p.key}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    disabled={!canManagePerms || activeRole?.name === 'superAdmin'}
                                    onChange={() => togglePermList([p.key], !checked)}
                                    className="w-3 h-3 accent-sky-600 shrink-0"
                                  />
                                  <div className="flex-1 min-w-0 leading-tight">
                                    <div
                                      className="font-semibold truncate"
                                      style={{ color: 'var(--text-primary)' }}
                                    >
                                      {lbl(p.ar, p.en)}
                                    </div>
                                    <div
                                      className="text-[8.5px] font-mono truncate opacity-65"
                                      style={{ color: 'var(--text-muted)' }}
                                    >
                                      {p.key}
                                    </div>
                                  </div>
                                  <span
                                    className={`text-[8.5px] px-1 py-0.2 rounded font-bold shrink-0 ${
                                      isRead
                                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                        : 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                                    }`}
                                  >
                                    {isRead ? 'R' : 'W'}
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
              </section>
            );
          })
        )}
      </div>
    </div>
  );
}
