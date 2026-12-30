/* ═══════════════════════════════════════════════════════════
 * GROUND HANDLING SHEET — Printable / Downloadable A4 Replica
 * Matches the attached EACS Ground Handling Sheet 1:1 with
 * auto-filled flight, route legs, 8 ground services timings,
 * notes, and supervisor name/signature line.
 * ═══════════════════════════════════════════════════════════ */
import { printHTMLContent } from "./dialog";
import { normalizeReg } from "./fleetCamoSync";

export const GROUND_SERVICE_DEFS = [
  { key: "cleaning", ar: "التنظيفات", en: "CLEANING" },
  { key: "stairs", ar: "السلالم", en: "STEPS" },
  { key: "crewBus", ar: "حافلة الأطقم", en: "CREW BUS" },
  { key: "bagBelt", ar: "سير الحقائب", en: "BELT LOADER" },
  { key: "lavatoryCart", ar: "عربة مرحاض", en: "LAVATORY SERVIC" },
  { key: "waterCart", ar: "عربة مياه", en: "WATER SERVIC" },
  { key: "towBar", ar: "عربة الدفع", en: "PUSH BACK" },
  { key: "gpu", ar: "مولد كهرباء", en: "GROUND POWER" },
];

export const EMPTY_GROUND_SERVICES = {
  cleaning: { status: "IDLE", requestTime: "", startTime: "", endTime: "", rounds: [] },
  stairs: { status: "IDLE", requestTime: "", startTime: "", endTime: "", rounds: [] },
  crewBus: { status: "IDLE", requestTime: "", startTime: "", endTime: "", rounds: [] },
  bagBelt: { status: "IDLE", requestTime: "", startTime: "", endTime: "", rounds: [] },
  lavatoryCart: { status: "IDLE", requestTime: "", startTime: "", endTime: "", rounds: [] },
  waterCart: { status: "IDLE", requestTime: "", startTime: "", endTime: "", rounds: [] },
  towBar: { status: "IDLE", requestTime: "", startTime: "", endTime: "", rounds: [] },
  gpu: { status: "IDLE", requestTime: "", startTime: "", endTime: "", rounds: [] },
};

export function getMergedGroundServiceDefs(settings = {}) {
  const custom = Array.isArray(settings?.customGroundServices)
    ? settings.customGroundServices
    : [];
  const seen = new Set(GROUND_SERVICE_DEFS.map((d) => d.key));
  const extras = [];
  for (const c of custom) {
    const key = String(c?.key || "").trim();
    const ar = String(c?.ar || c?.en || "").trim();
    const en = String(c?.en || c?.ar || "").trim();
    if (!key || (!ar && !en) || seen.has(key)) continue;
    seen.add(key);
    extras.push({ key, ar: ar || en, en: (en || ar).toUpperCase(), isCustom: true });
  }
  return [...GROUND_SERVICE_DEFS, ...extras];
}

export function buildEmptyGroundServicesMap(defs = GROUND_SERVICE_DEFS) {
  const map = {};
  for (const d of defs) {
    map[d.key] = { status: "IDLE", requestTime: "", startTime: "", endTime: "", rounds: [] };
  }
  return map;
}

export function normalizeServiceRounds(svc = {}) {
  if (Array.isArray(svc?.rounds) && svc.rounds.length > 0) {
    return svc.rounds.map((r, idx) => ({
      id: r?.id || `r_${idx + 1}`,
      requestTime: String(r?.requestTime || ""),
      startTime: String(r?.startTime || ""),
      endTime: String(r?.endTime || ""),
      note: String(r?.note || ""),
      updatedBy: String(r?.updatedBy || ""),
      updatedAt: String(r?.updatedAt || ""),
    }));
  }
  return [
    {
      id: "r_1",
      requestTime: String(svc?.requestTime || ""),
      startTime: String(svc?.startTime || ""),
      endTime: String(svc?.endTime || ""),
      note: "",
      updatedBy: String(svc?.updatedBy || ""),
      updatedAt: String(svc?.updatedAt || ""),
    },
  ];
}

