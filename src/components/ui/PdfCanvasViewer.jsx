/* ═══════════════════════════════════════════════════════════
 * PDF CANVAS VIEWER — Canvas-based PDF Renderer
 * ═══════════════════════════════════════════════════════════
 * Renders PDF documents onto HTML5 Canvas elements using pdfjs-dist.
 * Bypasses Chrome iframe restrictions ("This page has been blocked by Chrome")
 * and works safely inside embedded preview modals, iframes, and mobile browsers.
 * Safe against ArrayBuffer detachment, Drive redirects, & non-PDF payloads.
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useEffect, useRef, useCallback } from "react";
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import {
  ZoomIn,
  ZoomOut,
  Printer,
  Download,
  RotateCw,
  Loader2,
  AlertTriangle,
  RefreshCw,
  Maximize2,
  Minimize2,
} from "lucide-react";
import { toPreviewFileUrl, extractDriveFileId } from "../../api";

if (typeof window !== "undefined") {
  pdfjsLib.GlobalWorkerOptions.workerSrc = "/api/pdfjs/pdf.worker.min.mjs";
}

const PDFJS_OPTIONS = {
  cMapUrl: "/api/pdfjs/cmaps/",
  cMapPacked: true,
  standardFontDataUrl: "/api/pdfjs/standard_fonts/",
};

/**
 * Searches the first 2048 bytes for the `%PDF-` signature (`0x25 0x50 0x44 0x46 0x2D`).
 * Returns byte index if found, otherwise -1.
 */
function findPdfMagicOffset(bytes) {
  if (!bytes || bytes.byteLength < 5) return -1;
  const limit = Math.min(bytes.byteLength - 4, 2048);
  for (let i = 0; i < limit; i++) {
    if (
      bytes[i] === 0x25 &&
      bytes[i + 1] === 0x50 &&
      bytes[i + 2] === 0x44 &&
      bytes[i + 3] === 0x46 &&
      bytes[i + 4] === 0x2d
    ) {
      return i;
    }
  }
  return -1;
}

/**
 * Inspects non-PDF byte payloads (images, HTML, Drive interstitials, JSON errors)
 * so the viewer can render images/HTML natively or show an actionable message.
 */
function detectNonPdfPayload(bytes, contentType = "") {
  if (!bytes || bytes.byteLength === 0) {
    return { kind: "empty" };
  }

  const ct = String(contentType || "").toLowerCase();

  // Image magic numbers (PNG, JPEG, GIF, WEBP)
  if (
    bytes.byteLength >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return { kind: "image", mime: "image/png" };
  }
  if (
    bytes.byteLength >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return { kind: "image", mime: "image/jpeg" };
  }
  if (
    bytes.byteLength >= 4 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38
  ) {
    return { kind: "image", mime: "image/gif" };
  }
  if (
    bytes.byteLength >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { kind: "image", mime: "image/webp" };
  }
  if (ct.startsWith("image/")) {
    return { kind: "image", mime: ct.split(";")[0].trim() };
  }

  let headText = "";
  try {
    headText = new TextDecoder("utf-8", { fatal: false })
      .decode(bytes.subarray(0, Math.min(bytes.byteLength, 1536)))
      .trim()
      .toLowerCase();
  } catch {}

  if (headText.startsWith("<svg") || (headText.startsWith("<?xml") && headText.includes("<svg"))) {
    return { kind: "image", mime: "image/svg+xml" };
  }

  if (headText.startsWith("{")) {
    try {
      const fullJson = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
      const parsed = JSON.parse(fullJson);
      if (parsed && (parsed.error || parsed.ok === false || parsed.message)) {
        return {
          kind: "json_error",
          message: parsed.error || parsed.message || "تعذر تحميل المستند من الخادم",
        };
      }
    } catch {}
  }

  if (
    ct.includes("text/html") ||
    headText.startsWith("<!doctype html") ||
    headText.startsWith("<html") ||
    headText.startsWith("<head") ||
    headText.startsWith("<body") ||
    headText.startsWith("<div") ||
    headText.startsWith("<table")
  ) {
    if (
      headText.includes("accounts.google.com") ||
      headText.includes("virus scan warning") ||
      headText.includes("google drive - quota") ||
      headText.includes("servicelogin") ||
      headText.includes("drive.google.com/file")
    ) {
      return { kind: "drive_interstitial" };
    }
    const html = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
    return { kind: "html", html };
  }

  return { kind: "unknown" };
}

