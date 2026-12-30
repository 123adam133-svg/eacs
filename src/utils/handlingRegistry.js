/* ═══════════════════════════════════════════════════════════
 * HANDLING REGISTRY & AIRPORT MOVEMENTS AGGREGATOR
 * - Manages registered Service / Ground Handling Companies per airport
 *   backed by Google Sheets AppConfig ("airportHandlingCompanies_v1") + localStorage
 * - Aggregates ALL recorded flight movements & Ground Services logs at any ICAO
 * ═══════════════════════════════════════════════════════════ */
import { appConfigAPI, readSheetCache, writeSheetCache } from "../api";

const CONFIG_KEY = "airportHandlingCompanies_v1";
const LOCAL_KEY = "aeroops.handlingCompanies.v1";

function safeArray(val) {
  return Array.isArray(val) ? val : [];
}

function normalizeIcao(code) {
  return String(code || "").trim().toUpperCase();
}

function normalizeCompanyRecord(item = {}) {
  return {
    id: String(item.id || `hc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`),
    airport: normalizeIcao(item.airport),
    name: String(item.name || "").trim(),
    code: String(item.code || "").trim().toUpperCase(),
    phone: String(item.phone || "").trim(),
    vhf: String(item.vhf || "").trim(),
    email: String(item.email || "").trim(),
    contactPerson: String(item.contactPerson || "").trim(),
    servicesNotes: String(item.servicesNotes || item.notes || "").trim(),
    updatedAt: item.updatedAt || new Date().toISOString(),
  };
}

export function loadHandlingCompaniesSync() {
  try {
    const cachedSheet = readSheetCache("HandlingCompanies", null);
    if (Array.isArray(cachedSheet)) return cachedSheet.map(normalizeCompanyRecord).filter((x) => x.name);
  } catch {}
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.map(normalizeCompanyRecord).filter((x) => x.name);
    }
  } catch {}
  return [];
}

function writeHandlingCompaniesLocal(list) {
  const clean = safeArray(list).map(normalizeCompanyRecord).filter((x) => x.name);
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(clean));
  } catch {}
  try {
    writeSheetCache("HandlingCompanies", clean);
  } catch {}
  return clean;
}

export async function fetchHandlingCompanies() {
  const localList = loadHandlingCompaniesSync();
  try {
    const remote = await appConfigAPI.get(CONFIG_KEY);
    if (Array.isArray(remote)) {
      return writeHandlingCompaniesLocal(remote);
    }
  } catch {}
  return localList;
}

export async function upsertHandlingCompaniesBatch(entries = []) {
  const valid = safeArray(entries)
    .map(normalizeCompanyRecord)
    .filter((rec) => rec.name);
  if (valid.length === 0) return loadHandlingCompaniesSync();

  const current = loadHandlingCompaniesSync();
  const next = [...current];
  let changed = false;

  for (const rec of valid) {
    const idx = next.findIndex(
      (c) =>
        (rec.id && String(c.id) === String(rec.id) && String(c.id).startsWith("hc_")) ||
        (c.airport === rec.airport && c.name.toLowerCase() === rec.name.toLowerCase())
    );
    if (idx >= 0) {
      const prev = next[idx];
      const merged = {
        ...prev,
        airport: rec.airport || prev.airport,
        name: rec.name || prev.name,
        code: rec.code || prev.code,
        phone: rec.phone || prev.phone,
        vhf: rec.vhf || prev.vhf,
        email: rec.email || prev.email,
        contactPerson: rec.contactPerson || prev.contactPerson,
        servicesNotes: rec.servicesNotes || prev.servicesNotes,
        updatedAt: new Date().toISOString(),
      };
      const hasDiff =
        merged.phone !== prev.phone ||
        merged.vhf !== prev.vhf ||
        merged.email !== prev.email ||
        merged.contactPerson !== prev.contactPerson ||
        merged.servicesNotes !== prev.servicesNotes ||
        merged.airport !== prev.airport ||
        merged.name !== prev.name;
      if (hasDiff) {
        next[idx] = merged;
        changed = true;
      }
    } else {
      next.unshift(rec);
      changed = true;
    }
  }

  if (!changed) return current;

  const clean = writeHandlingCompaniesLocal(next);
  try {
    await appConfigAPI.set(CONFIG_KEY, clean);
  } catch (err) {
    console.warn("Handling company cloud batch sync warning:", err?.message || err);
  }
  try {
    window.dispatchEvent(new CustomEvent("aeroops:handlingCompaniesUpdated", { detail: clean }));
  } catch {}
  return clean;
}

