/* ═══════════════════════════════════════════════════════════
 * FORM & GENDEC WHATSAPP SHARE MODAL
 * Shares Flight Forms & General Declaration (GD) via WhatsApp:
 * - Native PDF file share via Web Share API (mobile WhatsApp)
 * - Direct WhatsApp message link (<a target="_blank">)
 * - One-click PDF download & copy formatted dispatch text
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useEffect } from "react";
import {
  X,
  Copy,
  Check,
  Download,
  Share2,
  Loader2,
  MessageCircle,
  FileText,
} from "lucide-react";
import { useBiText, useLangMode } from "../contexts";
import { showToast } from "../utils/dialog";

export function FormWhatsAppModal({
  open,
  title = "",
  subtitle = "",
  defaultMessage = "",
  pdfFile = null,
  pdfFileName = "",
  generatingPdf = false,
  onDownloadPdf,
  onClose,
}) {
  const lbl = useBiText();
  const langMode = useLangMode();
  const [message, setMessage] = useState(defaultMessage);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open) {
      setMessage(defaultMessage || "");
      setCopied(false);
    }
  }, [open, defaultMessage]);

  if (!open) return null;

  const waHref = `https://wa.me/?text=${encodeURIComponent(message || "")}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message || "");
      setCopied(true);
      showToast(lbl("تم نسخ النص بنجاح", "Message copied"), "success");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast(lbl("تعذر النسخ التلقائي", "Could not copy text"), "warning");
    }
  };

  const handleNativeSharePdf = async () => {
    if (pdfFile && typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        if (!navigator.canShare || navigator.canShare({ files: [pdfFile] })) {
          await navigator.share({
            title: title || pdfFileName || "Flight Document",
            text: message || "",
            files: [pdfFile],
          });
          return;
        }
      } catch (err) {
        if (err?.name === "AbortError") return;
      }
    }
    // Fallback for desktop browsers that don't support sharing files directly
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(message || "");
      }
    } catch {}
    if (typeof onDownloadPdf === "function") {
      await onDownloadPdf();
    }
    showToast(
      lbl(
        "تم تحميل ملف PDF ونسخ الرسالة — أرفقه مباشرة في محادثة واتساب",
        "PDF downloaded & message copied — attach it directly in WhatsApp"
      ),
      "info"
    );
  };

  return (
    <div
      dir={langMode === "en" ? "ltr" : "rtl"}
      className="fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-4"
      style={{
        backgroundColor: "rgba(0,0,0,0.65)",
        backdropFilter: "blur(3px)",
      }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border-default)",
          color: "var(--text-primary)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="px-4 py-3 flex items-center justify-between gap-2 text-white"
          style={{
            background: "linear-gradient(135deg, #16a34a 0%, #059669 100%)",
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-white/20 flex items-center justify-center shrink-0">
              <MessageCircle className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-black truncate">
                {lbl("إرسال عبر واتساب", "Send via WhatsApp")}
              </div>
              <div className="text-[11px] opacity-90 truncate">
                {title} {subtitle ? `· ${subtitle}` : ""}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/20 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-3 overflow-y-auto">
          {/* PDF Status Row */}
          <div
            className="p-2.5 rounded-xl border flex items-center justify-between gap-2 text-xs"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
            }}
          >
            <div className="flex items-center gap-2 min-w-0">
              {generatingPdf ? (
                <Loader2 className="w-4 h-4 animate-spin text-emerald-500 shrink-0" />
              ) : (
                <FileText className="w-4 h-4 text-emerald-500 shrink-0" />
              )}
              <span className="truncate font-semibold">
                {generatingPdf
                  ? lbl("جاري تجهيز ملف PDF للمشاركة...", "Preparing PDF for sharing...")
                  : pdfFile
                  ? pdfFileName || pdfFile.name
                  : lbl("ملف PDF غير متاح حالياً", "PDF preview unavailable")}
              </span>
            </div>
            {!generatingPdf && pdfFile && (
              <span className="text-[10.5px] font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                {Math.max(1, Math.round(pdfFile.size / 1024))} KB
              </span>
            )}
          </div>

          {/* Editable WhatsApp Message */}
          <div className="space-y-1.5">
            <label
              className="text-xs font-bold block"
              style={{ color: "var(--text-muted)" }}
            >
              {lbl("نص الرسالة (يمكن تعديله قبل الإرسال)", "Message (editable before sending)")}
            </label>
            <textarea
              rows={7}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              dir="ltr"
              className="w-full p-3 rounded-xl border text-xs font-mono leading-relaxed outline-none focus:ring-2 focus:ring-emerald-500/35 resize-none"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "var(--border-default)",
                color: "var(--text-primary)",
              }}
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div
          className="p-3.5 border-t space-y-2"
          style={{ borderColor: "var(--border-default)" }}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              disabled={generatingPdf}
              onClick={handleNativeSharePdf}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              {generatingPdf ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Share2 className="w-4 h-4" />
              )}
              <span>{lbl("مشاركة PDF عبر واتساب", "Share PDF on WhatsApp")}</span>
            </button>

            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#25D366] hover:bg-[#20bd5a] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition"
            >
              <MessageCircle className="w-4 h-4" />
              <span>{lbl("فتح واتساب بالنص", "Open WhatsApp Text")}</span>
            </a>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition hover:opacity-85 cursor-pointer"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "var(--border-default)",
                color: "var(--text-primary)",
              }}
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copied ? lbl("تم النسخ", "Copied") : lbl("نسخ النص", "Copy Text")}</span>
            </button>

            <button
              type="button"
              disabled={generatingPdf || typeof onDownloadPdf !== "function"}
              onClick={() => onDownloadPdf?.()}
              className="min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition hover:opacity-85 disabled:opacity-45 cursor-pointer"
              style={{
                backgroundColor: "var(--bg-app)",
                borderColor: "var(--border-default)",
                color: "var(--text-primary)",
              }}
            >
              <Download className="w-3.5 h-3.5 text-sky-500" />
              <span>{lbl("تحميل PDF", "Download PDF")}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