function decodeBase64ToUint8Array(base64Str) {
  const cleaned = String(base64Str || "")
    .replace(/\s+/g, "")
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const binaryStr = atob(cleaned);
  const bytes = new Uint8Array(binaryStr.length);
  for (let i = 0; i < binaryStr.length; i++) {
    bytes[i] = binaryStr.charCodeAt(i);
  }
  return bytes;
}

/**
 * Resolves any source (Uint8Array, ArrayBuffer, Blob, Data URL, Blob URL, Drive URL, HTTP URL)
 * into a validated PDF document or an image/HTML fallback view.
 */
async function loadViewerContent(source, fileName = "") {
  if (!source) throw new Error("لا يوجد ملف PDF للعرض");

  let rawBytes = null;
  let contentType = "";

  // 1. Uint8Array or ArrayBuffer
  if (source instanceof Uint8Array || source instanceof ArrayBuffer) {
    const srcBytes = source instanceof Uint8Array ? source : new Uint8Array(source);
    if (srcBytes.byteLength === 0 || srcBytes.buffer?.detached) {
      throw new Error("بيانات المستند غير متاحة (Buffer detached) — يرجى إعادة تحديث المعاينة");
    }
    rawBytes = new Uint8Array(srcBytes.byteLength);
    rawBytes.set(srcBytes);
  }
  // 2. Blob
  else if (source instanceof Blob) {
    contentType = source.type || "";
    rawBytes = new Uint8Array(await source.arrayBuffer());
  }
  // 3. String (Data URL, Blob URL, Google Drive URL, or HTTP/API URL)
  else if (typeof source === "string") {
    const trimmed = source.trim();
    if (!trimmed) throw new Error("لا يوجد ملف PDF للعرض");
    if (trimmed.includes("[Data URL")) {
      throw new Error("هذا الملف غير مخزن بشكل كامل — يرجى إعادة رفعه وحفظه في Google Drive");
    }

    if (trimmed.startsWith("data:")) {
      const commaIdx = trimmed.indexOf(",");
      const meta = commaIdx >= 0 ? trimmed.slice(0, commaIdx) : "";
      const payload = commaIdx >= 0 ? trimmed.slice(commaIdx + 1) : trimmed;
      contentType = meta.replace(/^data:/i, "").split(";")[0].trim();
      if (meta.toLowerCase().includes(";base64")) {
        rawBytes = decodeBase64ToUint8Array(payload);
      } else {
        let decoded = payload;
        try {
          decoded = decodeURIComponent(payload);
        } catch {}
        rawBytes = new TextEncoder().encode(decoded);
      }
    } else {
      const normalizedUrl = toPreviewFileUrl(trimmed, fileName) || trimmed;
      if (
        normalizedUrl.startsWith("blob:") ||
        normalizedUrl.startsWith("http") ||
        normalizedUrl.startsWith("/")
      ) {
        const res = await fetch(normalizedUrl);
        if (!res.ok) throw new Error(`تعذر تحميل الملف (رمز الاستجابة ${res.status})`);
        contentType = res.headers.get("content-type") || "";
        rawBytes = new Uint8Array(await res.arrayBuffer());

        // Fallback for Google Drive links if proxy didn't return PDF bytes
        const driveId = extractDriveFileId(trimmed) || extractDriveFileId(normalizedUrl);
        if (driveId && findPdfMagicOffset(rawBytes) < 0) {
          const payloadKind = detectNonPdfPayload(rawBytes, contentType).kind;
          if (payloadKind === "drive_interstitial" || payloadKind === "unknown" || payloadKind === "empty") {
            try {
              const gRes = await fetch(`/api/gsheet?action=getPDF&fileId=${encodeURIComponent(driveId)}`);
              if (gRes.ok) {
                const gJson = await gRes.json();
                if (gJson?.ok && gJson?.base64) {
                  const gBytes = decodeBase64ToUint8Array(gJson.base64);
                  if (gBytes.byteLength > 0) {
                    rawBytes = gBytes;
                    contentType = gJson.mimeType || contentType;
                  }
                }
              }
            } catch {}
          }
        }
      } else {
        throw new Error("صيغة مصدر PDF غير مدعومة");
      }
    }
  } else {
    throw new Error("صيغة مصدر PDF غير مدعومة");
  }

  // Validate `%PDF-` signature (and trim accidental leading BOM/whitespace if present)
  const pdfOffset = findPdfMagicOffset(rawBytes);
  if (pdfOffset >= 0) {
    const cleanBytes = pdfOffset === 0 ? rawBytes : rawBytes.slice(pdfOffset);
    const doc = await pdfjsLib.getDocument({
      data: cleanBytes,
      ...PDFJS_OPTIONS,
    }).promise;
    return { kind: "pdf", doc };
  }

  // Not a PDF — inspect whether it's an image, HTML document, or error payload
  const detected = detectNonPdfPayload(rawBytes, contentType);
  if (detected.kind === "image") {
    const objectUrl = URL.createObjectURL(new Blob([rawBytes], { type: detected.mime }));
    return { kind: "image", objectUrl };
  }
  if (detected.kind === "html") {
    return { kind: "html", html: detected.html };
  }
  if (detected.kind === "drive_interstitial") {
    throw new Error("تعذر قراءة الملف من Google Drive — يرجى التأكد من مشاركة الملف أو إعادة رفعه");
  }
  if (detected.kind === "json_error") {
    throw new Error(detected.message);
  }
  if (detected.kind === "empty") {
    throw new Error("الملف فارغ — يرجى إعادة رفع المستند");
  }

  throw new Error("صيغة الملف غير صالحة كملف PDF");
}

