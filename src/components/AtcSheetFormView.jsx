/* ═══════════════════════════════════════════════════════════
 * ICAO MODEL ATC FLIGHT PLAN SHEET v2.0 (Matches ATC_9f90bb90.pdf)
 * Supports both Interactive React Viewer and Print-Ready HTML Fragment Export
 * ═══════════════════════════════════════════════════════════ */
import React, { useState } from "react";
import { Printer, Copy, ZoomIn, ZoomOut } from "lucide-react";
import { showToast } from "../utils/dialog";
import { formatMinutesHHMM } from "../utils/flightPlanService";

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function charCombHtml(str, len) {
  const padded = String(str || "").toUpperCase().padEnd(len, " ").slice(0, len);
  return `<span style="display:inline-flex;border:1px solid #0f172a;background:#fff">${padded
    .split("")
    .map(
      (ch, idx) =>
        `<span style="display:inline-flex;align-items:center;justify-content:center;width:14px;height:18px;font-family:monospace;font-weight:700;font-size:11px;${
          idx < len - 1 ? "border-right:1px solid #64748b;" : ""
        }">${ch === " " ? "&nbsp;" : esc(ch)}</span>`
    )
    .join("")}</span>`;
}

function xBoxHtml(letter, crossed = false) {
  return `<span style="position:relative;display:inline-flex;align-items:center;justify-content:center;width:16px;height:18px;border:1px solid #0f172a;font-family:monospace;font-weight:800;font-size:11px;background:#fff">${esc(letter)}${
    crossed
      ? `<span style="position:absolute;inset:0;background:linear-gradient(to top right,transparent calc(50% - 0.8px),#0f172a 50%,transparent calc(50% + 0.8px)),linear-gradient(to bottom right,transparent calc(50% - 0.8px),#0f172a 50%,transparent calc(50% + 0.8px))"></span>`
      : ""
  }</span>`;
}

export function buildAtcSheetHtml(ofp) {
  if (!ofp) return "";
  const eetStr = formatMinutesHHMM(
    ofp.navRows?.length ? ofp.navRows[ofp.navRows.length - 1]?.accTimeMin || 60 : 60
  );
  const enduranceStr = formatMinutesHHMM(
    Math.max(
      60,
      Math.round(
        ((ofp.fuelPlan?.plan?.kg || 2500) / Math.max(400, ofp.perfProfile?.hourlyBurnKg || 1200)) * 60
      )
    )
  );
  const pobStr = String(
    Math.max(1, (ofp.massTable?.paxCount || 0) + (ofp.crew?.totalCrewCount || 2))
  ).padStart(3, "0");

  const addressees = `${ofp.dep?.icao || "HLLM"}ZPZX ${ofp.dest?.icao || "HLUB"}ZTZX ${
    (ofp.dep?.icao || "HL").slice(0, 2)
  }LLZQZX`;
  const stdHhmm = String(ofp.std || "06:00").replace(":", "").slice(0, 4);
  const tasKn = String(ofp.perfProfile?.cruiseTas || 450).padStart(4, "0");
  const flStr = String(ofp.cruiseFl || 320).padStart(3, "0");

  return `
    <div style="font-family:Arial,Helvetica,sans-serif;color:#0f172a;background:#fff;width:100%;max-width:740px;margin:0 auto" dir="ltr">
      <div style="text-align:center;font-weight:800;font-size:14px;padding:4px 0;border:2px solid #0f172a;border-bottom:none">
        Flight Plan
      </div>
      <div style="border:2px solid #0f172a;padding:6px 8px;font-size:9px">
        <!-- PRIORITY & ADDRESSEES -->
        <div style="display:flex;align-items:flex-end;gap:8px;margin-bottom:4px">
          <div>
            <div style="font-size:7px;font-weight:700">PRIORITY</div>
            <div style="font-family:monospace;font-size:12px;font-weight:800">&lt;&lt;&equiv; FF &rarr;</div>
          </div>
          <div style="flex:1">
            <div style="font-size:7px;font-weight:700">ADDRESSEE(S)</div>
            <div style="border:1px solid #0f172a;padding:2px 6px;font-family:monospace;font-weight:700;font-size:10px;min-height:22px">${esc(addressees)}</div>
          </div>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #0f172a;padding-bottom:4px;margin-bottom:4px">
          <div style="display:flex;gap:14px">
            <div>
              <div style="font-size:7px;font-weight:700">FILING TIME</div>
              ${charCombHtml("", 6)}
            </div>
            <div>
              <div style="font-size:7px;font-weight:700">ORIGINATOR</div>
              ${charCombHtml((ofp.dep?.icao || "HLLM") + "YOYX", 8)}
            </div>
          </div>
          <span style="font-family:monospace;font-weight:800;font-size:11px">&lt;&lt;&equiv;</span>
        </div>

        <div style="font-size:7px;font-weight:700;border-bottom:2px solid #0f172a;padding-bottom:6px;margin-bottom:6px">
          SPECIFIC IDENTIFICATION OF ADDRESSEE(S) AND / OR ORIGINATOR
        </div>

        <!-- ITEM 3 / 7 / 8 -->
        <div style="display:flex;align-items:flex-end;justify-content:space-between;gap:8px;margin-bottom:6px">
          <div>
            <div style="font-size:7px;font-weight:700">3 MESSAGE TYPE</div>
            <div style="font-family:monospace;font-size:12px;font-weight:800">&lt;&lt;&equiv; (FPL</div>
          </div>
          <div>
            <div style="font-size:7px;font-weight:700">7 AIRCRAFT IDENTIFICATION</div>
            <div style="display:flex;align-items:center;gap:3px"><b style="font-family:monospace">-</b>${charCombHtml(ofp.flightNo, 7)}</div>
          </div>
          <div>
            <div style="font-size:7px;font-weight:700">8 FLIGHT RULES</div>
            <div style="display:flex;align-items:center;gap:3px"><b style="font-family:monospace">-</b>${charCombHtml(ofp.flightRules || "Y", 1)}</div>
          </div>
          <div>
            <div style="font-size:7px;font-weight:700">TYPE OF FLIGHT</div>
            <div style="display:flex;align-items:center;gap:4px">${charCombHtml(ofp.flightType || "S", 1)}<b style="font-family:monospace">&lt;&lt;&equiv;</b></div>
          </div>
        </div>

        <!-- ITEM 9 / 10 -->
        <div style="display:flex;align-items:flex-end;justify-content:space-between;gap:8px;margin-bottom:6px">
          <div>
            <div style="font-size:7px;font-weight:700">9 NUMBER</div>
            <div style="display:flex;align-items:center;gap:2px"><b style="font-family:monospace">-</b>${charCombHtml(ofp.numAircraft > 1 ? String(ofp.numAircraft) : " ", 2)}</div>
          </div>
          <div>
            <div style="font-size:7px;font-weight:700">TYPE OF AIRCRAFT</div>
            ${charCombHtml(ofp.icaoType || "E145", 4)}
          </div>
          <div>
            <div style="font-size:7px;font-weight:700">WAKE TURBULENCE CAT.</div>
            <div style="display:flex;align-items:center;gap:3px"><b style="font-family:monospace">/</b>${charCombHtml("M", 1)}</div>
          </div>
          <div style="flex:1">
            <div style="font-size:7px;font-weight:700">10 EQUIPMENT</div>
            <div style="display:flex;align-items:center;gap:4px">
              <b style="font-family:monospace">-</b>
              <div style="flex:1;border:1px solid #0f172a;padding:2px 6px;font-family:monospace;font-weight:700;font-size:10px">${esc(ofp.perfProfile?.equip || "SDFGHRWY/S")}</div>
              <b style="font-family:monospace">&lt;&lt;&equiv;</b>
            </div>
          </div>
        </div>

        <!-- ITEM 13 -->
        <div style="display:flex;align-items:flex-end;gap:16px;margin-bottom:6px">
          <div>
            <div style="font-size:7px;font-weight:700">13 DEPARTURE AERODROME</div>
            <div style="display:flex;align-items:center;gap:2px"><b style="font-family:monospace">-</b>${charCombHtml(ofp.dep?.icao || "HLLM", 4)}</div>
          </div>
          <div>
            <div style="font-size:7px;font-weight:700">TIME</div>
            <div style="display:flex;align-items:center;gap:4px">${charCombHtml(stdHhmm, 4)}<b style="font-family:monospace">&lt;&lt;&equiv;</b></div>
          </div>
        </div>

        <!-- ITEM 15 SPEED / LEVEL / ROUTE -->
        <div style="display:flex;align-items:flex-end;gap:8px;margin-bottom:4px">
          <div>
            <div style="font-size:7px;font-weight:700">15 CRUISING SPEED</div>
            <div style="display:flex;align-items:center;gap:2px"><b style="font-family:monospace">-</b>${charCombHtml("N" + tasKn, 5)}</div>
          </div>
          <div>
            <div style="font-size:7px;font-weight:700">LEVEL</div>
            <div style="display:flex;align-items:center;gap:3px">${charCombHtml("F" + flStr, 4)}<b style="font-family:monospace">&rarr;</b></div>
          </div>
          <div style="flex:1">
            <div style="font-size:7px;font-weight:700">ROUTE</div>
            <div style="border:1px solid #0f172a;padding:2px 6px;font-family:monospace;font-weight:700;font-size:9.5px;min-height:18px">${esc(ofp.atcRoute)}</div>
          </div>
        </div>
        <div style="border-bottom:1px solid #94a3b8;min-height:14px;margin-bottom:2px"></div>
        <div style="display:flex;justify-content:flex-end;border-bottom:1px solid #94a3b8;padding-bottom:2px;margin-bottom:6px">
          <b style="font-family:monospace">&lt;&lt;&equiv;</b>
        </div>

        <!-- ITEM 16 -->
        <div style="display:flex;align-items:flex-end;justify-content:space-between;gap:8px;margin-bottom:6px">
          <div>
            <div style="font-size:7px;font-weight:700">16 DESTINATION AERODROME</div>
            <div style="display:flex;align-items:center;gap:2px"><b style="font-family:monospace">-</b>${charCombHtml(ofp.dest?.icao || "HLUB", 4)}</div>
          </div>
          <div>
            <div style="font-size:7px;font-weight:700">TOTAL EET (HR MIN)</div>
            <div style="display:flex;align-items:center;gap:3px">${charCombHtml(eetStr, 4)}<b style="font-family:monospace">&rarr;</b></div>
          </div>
          <div>
            <div style="font-size:7px;font-weight:700">ALTN AERODROME</div>
            <div style="display:flex;align-items:center;gap:3px">${charCombHtml(ofp.altn1?.icao || "HLLS", 4)}<b style="font-family:monospace">&rarr;</b></div>
          </div>
          <div>
            <div style="font-size:7px;font-weight:700">2ND ALTN AERODROME</div>
            <div style="display:flex;align-items:center;gap:4px">${charCombHtml(ofp.altn2Code || "", 4)}<b style="font-family:monospace">&lt;&lt;&equiv;</b></div>
          </div>
        </div>

        <!-- ITEM 18 -->
        <div style="margin-bottom:6px">
          <div style="font-size:7px;font-weight:700">18 OTHER INFORMATION</div>
          <div style="border:1px solid #0f172a;padding:3px 6px;font-family:monospace;font-weight:700;font-size:9px;min-height:36px;word-break:break-word">
            - ${esc(ofp.item18Text)}
          </div>
          <div style="text-align:right;font-family:monospace;font-weight:800;font-size:11px;margin-top:2px">) &lt;&lt;&equiv;</div>
        </div>

        <!-- SUPPLEMENTARY SECTION 19 -->
        <div style="border-top:2px solid #0f172a;padding-top:4px">
          <div style="text-align:center;font-size:7.5px;font-weight:800;margin-bottom:5px">
            SUPPLEMENTARY INFORMATION (NOT TO BE TRANSMITTED IN FPL MESSAGES)
          </div>

          <!-- E / P / R -->
          <div style="display:flex;align-items:flex-end;justify-content:space-between;gap:8px;margin-bottom:6px">
            <div>
              <div style="font-size:7px;font-weight:700">19 ENDURANCE (HR MIN)</div>
              <div style="display:flex;align-items:center;gap:3px"><b style="font-family:monospace">- E /</b>${charCombHtml(enduranceStr, 4)}</div>
            </div>
            <div>
              <div style="font-size:7px;font-weight:700">PERSONS ON BOARD</div>
              <div style="display:flex;align-items:center;gap:3px"><b style="font-family:monospace">&rarr; P /</b>${charCombHtml(pobStr, 3)}</div>
            </div>
            <div>
              <div style="font-size:7px;font-weight:700">EMERGENCY RADIO</div>
              <div style="display:flex;align-items:center;gap:5px">
                <b style="font-family:monospace">&rarr; R /</b>
                ${xBoxHtml("U", true)} ${xBoxHtml("V", false)} ${xBoxHtml("E", false)}
              </div>
            </div>
          </div>

          <!-- SURVIVAL S / J -->
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px">
            <div>
              <div style="font-size:7px;font-weight:700">SURVIVAL EQUIPMENT (POLAR / DESERT / MARITIME / JUNGLE)</div>
              <div style="display:flex;align-items:center;gap:5px">
                <b style="font-family:monospace">&rarr;</b>
                ${xBoxHtml("S", false)} <b style="font-family:monospace">/</b>
                ${xBoxHtml("P", true)} ${xBoxHtml("D", false)} ${xBoxHtml("M", true)} ${xBoxHtml("J", true)}
              </div>
            </div>
            <div>
              <div style="font-size:7px;font-weight:700">JACKETS (LIGHT / FLOURES / UHF / VHF)</div>
              <div style="display:flex;align-items:center;gap:5px">
                <b style="font-family:monospace">&rarr;</b>
                ${xBoxHtml("J", false)} <b style="font-family:monospace">/</b>
                ${xBoxHtml("L", false)} ${xBoxHtml("F", true)} ${xBoxHtml("U", true)} ${xBoxHtml("V", true)}
              </div>
            </div>
          </div>

          <!-- DINGHIES D / -->
          <div style="display:flex;align-items:flex-end;gap:8px;margin-bottom:6px">
            <div style="display:flex;align-items:center;gap:4px">
              <b style="font-family:monospace">&rarr;</b>${xBoxHtml("D", true)}<b style="font-family:monospace">/</b>
            </div>
            <div>
              <div style="font-size:7px;font-weight:700">NUMBER</div>
              ${charCombHtml("", 2)}
            </div>
            <div>
              <div style="font-size:7px;font-weight:700">CAPACITY</div>
              ${charCombHtml("", 3)}
            </div>
            <div style="display:flex;align-items:center;gap:4px">${xBoxHtml("C", true)}<b style="font-family:monospace">&rarr;</b></div>
            <div style="flex:1">
              <div style="font-size:7px;font-weight:700">COLOUR</div>
              <div style="border:1px solid #0f172a;height:18px;background:#fff"></div>
            </div>
            <b style="font-family:monospace">&lt;&lt;&equiv;</b>
          </div>

          <!-- A / N / C -->
          <div style="margin-bottom:5px">
            <div style="font-size:7px;font-weight:700">AIRCRAFT COLOUR AND MARKINGS</div>
            <div style="display:flex;align-items:center;gap:6px">
              <b style="font-family:monospace">A /</b>
              <div style="flex:1;border:1px solid #0f172a;padding:2px 6px;font-family:monospace;font-weight:700;font-size:10px">${esc(ofp.perfProfile?.color || "WHITE / BLUE")}</div>
            </div>
          </div>

          <div style="margin-bottom:5px">
            <div style="font-size:7px;font-weight:700">REMARKS</div>
            <div style="display:flex;align-items:center;gap:6px">
              <b style="font-family:monospace">&rarr;</b>${xBoxHtml("N", true)}<b style="font-family:monospace">/</b>
              <div style="flex:1;border:1px solid #0f172a;height:18px;background:#fff"></div>
              <b style="font-family:monospace">&lt;&lt;&equiv;</b>
            </div>
          </div>

          <div style="margin-bottom:6px">
            <div style="font-size:7px;font-weight:700">PILOT-IN-COMMAND</div>
            <div style="display:flex;align-items:center;gap:6px">
              <b style="font-family:monospace">C /</b>
              <div style="flex:1;border:1px solid #0f172a;padding:2px 6px;font-family:monospace;font-weight:700;font-size:10px">${esc(ofp.crew?.pic?.name || "")}</div>
              <b style="font-family:monospace">) &lt;&lt;&equiv;</b>
            </div>
          </div>

          <div style="display:grid;grid-template-columns:1fr 2.2fr;gap:8px;border-top:1px solid #0f172a;padding-top:4px;font-size:7.5px">
            <div>
              <b>FILED BY</b>
              <div style="font-family:monospace;font-weight:700;font-size:9.5px;margin-top:2px">${esc(ofp.dispatcher || "")}</div>
            </div>
            <div style="border-left:1px solid #0f172a;padding-left:6px;min-height:24px">
              <b>SPACE RESERVED FOR ADDITIONAL REQUIREMENTS</b>
            </div>
          </div>
        </div>
      </div>
      <div style="display:flex;justify-content:space-between;font-size:8px;font-style:italic;font-weight:700;padding-top:3px">
        <span>AeroOps Dispatch - CrewBriefing</span>
        <span style="font-style:normal;font-weight:600">ICAO model ATC flight plan v2.0</span>
      </div>
    </div>
  `;
}

export function AtcSheetFormView({ ofp, onPrintOfp, lbl }) {
  const [zoom, setZoom] = useState(1);
  if (!ofp) return null;

  const sheetHtml = buildAtcSheetHtml(ofp);

  return (
    <div
      className="rounded-lg overflow-hidden flex flex-col h-full"
      style={{
        backgroundColor: "var(--bg-card)",
        border: "1px solid var(--border-default)",
      }}
    >
      <div
        className="px-2.5 py-1 flex items-center justify-between gap-2 border-b text-xs"
        style={{ backgroundColor: "var(--bg-app)", borderColor: "var(--border-default)" }}
      >
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() =>
              navigator.clipboard?.writeText(ofp.fplMessage).then(() =>
                showToast(lbl("تم نسخ رسالة الـ FPL", "ICAO FPL copied"), "success")
              )
            }
            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
            title={lbl("نسخ FPL", "Copy FPL")}
          >
            <Copy className="w-3.5 h-3.5" style={{ color: "var(--text-primary)" }} />
          </button>
          <button
            type="button"
            onClick={onPrintOfp}
            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
            title={lbl("طباعة", "Print")}
          >
            <Printer className="w-3.5 h-3.5" style={{ color: "var(--text-primary)" }} />
          </button>
        </div>

        <span className="text-[11px] font-mono tabular-nums" style={{ color: "var(--text-muted)" }}>
          ICAO Model ATC v2.0 · 1 / 1
        </span>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.4, +(z + 0.1).toFixed(1)))}
            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
            title="Zoom In"
          >
            <ZoomIn className="w-3.5 h-3.5" style={{ color: "var(--text-primary)" }} />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.65, +(z - 0.1).toFixed(1)))}
            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
            title="Zoom Out"
          >
            <ZoomOut className="w-3.5 h-3.5" style={{ color: "var(--text-primary)" }} />
          </button>
        </div>
      </div>

      <div className="p-2 overflow-auto flex-1 bg-slate-200/70 dark:bg-slate-900/60" dir="ltr">
        <div
          className="origin-top transition-transform mx-auto"
          style={{ width: "100%", maxWidth: "660px", transform: `scale(${zoom})` }}
          dangerouslySetInnerHTML={{ __html: sheetHtml }}
        />
      </div>
    </div>
  );
}
export default AtcSheetFormView;