export async function syncFlightHandlersToCatalog(flight) {
  if (!flight || typeof flight !== "object") return loadHandlingCompaniesSync();
  const entries = [];
  const collectSector = (sec, parent = null) => {
    if (!sec || typeof sec !== "object") return;
    const dep = normalizeIcao(sec.dep || parent?.dep);
    const arr = normalizeIcao(sec.arr || parent?.arr);
    const depName = String(sec.depHandling || "").trim();
    const arrName = String(sec.arrHandling || "").trim();
    if (depName) {
      const info = sec.depHandlingInfo && typeof sec.depHandlingInfo === "object" ? sec.depHandlingInfo : {};
      entries.push({
        airport: dep,
        name: depName,
        phone: info.phone || "",
        vhf: info.vhf || "",
        email: info.email || "",
        contactPerson: info.contactPerson || "",
        servicesNotes: info.servicesNotes || "",
      });
    }
    if (arrName) {
      const info = sec.arrHandlingInfo && typeof sec.arrHandlingInfo === "object" ? sec.arrHandlingInfo : {};
      entries.push({
        airport: arr,
        name: arrName,
        phone: info.phone || "",
        vhf: info.vhf || "",
        email: info.email || "",
        contactPerson: info.contactPerson || "",
        servicesNotes: info.servicesNotes || "",
      });
    }
  };
  collectSector(flight, null);
  safeArray(flight.legs).forEach((leg) => collectSector(leg, flight));
  if (entries.length === 0) return loadHandlingCompaniesSync();
  return upsertHandlingCompaniesBatch(entries);
}

export function resolveHandlingCompanyInfo(
  name,
  icao = "",
  companiesCatalog = null,
  flights = [],
  fallbackInfo = null
) {
  const cleanName = String(name || "").trim().toLowerCase();
  if (!cleanName && !fallbackInfo) return null;
  const targetIcao = normalizeIcao(icao);
  const catalog = Array.isArray(companiesCatalog) ? companiesCatalog : loadHandlingCompaniesSync();

  const exactMatch =
    (cleanName &&
      (catalog.find(
        (c) =>
          c.name.toLowerCase() === cleanName &&
          (!targetIcao || !c.airport || c.airport === targetIcao)
      ) ||
        catalog.find((c) => c.name.toLowerCase() === cleanName))) ||
    null;

  if (exactMatch || fallbackInfo) {
    return {
      ...(exactMatch || {}),
      ...(fallbackInfo && typeof fallbackInfo === "object" ? fallbackInfo : {}),
      name: (fallbackInfo && fallbackInfo.name) || exactMatch?.name || String(name || "").trim(),
      phone: (fallbackInfo && fallbackInfo.phone) || exactMatch?.phone || "",
      vhf: (fallbackInfo && fallbackInfo.vhf) || exactMatch?.vhf || "",
      email: (fallbackInfo && fallbackInfo.email) || exactMatch?.email || "",
      contactPerson: (fallbackInfo && fallbackInfo.contactPerson) || exactMatch?.contactPerson || "",
      servicesNotes: (fallbackInfo && fallbackInfo.servicesNotes) || exactMatch?.servicesNotes || "",
    };
  }

  for (const f of safeArray(flights)) {
    const sectors = [f, ...safeArray(f?.legs)];
    for (const s of sectors) {
      if (!s) continue;
      if (String(s.depHandling || "").trim().toLowerCase() === cleanName && s.depHandlingInfo) {
        return { name: s.depHandling, airport: normalizeIcao(s.dep), ...s.depHandlingInfo };
      }
      if (String(s.arrHandling || "").trim().toLowerCase() === cleanName && s.arrHandlingInfo) {
        return { name: s.arrHandling, airport: normalizeIcao(s.arr), ...s.arrHandlingInfo };
      }
    }
  }
  return null;
}

export async function saveHandlingCompany(entry) {
  const rec = normalizeCompanyRecord(entry);
  if (!rec.name) throw new Error("Handling company name is required");
  return upsertHandlingCompaniesBatch([rec]);
}

export async function deleteHandlingCompany(id) {
  const current = loadHandlingCompaniesSync();
  const clean = writeHandlingCompaniesLocal(
    current.filter((c) => String(c.id) !== String(id))
  );
  try {
    await appConfigAPI.set(CONFIG_KEY, clean);
  } catch {}
  try {
    window.dispatchEvent(new CustomEvent("aeroops:handlingCompaniesUpdated", { detail: clean }));
  } catch {}
  return clean;
}

/**
 * Computes:
 * 1) `movements`: ALL flight & ground-service movements recorded at `icao`
 * 2) `companies`: Merged directory of service companies relevant to `icao`
 * 3) `allDatabaseCompanies`: Complete directory of ALL service companies across ALL airports
 */
