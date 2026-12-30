/* ═══════════════════════════════════════════════════════════
 * QR LOGIN SCANNER MODAL — Mobile-to-Desktop Authorization
 * Allows a signed-in user on their phone to scan the QR code
 * displayed on Desktop Login (or enter its 6-digit pairing code)
 * and securely approve the desktop sign-in after explicit confirmation.
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useEffect, useRef, useCallback } from "react";
import jsQR from "jsqr";
import {
  X,
  QrCode,
  Camera,
  Keyboard,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Monitor,
  ShieldCheck,
} from "lucide-react";
import { useBiText, useLangMode } from "../contexts";
import { alertSuccess, alertError } from "../utils/sounds";

const QR_PAYLOAD_REGEX = /^AEROOPS_QR:[a-f0-9]{24,64}:[a-f0-9]{24,64}$/i;

export function QrLoginScannerModal({ isOpen, onClose, user }) {
  const lbl = useBiText();
  const langMode = useLangMode();
  const isRtl = langMode !== "en";

  const [mode, setMode] = useState("camera"); // "camera" | "code"
  const [cameraState, setCameraState] = useState("idle"); // "idle" | "starting" | "active" | "error"
  const [cameraError, setCameraError] = useState("");
  const [scannedPayload, setScannedPayload] = useState("");
  const [pairCode, setPairCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [doneMsg, setDoneMsg] = useState("");

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);
  const detectorRef = useRef(null);
  const activeRef = useRef(false);

  const stopCamera = useCallback(() => {
    activeRef.current = false;
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => {
        try {
          tr.stop();
        } catch {
          // ignore track stop error
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const handleDecodedValue = useCallback(
    (rawText) => {
      const clean = String(rawText || "").trim();
      if (!QR_PAYLOAD_REGEX.test(clean)) return false;
      stopCamera();
      setErr("");
      setScannedPayload(clean);
      try {
        if (navigator.vibrate) navigator.vibrate(60);
      } catch {
        // ignore vibrate error
      }
      return true;
    },
    [stopCamera]
  );

  const startCamera = useCallback(async () => {
    stopCamera();
    setCameraError("");
    setErr("");
    setCameraState("starting");

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setCameraState("error");
      setCameraError(
        lbl(
          "الكاميرا غير متاحة في هذا المتصفح. استخدم رمز الربط السداسي أدناه.",
          "Camera is not available in this browser. Use the 6-digit code below."
        )
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 720 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      streamRef.current = stream;
      activeRef.current = true;

      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        video.setAttribute("playsinline", "true");
        await video.play();
      }
      setCameraState("active");

      // Prefer native BarcodeDetector when available, with jsQR universal fallback
      if (typeof window !== "undefined" && "BarcodeDetector" in window) {
        try {
          // @ts-ignore
          detectorRef.current = new window.BarcodeDetector({ formats: ["qr_code"] });
        } catch {
          detectorRef.current = null;
        }
      }

      const scanFrame = async () => {
        if (!activeRef.current) return;
        const vid = videoRef.current;
        const cvs = canvasRef.current;
        if (vid && cvs && vid.readyState >= 2 && vid.videoWidth > 0) {
          if (detectorRef.current) {
            try {
              const found = await detectorRef.current.detect(vid);
              if (Array.isArray(found) && found.length > 0) {
                for (const item of found) {
                  if (item?.rawValue && handleDecodedValue(item.rawValue)) return;
                }
              }
            } catch {
              detectorRef.current = null;
            }
          }
          const w = Math.min(480, vid.videoWidth);
          const h = Math.round((vid.videoHeight / vid.videoWidth) * w);
          if (cvs.width !== w || cvs.height !== h) {
            cvs.width = w;
            cvs.height = h;
          }
          const ctx = cvs.getContext("2d", { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(vid, 0, 0, w, h);
            const imgData = ctx.getImageData(0, 0, w, h);
            const decoded = jsQR(imgData.data, w, h, {
              inversionAttempts: "dontInvert",
            });
            if (decoded?.data && handleDecodedValue(decoded.data)) return;
          }
        }
        if (activeRef.current) {
          rafRef.current = requestAnimationFrame(scanFrame);
        }
      };

      rafRef.current = requestAnimationFrame(scanFrame);
    } catch (e) {
      stopCamera();
      setCameraState("error");
      const msg = String(e?.name || e?.message || "");
      setCameraError(
        msg.includes("NotAllowed") || msg.includes("Permission")
          ? lbl(
              "تم رفض صلاحية الكاميرا. اسمح بالكاميرا أو استخدم إدخال الرمز السداسي.",
              "Camera permission denied. Allow camera access or enter the 6-digit code."
            )
          : lbl(
              "تعذر تشغيل الكاميرا الآن. يمكنك إدخال الرمز السداسي الظاهر على الدسكتوب.",
              "Could not start camera. You can enter the 6-digit code shown on desktop."
            )
      );
    }
  }, [handleDecodedValue, lbl, stopCamera]);

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setScannedPayload("");
      setPairCode("");
      setErr("");
      setDoneMsg("");
      setBusy(false);
      setCameraState("idle");
      setMode("camera");
      return;
    }
    if (mode === "camera" && !scannedPayload && !doneMsg) {
      startCamera();
    } else {
      stopCamera();
    }
    return () => stopCamera();
  }, [isOpen, mode, scannedPayload, doneMsg]);

  const handleApprove = async ({ useCode = false } = {}) => {
    if (busy || !user) return;
    setErr("");
    setBusy(true);
    try {
      const payloadBody = {
        userId: user.id ?? "",
        username: user.username ?? "",
        email: user.email ?? "",
      };
      if (useCode) {
        const digits = String(pairCode || "").replace(/\D/g, "").slice(0, 6);
        if (digits.length !== 6) {
          throw new Error(
            lbl("يرجى إدخال الرمز المكوّن من 6 أرقام", "Please enter the 6-digit code")
          );
        }
        payloadBody.pairCode = digits;
      } else {
        if (!QR_PAYLOAD_REGEX.test(scannedPayload)) {
          throw new Error(lbl("رمز الباركود غير صالح", "Invalid QR code"));
        }
        payloadBody.qrPayload = scannedPayload;
      }

      const resp = await fetch("/api/qr-login/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payloadBody),
      });
      const data = await resp.json();
      if (!resp.ok || !data?.ok) {
        throw new Error(
          data?.error || lbl("تعذر تأكيد دخول الدسكتوب", "Could not approve desktop login")
        );
      }

      stopCamera();
      alertSuccess();
      setDoneMsg(
        lbl(
          "تم تسجيل دخول جهاز الدسكتوب بنجاح بحسابك!",
          "Desktop device signed in successfully!"
        )
      );
      setTimeout(() => {
        onClose?.();
      }, 1500);
    } catch (e) {
      alertError();
      setErr(e?.message || lbl("حدث خطأ أثناء التحقق", "Verification failed"));
    } finally {
      setBusy(false);
    }
  };

  if (!isOpen) return null;

  const accountLabel = user?.fullName || user?.username || "";

  return (
    <div
      className="fixed inset-0 z-[1200] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3"
      onClick={() => {
        stopCamera();
        onClose?.();
      }}
    >
      <div
        dir={isRtl ? "rtl" : "ltr"}
        className="w-full max-w-sm rounded-2xl border shadow-2xl overflow-hidden"
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border-default)",
          color: "var(--text-primary)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="px-4 py-3 border-b flex items-center justify-between gap-2"
          style={{ borderColor: "var(--border-default)" }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0"
              style={{ background: "var(--brand-gradient)" }}
            >
              <QrCode className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold truncate">
                {lbl("دخول الدسكتوب بالباركود", "Desktop QR Sign-In")}
              </h3>
              <p
                className="text-[11px] truncate"
                style={{ color: "var(--text-muted)" }}
              >
                {accountLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose?.();
            }}
            className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            style={{ color: "var(--text-muted)" }}
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {doneMsg ? (
            <div className="py-8 text-center space-y-3">
              <CheckCircle2 className="w-14 h-14 mx-auto text-emerald-500" />
              <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                {doneMsg}
              </div>
            </div>
          ) : scannedPayload ? (
            <div className="space-y-4 text-center py-2">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                <Monitor className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <div className="text-sm font-bold">
                  {lbl(
                    "هل تريد الموافقة على دخول جهاز الدسكتوب؟",
                    "Approve desktop sign-in?"
                  )}
                </div>
                <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                  {lbl(
                    `سيتم فتح حسابك (${accountLabel}) مباشرة على المتصفح الذي يعرض الباركود.`,
                    `This will sign in (${accountLabel}) on the desktop showing this QR code.`
                  )}
                </p>
              </div>

              {err && (
                <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/35 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center gap-2 text-start">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{err}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setScannedPayload("");
                    setErr("");
                    if (mode === "camera") startCamera();
                  }}
                  className="py-2.5 rounded-xl border text-xs font-bold cursor-pointer disabled:opacity-50"
                  style={{
                    borderColor: "var(--border-default)",
                    color: "var(--text-muted)",
                  }}
                >
                  {lbl("إلغاء", "Cancel")}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleApprove({ useCode: false })}
                  className="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {busy ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-4 h-4" />
                  )}
                  <span>{lbl("تأكيد الدخول", "Approve")}</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Mode switcher: Camera vs 6-digit Code */}
              <div
                className="grid grid-cols-2 gap-1 p-1 rounded-xl border"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-default)",
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setErr("");
                    setMode("camera");
                  }}
                  className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    mode === "camera" ? "text-white" : ""
                  }`}
                  style={
                    mode === "camera"
                      ? { background: "var(--brand-gradient)" }
                      : { color: "var(--text-muted)" }
                  }
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{lbl("مسح بالكاميرا", "Scan Camera")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setErr("");
                    setMode("code");
                  }}
                  className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    mode === "code" ? "text-white" : ""
                  }`}
                  style={
                    mode === "code"
                      ? { background: "var(--brand-gradient)" }
                      : { color: "var(--text-muted)" }
                  }
                >
                  <Keyboard className="w-3.5 h-3.5" />
                  <span>{lbl("إدخال الرمز", "Enter Code")}</span>
                </button>
              </div>

              {err && (
                <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/35 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{err}</span>
                </div>
              )}

              {mode === "camera" ? (
                <div className="space-y-3">
                  <div className="relative w-full aspect-square rounded-2xl overflow-hidden bg-slate-900 border border-slate-700 flex items-center justify-center">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className={`w-full h-full object-cover ${
                        cameraState === "active" ? "opacity-100" : "opacity-0"
                      }`}
                    />
                    <canvas ref={canvasRef} className="hidden" />

                    {/* Scan frame guide */}
                    {cameraState === "active" && (
                      <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                        <div className="w-52 h-52 rounded-2xl border-2 border-sky-400 shadow-[0_0_0_999px_rgba(15,23,42,0.45)]" />
                      </div>
                    )}

                    {cameraState === "starting" && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-slate-200">
                        <RefreshCw className="w-7 h-7 animate-spin text-sky-400" />
                        <span className="text-xs font-semibold">
                          {lbl("جاري تشغيل الكاميرا...", "Starting camera...")}
                        </span>
                      </div>
                    )}

                    {cameraState === "error" && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-4 text-center text-slate-200">
                        <Camera className="w-9 h-9 text-amber-400" />
                        <p className="text-xs leading-relaxed">{cameraError}</p>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={startCamera}
                            className="px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-xs font-bold cursor-pointer"
                          >
                            {lbl("إعادة المحاولة", "Retry")}
                          </button>
                          <button
                            type="button"
                            onClick={() => setMode("code")}
                            className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer"
                          >
                            {lbl("إدخال الرمز", "Use Code")}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                  <p
                    className="text-[11px] text-center"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {lbl(
                      "وجّه كاميرا الهاتف نحو الباركود الظاهر على شاشة تسجيل الدخول في الكمبيوتر",
                      "Point your phone camera at the QR code shown on the desktop login screen"
                    )}
                  </p>
                </div>
              ) : (
                <div className="space-y-3 py-2">
                  <p
                    className="text-xs text-center"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {lbl(
                      "أدخل الرمز المكوّن من 6 أرقام الظاهر أسفل الباركود على الدسكتوب",
                      "Enter the 6-digit code shown beneath the QR code on desktop"
                    )}
                  </p>
                  <input
                    type="text"
                    dir="ltr"
                    inputMode="numeric"
                    maxLength={6}
                    value={pairCode}
                    onChange={(e) =>
                      setPairCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                    placeholder="000000"
                    className="w-full py-3 rounded-xl border text-center font-mono text-2xl font-black tracking-[0.35em] focus:outline-none focus:ring-2 focus:ring-sky-500 tabular-nums"
                    style={{
                      backgroundColor: "var(--bg-app)",
                      borderColor: "var(--border-default)",
                      color: "var(--text-primary)",
                    }}
                  />
                  <button
                    type="button"
                    disabled={busy || pairCode.length !== 6}
                    onClick={() => handleApprove({ useCode: true })}
                    className="w-full py-3 rounded-xl text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45"
                    style={{ background: "var(--brand-gradient)" }}
                  >
                    {busy ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <ShieldCheck className="w-4 h-4" />
                    )}
                    <span>{lbl("تأكيد دخول الدسكتوب", "Approve Desktop Login")}</span>
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default QrLoginScannerModal;
