/* ═══════════════════════════════════════════════════════════
 * TWO-WAY SYNC ENGINE: FLEET ↔ CAMO (Aircraft + Documents)
 * Unifies aircraft records and attachments by registration (reg)
 * ═══════════════════════════════════════════════════════════ */
import { fleetAPI, camoAPI } from "../api";
import {
  AIRCRAFT_FIELD_LABELS,
  appendUpdateHistory,
  computeRecordDiff,
  mergeUpdateHistories,
} from "./updateHistory";

export function normalizeReg(reg) {
  return String(reg || "").trim().toUpperCase();
}

export function normalizeDocItem(doc, idx = 0) {
  if (!doc) return null;
  if (typeof doc === "string") {
    return {
      id: `DOC_${idx}_${doc.slice(-10).replace(/[^a-zA-Z0-9]/g, "")}`,
      name: doc.split("/").pop() || `Document ${idx + 1}`,
      expiry: null,
      fileName: doc.split("/").pop() || "",
      url: doc,
      path: "",
      mime: "",
      size: 0,
      uploadedAt: "",
    };
  }

  const name = doc.name || doc.fileName || doc.title || `Document ${idx + 1}`;
  const url = doc.url || doc.fileUrl || doc.data || "";
  const fallbackId = url
    ? "DOC_" +
      encodeURIComponent(url)
        .replace(/[^a-zA-Z0-9]/g, "")
        .slice(-16)
    : `DOC_${idx}_${String(name).replace(/[^a-zA-Z0-9]/g, "")}`;

  return {
    id: doc.id || fallbackId,
    name,
    expiry: doc.expiry ? String(doc.expiry).slice(0, 10) : null,
    fileName: doc.fileName || doc.name || "",
    url,
    path: doc.path || doc.filePath || "",
    mime: doc.mime || doc.type || doc.mimeType || "",
    size: Number(doc.size) || 0,
    uploadedAt: doc.uploadedAt || "",
  };
}

export function parseDocsList(raw) {
  if (!raw) return [];
  let arr = raw;
  for (let i = 0; i < 3; i++) {
    if (Array.isArray(arr)) break;
    if (typeof arr === "string") {
      const trimmed = arr.trim();
      if (!trimmed) return [];
      try {
        arr = JSON.parse(trimmed);
      } catch {
        return [];
      }
    } else {
      return [];
    }
  }
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((item) => !(item && typeof item === "object" && item.__aeroMeta === true))
    .map((item, idx) => normalizeDocItem(item, idx))
    .filter(Boolean);
}

export function mergeDocsLists(listA = [], listB = []) {
  const a = parseDocsList(listA);
  const b = parseDocsList(listB);
  const map = new Map();

  for (const doc of [...b, ...a]) {
    const dedupKey = doc.id || (doc.url ? `url:${doc.url}` : `name:${doc.name}`);
    const existing = map.get(dedupKey);
    map.set(dedupKey, existing ? { ...existing, ...doc } : doc);
  }

  return Array.from(map.values());
}

/**
 * Builds unified Fleet and CAMO lists linked by registration (`reg`)
 * so every aircraft and its documents appear consistently on both sides.
 */
