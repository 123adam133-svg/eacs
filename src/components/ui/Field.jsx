/* ═══════════════════════════════════════════════════════════
 * FIELD Component — Label + Input wrapper
 * ═══════════════════════════════════════════════════════════ */
import React from "react";

export function Field({ label, children, span, compact = false, rightHint = null }) {
  const spanClass = span
    ? compact
      ? "sm:col-span-2"
      : "md:col-span-2"
    : "";
  return (
    <label className={`block min-w-0 ${spanClass}`}>
      <div className="flex items-center justify-between gap-1">
        <span
          className={`${
            compact ? "text-[10px] leading-tight" : "text-[11px]"
          } font-semibold text-slate-600 dark:text-slate-400 truncate`}
        >
          {label}
        </span>
        {rightHint && <span className="shrink-0">{rightHint}</span>}
      </div>
      <div className={compact ? "mt-0.5" : "mt-0.5"}>{children}</div>
    </label>
  );
}

export default Field;
