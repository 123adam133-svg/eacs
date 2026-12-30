/* ═══════════════════════════════════════════════════════════
 * AIRCRAFT STATUS BADGE
 * ═══════════════════════════════════════════════════════════ */
import React from "react";
import { getAircraftStatus } from "../../config/constants";
import { useBiText } from "../../contexts";

export function AircraftStatusBadge({ status }) {
  const s = getAircraftStatus(status);
  const lbl = useBiText();

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap shrink-0 ${s.color}`}
    >
      <span
        className="w-1.5 h-1.5 rounded-full shrink-0"
        style={{ background: s.dot }}
      />
      {lbl(s.ar, s.en)}
    </span>
  );
}

export default AircraftStatusBadge;