export function getAirportMovementsAndHandlers(
  icao,
  flights = [],
  gsRecordsMap = null,
  companiesCatalog = null,
  settings = null
) {
  const targetIcao = normalizeIcao(icao);
  const catalog = Array.isArray(companiesCatalog)
    ? companiesCatalog
    : loadHandlingCompaniesSync();
  const gsMap =
    gsRecordsMap && typeof gsRecordsMap === "object"
      ? gsRecordsMap
      : readSheetCache("GroundServicesLog", {});

  const movements = [];
  const discoveredHandlers = new Map(); // airport-matched: targetIcao::name
  const globalHandlers = new Map(); // all-database: name

  const registerGlobal = (nameRaw, extra = {}) => {
    const name = String(nameRaw || "").trim();
    if (!name) return;
    const gKey = name.toLowerCase();
    const airCode = normalizeIcao(extra.airport);
    const existing = globalHandlers.get(gKey);
    if (!existing) {
      globalHandlers.set(gKey, {
        id: extra.id || `all_${gKey.replace(/[^a-z0-9]+/g, "_")}`,
        airport: airCode,
        airports: airCode && airCode !== "ALL" ? [airCode] : [],
        name,
        code: String(extra.code || "").trim().toUpperCase(),
        phone: String(extra.phone || "").trim(),
        vhf: String(extra.vhf || "").trim(),
        email: String(extra.email || "").trim(),
        contactPerson: String(extra.contactPerson || "").trim(),
        servicesNotes: String(extra.servicesNotes || "").trim(),
        source: extra.source || "history",
        movementsCount: extra.isMovement ? 1 : 0,
        matchesSelectedAirport: Boolean(
          targetIcao && (airCode === targetIcao || !airCode || airCode === "ALL")
        ),
      });
    } else {
      if (airCode && airCode !== "ALL" && !existing.airports.includes(airCode)) {
        existing.airports.push(airCode);
      }
      if (!existing.airport && airCode) existing.airport = airCode;
      existing.phone = existing.phone || String(extra.phone || "").trim();
      existing.vhf = existing.vhf || String(extra.vhf || "").trim();
      existing.email = existing.email || String(extra.email || "").trim();
      existing.contactPerson = existing.contactPerson || String(extra.contactPerson || "").trim();
      existing.servicesNotes = existing.servicesNotes || String(extra.servicesNotes || "").trim();
      if (extra.isMovement) existing.movementsCount += 1;
      if (extra.source === "catalog") existing.source = "catalog";
      if (targetIcao && (airCode === targetIcao || !airCode || airCode === "ALL")) {
        existing.matchesSelectedAirport = true;
      }
    }
  };

  const registerDiscovered = (nameRaw, extra = {}) => {
    const name = String(nameRaw || "").trim();
    if (!name) return;
    registerGlobal(name, extra);
    const key = `${targetIcao}::${name.toLowerCase()}`;
    const existing = discoveredHandlers.get(key);
    const mvDate = String(extra.date || "").slice(0, 10);
    if (!existing) {
      discoveredHandlers.set(key, {
        id: `disc_${targetIcao}_${name.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`,
        airport: extra.airport ?? targetIcao,
        name,
        code: String(extra.code || "").trim().toUpperCase(),
        phone: String(extra.phone || "").trim(),
        vhf: String(extra.vhf || "").trim(),
        email: String(extra.email || "").trim(),
        contactPerson: String(extra.contactPerson || "").trim(),
        servicesNotes: String(extra.servicesNotes || "").trim(),
        source: extra.source || "history",
        movementsCount: extra.isMovement ? 1 : 0,
        lastUsedDate: mvDate || "",
      });
    } else {
      existing.phone = existing.phone || String(extra.phone || "").trim();
      existing.vhf = existing.vhf || String(extra.vhf || "").trim();
      existing.email = existing.email || String(extra.email || "").trim();
      existing.contactPerson = existing.contactPerson || String(extra.contactPerson || "").trim();
      existing.servicesNotes = existing.servicesNotes || String(extra.servicesNotes || "").trim();
      if (extra.isMovement) existing.movementsCount += 1;
      if (mvDate && (!existing.lastUsedDate || mvDate > existing.lastUsedDate)) {
        existing.lastUsedDate = mvDate;
      }
      if (extra.source === "catalog") existing.source = "catalog";
    }
  };

  // 1) Pre-seed from registered catalog (both matching airport AND full database)
  catalog.forEach((c) => {
    const cAir = normalizeIcao(c.airport);
    registerGlobal(c.name, {
      ...c,
      airport: cAir,
      source: "catalog",
      isMovement: false,
    });
    if (!targetIcao || !cAir || cAir === "ALL" || cAir === targetIcao) {
      registerDiscovered(c.name, {
        ...c,
        airport: cAir || targetIcao,
        source: "catalog",
        isMovement: false,
      });
    }
  });

  // 2) Pre-seed from settings.handlingCompanies or custom FBO contacts if present
  const settingsHandlers = safeArray(settings?.handlingCompanies);
  settingsHandlers.forEach((h) => {
    if (!h) return;
    const hName = typeof h === "string" ? h : h.name;
    const hAir = typeof h === "object" ? normalizeIcao(h.airport) : "";
    registerGlobal(hName, {
      ...(typeof h === "object" ? h : {}),
      airport: hAir,
      source: "settings",
      isMovement: false,
    });
    if (!targetIcao || !hAir || hAir === targetIcao) {
      registerDiscovered(hName, {
        ...(typeof h === "object" ? h : {}),
        airport: hAir || targetIcao,
        source: "settings",
        isMovement: false,
      });
    }
  });

  // 3) Discover ALL companies across all flights globally so every airport dropdown has the full registry
  safeArray(flights).forEach((f) => {
    if (!f) return;
    const sectors = [f, ...safeArray(f.legs)];
    sectors.forEach((sec) => {
      if (!sec || typeof sec !== "object") return;
      const sDep = normalizeIcao(sec.dep || f.dep);
      const sArr = normalizeIcao(sec.arr || f.arr);
      const depH = String(sec.depHandling || "").trim();
      const arrH = String(sec.arrHandling || "").trim();
      const genH = String(sec.handling || f.handling || f.fbo || "").trim();
      if (depH) {
        registerGlobal(depH, {
          ...(sec.depHandlingInfo || {}),
          airport: sDep,
          source: "history",
          isMovement: true,
        });
      }
      if (arrH) {
        registerGlobal(arrH, {
          ...(sec.arrHandlingInfo || {}),
          airport: sArr,
          source: "history",
          isMovement: true,
        });
      }
      if (genH) {
        registerGlobal(genH, {
          airport: sDep || sArr,
          source: "history",
          isMovement: false,
        });
      }
    });
  });

  if (!targetIcao) {
    const allCompaniesList = Array.from(globalHandlers.values()).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
    return {
      movements: [],
      companies: Array.from(discoveredHandlers.values()),
      allDatabaseCompanies: allCompaniesList,
    };
  }

  const pushMovementRecord = (sector, parentFlight, legLabel = "S1") => {
    if (!sector || typeof sector !== "object") return;
    const sDep = normalizeIcao(sector.dep);
    const sArr = normalizeIcao(sector.arr);
    const matchesDep = sDep === targetIcao;
    const matchesArr = sArr === targetIcao;
    if (!matchesDep && !matchesArr) return;

    const flightId = String(parentFlight?.id || sector.id || "");
    const gs =
      sector.groundServices ||
      parentFlight?.groundServices ||
      (gsMap && (gsMap[flightId] || null));

    const dateStr = String(sector.std || parentFlight?.std || sector.date || "").slice(0, 10);
    const roles = [];
    if (matchesDep) roles.push("DEP");
    if (matchesArr) roles.push("ARR");

    roles.forEach((role) => {
      const explicitHandler =
        role === "DEP"
          ? sector.depHandling || parentFlight?.depHandling
          : sector.arrHandling || parentFlight?.arrHandling;
      const explicitInfo =
        role === "DEP"
          ? sector.depHandlingInfo || parentFlight?.depHandlingInfo
          : sector.arrHandlingInfo || parentFlight?.arrHandlingInfo;

      const fallbackGsCompany = gs?.company || gs?.operations?.[role]?.company || "";
      const fallbackServices = sector.services || parentFlight?.services || "";
      const fallbackHandling = explicitHandler || fallbackGsCompany || sector.handling || parentFlight?.handling || "";

      const stdTime = String(sector.std || "").slice(11, 16) || String(sector.std || "");
      const staTime = String(sector.sta || "").slice(11, 16) || String(sector.sta || "");
      const actStd = sector.actual?.std ? String(sector.actual.std).slice(11, 16) : "";
      const actSta = sector.actual?.sta ? String(sector.actual.sta).slice(11, 16) : "";

      movements.push({
        key: `${flightId || "mv"}_${legLabel}_${role}_${movements.length}`,
        flightId,
        flightNo: String(sector.flightNo || parentFlight?.flightNo || "—").trim(),
        sectorLabel: legLabel,
        role,
        date: dateStr,
        acft: String(sector.acft || parentFlight?.acft || "—").trim(),
        dep: sDep || "—",
        arr: sArr || "—",
        schedTime: role === "DEP" ? stdTime : staTime,
        actualTime: role === "DEP" ? actStd : actSta,
        status: String(sector.status || parentFlight?.status || "SCHEDULED").toUpperCase(),
        handlerCompany: String(fallbackHandling || "").trim(),
        handlerInfo: explicitInfo && typeof explicitInfo === "object" ? explicitInfo : null,
        supervisorName: String(gs?.supervisorName || "").trim(),
        services: String(fallbackServices || "").trim(),
        gsStatus: String(gs?.operations?.[role]?.status || gs?.status || "").trim(),
      });

      if (fallbackHandling) {
        registerDiscovered(fallbackHandling, {
          ...(explicitInfo && typeof explicitInfo === "object" ? explicitInfo : {}),
          airport: targetIcao,
          date: dateStr,
          isMovement: true,
        });
      }
    });
  };

  safeArray(flights).forEach((f) => {
    if (!f) return;
    pushMovementRecord(f, f, "S1");
    safeArray(f.legs).forEach((leg, idx) => {
      pushMovementRecord(leg, f, `S${idx + 2}`);
    });
  });

  // Also include standalone GroundServicesLog records that weren't matched to flights
  const seenKeys = new Set(movements.map((m) => `${m.flightId}:${m.role}`));
  if (gsMap && typeof gsMap === "object") {
    Object.entries(gsMap).forEach(([gsKey, gsRec]) => {
      if (!gsRec || typeof gsRec !== "object") return;
      const meta = gsRec.__flightMeta || {};
      const mDep = normalizeIcao(meta.dep || gsRec.station);
      const mArr = normalizeIcao(meta.arr);
      const matchesDep = mDep === targetIcao;
      const matchesArr = mArr === targetIcao;
      const fId = String(meta.id || gsKey);
      const dt = String(meta.std || gsRec.updatedAt || "").slice(0, 10);
      ["DEP", "ARR"].forEach((role) => {
        const comp = String(gsRec.company || gsRec.operations?.[role]?.company || "").trim();
        if (comp) {
          registerGlobal(comp, {
            airport: role === "DEP" ? mDep : mArr,
            date: dt,
            isMovement: false,
          });
        }
        if ((role === "DEP" && !matchesDep) || (role === "ARR" && !matchesArr)) return;
        if (seenKeys.has(`${fId}:${role}`)) return;
        movements.push({
          key: `gs_${gsKey}_${role}`,
          flightId: fId,
          flightNo: String(meta.flightNo || "GS").trim(),
          sectorLabel: "GS",
          role,
          date: dt,
          acft: String(meta.acft || "—").trim(),
          dep: mDep || "—",
          arr: mArr || "—",
          schedTime: String((role === "DEP" ? meta.std : meta.sta) || "").slice(11, 16),
          actualTime: "",
          status: String(gsRec.operations?.[role]?.status || "RECORDED").toUpperCase(),
          handlerCompany: comp,
          supervisorName: String(gsRec.supervisorName || "").trim(),
          services: String(gsRec.notes || "").trim(),
          gsStatus: String(gsRec.operations?.[role]?.status || "").trim(),
        });
        if (comp) {
          registerDiscovered(comp, {
            airport: targetIcao,
            date: dt,
            isMovement: true,
          });
        }
      });
    });
  }

  // Sort movements newest first
  movements.sort((a, b) => {
    const ka = `${a.date || ""}T${a.schedTime || "00:00"}`;
    const kb = `${b.date || ""}T${b.schedTime || "00:00"}`;
    return kb.localeCompare(ka);
  });

  // Sort companies: registered catalog first, then by movementsCount desc, then alphabetically
  const companies = Array.from(discoveredHandlers.values()).sort((a, b) => {
    if (a.source === "catalog" && b.source !== "catalog") return -1;
    if (b.source === "catalog" && a.source !== "catalog") return 1;
    if (b.movementsCount !== a.movementsCount) return b.movementsCount - a.movementsCount;
    return a.name.localeCompare(b.name);
  });

  const allDatabaseCompanies = Array.from(globalHandlers.values()).sort((a, b) => {
    if (a.matchesSelectedAirport && !b.matchesSelectedAirport) return -1;
    if (b.matchesSelectedAirport && !a.matchesSelectedAirport) return 1;
    if (b.movementsCount !== a.movementsCount) return b.movementsCount - a.movementsCount;
    return a.name.localeCompare(b.name);
  });

  return { movements, companies, allDatabaseCompanies };
}