export function isFlightHandlingCompleted(flight, defs = GROUND_SERVICE_DEFS) {
  if (!flight) return false;
  if (flight.status === "CANCELLED" || flight?.actual?.cancelled) return false;
  // 1) Actual flight completed in Operations / Schedule
  if (flight?.actual?.std && flight?.actual?.sta) return true;
  const gs = flight?.groundServices;
  if (!gs || typeof gs !== "object") return false;
  // 2) Ground Services sheet explicitly finalized (final ARR save, not DEP_SAVED / IN_PROGRESS)
  const status = String(gs.sheetStatus || "").toUpperCase();
  if (status === "SAVED") return true;
  // 3) All defined services completed
  if (Array.isArray(defs) && defs.length > 0) {
    const svcs = gs.services || {};
    let doneCount = 0;
    for (const def of defs) {
      const s = svcs[def.key] || {};
      const rounds = normalizeServiceRounds(s);
      const anyEnd = rounds.some((r) => Boolean(String(r.endTime || "").trim()));
      if (String(s.status || "").toUpperCase() === "COMPLETED" || anyEnd) {
        doneCount += 1;
      }
    }
    if (doneCount === defs.length) return true;
  }
  return false;
}

export function deriveRoundStatus(round, fallbackStatus = "IDLE") {
  if (!round) return fallbackStatus;
  if (String(round.endTime || "").trim()) return "COMPLETED";
  if (String(round.startTime || "").trim()) return "IN_PROGRESS";
  if (String(round.requestTime || "").trim()) return "REQUESTED";
  return fallbackStatus === "COMPLETED" ? "COMPLETED" : "IDLE";
}

export function summarizeServiceFromRounds(rounds = [], fallbackStatus = "IDLE") {
  const list = Array.isArray(rounds) && rounds.length > 0
    ? rounds
    : [{ id: "r_1", requestTime: "", startTime: "", endTime: "" }];
  const withData = list.filter((r) => r.requestTime || r.startTime || r.endTime);
  const latest = withData.length > 0 ? withData[withData.length - 1] : list[0];
  const anyComplete = list.some((r) => String(r.endTime || "").trim());
  const anyStart = list.some((r) => String(r.startTime || "").trim());
  const anyReq = list.some((r) => String(r.requestTime || "").trim());
  let status = "IDLE";
  if (anyComplete) {
    // Completed if latest round is completed or quick-ticked
    status = deriveRoundStatus(latest, "COMPLETED") === "COMPLETED"
      ? "COMPLETED"
      : deriveRoundStatus(latest, "IN_PROGRESS");
  } else if (anyStart) {
    status = "IN_PROGRESS";
  } else if (anyReq) {
    status = "REQUESTED";
  } else if (fallbackStatus === "COMPLETED") {
    status = "COMPLETED";
  }
  return {
    requestTime: latest.requestTime || "",
    startTime: latest.startTime || "",
    endTime: latest.endTime || "",
    status,
    rounds: list,
  };
}