export function buildUnifiedFleetAndCamo(fleet = [], camoList = []) {
  const fleetByReg = new Map();
  const camoByReg = new Map();

  (fleet || []).forEach((f) => {
    const key = normalizeReg(f.reg);
    if (key) fleetByReg.set(key, f);
  });

  (camoList || []).forEach((c) => {
    const key = normalizeReg(c.reg);
    if (key) camoByReg.set(key, c);
  });

  console.log("DEBUG: Fleet-CAMO Sync Linking", {
    fleetRegs: Array.from(fleetByReg.keys()),
    camoRegs: Array.from(camoByReg.keys()),
  });

  const allRegs = Array.from(
    new Set([...fleetByReg.keys(), ...camoByReg.keys()])
  );

  const pickLatestAudit = (a, b) => {
    const hist = mergeUpdateHistories(a?.updateHistory, b?.updateHistory);
    const tA = a?.lastUpdatedAt ? String(a.lastUpdatedAt) : "";
    const tB = b?.lastUpdatedAt ? String(b.lastUpdatedAt) : "";
    const newer = tB && (!tA || tB > tA) ? b : a;
    const latestHist = hist[0];
    return {
      updateHistory: hist,
      lastUpdatedAt:
        newer?.lastUpdatedAt || latestHist?.timestamp || a?.lastUpdatedAt || b?.lastUpdatedAt || "",
      lastUpdatedBy:
        newer?.lastUpdatedBy || latestHist?.updatedByName || a?.lastUpdatedBy || b?.lastUpdatedBy || b?.updatedBy || "",
      lastUpdatedByUsername:
        newer?.lastUpdatedByUsername || latestHist?.updatedByUsername || a?.lastUpdatedByUsername || b?.lastUpdatedByUsername || "",
      lastUpdatedSource:
        newer?.lastUpdatedSource || latestHist?.sourceModule || a?.lastUpdatedSource || b?.lastUpdatedSource || "",
    };
  };

  const unifiedFleet = allRegs.map((regKey) => {
    const f = fleetByReg.get(regKey);
    const c = camoByReg.get(regKey);
    const mergedDocs = mergeDocsLists(f?.attachments, c?.attachments);
    const audit = pickLatestAudit(f, c);

    return {
      ...(c || {}),
      ...(f || {}),
      id: f?.id || `camo_virtual_${c?.id || regKey}`,
      _fleetId: f?.id || null,
      _camoId: c?.id || null,
      _linkedCamo: !!c?.id,
      reg: f?.reg || c?.reg || regKey,
      type: f?.type || c?.type || "",
      status: f?.status || c?.status || "AIRWORTHY",
      tah: f?.tah ?? c?.tah ?? 0,
      tac: f?.tac ?? c?.tac ?? 0,
      lastCheck:
        (f?.lastCheck ? String(f.lastCheck).slice(0, 10) : "") ||
        (c?.lastCheckDate ? String(c.lastCheckDate).slice(0, 10) : ""),
      lastCheckType: f?.lastCheckType || c?.lastCheckType || "A",
      nextCheck:
        (f?.nextCheck ? String(f.nextCheck).slice(0, 10) : "") ||
        (c?.nextCheckDate ? String(c.nextCheckDate).slice(0, 10) : ""),
      nextCheckType: f?.nextCheckType || c?.nextCheckType || "A",
      coaExpiry:
        (f?.coaExpiry ? String(f.coaExpiry).slice(0, 10) : "") ||
        (c?.coaExpiry ? String(c.coaExpiry).slice(0, 10) : ""),
      insuranceExpiry:
        (f?.insuranceExpiry ? String(f.insuranceExpiry).slice(0, 10) : "") ||
        (c?.insuranceExpiry ? String(c.insuranceExpiry).slice(0, 10) : ""),
      noiseCertExpiry:
        (f?.noiseCertExpiry ? String(f.noiseCertExpiry).slice(0, 10) : "") ||
        (c?.noiseCertExpiry ? String(c.noiseCertExpiry).slice(0, 10) : ""),
      arcExpiry:
        (f?.arcExpiry ? String(f.arcExpiry).slice(0, 10) : "") ||
        (c?.arcExpiry ? String(c.arcExpiry).slice(0, 10) : ""),
      radioLicenseExpiry:
        (f?.radioLicenseExpiry ? String(f.radioLicenseExpiry).slice(0, 10) : "") ||
        (c?.radioLicenseExpiry ? String(c.radioLicenseExpiry).slice(0, 10) : ""),
      icaoCode: f?.icaoCode || c?.icaoCode || "",
      manufacturer: f?.manufacturer || c?.manufacturer || "",
      msn: f?.msn || f?.serialNo || c?.msn || c?.serialNo || "",
      yearBuilt: f?.yearBuilt || c?.yearBuilt || "",
      homeBase: f?.homeBase || c?.homeBase || "",
      maxPax: f?.maxPax || c?.maxPax || "",
      rangeNm: f?.rangeNm || c?.rangeNm || "",
      mtowKg: f?.mtowKg || c?.mtowKg || "",
      fuelCapacity: f?.fuelCapacity || c?.fuelCapacity || "",
      cruiseSpeed: f?.cruiseSpeed || c?.cruiseSpeed || "",
      operatorName: f?.operatorName || c?.operatorName || "",
      engine1Hours: f?.engine1Hours ?? c?.engine1Hours ?? 0,
      engine1Cycles: f?.engine1Cycles ?? c?.engine1Cycles ?? 0,
      engine2Hours: f?.engine2Hours ?? c?.engine2Hours ?? 0,
      engine2Cycles: f?.engine2Cycles ?? c?.engine2Cycles ?? 0,
      apuHours: f?.apuHours ?? c?.apuHours ?? 0,
      apuCycles: f?.apuCycles ?? c?.apuCycles ?? 0,
      llpHours: f?.llpHours ?? c?.llpHours ?? 0,
      llpCycles: f?.llpCycles ?? c?.llpCycles ?? 0,
      notes: f?.notes || c?.notes || "",
      attachments: mergedDocs,
      ...audit,
    };
  });

  const unifiedCamo = allRegs.map((regKey) => {
    const c = camoByReg.get(regKey);
    const f = fleetByReg.get(regKey);
    const mergedDocs = mergeDocsLists(c?.attachments, f?.attachments);
    const audit = pickLatestAudit(c, f);

    return {
      ...(f || {}),
      ...(c || {}),
      id: c?.id || `fleet_virtual_${f?.id || regKey}`,
      _camoId: c?.id || null,
      _fleetId: f?.id || null,
      _linkedFleet: !!f?.id,
      reg: c?.reg || f?.reg || regKey,
      type: c?.type || f?.type || "",
      status: c?.status || f?.status || "AIRWORTHY",
      tah: c?.tah ?? f?.tah ?? 0,
      tac: c?.tac ?? f?.tac ?? 0,
      lastCheckDate:
        (c?.lastCheckDate ? String(c.lastCheckDate).slice(0, 10) : "") ||
        (f?.lastCheck ? String(f.lastCheck).slice(0, 10) : ""),
      lastCheck:
        (f?.lastCheck ? String(f.lastCheck).slice(0, 10) : "") ||
        (c?.lastCheckDate ? String(c.lastCheckDate).slice(0, 10) : ""),
      lastCheckType: c?.lastCheckType || f?.lastCheckType || "A",
      nextCheckDate:
        (c?.nextCheckDate ? String(c.nextCheckDate).slice(0, 10) : "") ||
        (f?.nextCheck ? String(f.nextCheck).slice(0, 10) : ""),
      nextCheck:
        (f?.nextCheck ? String(f.nextCheck).slice(0, 10) : "") ||
        (c?.nextCheckDate ? String(c.nextCheckDate).slice(0, 10) : ""),
      nextCheckType: c?.nextCheckType || f?.nextCheckType || "A",
      coaExpiry:
        (c?.coaExpiry ? String(c.coaExpiry).slice(0, 10) : "") ||
        (f?.coaExpiry ? String(f.coaExpiry).slice(0, 10) : ""),
      insuranceExpiry:
        (c?.insuranceExpiry ? String(c.insuranceExpiry).slice(0, 10) : "") ||
        (f?.insuranceExpiry ? String(f.insuranceExpiry).slice(0, 10) : ""),
      noiseCertExpiry:
        (c?.noiseCertExpiry ? String(c.noiseCertExpiry).slice(0, 10) : "") ||
        (f?.noiseCertExpiry ? String(f.noiseCertExpiry).slice(0, 10) : ""),
      arcExpiry:
        (f?.arcExpiry ? String(f.arcExpiry).slice(0, 10) : "") ||
        (c?.arcExpiry ? String(c.arcExpiry).slice(0, 10) : ""),
      radioLicenseExpiry:
        (f?.radioLicenseExpiry ? String(f.radioLicenseExpiry).slice(0, 10) : "") ||
        (c?.radioLicenseExpiry ? String(c.radioLicenseExpiry).slice(0, 10) : ""),
      icaoCode: c?.icaoCode || f?.icaoCode || "",
      manufacturer: c?.manufacturer || f?.manufacturer || "",
      msn: c?.msn || c?.serialNo || f?.msn || f?.serialNo || "",
      yearBuilt: c?.yearBuilt || f?.yearBuilt || "",
      homeBase: c?.homeBase || f?.homeBase || "",
      maxPax: c?.maxPax || f?.maxPax || "",
      rangeNm: c?.rangeNm || f?.rangeNm || "",
      mtowKg: c?.mtowKg || f?.mtowKg || "",
      fuelCapacity: c?.fuelCapacity || f?.fuelCapacity || "",
      cruiseSpeed: c?.cruiseSpeed || f?.cruiseSpeed || "",
      operatorName: c?.operatorName || f?.operatorName || "",
      engine1Hours: c?.engine1Hours ?? f?.engine1Hours ?? 0,
      engine1Cycles: c?.engine1Cycles ?? f?.engine1Cycles ?? 0,
      engine2Hours: c?.engine2Hours ?? f?.engine2Hours ?? 0,
      engine2Cycles: c?.engine2Cycles ?? f?.engine2Cycles ?? 0,
      apuHours: c?.apuHours ?? f?.apuHours ?? 0,
      apuCycles: c?.apuCycles ?? f?.apuCycles ?? 0,
      llpHours: c?.llpHours ?? f?.llpHours ?? 0,
      llpCycles: c?.llpCycles ?? f?.llpCycles ?? 0,
      adCompliance: c?.adCompliance || [],
      sbCompliance: c?.sbCompliance || [],
      damageList: c?.damageList || [],
      notes: c?.notes || f?.notes || "",
      attachments: mergedDocs,
      ...audit,
    };
  });

  return { unifiedFleet, unifiedCamo };
}

