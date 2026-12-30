/* ═══════════════════════════════════════════════════════════
 * JOURNEY LOG PHOTO CAPTURE & ARCHIVE SERVICE
 * - Compresses mobile/desktop camera captures & image uploads
 * - Uploads cleanly to Google Drive ("journey-logs") with compact local cache fallback
 * - Syncs Drive-backed photo records via appConfigAPI ("crew_portal_jl_photos_v1")
 *   without ever storing large base64 strings inside Firestore documents
 * ═══════════════════════════════════════════════════════════ */
import { appConfigAPI, uploadFile, toDisplayImageUrl } from "../api";
import { enqueueOfflineAction, isNavigatorOnline } from "./offlineSyncService";

const STORAGE_KEY = "aeroops.jl_photos_v1";
const REMOTE_KEY = "crew_portal_jl_photos_v1";
export const JL_PHOTOS_EVENT = "aeroops:jl-photos-updated";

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
    // If quota is full, trim oldest local-only base64 thumbnails while preserving Drive items
    const trimmed = safe.filter((item, idx) => !item?.isLocalFallback || idx < 8);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
    } catch {}
  }
  try {
    window.dispatchEvent(new CustomEvent(JL_PHOTOS_EVENT, { detail: safe }));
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
    console.warn("JL photos remote sync warning:", err?.message || err);
  }
}

export async function compressImageForJl(file, maxDim = 1600, quality = 0.82) {
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("تعذر قراءة ملف الصورة"));
    reader.readAsDataURL(file);
  });

  const img = await new Promise((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("ملف الصورة غير صالح"));
    el.src = dataUrl;
  });

  const renderAt = (limitDim, q) => {
    let w = img.naturalWidth || img.width || 1200;
    let h = img.naturalHeight || img.height || 900;
    if (w > limitDim || h > limitDim) {
      const ratio = Math.min(limitDim / w, limitDim / h);
      w = Math.max(1, Math.round(w * ratio));
      h = Math.max(1, Math.round(h * ratio));
    }
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return { canvas, jpegUrl: canvas.toDataURL("image/jpeg", q) };
  };

  const main = renderAt(maxDim, quality);
  const blob = await new Promise((resolve) =>
    main.canvas.toBlob((b) => resolve(b), "image/jpeg", quality)
  );
  const baseName = String(file?.name || "journey_log").replace(/\.[^/.]+$/, "");
  const outFile = new File([blob || file], `${baseName}.jpg`, {
    type: "image/jpeg",
  });

  // Compact thumbnail fallback only used if remote Drive upload cannot complete
  const compact = renderAt(900, 0.62);

  return {
    file: outFile,
    compactDataUrl: compact.jpegUrl,
  };
}

export function listJlPhotosSync() {
  return readLocal().sort(
    (a, b) =>
      new Date(b.capturedAt || 0).getTime() - new Date(a.capturedAt || 0).getTime()
  );
}

export async function fetchJlPhotos() {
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
    console.warn("JL photos fetch warning:", err?.message || err);
  }
  return listJlPhotosSync();
}

export async function saveJlPhoto({
  flight,
  file,
  tflNo = "",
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
      uploadRes = await uploadFile(compressedFile, "journey-logs");
    } catch (err) {
      console.warn("JL Photo Drive upload fallback:", err?.message || err);
    }
  }

  const isLocalFallback = !uploadRes?.fileUrl && !uploadRes?.fileId;
  const record = {
    id: `jlp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    flightId: flight?.id ? String(flight.id) : "",
    flightNo: flight?.flightNo || "FLT",
    dep: flight?.dep || "",
    arr: flight?.arr || "",
    acft: flight?.acft || "",
    flightDate: flight?.std ? String(flight.std).slice(0, 10) : new Date().toISOString().slice(0, 10),
    tflNo: String(tflNo || flight?.actual?.flightLogRef || "").trim(),
    notes: String(notes || "").trim(),
    uploadedBy: uploadedBy || "Crew Member",
    uploadedById: uploadedById ? String(uploadedById) : "",
    crewId: crewId ? String(crewId) : "",
    capturedAt: new Date().toISOString(),
    fileName:
      uploadRes?.fileName ||
      `JL_${flight?.flightNo || "FLT"}_${new Date().toISOString().slice(0, 10)}.jpg`,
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
      type: "SAVE_JL_PHOTO",
      key: record.id,
      payload: { record, dataUrl: compactDataUrl },
      labelAr: `رفع صورة JL (${record.flightNo})`,
      labelEn: `Upload JL Photo (${record.flightNo})`,
    });
  }

  return record;
}

export async function deleteJlPhoto(photoId) {
  const current = readLocal();
  const next = current.filter((p) => String(p.id) !== String(photoId));
  writeLocal(next);
  if (isNavigatorOnline()) {
    await syncRemote(next);
  }
  return next;
}

export function resolveJlPhotoPreviewUrl(photo) {
  if (!photo?.url) return "";
  if (String(photo.url).startsWith("data:") || String(photo.url).startsWith("blob:")) {
    return photo.url;
  }
  return toDisplayImageUrl(photo.url) || photo.url;
}

export async function downloadPhotoAsset(url, fileName = "flight_photo.jpg") {
  if (!url) throw new Error("لا يوجد رابط للتحميل");
  const safeName = String(fileName || "flight_photo.jpg").replace(/[^\w.\-\u0600-\u06FF]+/g, "_");
  const triggerAnchor = (href) => {
    const a = document.createElement("a");
    a.href = href;
    a.download = safeName;
    a.rel = "noopener noreferrer";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  if (String(url).startsWith("data:") || String(url).startsWith("blob:")) {
    triggerAnchor(url);
    return;
  }

  try {
    const res = await fetch(url, { mode: "cors", credentials: "omit" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    triggerAnchor(objUrl);
    setTimeout(() => {
      try {
        URL.revokeObjectURL(objUrl);
      } catch {}
    }, 3000);
  } catch {
    // Fallback direct download link for cross-origin Drive URLs if CORS blocks blob fetch
    triggerAnchor(url);
  }
}