export function PdfCanvasViewer({
  pdfData,
  blobUrl,
  title = "PDF Document",
  fileName = "document.pdf",
  className = "",
  style = {},
  showToolbar = true,
  onPrint = null,
  onDownload = null,
  maxHeight = "100%",
}) {
  const effectiveSource = pdfData ?? blobUrl;

  const [pdfDoc, setPdfDoc] = useState(null);
  const [fallbackImageUrl, setFallbackImageUrl] = useState("");
  const [fallbackHtml, setFallbackHtml] = useState("");
  const [numPages, setNumPages] = useState(0);
  const [scale, setScale] = useState(1.45);
  const [rotation, setRotation] = useState(0);
  const [pageBaseSize, setPageBaseSize] = useState({ width: 595, height: 842 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const containerRef = useRef(null);

  // Load PDF or fallback view with cancellation support
  const loadPdf = useCallback(async (cancelledRef) => {
    if (!effectiveSource) return;
    setLoading(true);
    setError("");
    setFallbackHtml("");
    setFallbackImageUrl((prev) => {
      if (prev && prev.startsWith("blob:")) {
        try { URL.revokeObjectURL(prev); } catch {}
      }
      return "";
    });
    try {
      const loaded = await loadViewerContent(effectiveSource, fileName);
      if (cancelledRef.current) {
        if (loaded.kind === "pdf") {
          try { loaded.doc.destroy(); } catch {}
        } else if (loaded.kind === "image" && loaded.objectUrl?.startsWith("blob:")) {
          try { URL.revokeObjectURL(loaded.objectUrl); } catch {}
        }
        return;
      }

      if (loaded.kind === "image") {
        setPdfDoc((prev) => {
          if (prev) try { prev.destroy(); } catch {}
          return null;
        });
        setNumPages(0);
        setFallbackImageUrl(loaded.objectUrl);
        return;
      }

      if (loaded.kind === "html") {
        setPdfDoc((prev) => {
          if (prev) try { prev.destroy(); } catch {}
          return null;
        });
        setNumPages(0);
        setFallbackHtml(loaded.html);
        return;
      }

      const doc = loaded.doc;
      setPdfDoc((prevDoc) => {
        if (prevDoc && prevDoc !== doc) {
          try { prevDoc.destroy(); } catch {}
        }
        return doc;
      });
      setNumPages(doc.numPages);
      try {
        const firstPage = await doc.getPage(1);
        const vp = firstPage.getViewport({ scale: 1, rotation: 0 });
        setPageBaseSize({ width: vp.width, height: vp.height });
        if (containerRef.current && containerRef.current.clientWidth > 140) {
          const availW = containerRef.current.clientWidth - 48;
          const maxFit = vp.width > vp.height ? 1.55 : 2.15;
          const fitScale = Math.max(0.65, Math.min(maxFit, availW / vp.width));
          setScale(Number(fitScale.toFixed(2)));
        }
      } catch {}
    } catch (err) {
      if (!cancelledRef.current) {
        console.error("PdfCanvasViewer error:", err);
        setError(err.message || "فشل عرض ملف PDF");
      }
    } finally {
      if (!cancelledRef.current) {
        setLoading(false);
      }
    }
  }, [effectiveSource, fileName]);

  // Fit Width handler
  const handleFitWidth = useCallback(() => {
    if (!containerRef.current || !pageBaseSize.width) return;
    const padding = 64;
    const avail = containerRef.current.clientWidth - padding;
    if (avail > 100) {
      const newScale = Math.max(0.4, Math.min(3.0, avail / pageBaseSize.width));
      setScale(Number(newScale.toFixed(2)));
    }
  }, [pageBaseSize]);

  // Fit Page handler
  const handleFitPage = useCallback(() => {
    if (!containerRef.current || !pageBaseSize.width || !pageBaseSize.height) return;
    const availW = containerRef.current.clientWidth - 64;
    const availH = containerRef.current.clientHeight - 100;
    if (availW > 100 && availH > 100) {
      const sW = availW / pageBaseSize.width;
      const sH = availH / pageBaseSize.height;
      const newScale = Math.max(0.4, Math.min(3.0, Math.min(sW, sH)));
      setScale(Number(newScale.toFixed(2)));
    }
  }, [pageBaseSize]);

  // Support Ctrl + MouseWheel to zoom
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const delta = e.deltaY < 0 ? 0.12 : -0.12;
        setScale((s) => Math.max(0.4, Math.min(3.0, Number((s + delta).toFixed(2)))));
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  useEffect(() => {
    const cancelledRef = { current: false };
    loadPdf(cancelledRef);
    return () => {
      cancelledRef.current = true;
    };
  }, [loadPdf]);

  // Clean up doc and objectUrl on unmount
  useEffect(() => {
    return () => {
      if (pdfDoc) {
        try { pdfDoc.destroy(); } catch {}
      }
    };
  }, [pdfDoc]);

  useEffect(() => {
    return () => {
      if (fallbackImageUrl && fallbackImageUrl.startsWith("blob:")) {
        try { URL.revokeObjectURL(fallbackImageUrl); } catch {}
      }
    };
  }, [fallbackImageUrl]);

  // Render individual page onto a canvas with cancel callback
  const renderPage = useCallback(
    async (pageNumber, canvas, onTaskCreated) => {
      if (!pdfDoc || !canvas) return;
      try {
        const page = await pdfDoc.getPage(pageNumber);
        const viewport = page.getViewport({ scale, rotation });
        const ctx = canvas.getContext("2d");

        // Handle high DPI / retina displays
        const dpr = window.devicePixelRatio || 1;
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.scale(dpr, dpr);

        const renderTask = page.render({
          canvasContext: ctx,
          viewport,
        });

        if (typeof onTaskCreated === "function") {
          onTaskCreated(renderTask);
        }

        await renderTask.promise;
      } catch (e) {
        if (e?.name !== "RenderingCancelledException") {
          console.warn(`Error rendering PDF page ${pageNumber}:`, e);
        }
      }
    },
    [pdfDoc, scale, rotation]
  );

  // Default print handler
  const handlePrint = () => {
    if (typeof onPrint === "function") {
      onPrint();
      return;
    }
    window.print();
  };

  // Default download handler
  const handleDownload = async () => {
    if (typeof onDownload === "function") {
      onDownload();
      return;
    }
    try {
      let blob;
      if (effectiveSource instanceof Blob) {
        blob = effectiveSource;
      } else if (effectiveSource instanceof Uint8Array || effectiveSource instanceof ArrayBuffer) {
        blob = new Blob([effectiveSource], { type: "application/pdf" });
      } else if (typeof effectiveSource === "string") {
        const normalizedUrl = toPreviewFileUrl(effectiveSource, fileName) || effectiveSource;
        if (normalizedUrl.startsWith("data:")) {
          const commaIdx = normalizedUrl.indexOf(",");
          const base64 = commaIdx >= 0 ? normalizedUrl.slice(commaIdx + 1) : normalizedUrl;
          const bytes = decodeBase64ToUint8Array(base64);
          blob = new Blob([bytes], { type: "application/pdf" });
        } else {
          const res = await fetch(normalizedUrl);
          blob = await res.blob();
        }
      }

      if (blob) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = fileName || "document.pdf";
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch (e) {
      console.error("Download failed:", e);
    }
  };

  return (
    <div
      className={`flex flex-col rounded-xl overflow-hidden border bg-slate-900 text-slate-100 ${className}`}
      style={{
        height: maxHeight,
        borderColor: "var(--border-default)",
        ...style,
      }}
    >
      {/* Viewer Toolbar */}
      {showToolbar && (
        <div
          className="px-3 py-2 bg-slate-800/90 backdrop-blur-md border-b border-slate-700 flex items-center justify-between flex-wrap gap-2 text-xs font-semibold shrink-0 z-10"
        >
          {/* Document Title / Page Stats */}
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-bold text-slate-200 truncate max-w-[200px] sm:max-w-[300px]">
              {title}
            </span>
            {numPages > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-slate-700 text-slate-300 text-[11px] font-mono tabular-nums shrink-0">
                {numPages} {numPages === 1 ? "صفحة" : "صفحات"}
              </span>
            )}
          </div>

          {/* Controls Group */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {/* Zoom Controls */}
            <div className="flex items-center bg-slate-900/80 rounded-lg border border-slate-700 p-0.5">
              <button
                type="button"
                onClick={() => setScale((s) => Math.max(0.4, Number((s - 0.15).toFixed(2))))}
                className="p-1.5 rounded hover:bg-slate-700 text-slate-300 hover:text-white transition"
                title="تصغير (-)"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setScale(1.0)}
                className="px-2 font-mono text-[11px] text-slate-300 hover:text-white hover:bg-slate-700/60 rounded py-0.5 min-w-[46px] text-center transition"
                title="إعادة الضبط إلى 100% (Reset Zoom)"
              >
                {Math.round(scale * 100)}%
              </button>
              <button
                type="button"
                onClick={() => setScale((s) => Math.min(3.0, Number((s + 0.15).toFixed(2))))}
                className="p-1.5 rounded hover:bg-slate-700 text-slate-300 hover:text-white transition"
                title="تكبير (+)"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Fit Width */}
            <button
              type="button"
              onClick={handleFitWidth}
              className="px-2 py-1.5 rounded-lg bg-slate-900/80 border border-slate-700 hover:bg-slate-700 text-slate-300 hover:text-white transition flex items-center gap-1"
              title="ملائمة العرض (Fit Width)"
            >
              <Maximize2 className="w-3.5 h-3.5 text-sky-400" />
              <span className="hidden xl:inline text-[11px]">ملائمة العرض</span>
            </button>

            {/* Fit Page */}
            <button
              type="button"
              onClick={handleFitPage}
              className="px-2 py-1.5 rounded-lg bg-slate-900/80 border border-slate-700 hover:bg-slate-700 text-slate-300 hover:text-white transition flex items-center gap-1"
              title="ملائمة الصفحة (Fit Page)"
            >
              <Minimize2 className="w-3.5 h-3.5 text-sky-400" />
              <span className="hidden xl:inline text-[11px]">ملائمة الصفحة</span>
            </button>

            {/* Rotate */}
            <button
              type="button"
              onClick={() => setRotation((r) => (r + 90) % 360)}
              className="p-1.5 rounded-lg bg-slate-900/80 border border-slate-700 hover:bg-slate-700 text-slate-300 hover:text-white transition"
              title="تدوير الصفحات"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>

            {/* Print & Download */}
            <button
              type="button"
              onClick={handlePrint}
              className="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs flex items-center gap-1 transition shadow-sm"
              title="طباعة"
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">طباعة</span>
            </button>

            <button
              type="button"
              onClick={handleDownload}
              className="px-2.5 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-white font-bold text-xs flex items-center gap-1 transition"
              title="تحميل PDF"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">تحميل</span>
            </button>
          </div>
        </div>
      )}

      {/* Pages Container — Scrollable in all directions with generous bottom padding */}
      <div
        ref={containerRef}
        className={`flex-1 overflow-auto ${fallbackHtml ? "p-0" : "p-4 md:p-8"} bg-slate-950/95 scroll-smooth relative select-none`}
        tabIndex={0}
      >
        {loading ? (
          <div className="flex-1 min-h-[360px] flex flex-col items-center justify-center gap-3 text-slate-400">
            <Loader2 className="w-8 h-8 animate-spin text-sky-400" />
            <span className="text-xs font-semibold">جاري تجهيز ومعاينة المستند...</span>
          </div>
        ) : error ? (
          <div className="flex-1 min-h-[360px] flex flex-col items-center justify-center gap-3 p-6 text-center">
            <div className="w-12 h-12 rounded-full bg-rose-500/15 text-rose-400 flex items-center justify-center">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="text-sm font-bold text-rose-400 max-w-md">{error}</div>
            <button
              type="button"
              onClick={() => {
                const cancelledRef = { current: false };
                loadPdf(cancelledRef);
              }}
              className="mt-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-xs font-bold flex items-center gap-2 transition"
            >
              <RefreshCw className="w-3.5 h-3.5" /> إعادة المحاولة
            </button>
          </div>
        ) : fallbackHtml ? (
          <iframe
            title={title}
            srcDoc={fallbackHtml}
            className="w-full h-full min-h-[420px] border-0 bg-white"
          />
        ) : fallbackImageUrl ? (
          <div className="w-full h-full min-h-[360px] flex items-center justify-center p-2">
            <img
              src={fallbackImageUrl}
              alt={title}
              className="max-w-full max-h-full object-contain rounded shadow-2xl bg-white"
              style={{ transform: `rotate(${rotation}deg)` }}
            />
          </div>
        ) : (
          <div className="min-w-fit min-h-fit mx-auto flex flex-col items-center gap-8 pb-32 pt-2">
            {Array.from({ length: numPages }, (_, idx) => {
              const pageNum = idx + 1;
              return (
                <div
                  key={pageNum}
                  className="relative group shadow-2xl rounded-sm overflow-visible bg-white shrink-0 transition-transform"
                >
                  {/* Page Number Label */}
                  <span className="absolute top-2 start-2 px-2 py-0.5 rounded bg-black/75 backdrop-blur-xs text-white text-[10px] font-mono font-bold z-10 pointer-events-none opacity-60 group-hover:opacity-100 transition shadow">
                    صفحة {pageNum} من {numPages}
                  </span>

                  <PageCanvas
                    pageNum={pageNum}
                    renderPage={renderPage}
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Individual Page Canvas Component with render cancellation management
 */
function PageCanvas({ pageNum, renderPage }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    let active = true;
    let currentRenderTask = null;

    if (canvasRef.current) {
      renderPage(pageNum, canvasRef.current, (task) => {
        if (!active) {
          try { task.cancel(); } catch {}
        } else {
          currentRenderTask = task;
        }
      });
    }

    return () => {
      active = false;
      if (currentRenderTask) {
        try { currentRenderTask.cancel(); } catch {}
      }
    };
  }, [pageNum, renderPage]);

  return <canvas ref={canvasRef} className="block shadow-2xl rounded-xs" />;
}

export default PdfCanvasViewer;
