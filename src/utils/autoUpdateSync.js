/* ═══════════════════════════════════════════════════════════
 * AUTOMATIC UPDATE SYNC (System Guide + Role/User Permissions)
 * Runs safely on every app boot whenever the release version,
 * changelog, or permissions catalog changes.
 * - Never silently grants restricted opt-in permissions.
 * - Deduplicates, normalizes, and migrates safe legacy aliases.
 * - Refreshes System Guide metadata cache automatically.
 * ═══════════════════════════════════════════════════════════ */
import {
  getAllPermissionKeys,
  syncRolesList,
  setGlobalRoles,
} from "../config/permissions";
import {
  SYSTEM_GUIDE_VERSION,
  SYSTEM_GUIDE_UPDATED_AT,
  SYSTEM_GUIDE_CHANGELOG,
} from "./systemGuidePdf";
import { readSheetCache, writeSheetCache } from "../api";

export const UPDATE_SIG_KEY = "aeroops.lastSyncedUpdateSig";
export const GUIDE_META_KEY = "aeroops.systemGuideMeta";
export const SYSTEM_UPDATED_EVENT = "aeroops:system-updated";

export function getCurrentReleaseSignature() {
  const permCount = getAllPermissionKeys().length;
  return `${SYSTEM_GUIDE_VERSION}|${SYSTEM_GUIDE_UPDATED_AT}|${SYSTEM_GUIDE_CHANGELOG.length}|${permCount}`;
}

export function buildLiveGuideMeta(syncedAt = new Date().toISOString()) {
  const permKeys = getAllPermissionKeys();
  return {
    version: SYSTEM_GUIDE_VERSION,
    updatedAt: SYSTEM_GUIDE_UPDATED_AT,
    changelogCount: SYSTEM_GUIDE_CHANGELOG.length,
    permissionsCount: permKeys.length,
    latestUpdateAr: SYSTEM_GUIDE_CHANGELOG[0]?.ar || "",
    latestUpdateEn: SYSTEM_GUIDE_CHANGELOG[0]?.en || "",
    signature: getCurrentReleaseSignature(),
    syncedAt,
  };
}

export function getSystemGuideMeta() {
  try {
    const raw = localStorage.getItem(GUIDE_META_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.signature === getCurrentReleaseSignature()) {
        return parsed;
      }
    }
  } catch {}
  return buildLiveGuideMeta();
}

const SENSITIVE_FIELDS = [
  "password",
  "passwordHash",
  "passcode",
  "salt",
  "pin",
  "secret",
  "refreshToken",
];

function normalizeUserSession(userObj) {
  if (!userObj || typeof userObj !== "object") return { user: userObj, changed: false };
  let strippedSensitive = false;
  const baseUser = { ...userObj };
  SENSITIVE_FIELDS.forEach((k) => {
    if (k in baseUser) {
      delete baseUser[k];
      strippedSensitive = true;
    }
  });

  const rawPerms = Array.isArray(baseUser.perms)
    ? baseUser.perms
    : typeof baseUser.perms === "string"
    ? baseUser.perms.split(",").map((s) => s.trim()).filter(Boolean)
    : [];
  const roleLower = String(baseUser.role || "").trim().toLowerCase();
  const isFullAdmin =
    roleLower === "admin" ||
    roleLower === "superadmin" ||
    roleLower === "super_admin" ||
    roleLower === "system_admin" ||
    roleLower === "system admin" ||
    roleLower === "administrator";

  if (isFullAdmin && (rawPerms.length !== 1 || rawPerms[0] !== "*")) {
    return { user: { ...baseUser, perms: ["*"] }, changed: true };
  }

  const seen = new Set();
  const nextPerms = [];
  rawPerms.forEach((p) => {
    const clean = String(p || "").trim();
    if (!clean || seen.has(clean)) return;
    seen.add(clean);
    nextPerms.push(clean);
    if (clean === "portal.ground_services_notify" && !seen.has("notifications.ground_services")) {
      seen.add("notifications.ground_services");
      nextPerms.push("notifications.ground_services");
    }
  });

  const permsChanged =
    !Array.isArray(baseUser.perms) ||
    baseUser.perms.length !== nextPerms.length ||
    baseUser.perms.some((val, i) => val !== nextPerms[i]);

  return permsChanged || strippedSensitive
    ? { user: { ...baseUser, perms: nextPerms }, changed: true }
    : { user: userObj, changed: false };
}

/**
 * Automatically checks if a new app release/update is active,
 * syncs cached Role & User permissions safely, and refreshes
 * System Guide metadata.
 * @param {{ roles?: any[] | null, users?: any[] | null, currentUser?: any | null }} [params]
 */
export function runAutoUpdateSync({ roles = null, users = null, currentUser = null } = {}) {
  const nextSig = getCurrentReleaseSignature();
  let prevSig = "";
  try {
    prevSig = localStorage.getItem(UPDATE_SIG_KEY) || "";
  } catch {}

  const isNewRelease = prevSig !== nextSig;

  const baseRoles = Array.isArray(roles) && roles.length > 0
    ? roles
    : readSheetCache("Roles", []);
  const { roles: syncedRoles, changed: rolesChanged } = syncRolesList(baseRoles);

  if (syncedRoles.length > 0) {
    setGlobalRoles(syncedRoles);
    if (rolesChanged || isNewRelease) {
      try {
        writeSheetCache("Roles", syncedRoles);
      } catch {}
    }
  }

  const baseUsers = Array.isArray(users) && users.length > 0 ? users : null;
  let syncedUsers = baseUsers;
  let usersChanged = false;
  if (baseUsers) {
    syncedUsers = baseUsers.map((u) => {
      const res = normalizeUserSession(u);
      if (res.changed) usersChanged = true;
      return res.user;
    });
    if (usersChanged) {
      try {
        writeSheetCache("Users", syncedUsers);
      } catch {}
    }
  }

  const { user: syncedUser, changed: userChanged } = normalizeUserSession(currentUser);
  if (userChanged && syncedUser) {
    try {
      localStorage.setItem("aeroops.user", JSON.stringify(syncedUser));
    } catch {}
  }

  const guideMeta = buildLiveGuideMeta();
  if (isNewRelease || rolesChanged || usersChanged || userChanged) {
    try {
      localStorage.setItem(GUIDE_META_KEY, JSON.stringify(guideMeta));
      localStorage.setItem(UPDATE_SIG_KEY, nextSig);
    } catch {}
    try {
      window.dispatchEvent(
        new CustomEvent(SYSTEM_UPDATED_EVENT, {
          detail: {
            prevSig,
            nextSig,
            guideMeta,
            rolesChanged,
            usersChanged,
            userChanged,
          },
        })
      );
    } catch {}
  }

  return {
    updated: isNewRelease || rolesChanged || usersChanged || userChanged,
    isNewRelease,
    prevSig,
    nextSig,
    guideMeta,
    syncedRoles,
    rolesChanged,
    syncedUsers,
    usersChanged,
    syncedUser,
    userChanged,
  };
}