/**
 * Save aircraft from Fleet view -> updates BOTH Fleet and CAMO
 */
export async function saveAircraftFromFleet({
  draft,
  isNew,
  beforeReg,
  fleet,
  setFleet,
  camoList,
  setCamoList,
  userName = "",
  updateContext = null,
}) {
  const regClean = String(draft.reg || "").trim().toUpperCase();
  const lookupKey = normalizeReg(beforeReg || regClean);

  const existingFleet = (fleet || []).find(
    (a) =>
      (draft._fleetId && a.id === draft._fleetId) ||
      (!String(a.id).startsWith("camo_virtual_") &&
        normalizeReg(a.reg) === lookupKey)
  );
  const existingCamo = (camoList || []).find(
    (c) =>
      (draft._camoId && c.id === draft._camoId) ||
      (!String(c.id).startsWith("fleet_virtual_") &&
        normalizeReg(c.reg) === lookupKey)
  );

  const docs = parseDocsList(
    draft.attachments ??
      mergeDocsLists(existingFleet?.attachments, existingCamo?.attachments)
  );

  const mergedPrevHistory = mergeUpdateHistories(
    existingFleet?.updateHistory,
    existingCamo?.updateHistory
  );

  const lastCheckVal = draft.lastCheck || draft.lastCheckDate || existingFleet?.lastCheck || existingCamo?.lastCheckDate || "";
  const nextCheckVal = draft.nextCheck || draft.nextCheckDate || existingFleet?.nextCheck || existingCamo?.nextCheckDate || "";

  const fleetPayloadBase = {
    ...(existingFleet || {}),
    reg: regClean,
    type: draft.type ?? existingFleet?.type ?? existingCamo?.type ?? "",
    icaoCode: draft.icaoCode ?? existingFleet?.icaoCode ?? existingCamo?.icaoCode ?? "",
    manufacturer: draft.manufacturer ?? existingFleet?.manufacturer ?? existingCamo?.manufacturer ?? "",
    msn: draft.msn ?? existingFleet?.msn ?? existingCamo?.msn ?? existingCamo?.serialNo ?? "",
    yearBuilt: draft.yearBuilt ?? existingFleet?.yearBuilt ?? existingCamo?.yearBuilt ?? "",
    homeBase: draft.homeBase ?? existingFleet?.homeBase ?? existingCamo?.homeBase ?? "",
    maxPax: draft.maxPax ?? existingFleet?.maxPax ?? existingCamo?.maxPax ?? "",
    rangeNm: draft.rangeNm ?? existingFleet?.rangeNm ?? existingCamo?.rangeNm ?? "",
    mtowKg: draft.mtowKg ?? existingFleet?.mtowKg ?? existingCamo?.mtowKg ?? "",
    fuelCapacity: draft.fuelCapacity ?? existingFleet?.fuelCapacity ?? existingCamo?.fuelCapacity ?? "",
    cruiseSpeed: draft.cruiseSpeed ?? existingFleet?.cruiseSpeed ?? existingCamo?.cruiseSpeed ?? "",
    operatorName: draft.operatorName ?? existingFleet?.operatorName ?? existingCamo?.operatorName ?? "",
    coaExpiry: draft.coaExpiry ?? existingFleet?.coaExpiry ?? existingCamo?.coaExpiry ?? "",
    insuranceExpiry: draft.insuranceExpiry ?? existingFleet?.insuranceExpiry ?? existingCamo?.insuranceExpiry ?? "",
    noiseCertExpiry: draft.noiseCertExpiry ?? existingFleet?.noiseCertExpiry ?? existingCamo?.noiseCertExpiry ?? "",
    arcExpiry: draft.arcExpiry ?? existingFleet?.arcExpiry ?? existingCamo?.arcExpiry ?? "",
    radioLicenseExpiry: draft.radioLicenseExpiry ?? existingFleet?.radioLicenseExpiry ?? existingCamo?.radioLicenseExpiry ?? "",
    notes: draft.notes ?? existingFleet?.notes ?? existingCamo?.notes ?? "",
    status: draft.status || "AIRWORTHY",
    tah: Number(draft.tah) || 0,
    tac: Number(draft.tac) || 0,
    lastCheck: lastCheckVal,
    nextCheck: nextCheckVal,
    lastCheckType: draft.lastCheckType ?? existingFleet?.lastCheckType ?? existingCamo?.lastCheckType ?? "A",
    nextCheckType: draft.nextCheckType ?? existingFleet?.nextCheckType ?? existingCamo?.nextCheckType ?? "A",
    engine1Hours: Number(draft.engine1Hours ?? existingFleet?.engine1Hours ?? existingCamo?.engine1Hours ?? 0) || 0,
    engine1Cycles: Number(draft.engine1Cycles ?? existingFleet?.engine1Cycles ?? existingCamo?.engine1Cycles ?? 0) || 0,
    engine2Hours: Number(draft.engine2Hours ?? existingFleet?.engine2Hours ?? existingCamo?.engine2Hours ?? 0) || 0,
    engine2Cycles: Number(draft.engine2Cycles ?? existingFleet?.engine2Cycles ?? existingCamo?.engine2Cycles ?? 0) || 0,
    apuHours: Number(draft.apuHours ?? existingFleet?.apuHours ?? existingCamo?.apuHours ?? 0) || 0,
    apuCycles: Number(draft.apuCycles ?? existingFleet?.apuCycles ?? existingCamo?.apuCycles ?? 0) || 0,
    llpHours: Number(draft.llpHours ?? existingFleet?.llpHours ?? existingCamo?.llpHours ?? 0) || 0,
    llpCycles: Number(draft.llpCycles ?? existingFleet?.llpCycles ?? existingCamo?.llpCycles ?? 0) || 0,
    attachments: docs,
  };

  const actorUser = updateContext?.user || (userName ? { fullName: userName } : null);
  const sourceMod = updateContext?.sourceModule || "Settings:Fleet";
  const changes = isNew
    ? []
    : computeRecordDiff(
        { ...(existingCamo || {}), ...(existingFleet || {}) },
        fleetPayloadBase,
        AIRCRAFT_FIELD_LABELS
      );

  const shouldLogHistory =
    isNew || changes.length > 0 || Boolean(updateContext?.reason?.trim());
  const historyPack = shouldLogHistory
    ? {
        ...appendUpdateHistory({
          existingHistory: mergedPrevHistory,
          user: actorUser,
          sourceModule: sourceMod,
          reason: updateContext?.reason || "",
          changes,
          actionType: isNew ? "CREATE" : "UPDATE",
          noteAr: isNew ? "تسجيل طائرة جديدة بالمنظومة" : "",
          noteEn: isNew ? "Registered new aircraft" : "",
        }).metaFields,
        lastUpdatedSource: sourceMod,
      }
    : {
        updateHistory: mergedPrevHistory,
        lastUpdatedAt: existingFleet?.lastUpdatedAt || existingCamo?.lastUpdatedAt || new Date().toISOString(),
        lastUpdatedBy:
          actorUser?.fullName ||
          existingFleet?.lastUpdatedBy ||
          existingCamo?.lastUpdatedBy ||
          userName,
        lastUpdatedByUsername:
          actorUser?.username ||
          existingFleet?.lastUpdatedByUsername ||
          existingCamo?.lastUpdatedByUsername ||
          "",
        lastUpdatedSource: sourceMod,
      };

  const fleetPayload = {
    ...fleetPayloadBase,
    ...historyPack,
  };

  let savedFleetId = existingFleet?.id;
  if (!isNew && savedFleetId && !String(savedFleetId).startsWith("camo_virtual_")) {
    await fleetAPI.update(savedFleetId, fleetPayload);
  } else {
    const created = await fleetAPI.create(fleetPayload);
    savedFleetId = created.id;
  }

  const camoPayload = {
    ...(existingCamo || {}),
    reg: regClean,
    type: fleetPayload.type,
    icaoCode: fleetPayload.icaoCode,
    manufacturer: fleetPayload.manufacturer,
    msn: fleetPayload.msn,
    yearBuilt: fleetPayload.yearBuilt,
    homeBase: fleetPayload.homeBase,
    maxPax: fleetPayload.maxPax,
    rangeNm: fleetPayload.rangeNm,
    mtowKg: fleetPayload.mtowKg,
    fuelCapacity: fleetPayload.fuelCapacity,
    cruiseSpeed: fleetPayload.cruiseSpeed,
    operatorName: fleetPayload.operatorName,
    status: fleetPayload.status || "AIRWORTHY",
    tah: fleetPayload.tah,
    tac: fleetPayload.tac,
    lastCheckDate: lastCheckVal,
    lastCheckType: fleetPayload.lastCheckType,
    nextCheckDate: nextCheckVal,
    nextCheckType: fleetPayload.nextCheckType,
    coaExpiry: fleetPayload.coaExpiry,
    insuranceExpiry: fleetPayload.insuranceExpiry,
    noiseCertExpiry: fleetPayload.noiseCertExpiry,
    arcExpiry: fleetPayload.arcExpiry,
    radioLicenseExpiry: fleetPayload.radioLicenseExpiry,
    engine1Hours: fleetPayload.engine1Hours,
    engine1Cycles: fleetPayload.engine1Cycles,
    engine2Hours: fleetPayload.engine2Hours,
    engine2Cycles: fleetPayload.engine2Cycles,
    apuHours: fleetPayload.apuHours,
    apuCycles: fleetPayload.apuCycles,
    llpHours: fleetPayload.llpHours,
    llpCycles: fleetPayload.llpCycles,
    notes: fleetPayload.notes,
    attachments: docs,
    updatedBy: historyPack.lastUpdatedBy || userName,
    ...historyPack,
  };

  let savedCamoId = existingCamo?.id;
  if (savedCamoId && !String(savedCamoId).startsWith("fleet_virtual_")) {
    await camoAPI.update(savedCamoId, camoPayload);
  } else {
    const createdCamo = await camoAPI.create(camoPayload);
    savedCamoId = createdCamo.id;
  }

  const newFleetItem = { ...fleetPayload, id: savedFleetId };
  const newCamoItem = { ...camoPayload, id: savedCamoId };

  setFleet?.((prev = []) => {
    const exists = prev.some(
      (x) => x.id === savedFleetId || normalizeReg(x.reg) === lookupKey
    );
    if (exists) {
      return prev.map((x) =>
        x.id === savedFleetId || normalizeReg(x.reg) === lookupKey
          ? newFleetItem
          : x
      );
    }
    return [...prev, newFleetItem];
  });

  setCamoList?.((prev = []) => {
    const exists = prev.some(
      (x) => x.id === savedCamoId || normalizeReg(x.reg) === lookupKey
    );
    if (exists) {
      return prev.map((x) =>
        x.id === savedCamoId || normalizeReg(x.reg) === lookupKey
          ? newCamoItem
          : x
      );
    }
    return [...prev, newCamoItem];
  });

  return { fleetItem: newFleetItem, camoItem: newCamoItem };
}