function escapeHtml(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function fmtDateDMY(isoStr) {
  if (!isoStr) return "";
  const raw = String(isoStr).slice(0, 10);
  const parts = raw.split("-");
  if (parts.length !== 3) return raw;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

function fmtHM(isoOrTime) {
  if (!isoOrTime) return "";
  const s = String(isoOrTime).trim();
  if (/^\d{2}:\d{2}$/.test(s)) return s;
  if (/^\d{4}$/.test(s)) return `${s.slice(0, 2)}:${s.slice(2, 4)}`;
  if (s.length >= 16 && s.includes("T")) return s.slice(11, 16);
  return s.slice(0, 5);
}

function buildRouteColumns(flight, gs) {
  const sectors = Array.isArray(flight?.sectors) && flight.sectors.length > 0
    ? flight.sectors
    : Array.isArray(flight?.legs) && flight.legs.length > 0
    ? flight.legs
    : [];

  const legs = sectors.length > 0
    ? sectors
    : [{
        dep: flight?.dep || "",
        arr: flight?.arr || "",
        std: flight?.std || "",
        sta: flight?.sta || "",
        actual: flight?.actual || {},
      }];

  // Build up to 3 station columns matching the paper form (e.g. IST | TIP | MRA)
  const route = ["", "", ""];
  const eta = ["", "", ""];
  const ata = ["", "", ""];
  const etd = ["", "", ""];
  const atd = ["", "", ""];

  const mov = gs?.movement || {};
  const fallbackAtd = gs?.atd || mov.airborne || mov.chocksOff || "";
  const fallbackAta = gs?.ata || mov.chocksOn || mov.touchdown || "";

  if (legs.length === 1) {
    const leg = legs[0];
    route[0] = String(leg.dep || "").toUpperCase();
    route[1] = String(leg.arr || "").toUpperCase();
    etd[0] = fmtHM(leg.std);
    atd[0] = fmtHM(fallbackAtd || leg.actual?.std || leg.atd);
    eta[1] = fmtHM(leg.sta);
    ata[1] = fmtHM(fallbackAta || leg.actual?.sta || leg.ata);
  } else {
    // First leg dep -> leg1 arr -> leg2 arr (up to 3 columns)
    route[0] = String(legs[0]?.dep || "").toUpperCase();
    etd[0] = fmtHM(legs[0]?.std);
    atd[0] = fmtHM(legs[0]?.actual?.std || legs[0]?.atd);

    for (let i = 0; i < Math.min(2, legs.length); i++) {
      const col = i + 1;
      route[col] = String(legs[i]?.arr || "").toUpperCase();
      eta[col] = fmtHM(legs[i]?.sta);
      ata[col] = fmtHM(
        i === 0 && gs?.ata ? gs.ata : legs[i]?.actual?.sta || legs[i]?.ata
      );
      if (legs[i + 1]) {
        etd[col] = fmtHM(legs[i + 1]?.std);
        atd[col] = fmtHM(
          i === 0 && fallbackAtd
            ? fallbackAtd
            : legs[i + 1]?.actual?.std || legs[i + 1]?.atd
        );
      } else if (col === 1 && fallbackAtd) {
        atd[col] = fmtHM(fallbackAtd);
      }
    }
  }

  return { route, eta, ata, etd, atd };
}

function splitNoteLines(notesStr, maxLines = 6) {
  const clean = String(notesStr || "").trim();
  if (!clean) return Array(maxLines).fill("");
  const rawLines = clean
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const out = [];
  for (const line of rawLines) {
    if (line.length <= 42) {
      out.push(line);
    } else {
      const words = line.split(/\s+/);
      let cur = "";
      for (const w of words) {
        if ((cur + " " + w).trim().length <= 42) {
          cur = (cur + " " + w).trim();
        } else {
          if (cur) out.push(cur);
          cur = w;
        }
      }
      if (cur) out.push(cur);
    }
  }
  while (out.length < maxLines) out.push("");
  return out.slice(0, maxLines);
}

export function buildGroundHandlingSheetHtml({
  flight = {},
  fleet = [],
  settings = {},
  inlinePreview = false,
}) {
  const gs = flight?.groundServices || {};
  const regClean = normalizeReg(flight?.acft);
  const acftMatch = (fleet || []).find((a) => normalizeReg(a?.reg) === regClean);

  const station = String(gs.station || flight?.arr || flight?.dep || "").toUpperCase();
  const company = String(
    gs.company || settings?.companyShort || settings?.companyName || flight?.client || "EACS"
  ).trim();
  const dateStr = fmtDateDMY(flight?.std || gs.claimedAt || new Date().toISOString());
  const regStr = String(flight?.acft || "").toUpperCase();
  const acftType = String(
    acftMatch?.type || acftMatch?.icaoCode || flight?.acftType || ""
  ).trim();

  const defaultPaxIn =
    String(flight?.flightNature || "").toUpperCase() === "FERRY"
      ? "FERRY"
      : flight?.paxIn !== undefined && flight?.paxIn !== ""
      ? String(flight.paxIn)
      : flight?.pax !== undefined && flight?.pax !== null && flight?.pax !== ""
      ? `PAX ${String(flight.pax).padStart(2, "0")}`
      : "";
  const paxIn = String(gs.paxIn ?? defaultPaxIn).trim();
  const paxOut = String(gs.paxOut ?? flight?.paxOut ?? "").trim();
  const flightNo = String(flight?.flightNo || "").trim();

  const { route, eta, ata, etd, atd } = buildRouteColumns(flight, gs);

  const fuelInfo = gs.fueling || {};
  const fReq = fmtHM(fuelInfo.requestTime);
  const fStart = fmtHM(fuelInfo.startTime);
  const fEnd = fmtHM(fuelInfo.endTime);
  const fQty = String(fuelInfo.quantity || "").trim();
  const fuelingParts = [];
  if (fReq) fuelingParts.push(`REQ ${fReq}`);
  if (fStart) fuelingParts.push(`S ${fStart}`);
  if (fEnd) fuelingParts.push(`E ${fEnd}`);
  const fuelingNote =
    fuelingParts.length > 0 || fQty
      ? `FUELING: ${fuelingParts.join(" / ")}${fQty ? ` (${fQty})` : ""}`
      : "";

  const allDefs = getMergedGroundServiceDefs(settings);
  const extraDefs = allDefs.filter((d) => d.isCustom);
  const servicesMap = {
    ...buildEmptyGroundServicesMap(allDefs),
    ...(gs.services || {}),
  };

  // Extra custom services summary lines in NOTES so they always print cleanly
  const extraServiceNotes = extraDefs
    .map((def) => {
      const rounds = normalizeServiceRounds(servicesMap[def.key]);
      const filled = rounds.filter((r) => r.requestTime || r.startTime || r.endTime);
      if (filled.length === 0) return "";
      const parts = filled.map((r) => {
        const segs = [];
        if (r.requestTime) segs.push(`R ${fmtHM(r.requestTime)}`);
        if (r.startTime) segs.push(`S ${fmtHM(r.startTime)}`);
        if (r.endTime) segs.push(`E ${fmtHM(r.endTime)}`);
        return segs.join("/");
      });
      return `${def.en}: ${parts.join(" | ")}`;
    })
    .filter(Boolean);

  const mov = gs.movement || {};
  const movParts = [];
  if (mov.doorClose) movParts.push(`DOOR ${fmtHM(mov.doorClose)}`);
  if (mov.chocksOff) movParts.push(`OFF ${fmtHM(mov.chocksOff)}`);
  if (mov.pushBack) movParts.push(`PB ${fmtHM(mov.pushBack)}`);
  if (mov.taxi) movParts.push(`TAXI ${fmtHM(mov.taxi)}`);
  if (mov.airborne) movParts.push(`AIR ${fmtHM(mov.airborne)}`);
  if (mov.touchdown) movParts.push(`TDN ${fmtHM(mov.touchdown)}`);
  if (mov.chocksOn) movParts.push(`ON ${fmtHM(mov.chocksOn)}`);
  const movNote = movParts.length > 0 ? `MVT: ${movParts.join(" / ")}` : "";

  const combinedNotes = [
    movNote,
    fuelingNote,
    ...extraServiceNotes,
    gs.operations?.ARR?.notes ? `ARR: ${gs.operations.ARR.notes}` : "",
    gs.operations?.DEP?.notes ? `DEP: ${gs.operations.DEP.notes}` : "",
    gs.notes,
    flight?.notes,
  ]
    .map((s) => String(s || "").trim())
    .filter((s, idx, arr) => s && arr.indexOf(s) === idx)
    .join("\n");
  const noteLines = splitNoteLines(combinedNotes, 6);

  // Support multiple rounds per service across consecutive table rows!
  const roundsByKey = {};
  let maxRounds = 1;
  for (const def of GROUND_SERVICE_DEFS) {
    const rList = normalizeServiceRounds(servicesMap[def.key]);
    roundsByKey[def.key] = rList;
    if (rList.length > maxRounds) maxRounds = rList.length;
  }
  const effectiveRounds = Math.min(maxRounds, 6);

  const hasAnyReqTime = GROUND_SERVICE_DEFS.some((def) =>
    roundsByKey[def.key].some((r) => Boolean(fmtHM(r.requestTime)))
  );

  const serviceRoundRows = Array.from({ length: effectiveRounds })
    .map((_, rIdx) => {
      const cells = GROUND_SERVICE_DEFS.map((def) => {
        const svc = servicesMap[def.key] || {};
        const round = roundsByKey[def.key][rIdx];
        if (!round) {
          return `<td class="svc-sub"></td><td class="svc-sub"></td>`;
        }
        const st = deriveRoundStatus(round, rIdx === 0 ? String(svc.status || "IDLE").toUpperCase() : "IDLE");
        const sTime = fmtHM(round.startTime);
        const eTime = fmtHM(round.endTime);
        const rTime = fmtHM(round.requestTime);

        if (sTime || eTime) {
          return `
            <td class="svc-sub">${escapeHtml(sTime || (st === "COMPLETED" ? "/" : ""))}${rTime && effectiveRounds > 1 ? `<div class="req-inline">R ${escapeHtml(rTime)}</div>` : ""}</td>
            <td class="svc-sub">${escapeHtml(eTime || (st === "COMPLETED" ? "/" : ""))}</td>
          `;
        }
        if (st === "COMPLETED") {
          return `
            <td class="svc-sub tick">/</td>
            <td class="svc-sub tick">/</td>
          `;
        }
        if (st === "IN_PROGRESS") {
          return `
            <td class="svc-sub tick">/</td>
            <td class="svc-sub"></td>
          `;
        }
        if (rTime && effectiveRounds > 1) {
          return `<td class="svc-sub" colspan="2"><div class="req-inline">R ${escapeHtml(rTime)}</div></td>`;
        }
        return `<td class="svc-sub"></td><td class="svc-sub"></td>`;
      }).join("");
      return `<tr class="svc-active-row">${cells}</tr>`;
    })
    .join("");

  const reqCellsRow =
    hasAnyReqTime && effectiveRounds === 1
      ? `<tr>${GROUND_SERVICE_DEFS.map((def) => {
          const rTime = fmtHM(roundsByKey[def.key][0]?.requestTime);
          return `<td class="svc-req" colspan="2">${rTime ? `REQ ${escapeHtml(rTime)}` : ""}</td>`;
        }).join("")}</tr>`
      : "";

  const usedRows = effectiveRounds + (reqCellsRow ? 1 : 0);
  const blankRowsCount = Math.max(2, 9 - usedRows);
  const blankServiceRows = Array.from({ length: blankRowsCount })
    .map(
      () => `<tr>${GROUND_SERVICE_DEFS.map(() => `<td class="svc-sub"></td><td class="svc-sub"></td>`).join("")}</tr>`
    )
    .join("");

  const systemLogo =
    settings?.logo ||
    settings?.companyLogo ||
    settings?.logoUrl ||
    settings?.headerLogo ||
    "";
  const logoHtml = systemLogo
    ? `<div style="display:flex;align-items:center;gap:12px;">
         <img src="${escapeHtml(systemLogo)}" alt="${escapeHtml(company || "Logo")}" style="max-height:58px;max-width:170px;object-fit:contain;" />
         <div style="display:flex;flex-direction:column;line-height:1.15;">
           <div style="font:800 13px/1.1 Arial,sans-serif;color:#111827;">${escapeHtml(settings?.companyName || company || "EACS")}</div>
           <div style="font:600 9px/1.2 Arial,sans-serif;color:#475569;">${escapeHtml(settings?.companyShort || "Ground Handling Operations")}</div>
         </div>
       </div>`
    : `<div style="display:flex;flex-direction:column;align-items:flex-start;line-height:1.1;">
         <div style="font:900 28px/1 'Arial Black',Arial,sans-serif;letter-spacing:-1px;color:#111827;">${escapeHtml(company || "EACS")}</div>
         <div style="font:700 8px/1.2 Arial,sans-serif;color:#334155;margin-top:2px;">${escapeHtml(settings?.companyName || "Executive Authority For Special Flights")}</div>
       </div>`;

  const handoverLog = Array.isArray(gs.handoverLog) ? gs.handoverLog : [];
  const lastHandover = handoverLog.find((h) => h?.type === "HANDOVER");
  const supervisorLine = gs.supervisorName
    ? `${escapeHtml(gs.supervisorName)}${gs.claimedAt ? ` <span style="font-size:10px;color:#475569;">(${escapeHtml(fmtHM(gs.claimedAt))} UTC)</span>` : ""}`
    : "&nbsp;";

  const bodyContent = `
    <div class="ghs-page">
      <div class="ghs-logo">${logoHtml}</div>
      <div class="ghs-title">Ground Handling Sheet</div>

      <!-- TOP FLIGHT DETAILS TABLE -->
      <table class="ghs-top">
        <colgroup>
          <col style="width:12.5%" />
          <col style="width:17.5%" />
          <col style="width:14%" />
          <col style="width:7.5%" />
          <col style="width:7.5%" />
          <col style="width:7.5%" />
          <col style="width:33.5%" />
        </colgroup>
        <tbody>
          <tr>
            <td class="lbl-cell">Station<br/><span class="ar">المحطة</span></td>
            <td class="val-cell bold">${escapeHtml(station)}</td>
            <td class="lbl-cell">Flight NO<br/><span class="ar">رقم الرحلة</span></td>
            <td class="val-cell bold center" colspan="3">${escapeHtml(flightNo)}</td>
            <td class="lbl-cell center">NOTES<br/><span class="ar">ملاحظات</span></td>
          </tr>
          <tr>
            <td class="lbl-cell">Company<br/><span class="ar">الشركة</span></td>
            <td class="val-cell bold">${escapeHtml(company)}</td>
            <td class="lbl-cell">Route<br/><span class="ar">خط السير</span></td>
            <td class="val-cell bold center">${escapeHtml(route[0])}</td>
            <td class="val-cell bold center">${escapeHtml(route[1])}</td>
            <td class="val-cell bold center">${escapeHtml(route[2])}</td>
            <td class="note-cell">${escapeHtml(noteLines[0])}</td>
          </tr>
          <tr>
            <td class="lbl-cell">Date<br/><span class="ar">التاريخ</span></td>
            <td class="val-cell mono">${escapeHtml(dateStr)}</td>
            <td class="lbl-cell">ETA<br/><span class="ar">الوقت المتوقع للهبوط</span></td>
            <td class="val-cell mono center">${escapeHtml(eta[0])}</td>
            <td class="val-cell mono center">${escapeHtml(eta[1])}</td>
            <td class="val-cell mono center">${escapeHtml(eta[2])}</td>
            <td class="note-cell">${escapeHtml(noteLines[1])}</td>
          </tr>
          <tr>
            <td class="lbl-cell">Registration<br/><span class="ar">حروف التسجيل</span></td>
            <td class="val-cell mono bold">${escapeHtml(regStr)}</td>
            <td class="lbl-cell">ATA<br/><span class="ar">الوقت الفعلي للهبوط</span></td>
            <td class="val-cell mono center">${escapeHtml(ata[0])}</td>
            <td class="val-cell mono center">${escapeHtml(ata[1])}</td>
            <td class="val-cell mono center">${escapeHtml(ata[2])}</td>
            <td class="note-cell">${escapeHtml(noteLines[2])}</td>
          </tr>
          <tr>
            <td class="lbl-cell">A/C Type<br/><span class="ar">نوع الطائرة</span></td>
            <td class="val-cell bold">${escapeHtml(acftType)}</td>
            <td class="lbl-cell">ETD<br/><span class="ar">الوقت المتوقع للإقلاع</span></td>
            <td class="val-cell mono center">${escapeHtml(etd[0])}</td>
            <td class="val-cell mono center">${escapeHtml(etd[1])}</td>
            <td class="val-cell mono center">${escapeHtml(etd[2])}</td>
            <td class="note-cell">${escapeHtml(noteLines[3])}</td>
          </tr>
          <tr>
            <td class="lbl-cell">PAX IN<br/><span class="ar">ركوب الركاب</span></td>
            <td class="val-cell">${escapeHtml(paxIn)}</td>
            <td class="lbl-cell">ATD<br/><span class="ar">الوقت الفعلي للإقلاع</span></td>
            <td class="val-cell mono center">${escapeHtml(atd[0])}</td>
            <td class="val-cell mono center">${escapeHtml(atd[1])}</td>
            <td class="val-cell mono center">${escapeHtml(atd[2])}</td>
            <td class="note-cell">${escapeHtml(noteLines[4])}</td>
          </tr>
          <tr>
            <td class="lbl-cell">PAX OUT<br/><span class="ar">نزول الركاب</span></td>
            <td class="val-cell">${escapeHtml(paxOut)}</td>
            <td class="lbl-cell"></td>
            <td class="val-cell"></td>
            <td class="val-cell"></td>
            <td class="val-cell"></td>
            <td class="note-cell">${escapeHtml(noteLines[5])}</td>
          </tr>
        </tbody>
      </table>

      <!-- BOTTOM 8 SERVICES TABLE -->
      <table class="ghs-svc">
        <thead>
          <tr>
            ${GROUND_SERVICE_DEFS.map(
              (def) =>
                `<th colspan="2">${escapeHtml(def.en)}<br/><span class="ar">${escapeHtml(def.ar)}</span></th>`
            ).join("")}
          </tr>
        </thead>
        <tbody>
          ${serviceRoundRows}
          ${reqCellsRow}
          ${blankServiceRows}
        </tbody>
      </table>

      <!-- SUPERVISOR SIGNATURE FOOTER -->
      <div class="ghs-footer">
        <div class="sup-row">
          <span class="sup-label">NAME OF SUPERVISOR:</span>
          <span class="sup-line">${supervisorLine}</span>
        </div>
        ${
          lastHandover
            ? `<div class="ho-note">Handover: ${escapeHtml(lastHandover.from)} &rarr; ${escapeHtml(lastHandover.to)} (${escapeHtml(fmtHM(lastHandover.at))} UTC)</div>`
            : ""
        }
      </div>
    </div>
  `;

  const styles = `
    @page { size: A4 portrait; margin: 12mm 10mm; }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 0; background: #fff; color: #0f172a; font-family: Arial, "Segoe UI", Tahoma, sans-serif; }
    .ghs-page { width: 100%; max-width: 780px; margin: 0 auto; padding: ${inlinePreview ? "14px" : "8px 4px"}; background: #fff; color: #0f172a; }
    .ghs-logo { margin-bottom: 10px; min-height: 44px; display: flex; align-items: center; }
    .ghs-title { text-align: center; font-size: 22px; font-weight: 800; letter-spacing: 0.01em; margin: 6px 0 22px; color: #111827; }
    table.ghs-top, table.ghs-svc { width: 100%; border-collapse: collapse; table-layout: fixed; }
    table.ghs-top td, table.ghs-svc th, table.ghs-svc td {
      border: 1px solid #334155;
      padding: 4px 5px;
      font-size: 10.5px;
      vertical-align: middle;
      color: #0f172a;
    }
    .lbl-cell {
      background: #cbd5e1 !important;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
      text-align: center;
      font-weight: 700;
      font-size: 10px;
      line-height: 1.2;
    }
    .lbl-cell .ar, .ghs-svc th .ar { font-weight: 600; font-size: 9.5px; direction: rtl; display: inline-block; }
    .val-cell { height: 30px; background: #fff; font-size: 11px; color: #0f2957; }
    .val-cell.bold { font-weight: 700; }
    .val-cell.mono { font-family: "Courier New", monospace; }
    .center { text-align: center; }
    .note-cell { height: 30px; font-size: 10px; padding: 3px 6px; vertical-align: middle; color: #0f2957; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
    table.ghs-svc { margin-top: 16px; }
    table.ghs-svc th {
      background: #94a3b8 !important;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
      text-align: center;
      font-size: 9.5px;
      font-weight: 800;
      line-height: 1.25;
      padding: 6px 2px;
      color: #0f172a;
    }
    .svc-sub { height: 28px; text-align: center; font-family: "Courier New", monospace; font-size: 10px; font-weight: 700; color: #0f2957; padding: 2px 1px !important; }
    .svc-sub.tick { font-size: 14px; font-weight: 900; color: #0f2957; }
    .svc-req { height: 24px; text-align: center; font-family: "Courier New", monospace; font-size: 8.5px; font-weight: 700; color: #475569; padding: 1px 2px !important; background: #f8fafc; }
    .req-inline { font-size: 7.5px; font-weight: 600; color: #64748b; line-height: 1; margin-top: 1px; }
    .ghs-footer { margin-top: 24px; padding: 0 18px; }
    .sup-row { display: flex; align-items: baseline; gap: 10px; }
    .sup-label { font-size: 11px; font-weight: 800; color: #0f172a; white-space: nowrap; letter-spacing: 0.03em; }
    .sup-line { flex: 1; border-bottom: 1.5px dotted #334155; font-size: 13px; font-weight: 700; color: #0f2957; padding: 0 8px 2px; min-height: 22px; }
    .ho-note { margin-top: 6px; font-size: 9.5px; font-family: "Courier New", monospace; color: #475569; }
    @media print {
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  `;

  if (inlinePreview) {
    return `<style>${styles}</style>${bodyContent}`;
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Ground Handling Sheet - ${escapeHtml(flightNo || regStr || "Flight")}</title>
  <style>${styles}</style>
</head>
<body>${bodyContent}</body>
</html>`;
}

export function printGroundHandlingSheet({ flight, fleet = [], settings = {} }) {
  const html = buildGroundHandlingSheetHtml({ flight, fleet, settings, inlinePreview: false });
  const title = `Ground Handling Sheet - ${flight?.flightNo || flight?.acft || "Flight"}`;
  printHTMLContent(html, title);
}

export function downloadGroundHandlingSheetHtml({ flight, fleet = [], settings = {} }) {
  const html = buildGroundHandlingSheetHtml({ flight, fleet, settings, inlinePreview: false });
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const safeName = String(flight?.flightNo || flight?.acft || "flight")
    .replace(/[^a-zA-Z0-9_-]/g, "_");
  const datePart = String(flight?.std || "").slice(0, 10) || "sheet";
  a.href = url;
  a.download = `Ground_Handling_Sheet_${safeName}_${datePart}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
