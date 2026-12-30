/* ═══════════════════════════════════════════════════════════
 * FTL PHOTO CAPTURE & ARCHIVE SERVICE
 * - Compresses mobile/desktop camera captures & image uploads for Flight FTL Sheets
 * - Uploads cleanly to Google Drive ("ftl-photos") with compact local fallback
 * - Syncs Drive-backed photo records via appConfigAPI ("crew_portal_ftl_photos_v1")
 *   without ever storing large base64 strings inside Firestore documents
 * ═══════════════════════════════════════════════════════════ */
import { appConfigAPI, uploadFile, toDisplayImageUrl } from "../api";
import { compressImageForJl } from "./journeyLogPhotosService";
import { enqueueOfflineAction, isNavigatorOnline } from "./offlineSyncService";

const STORAGE_KEY = "aeroops.ftl_photos_v1";
const REMOTE_KEY = "crew_portal_ftl_photos_v1";
export const FTL_PHOTOS_EVENT = "aeroops:ftl-photos-updated";

function readLocal() {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocal(list) {
  const safe = Array.isArray(list) ? list : [];
  if (typeof window === "undefined") return safe;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(safe));
  } catch {
    const trimmed = safe.filter((item, idx) => !item?.isLocalFallback || idx < 8);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
    } catch {}
  }
  try {
    window.dispatchEvent(new CustomEvent(FTL_PHOTOS_EVENT, { detail: safe }));
  } catch {}
  return safe;
}

async function syncRemote(list) {
  const remoteSafe = (Array.isArray(list) ? list : [])
    .filter((p) => p && typeof p.url === "string" && !p.url.startsWith("data:"))
    .slice(0, 250);
  try {
    await appConfigAPI.set(REMOTE_KEY, remoteSafe);
  } catch (err) {
    console.warn("FTL photos remote sync warning:", err?.message || err);
  }
}

export function listFtlPhotosSync() {
  return readLocal().sort(
    (a, b) =>
      new Date(b.capturedAt || 0).getTime() - new Date(a.capturedAt || 0).getTime()
  );
}

export async function fetchFtlPhotos() {
  const local = readLocal();
  try {
    const remote = await appConfigAPI.get(REMOTE_KEY);
    if (Array.isArray(remote)) {
      const remoteIds = new Set(remote.map((r) => String(r.id)));
      const merged = [
        ...remote,
        ...local.filter((l) => l && !remoteIds.has(String(l.id))),
      ].sort(
        (a, b) =>
          new Date(b.capturedAt || 0).getTime() - new Date(a.capturedAt || 0).getTime()
      );
      return writeLocal(merged);
    }
  } catch (err) {
    console.warn("FTL photos fetch warning:", err?.message || err);
  }
  return listFtlPhotosSync();
}

export async function saveFtlPhoto({
  flight,
  file,
  ftlRef = "",
  notes = "",
  uploadedBy = "",
  uploadedById = "",
  crewId = "",
}) {
  if (!file) throw new Error("لم يتم اختيار صورة");

  const { file: compressedFile, compactDataUrl } = await compressImageForJl(file);

  let uploadRes = null;
  if (isNavigatorOnline()) {
    try {
      uploadRes = await uploadFile(compressedFile, "ftl-photos");
    } catch (err) {
      console.warn("FTL Photo Drive upload fallback:", err?.message || err);
    }
  }

  const isLocalFallback = !uploadRes?.fileUrl && !uploadRes?.fileId;
  const record = {
    id: `ftlp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    flightId: flight?.id ? String(flight.id) : "",
    flightNo: flight?.flightNo || "FLT",
    dep: flight?.dep || "",
    arr: flight?.arr || "",
    acft: flight?.acft || "",
    flightDate: flight?.std
      ? String(flight.std).slice(0, 10)
      : new Date().toISOString().slice(0, 10),
    ftlRef: String(ftlRef || "").trim(),
    notes: String(notes || "").trim(),
    uploadedBy: uploadedBy || "Crew Member",
    uploadedById: uploadedById ? String(uploadedById) : "",
    crewId: crewId ? String(crewId) : "",
    capturedAt: new Date().toISOString(),
    fileName:
      uploadRes?.fileName ||
      `FTL_${flight?.flightNo || flight?.acft || "FLT"}_${new Date().toISOString().slice(0, 10)}.jpg`,
    fileId: uploadRes?.fileId || "",
    url: uploadRes?.imageUrl || uploadRes?.fileUrl || compactDataUrl,
    viewUrl: uploadRes?.viewUrl || uploadRes?.fileUrl || "",
    isLocalFallback,
    pendingSync: isLocalFallback,
  };

  const current = readLocal();
  const next = [record, ...current];
  writeLocal(next);

  if (!isLocalFallback && isNavigatorOnline()) {
    await syncRemote(next);
  } else {
    enqueueOfflineAction({
      type: "SAVE_FTL_PHOTO",
      key: record.id,
      payload: { record, dataUrl: compactDataUrl },
      labelAr: `رفع صورة FTL (${record.flightNo || record.acft})`,
      labelEn: `Upload FTL Photo (${record.flightNo || record.acft})`,
    });
  }

  return record;
}

export async function deleteFtlPhoto(photoId) {
  const current = readLocal();
  const next = current.filter((p) => String(p.id) !== String(photoId));
  writeLocal(next);
  if (isNavigatorOnline()) {
    await syncRemote(next);
  }
  return next;
}

export function resolveFtlPhotoPreviewUrl(photo) {
  if (!photo?.url) return "";
  if (String(photo.url).startsWith("data:") || String(photo.url).startsWith("blob:")) {
    return photo.url;
  }
  return toDisplayImageUrl(photo.url) || photo.url;
}