/**
 * Save aircraft from CAMO view -> updates BOTH CAMO and Fleet (Settings)
 */
export async function saveAircraftFromCamo({
  draft,
  isNew,
  beforeReg,
  fleet,
  setFleet,
  camoList,
  setCamoList,
  userName = "",
  updateContext = null,
}) {
  const regClean = String(draft.reg || "").trim().toUpperCase();
  const lookupKey = normalizeReg(beforeReg || regClean);

  const existingCamo = (camoList || []).find(
    (c) =>
      (draft._camoId && c.id === draft._camoId) ||
      (!String(c.id).startsWith("fleet_virtual_") &&
        normalizeReg(c.reg) === lookupKey)
  );
  const existingFleet = (fleet || []).find(
    (f) =>
      (draft._fleetId && f.id === draft._fleetId) ||
      (!String(f.id).startsWith("camo_virtual_") &&
        normalizeReg(f.reg) === lookupKey)
  );

  const docs = parseDocsList(
    draft.attachments ??
      mergeDocsLists(existingCamo?.attachments, existingFleet?.attachments)
  );

  const mergedPrevHistory = mergeUpdateHistories(
    existingCamo?.updateHistory,
    existingFleet?.updateHistory
  );

  const lastCheckVal =
    draft.lastCheckDate || draft.lastCheck || existingCamo?.lastCheckDate || existingFleet?.lastCheck || "";
  const nextCheckVal =
    draft.nextCheckDate || draft.nextCheck || existingCamo?.nextCheckDate || existingFleet?.nextCheck || "";

  const camoPayloadBase = {
    ...(existingFleet || {}),
    ...(existingCamo || {}),
    ...draft,
    reg: regClean,
    lastCheckDate: lastCheckVal,
    lastCheck: lastCheckVal,
    nextCheckDate: nextCheckVal,
    nextCheck: nextCheckVal,
    tah: Number(draft.tah) || 0,
    tac: Number(draft.tac) || 0,
    engine1Hours: Number(draft.engine1Hours ?? existingCamo?.engine1Hours ?? 0) || 0,
    engine1Cycles: Number(draft.engine1Cycles ?? existingCamo?.engine1Cycles ?? 0) || 0,
    engine2Hours: Number(draft.engine2Hours ?? existingCamo?.engine2Hours ?? 0) || 0,
    engine2Cycles: Number(draft.engine2Cycles ?? existingCamo?.engine2Cycles ?? 0) || 0,
    apuHours: Number(draft.apuHours ?? existingCamo?.apuHours ?? 0) || 0,
    apuCycles: Number(draft.apuCycles ?? existingCamo?.apuCycles ?? 0) || 0,
    llpHours: Number(draft.llpHours ?? existingCamo?.llpHours ?? 0) || 0,
    llpCycles: Number(draft.llpCycles ?? existingCamo?.llpCycles ?? 0) || 0,
    attachments: docs,
  };

  const actorUser = updateContext?.user || (userName ? { fullName: userName } : null);
  const sourceMod = updateContext?.sourceModule || "CAMO";
  const changes = computeRecordDiff(
    { ...(existingFleet || {}), ...(existingCamo || {}) },
    camoPayloadBase,
    AIRCRAFT_FIELD_LABELS
  );
  const shouldLogHistory =
    isNew || changes.length > 0 || Boolean(updateContext?.reason?.trim());
  const historyPack = shouldLogHistory
    ? {
        ...appendUpdateHistory({
          existingHistory: mergedPrevHistory,
          user: actorUser,
          sourceModule: sourceMod,
          reason: updateContext?.reason || "",
          changes,
          actionType: isNew ? "CREATE" : "UPDATE",
        }).metaFields,
        lastUpdatedSource: sourceMod,
      }
    : {
        updateHistory: mergedPrevHistory,
        lastUpdatedAt: existingCamo?.lastUpdatedAt || existingFleet?.lastUpdatedAt || new Date().toISOString(),
        lastUpdatedBy:
          actorUser?.fullName ||
          existingCamo?.lastUpdatedBy ||
          existingFleet?.lastUpdatedBy ||
          userName,
        lastUpdatedByUsername:
          actorUser?.username ||
          existingCamo?.lastUpdatedByUsername ||
          existingFleet?.lastUpdatedByUsername ||
          "",
        lastUpdatedSource: sourceMod,
      };

  const camoPayload = {
    ...camoPayloadBase,
    updatedBy: historyPack.lastUpdatedBy || userName,
    ...historyPack,
  };

  let savedCamoId = existingCamo?.id;
  if (!isNew && savedCamoId && !String(savedCamoId).startsWith("fleet_virtual_")) {
    await camoAPI.update(savedCamoId, camoPayload);
  } else {
    const createdCamo = await camoAPI.create(camoPayload);
    savedCamoId = createdCamo.id;
  }

  const fleetPayload = {
    ...(existingFleet || {}),
    reg: regClean,
    type: camoPayload.type || existingFleet?.type || "",
    icaoCode: camoPayload.icaoCode ?? existingFleet?.icaoCode ?? "",
    manufacturer: camoPayload.manufacturer ?? existingFleet?.manufacturer ?? "",
    msn: camoPayload.msn ?? existingFleet?.msn ?? "",
    yearBuilt: camoPayload.yearBuilt ?? existingFleet?.yearBuilt ?? "",
    homeBase: camoPayload.homeBase ?? existingFleet?.homeBase ?? "",
    maxPax: camoPayload.maxPax ?? existingFleet?.maxPax ?? "",
    rangeNm: camoPayload.rangeNm ?? existingFleet?.rangeNm ?? "",
    mtowKg: camoPayload.mtowKg ?? existingFleet?.mtowKg ?? "",
    fuelCapacity: camoPayload.fuelCapacity ?? existingFleet?.fuelCapacity ?? "",
    cruiseSpeed: camoPayload.cruiseSpeed ?? existingFleet?.cruiseSpeed ?? "",
    operatorName: camoPayload.operatorName ?? existingFleet?.operatorName ?? "",
    status: camoPayload.status || existingFleet?.status || "AIRWORTHY",
    tah: camoPayload.tah,
    tac: camoPayload.tac,
    lastCheck: lastCheckVal,
    nextCheck: nextCheckVal,
    lastCheckType: camoPayload.lastCheckType || existingFleet?.lastCheckType || "A",
    nextCheckType: camoPayload.nextCheckType || existingFleet?.nextCheckType || "A",
    coaExpiry: camoPayload.coaExpiry ?? existingFleet?.coaExpiry ?? "",
    insuranceExpiry: camoPayload.insuranceExpiry ?? existingFleet?.insuranceExpiry ?? "",
    noiseCertExpiry: camoPayload.noiseCertExpiry ?? existingFleet?.noiseCertExpiry ?? "",
    arcExpiry: camoPayload.arcExpiry ?? existingFleet?.arcExpiry ?? "",
    radioLicenseExpiry: camoPayload.radioLicenseExpiry ?? existingFleet?.radioLicenseExpiry ?? "",
    engine1Hours: camoPayload.engine1Hours,
    engine1Cycles: camoPayload.engine1Cycles,
    engine2Hours: camoPayload.engine2Hours,
    engine2Cycles: camoPayload.engine2Cycles,
    apuHours: camoPayload.apuHours,
    apuCycles: camoPayload.apuCycles,
    llpHours: camoPayload.llpHours,
    llpCycles: camoPayload.llpCycles,
    notes: camoPayload.notes ?? existingFleet?.notes ?? "",
    attachments: docs,
    ...historyPack,
  };

  let savedFleetId = existingFleet?.id;
  if (savedFleetId && !String(savedFleetId).startsWith("camo_virtual_")) {
    await fleetAPI.update(savedFleetId, fleetPayload);
  } else {
    const createdFleet = await fleetAPI.create(fleetPayload);
    savedFleetId = createdFleet.id;
  }

  const newCamoItem = { ...camoPayload, id: savedCamoId };
  const newFleetItem = { ...fleetPayload, id: savedFleetId };

  setCamoList?.((prev = []) => {
    const exists = prev.some(
      (x) => x.id === savedCamoId || normalizeReg(x.reg) === lookupKey
    );
    if (exists) {
      return prev.map((x) =>
        x.id === savedCamoId || normalizeReg(x.reg) === lookupKey
          ? newCamoItem
          : x
      );
    }
    return [...prev, newCamoItem];
  });

  setFleet?.((prev = []) => {
    const exists = prev.some(
      (x) => x.id === savedFleetId || normalizeReg(x.reg) === lookupKey
    );
    if (exists) {
      return prev.map((x) =>
        x.id === savedFleetId || normalizeReg(x.reg) === lookupKey
          ? newFleetItem
          : x
      );
    }
    return [...prev, newFleetItem];
  });

  return { camoItem: newCamoItem, fleetItem: newFleetItem };
}

