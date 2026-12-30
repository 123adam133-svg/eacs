/* ═══════════════════════════════════════════════════════════
 * MODAL Component
 * ═══════════════════════════════════════════════════════════ */
import React from "react";
import { X } from "lucide-react";

export function Modal({
  open,
  title,
  onClose,
  children,
  footer,
  wide,
  size,
}) {
  if (!open) return null;

  const resolvedSize = size || (wide ? "wide" : "md");
  const isScreen = resolvedSize === "screen";
  const isFull = resolvedSize === "full" || isScreen;
  const sizeClass = isScreen
    ? "w-screen h-screen max-w-none max-h-none rounded-none flex flex-col"
    : resolvedSize === "full"
    ? "w-[96vw] max-w-[1680px] h-[94vh] flex flex-col"
    : resolvedSize === "wide"
    ? "max-w-5xl max-h-[92vh] overflow-auto"
    : resolvedSize === "sm"
    ? "max-w-md max-h-[90vh] overflow-auto"
    : "max-w-lg max-h-[92vh] overflow-auto";

  return (
    <div
      className={`fixed inset-0 bg-black/55 backdrop-blur-xs z-50 flex items-center justify-center ${
        isScreen ? "p-0" : isFull ? "p-1.5 sm:p-2.5" : "p-2.5 sm:p-3"
      } fade-in`}
      onClick={onClose}
    >
      <div
        className={`bg-white dark:bg-slate-800 ${isScreen ? "rounded-none border-0" : "rounded-xl border border-slate-200 dark:border-slate-700"} w-full ${sizeClass} overflow-hidden shadow-2xl`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex justify-between items-center px-3.5 py-2 border-b border-slate-200 dark:border-slate-700 sticky top-0 bg-white dark:bg-slate-800 z-10 shrink-0">
          <h3 className="font-bold text-sm text-slate-800 dark:text-slate-100 truncate">
            {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className={isFull ? "p-2.5 sm:p-3 flex-1 min-h-0 overflow-y-auto" : "p-3 sm:p-3.5"}>
          {children}
        </div>

        {/* Footer */}
        {footer && (
          <div className="px-3.5 py-2 border-t border-slate-200 dark:border-slate-700 flex justify-end gap-2 sticky bottom-0 bg-white dark:bg-slate-800 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export default Modal;
