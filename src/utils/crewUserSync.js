/* ═══════════════════════════════════════════════════════════
 * CREW <-> LINKED USER SYNC ENGINE
 * Ensures any update to Crew (profile, status, avatar, documents)
 * propagates reliably to every linked User account, React state,
 * SheetCache, and active login session.
 * ═══════════════════════════════════════════════════════════ */
import { usersAPI, readSheetCache, writeSheetCache } from "../api";
import { parseDocsList } from "./fleetCamoSync";
import { logSafe } from "./audit";
import {
  USER_FIELD_LABELS,
  computeRecordDiff,
  appendUpdateHistory,
} from "./updateHistory";

const norm = (v) => String(v ?? "").trim().toLowerCase();

export function findLinkedUsersForCrew(crewMember, prevCrewMember = null, users = []) {
  if (!Array.isArray(users) || users.length === 0) return [];
  const crewId = String(crewMember?.id ?? prevCrewMember?.id ?? "").trim();
  const emails = new Set(
    [norm(crewMember?.email), norm(prevCrewMember?.email)].filter(Boolean)
  );
  const empNos = new Set(
    [
      norm(crewMember?.empNo),
      norm(prevCrewMember?.empNo),
      norm(crewMember?.eNumber),
      norm(prevCrewMember?.eNumber),
    ].filter(Boolean)
  );

  return users.filter((u) => {
    if (!u) return false;
    if (crewId && String(u.crewId || "").trim() === crewId) return true;
    const uEmail = norm(u.email);
    if (uEmail && emails.has(uEmail)) return true;
    const uName = norm(u.username);
    const uEmp = norm(u.empNo);
    if (uName && empNos.has(uName)) return true;
    if (uEmp && empNos.has(uEmp)) return true;
    return false;
  });
}

export function syncCurrentUserSession({ updatedUser, currentUser, setCurrentUser }) {
  if (!updatedUser || !currentUser) return false;
  if (String(currentUser.id) !== String(updatedUser.id)) return false;
  const nextSessionUser = { ...currentUser, ...updatedUser };
  if (typeof setCurrentUser === "function") {
    setCurrentUser(nextSessionUser);
  }
  try {
    if (typeof window !== "undefined") {
      window.localStorage.setItem("aeroops.user", JSON.stringify(nextSessionUser));
    }
  } catch {}
  return true;
}

export async function syncCrewToLinkedUsers({
  crewMember,
  prevCrewMember = null,
  users = [],
  setUsers,
  currentUser = null,
  setCurrentUser = null,
  actorUser = null,
  syncDocs = false,
  sourceLabel = "Crew",
}) {
  if (!crewMember) return [];

  const candidateUsers =
    Array.isArray(users) && users.length > 0
      ? users
      : readSheetCache("Users", []) || [];

  const linkedUsers = findLinkedUsersForCrew(
    crewMember,
    prevCrewMember,
    candidateUsers
  );
  if (linkedUsers.length === 0) return [];

  const syncedUsers = [];
  const nextActive =
    crewMember.status === "active"
      ? true
      : crewMember.status
      ? false
      : undefined;

  for (const lu of linkedUsers) {
    const pick = (crewVal, userVal) =>
      crewVal !== undefined && crewVal !== null ? crewVal : userVal ?? "";

    const nextAttachments = syncDocs
      ? parseDocsList(crewMember.attachments)
      : Array.isArray(lu.attachments) && lu.attachments.length > 0
      ? lu.attachments
      : parseDocsList(crewMember.attachments);

    const updatedUserBase = {
      ...lu,
      crewId: String(crewMember.id || lu.crewId || "").trim(),
      fullName: crewMember.fullName || lu.fullName || "",
      email: pick(crewMember.email, lu.email),
      phone: pick(crewMember.phone, lu.phone),
      whatsapp:
        crewMember.whatsapp !== undefined && String(crewMember.whatsapp).trim() !== ""
          ? crewMember.whatsapp
          : crewMember.phone !== undefined && String(crewMember.phone).trim() !== ""
          ? crewMember.phone
          : lu.whatsapp || "",
      avatar:
        crewMember.avatar !== undefined ? crewMember.avatar : lu.avatar,
      jobTitle: crewMember.role || lu.jobTitle || "",
      department: pick(crewMember.department, lu.department),
      unit: pick(crewMember.unit, lu.unit),
      empNo: pick(crewMember.empNo, lu.empNo),
      base: pick(crewMember.base, lu.base),
      nationality: pick(crewMember.nationality, lu.nationality),
      dob: pick(crewMember.dob, lu.dob),
      gender: pick(crewMember.gender, lu.gender),
      passportNo: pick(crewMember.passportNo, lu.passportNo),
      passportExpiry: pick(crewMember.passportExpiry, lu.passportExpiry),
      hireDate: pick(crewMember.hireDate, lu.hireDate),
      contractType: pick(crewMember.contractType, lu.contractType),
      address: pick(crewMember.address, lu.address),
      emergencyContact: pick(crewMember.emergencyContact, lu.emergencyContact),
      emergencyPhone: pick(crewMember.emergencyPhone, lu.emergencyPhone),
      notes: pick(crewMember.notes, lu.notes),
      active: nextActive !== undefined ? nextActive : lu.active,
      attachments: nextAttachments,
    };

    const userChanges = computeRecordDiff(lu, updatedUserBase, USER_FIELD_LABELS);
    const historyPack =
      userChanges.length > 0
        ? {
            ...appendUpdateHistory({
              existingHistory: lu.updateHistory,
              user: actorUser || currentUser,
              sourceModule: sourceLabel || "Crew",
              changes: userChanges,
              actionType: "UPDATE",
              noteAr: `تحديث تلقائي متزامن من ${sourceLabel}`,
              noteEn: `Auto-synced from ${sourceLabel}`,
            }).metaFields,
            lastUpdatedSource: sourceLabel || "Crew",
          }
        : {};

    const updatedUser = {
      ...updatedUserBase,
      ...historyPack,
    };

    try {
      await usersAPI.update(lu.id, updatedUser);
      syncedUsers.push(updatedUser);

      if (typeof setUsers === "function") {
        setUsers((prev) =>
          (prev || []).map((u) =>
            String(u.id) === String(lu.id) ? { ...u, ...updatedUser } : u
          )
        );
      }

      try {
        const cached = readSheetCache("Users", []);
        if (Array.isArray(cached) && cached.length > 0) {
          writeSheetCache(
            "Users",
            cached.map((u) =>
              String(u.id) === String(lu.id) ? { ...u, ...updatedUser } : u
            )
          );
        }
      } catch {}

      syncCurrentUserSession({
        updatedUser,
        currentUser,
        setCurrentUser,
      });

      logSafe(
        actorUser || currentUser,
        "UPDATE",
        "Users",
        lu.id,
        `Synced from ${sourceLabel}: ${updatedUser.fullName}`,
        { syncDocs }
      );
    } catch (err) {
      console.warn("Failed to sync linked user:", lu.id, err);
    }
  }

  return syncedUsers;
}