/**
 * Save aircraft documents (and optional statutory certificate dates)
 * from EITHER Fleet OR CAMO -> updates BOTH Fleet and CAMO sheets & states
 */
export async function saveAircraftDocsBothWays({
  reg,
  docs,
  certDates = null,
  fleet,
  setFleet,
  camoList,
  setCamoList,
  userName = "",
  updateContext = null,
}) {
  const regKey = normalizeReg(reg);
  if (!regKey) throw new Error("Aircraft registration is required");

  const normalizedDocs = parseDocsList(docs);

  const existingFleet = (fleet || []).find(
    (a) =>
      !String(a.id).startsWith("camo_virtual_") &&
      normalizeReg(a.reg) === regKey
  );
  const existingCamo = (camoList || []).find(
    (c) =>
      !String(c.id).startsWith("fleet_virtual_") &&
      normalizeReg(c.reg) === regKey
  );

  const mergedPrevHistory = mergeUpdateHistories(
    existingFleet?.updateHistory,
    existingCamo?.updateHistory
  );

  const fleetPayloadBase = {
    ...(existingFleet || {}),
    reg: existingFleet?.reg || existingCamo?.reg || regKey,
    type: existingFleet?.type || existingCamo?.type || "",
    status: existingFleet?.status || existingCamo?.status || "AIRWORTHY",
    tah: existingFleet?.tah ?? existingCamo?.tah ?? 0,
    tac: existingFleet?.tac ?? existingCamo?.tac ?? 0,
    lastCheck:
      existingFleet?.lastCheck || existingCamo?.lastCheckDate || "",
    nextCheck:
      existingFleet?.nextCheck || existingCamo?.nextCheckDate || "",
    ...(certDates?.coaExpiry !== undefined ? { coaExpiry: certDates.coaExpiry } : {}),
    ...(certDates?.insuranceExpiry !== undefined ? { insuranceExpiry: certDates.insuranceExpiry } : {}),
    ...(certDates?.noiseCertExpiry !== undefined ? { noiseCertExpiry: certDates.noiseCertExpiry } : {}),
    attachments: normalizedDocs,
  };

  const actorUser = updateContext?.user || (userName ? { fullName: userName } : null);
  const changes = computeRecordDiff(
    {
      ...(existingCamo || {}),
      ...(existingFleet || {}),
      attachments: mergeDocsLists(existingFleet?.attachments, existingCamo?.attachments),
    },
    fleetPayloadBase,
    AIRCRAFT_FIELD_LABELS
  );
  const sourceMod = updateContext?.sourceModule || "Documents & Certificates";
  const historyPack =
    changes.length > 0 || updateContext?.reason
      ? {
          ...appendUpdateHistory({
            existingHistory: mergedPrevHistory,
            user: actorUser,
            sourceModule: sourceMod,
            reason: updateContext?.reason || "",
            changes,
            actionType: "UPDATE",
          }).metaFields,
          lastUpdatedSource: sourceMod,
        }
      : {
          updateHistory: mergedPrevHistory,
          lastUpdatedAt: existingFleet?.lastUpdatedAt || existingCamo?.lastUpdatedAt || "",
          lastUpdatedBy: existingFleet?.lastUpdatedBy || existingCamo?.lastUpdatedBy || userName,
          lastUpdatedByUsername:
            existingFleet?.lastUpdatedByUsername || existingCamo?.lastUpdatedByUsername || "",
          lastUpdatedSource:
            existingFleet?.lastUpdatedSource || existingCamo?.lastUpdatedSource || sourceMod,
        };

  const fleetPayload = {
    ...fleetPayloadBase,
    ...historyPack,
  };

  let savedFleetId = existingFleet?.id;
  if (savedFleetId) {
    await fleetAPI.update(savedFleetId, fleetPayload);
  } else {
    const createdF = await fleetAPI.create(fleetPayload);
    savedFleetId = createdF.id;
  }

  const camoPayload = {
    ...(existingCamo || {}),
    reg: fleetPayload.reg,
    type: existingCamo?.type || fleetPayload.type,
    status:
      existingCamo?.status ||
      (fleetPayload.status === "GROUNDED" ? "GROUNDED" : "AIRWORTHY"),
    tah: existingCamo?.tah ?? fleetPayload.tah,
    tac: existingCamo?.tac ?? fleetPayload.tac,
    lastCheckDate:
      existingCamo?.lastCheckDate || fleetPayload.lastCheck || "",
    lastCheckType: existingCamo?.lastCheckType || "A",
    nextCheckDate:
      existingCamo?.nextCheckDate || fleetPayload.nextCheck || "",
    nextCheckType: existingCamo?.nextCheckType || "A",
    coaExpiry:
      certDates?.coaExpiry !== undefined
        ? certDates.coaExpiry
        : existingCamo?.coaExpiry || "",
    insuranceExpiry:
      certDates?.insuranceExpiry !== undefined
        ? certDates.insuranceExpiry
        : existingCamo?.insuranceExpiry || "",
    noiseCertExpiry:
      certDates?.noiseCertExpiry !== undefined
        ? certDates.noiseCertExpiry
        : existingCamo?.noiseCertExpiry || "",
    attachments: normalizedDocs,
    updatedBy: historyPack.lastUpdatedBy || userName,
    ...historyPack,
  };

  let savedCamoId = existingCamo?.id;
  if (savedCamoId) {
    await camoAPI.update(savedCamoId, camoPayload);
  } else {
    const createdC = await camoAPI.create(camoPayload);
    savedCamoId = createdC.id;
  }

  const updatedFleetItem = { ...fleetPayload, id: savedFleetId };
  const updatedCamoItem = { ...camoPayload, id: savedCamoId };

  setFleet?.((prev = []) => {
    const exists = prev.some(
      (x) => x.id === savedFleetId || normalizeReg(x.reg) === regKey
    );
    if (exists) {
      return prev.map((x) =>
        x.id === savedFleetId || normalizeReg(x.reg) === regKey
          ? updatedFleetItem
          : x
      );
    }
    return [...prev, updatedFleetItem];
  });

  setCamoList?.((prev = []) => {
    const exists = prev.some(
      (x) => x.id === savedCamoId || normalizeReg(x.reg) === regKey
    );
    if (exists) {
      return prev.map((x) =>
        x.id === savedCamoId || normalizeReg(x.reg) === regKey
          ? updatedCamoItem
          : x
      );
    }
    return [...prev, updatedCamoItem];
  });

  return { fleetItem: updatedFleetItem, camoItem: updatedCamoItem };
}

/**
 * Delete aircraft from BOTH Fleet and CAMO
 */
export async function deleteAircraftBothWays({
  reg,
  fleet,
  setFleet,
  camoList,
  setCamoList,
}) {
  const regKey = normalizeReg(reg);
  const existingFleet = (fleet || []).find(
    (a) =>
      !String(a.id).startsWith("camo_virtual_") &&
      normalizeReg(a.reg) === regKey
  );
  const existingCamo = (camoList || []).find(
    (c) =>
      !String(c.id).startsWith("fleet_virtual_") &&
      normalizeReg(c.reg) === regKey
  );

  const ops = [];
  if (existingFleet?.id) ops.push(fleetAPI.remove(existingFleet.id));
  if (existingCamo?.id) ops.push(camoAPI.remove(existingCamo.id));
  await Promise.all(ops);

  setFleet?.((prev = []) =>
    prev.filter((a) => normalizeReg(a.reg) !== regKey)
  );
  setCamoList?.((prev = []) =>
    prev.filter((c) => normalizeReg(c.reg) !== regKey)
  );
}

/**
 * Full 2-way reconciliation of any unlinked legacy records between Fleet and CAMO
 */
export async function syncAllFleetAndCamo({
  fleet,
  setFleet,
  camoList,
  setCamoList,
  userName = "",
}) {
  const { unifiedFleet, unifiedCamo } = buildUnifiedFleetAndCamo(
    fleet,
    camoList
  );

  for (const uf of unifiedFleet) {
    if (!uf._fleetId) {
      await fleetAPI.create({
        reg: uf.reg,
        type: uf.type,
        status: uf.status,
        tah: uf.tah,
        tac: uf.tac,
        lastCheck: uf.lastCheck,
        nextCheck: uf.nextCheck,
        attachments: uf.attachments,
      });
    }
  }

  for (const uc of unifiedCamo) {
    if (!uc._camoId) {
      await camoAPI.create({
        ...uc,
        updatedBy: userName,
      });
    } else {
      const f = (fleet || []).find(
        (x) => normalizeReg(x.reg) === normalizeReg(uc.reg)
      );
      if (f) {
        const fDocs = parseDocsList(f.attachments);
        const cDocs = parseDocsList(uc.attachments);
        if (fDocs.length !== cDocs.length) {
          const merged = mergeDocsLists(fDocs, cDocs);
          await Promise.all([
            fleetAPI.update(f.id, { ...f, attachments: merged }),
            camoAPI.update(uc._camoId, { ...uc, attachments: merged, updatedBy: userName }),
          ]);
        }
      }
    }
  }

  const [freshFleet, freshCamo] = await Promise.all([
    fleetAPI.list(),
    camoAPI.list(),
  ]);
  setFleet?.(freshFleet);
  setCamoList?.(freshCamo);
  return { fleet: freshFleet, camo: freshCamo };
}
