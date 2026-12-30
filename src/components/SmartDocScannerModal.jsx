/* ═══════════════════════════════════════════════════════════
 * SMART DOCUMENT SCANNER MODAL
 * Live camera + auto edge detection + draggable 4-corner crop
 * + perspective warp straighten + shadow-free document enhance
 * Works on mobile phones (rear camera / touch drag) & desktop
 * with automatic fallback to native camera / gallery picker.
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  X,
  Camera,
  RotateCw,
  Check,
  Sparkles,
  Image as ImageIcon,
  ScanLine,
  Flashlight,
  FlashlightOff,
  SlidersHorizontal,
  Loader2,
  RefreshCw,
  SwitchCamera,
} from "lucide-react";
import { useBiText } from "../contexts";
import {
  detectDocumentCorners,
  warpDocumentPerspective,
  enhanceDocumentCanvas,
  rotateCanvas90,
  fileToCanvas,
  canvasToJpegFile,
  orderCorners,
} from "../utils/documentScanner";

const DEFAULT_CORNERS = [
  { x: 0.08, y: 0.08 },
  { x: 0.92, y: 0.08 },
  { x: 0.92, y: 0.92 },
  { x: 0.08, y: 0.92 },
];

export function SmartDocScannerModal({
  open,
  docType = "jl", // "jl" | "ftl"
  flight,
  initialFile = null,
  initialRef = "",
  initialNotes = "",
  onClose,
  onSave,
}) {
  const lbl = useBiText();
  const isJl = docType === "jl";
  const accentHex = isJl ? "#0284c7" : "#d97706";

  const [step, setStep] = useState(initialFile ? "crop" : "camera"); // "camera" | "crop" | "enhance"
  const [cameraError, setCameraError] = useState("");
  const [needsOneTimeConsent, setNeedsOneTimeConsent] = useState(false);
  const [requestingPerm, setRequestingPerm] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [facingMode, setFacingMode] = useState("environment"); // "environment" | "user"
  const [liveCorners, setLiveCorners] = useState(null);
  const [liveConf, setLiveConf] = useState(0);

  const [sourceCanvas, setSourceCanvas] = useState(null);
  const [sourcePreviewUrl, setSourcePreviewUrl] = useState("");
  const [corners, setCorners] = useState(DEFAULT_CORNERS);
  const [draggingIdx, setDraggingIdx] = useState(-1);

  const [warpedCanvas, setWarpedCanvas] = useState(null);
  const [enhancedUrl, setEnhancedUrl] = useState("");
  const [enhanceMode, setEnhanceMode] = useState("color"); // "color" | "bw" | "original"
  const [processing, setProcessing] = useState(false);
  const [saving, setSaving] = useState(false);

  const [refValue, setRefValue] = useState(initialRef || "");
  const [notesValue, setNotesValue] = useState(initialNotes || "");

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const detectTimerRef = useRef(null);
  const fallbackCameraRef = useRef(null);
  const galleryRef = useRef(null);
  const cropImgRef = useRef(null);
  const cropContainerRef = useRef(null);
  const [imgBox, setImgBox] = useState({ left: 0, top: 0, width: 1, height: 1 });

  const stopCamera = useCallback(() => {
    if (detectTimerRef.current) {
      window.clearInterval(detectTimerRef.current);
      detectTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      try {
        videoRef.current.srcObject = null;
      } catch {}
    }
    setTorchOn(false);
    setTorchSupported(false);
    setLiveCorners(null);
    setLiveConf(0);
  }, []);

  // Initialize / reset when opened
  useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }
    setRefValue(initialRef || "");
    setNotesValue(initialNotes || "");
    setEnhanceMode("color");
    setCameraError("");
    setWarpedCanvas(null);
    setEnhancedUrl("");

    if (initialFile) {
      setProcessing(true);
      setStep("crop");
      fileToCanvas(initialFile, 1800)
        .then((c) => {
          setSourceCanvas(c);
          setSourcePreviewUrl(c.toDataURL("image/jpeg", 0.85));
          const detected = detectDocumentCorners(c);
          setCorners(detected.corners);
        })
        .catch(() => {
          setCameraError(lbl("تعذر قراءة الصورة", "Failed to load image"));
          setStep("camera");
        })
        .finally(() => setProcessing(false));
    } else {
      setSourceCanvas(null);
      setSourcePreviewUrl("");
      setStep("camera");
    }
    return () => stopCamera();
  }, [open, initialFile, initialRef, initialNotes, stopCamera, lbl]);

  const CAMERA_PERM_KEY = "aeroops.camera.permissionGranted";

  const isIosDevice = () => {
    try {
      const ua = navigator.userAgent || "";
      return (
        /iPad|iPhone|iPod/.test(ua) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
      );
    } catch {
      return false;
    }
  };

  const hasAnyGetUserMedia = () => {
    try {
      return Boolean(
        navigator?.mediaDevices?.getUserMedia ||
          navigator?.getUserMedia ||
          navigator?.webkitGetUserMedia ||
          navigator?.mozGetUserMedia
      );
    } catch {
      return false;
    }
  };

  const requestUserMedia = (constraints) => {
    if (navigator?.mediaDevices?.getUserMedia) {
      return navigator.mediaDevices.getUserMedia(constraints);
    }
    const legacy =
      navigator?.getUserMedia ||
      navigator?.webkitGetUserMedia ||
      navigator?.mozGetUserMedia;
    if (!legacy) {
      return Promise.reject(new Error("getUserMedia_unavailable"));
    }
    return new Promise((resolve, reject) => {
      legacy.call(navigator, constraints, resolve, reject);
    });
  };

  const isCameraPolicyBlocked = () => {
    try {
      if (typeof document === "undefined") return false;
      const pp = document.permissionsPolicy || document.featurePolicy;
      if (pp && typeof pp.allowsFeature === "function") {
        return pp.allowsFeature("camera") === false;
      }
    } catch {}
    return false;
  };

  const attachStreamToVideo = useCallback(async (stream) => {
    const v = videoRef.current;
    if (!v || !stream) return;
    try {
      v.setAttribute("webkit-playsinline", "true");
      v.setAttribute("playsinline", "true");
      v.setAttribute("x-webkit-airplay", "deny");
      v.defaultMuted = true;
      v.muted = true;
      if (v.srcObject !== stream) {
        v.srcObject = stream;
      }
      await v.play().catch(() => {});
    } catch {}
  }, []);

  const startLiveEdgeLoop = useCallback((stream) => {
    if (detectTimerRef.current) {
      window.clearInterval(detectTimerRef.current);
      detectTimerRef.current = null;
    }
    const track = stream.getVideoTracks()[0];
    const caps = track?.getCapabilities ? track.getCapabilities() : {};
    setTorchSupported(Boolean(caps?.torch));

    detectTimerRef.current = window.setInterval(() => {
      const v = videoRef.current;
      if (!v || v.readyState < 2 || !v.videoWidth || !v.videoHeight) return;
      const res = detectDocumentCorners(v);
      if (res.confidence >= 0.55) {
        const cw = v.clientWidth || 1;
        const ch = v.clientHeight || 1;
        const vRatio = v.videoWidth / v.videoHeight;
        const cRatio = cw / ch;
        let mapped = res.corners;
        if (vRatio > cRatio) {
          const renderedW = ch * vRatio;
          const offX = (renderedW - cw) / 2;
          mapped = res.corners.map((p) => ({
            x: (p.x * renderedW - offX) / cw,
            y: p.y,
          }));
        } else {
          const renderedH = cw / vRatio;
          const offY = (renderedH - ch) / 2;
          mapped = res.corners.map((p) => ({
            x: p.x,
            y: (p.y * renderedH - offY) / ch,
          }));
        }
        setLiveCorners(mapped);
        setLiveConf(res.confidence);
      } else {
        setLiveCorners(null);
        setLiveConf(res.confidence);
      }
    }, 260);
  }, []);

  const openLiveStream = useCallback(
    async (modeOverride) => {
      const targetFacing = modeOverride === "user" || modeOverride === "environment"
        ? modeOverride
        : facingMode;
      setCameraError("");
      setRequestingPerm(true);
      try {
        stopCamera();
        if (isCameraPolicyBlocked()) {
          setNeedsOneTimeConsent(false);
          setCameraError(
            lbl(
              "إطار المتصفح الحالي لا يسمح بتشغيل الكاميرا المباشرة. أعد فتح التطبيق أو حدّث الرابط المنشور، أو اضغط «فتح كاميرا الهاتف» بالأسفل للتصوير مباشرة داخل السكنر الذكي.",
              "This app view is currently restricting the live camera. Reload or reopen the latest published link, or tap 'Open Phone Camera' below to capture directly into Smart Scanner."
            )
          );
          return;
        }

        if (!hasAnyGetUserMedia()) {
          setNeedsOneTimeConsent(false);
          setCameraError(
            lbl(
              "الكاميرا المباشرة غير مدعومة في هذا المتصفح — اضغط «فتح كاميرا الهاتف» بالأسفل للتصوير والسكنر الذكي.",
              "Live camera unavailable here — tap 'Open Phone Camera' below to capture & scan."
            )
          );
          return;
        }

        // Progressive constraints compatible with iPhone Safari, Android Chrome, Samsung Internet, Firefox & WebViews
        const candidates = [
          {
            video: {
              facingMode: { ideal: targetFacing },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          },
          { video: { facingMode: { ideal: targetFacing } }, audio: false },
          { video: { facingMode: targetFacing }, audio: false },
          { video: true, audio: false },
        ];

        let stream = null;
        let lastErr = null;
        for (const constraints of candidates) {
          try {
            stream = await requestUserMedia(constraints);
            break;
          } catch (err) {
            lastErr = err;
            const name = err?.name || "";
            if (
              name === "NotAllowedError" ||
              name === "PermissionDeniedError" ||
              name === "SecurityError"
            ) {
              break;
            }
          }
        }

        if (!stream) {
          throw lastErr || new Error("camera_failed");
        }

        try {
          localStorage.setItem(CAMERA_PERM_KEY, "granted");
        } catch {}
        streamRef.current = stream;
        setNeedsOneTimeConsent(false);
        await attachStreamToVideo(stream);
        startLiveEdgeLoop(stream);
      } catch (err) {
        try {
          localStorage.removeItem(CAMERA_PERM_KEY);
        } catch {}
        setNeedsOneTimeConsent(false);
        const name = err?.name || "";
        const msg = String(err?.message || "").toLowerCase();
        const ios = isIosDevice();

        if (msg.includes("policy") || name === "SecurityError" || isCameraPolicyBlocked()) {
          setCameraError(
            lbl(
              "إطار المتصفح الحالي يمنع الكاميرا المباشرة (بسبب سياسة الإطار أو نسخة محفوظة قديمة). حدّث التطبيق أو استخدم «فتح كاميرا الهاتف» بالأسفل وسيتم معالجة الصورة في السكنر الذكي فوراً.",
              "The current frame policy blocks the live camera (often from a cached version). Refresh the app or tap 'Open Phone Camera' below to scan immediately."
            )
          );
        } else if (name === "NotAllowedError" || name === "PermissionDeniedError") {
          setCameraError(
            ios
              ? lbl(
                  "صلاحية الكاميرا مرفوضة على iPhone/iPad. فعّلها من: الإعدادات ← Safari ← الكاميرا ← سماح، ثم اضغط «إعادة المحاولة»، أو استخدم «فتح كاميرا الهاتف» بالأسفل.",
                  "Camera permission is blocked on iPhone/iPad. Enable Camera in Settings → Safari → Camera → Allow, then tap Retry — or use 'Open Phone Camera' below."
                )
              : lbl(
                  "صلاحية الكاميرا مرفوضة من متصفح الهاتف. فعّلها من: الإعدادات ← إعدادات المواقع ← الكاميرا لهذا الموقع، ثم اضغط «إعادة المحاولة»، أو استخدم «فتح كاميرا الهاتف» بالأسفل.",
                  "Camera permission is blocked in your mobile browser. Enable Camera in Site settings → Camera, then tap Retry — or use 'Open Phone Camera' below."
                )
          );
        } else if (name === "NotReadableError" || name === "TrackStartError") {
          setCameraError(
            lbl(
              "الكاميرا مستخدمة حالياً من تطبيق آخر — أغلق التطبيق الآخر ثم أعد المحاولة، أو استخدم «فتح كاميرا الهاتف».",
              "Camera is currently busy in another app. Close it and retry, or use 'Open Phone Camera'."
            )
          );
        } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
          setCameraError(
            lbl(
              "لم يتم العثور على كاميرا متاحة على هذا الجهاز — استخدم زر «اختيار صورة من الجهاز».",
              "No camera detected on this device — tap 'Choose from Gallery'."
            )
          );
        } else {
          setCameraError(
            lbl(
              "تعذر تشغيل الكاميرا المباشرة — اضغط «إعادة المحاولة» أو «فتح كاميرا الهاتف» بالأسفل للتصوير مباشرة داخل السكنر الذكي.",
              "Could not start live camera — tap Retry or 'Open Phone Camera' below to capture directly into Smart Scanner."
            )
          );
        }
      } finally {
        setRequestingPerm(false);
      }
    },
    [facingMode, stopCamera, attachStreamToVideo, startLiveEdgeLoop, lbl]
  );

  // Release camera track safely when app goes to background (prevents stuck camera on iOS/Android)
  useEffect(() => {
    if (!open || step !== "camera") return;
    const onHide = () => {
      if (document.hidden) stopCamera();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", stopCamera);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", stopCamera);
    };
  }, [open, step, stopCamera]);

  // Keep stream bound even when <video> visibility toggles
  useEffect(() => {
    if (open && step === "camera" && !needsOneTimeConsent && !cameraError && streamRef.current) {
      attachStreamToVideo(streamRef.current);
    }
  }, [open, step, needsOneTimeConsent, cameraError, attachStreamToVideo]);

  // Check camera permission once when entering "camera" step
  useEffect(() => {
    if (!open || step !== "camera") {
      stopCamera();
      return;
    }
    let cancelled = false;
    setCameraError("");

    const checkAndStart = async () => {
      if (isCameraPolicyBlocked()) {
        setNeedsOneTimeConsent(false);
        setCameraError(
          lbl(
            "إطار المتصفح الحالي لا يسمح بتشغيل الكاميرا المباشرة. أعد فتح التطبيق أو حدّث الرابط المنشور، أو اضغط «فتح كاميرا الهاتف» بالأسفل للتصوير مباشرة داخل السكنر الذكي.",
            "This app view is currently restricting the live camera. Reload or reopen the latest published link, or tap 'Open Phone Camera' below to capture directly into Smart Scanner."
          )
        );
        return;
      }

      if (!hasAnyGetUserMedia()) {
        setNeedsOneTimeConsent(false);
        setCameraError(
          lbl(
            "الكاميرا المباشرة غير مدعومة هنا — اضغط «فتح كاميرا الهاتف» للتصوير والسكنر الذكي.",
            "Live camera unavailable — tap 'Open Phone Camera' to scan."
          )
        );
        return;
      }

      let permState = "";
      try {
        if (navigator.permissions?.query) {
          const st = await navigator.permissions.query({ name: "camera" });
          permState = st?.state || "";
        }
      } catch {}

      if (cancelled) return;

      if (permState === "denied") {
        try {
          localStorage.removeItem(CAMERA_PERM_KEY);
        } catch {}
        const ios = isIosDevice();
        setNeedsOneTimeConsent(false);
        setCameraError(
          ios
            ? lbl(
                "صلاحية الكاميرا مرفوضة على iPhone/iPad. فعّلها من: الإعدادات ← Safari ← الكاميرا ← سماح، ثم اضغط «إعادة المحاولة»، أو استخدم «فتح كاميرا الهاتف» بالأسفل.",
                "Camera permission is blocked on iPhone/iPad. Enable Camera in Settings → Safari → Camera → Allow, then tap Retry — or use 'Open Phone Camera' below."
              )
            : lbl(
                "صلاحية الكاميرا مرفوضة في إعدادات المتصفح. فعّلها من: الإعدادات ← إعدادات المواقع ← الكاميرا لهذا الموقع، ثم اضغط «إعادة المحاولة»، أو استخدم «فتح كاميرا الهاتف» بالأسفل.",
                "Camera permission is blocked in browser settings. Enable Camera under Site settings → Camera, then tap Retry — or use 'Open Phone Camera' below."
              )
        );
      } else if (permState === "granted") {
        setNeedsOneTimeConsent(false);
        openLiveStream();
      } else {
        // First time (or iOS Safari without Permissions API): request inside explicit user gesture
        setNeedsOneTimeConsent(true);
      }
    };

    checkAndStart();
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [open, step, stopCamera, openLiveStream, lbl]);

  const handleToggleCameraFacing = () => {
    const next = facingMode === "environment" ? "user" : "environment";
    setFacingMode(next);
    if (!needsOneTimeConsent && !cameraError) {
      openLiveStream(next);
    }
  };

  // Measure exact rendered image box inside crop container so corner handles align precisely
  const measureCropBox = useCallback(() => {
    const img = cropImgRef.current;
    const container = cropContainerRef.current;
    if (!img || !container || !img.naturalWidth || !img.naturalHeight) return;
    const cRect = container.getBoundingClientRect();
    const imgRatio = img.naturalWidth / img.naturalHeight;
    const cRatio = cRect.width / Math.max(1, cRect.height);
    let width = cRect.width;
    let height = cRect.height;
    let left = 0;
    let top = 0;
    if (imgRatio > cRatio) {
      height = width / imgRatio;
      top = (cRect.height - height) / 2;
    } else {
      width = height * imgRatio;
      left = (cRect.width - width) / 2;
    }
    setImgBox({ left, top, width, height });
  }, []);

  useEffect(() => {
    if (step !== "crop") return;
    const t = window.setTimeout(measureCropBox, 80);
    window.addEventListener("resize", measureCropBox);
    window.addEventListener("orientationchange", measureCropBox);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("resize", measureCropBox);
      window.removeEventListener("orientationchange", measureCropBox);
    };
  }, [step, sourcePreviewUrl, measureCropBox]);

  // Re-generate enhanced preview when warpedCanvas or enhanceMode changes
  useEffect(() => {
    if (!warpedCanvas || step !== "enhance") return;
    setProcessing(true);
    const timer = window.setTimeout(() => {
      try {
        const out = enhanceDocumentCanvas(warpedCanvas, enhanceMode);
        setEnhancedUrl(out.toDataURL("image/jpeg", 0.88));
      } finally {
        setProcessing(false);
      }
    }, 20);
    return () => window.clearTimeout(timer);
  }, [warpedCanvas, enhanceMode, step]);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks?.()[0];
    if (!track || !torchSupported) return;
    try {
      const next = !torchOn;
      await track.applyConstraints({ advanced: [{ torch: next }] });
      setTorchOn(next);
    } catch {}
  };

  const handleShutterCapture = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const maxDim = 1800;
    const scale = Math.min(1, maxDim / Math.max(v.videoWidth, v.videoHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(v.videoWidth * scale);
    c.height = Math.round(v.videoHeight * scale);
    const ctx = c.getContext("2d");
    ctx.drawImage(v, 0, 0, c.width, c.height);

    const detected = detectDocumentCorners(c);
    stopCamera();
    setSourceCanvas(c);
    setSourcePreviewUrl(c.toDataURL("image/jpeg", 0.86));
    setCorners(detected.corners);
    setStep("crop");
  };

  const handlePickFile = async (file) => {
    if (!file) return;
    setProcessing(true);
    stopCamera();
    try {
      const c = await fileToCanvas(file, 1800);
      const detected = detectDocumentCorners(c);
      setSourceCanvas(c);
      setSourcePreviewUrl(c.toDataURL("image/jpeg", 0.86));
      setCorners(detected.corners);
      setStep("crop");
    } catch {
      setCameraError(lbl("تعذر تحميل الصورة", "Could not load selected image"));
    } finally {
      setProcessing(false);
    }
  };

  const handleAutoDetectAgain = () => {
    if (!sourceCanvas) return;
    const res = detectDocumentCorners(sourceCanvas);
    setCorners(res.corners);
  };

  const handleRotateSource = () => {
    if (!sourceCanvas) return;
    const rotated = rotateCanvas90(sourceCanvas);
    setSourceCanvas(rotated);
    setSourcePreviewUrl(rotated.toDataURL("image/jpeg", 0.86));
    const res = detectDocumentCorners(rotated);
    setCorners(res.corners);
  };

  const handleApplyCrop = () => {
    if (!sourceCanvas) return;
    setProcessing(true);
    setStep("enhance");
    window.setTimeout(() => {
      try {
        const ordered = orderCorners(corners);
        const warped = warpDocumentPerspective(sourceCanvas, ordered, 1600);
        setWarpedCanvas(warped);
      } finally {
        setProcessing(false);
      }
    }, 25);
  };

  const handleRotateWarped = () => {
    if (!warpedCanvas) return;
    setWarpedCanvas(rotateCanvas90(warpedCanvas));
  };

  const handleSaveScan = async () => {
    if (!warpedCanvas || saving) return;
    setSaving(true);
    try {
      const finalCanvas = enhanceDocumentCanvas(warpedCanvas, enhanceMode);
      const flightTag = String(flight?.flightNo || "FLT").replace(/[^a-zA-Z0-9_-]/g, "");
      const dateTag = String(flight?.actual?.std || flight?.std || new Date().toISOString()).slice(0, 10);
      const fileName = `${isJl ? "JL" : "TFL"}_${flightTag}_${dateTag}_SCAN_${Date.now()}.jpg`;
      const file = await canvasToJpegFile(finalCanvas, fileName, 0.88);
      await onSave?.(file, { ref: refValue.trim(), notes: notesValue.trim() });
      onClose?.();
    } catch {
      setSaving(false);
    }
  };

  // Drag corner logic
  const updateCornerFromPointer = (clientX, clientY, idx) => {
    if (idx < 0 || !cropContainerRef.current) return;
    const rect = cropContainerRef.current.getBoundingClientRect();
    const relX = (clientX - rect.left - imgBox.left) / Math.max(1, imgBox.width);
    const relY = (clientY - rect.top - imgBox.top) / Math.max(1, imgBox.height);
    const nx = Math.max(0.01, Math.min(0.99, relX));
    const ny = Math.max(0.01, Math.min(0.99, relY));
    setCorners((prev) => prev.map((pt, i) => (i === idx ? { x: nx, y: ny } : pt)));
  };

  if (!open) return null;

  const polygonPointsStr = (pts) =>
    pts
      .map(
        (p) =>
          `${imgBox.left + p.x * imgBox.width},${imgBox.top + p.y * imgBox.height}`
      )
      .join(" ");

  return (
    <div
      className="fixed inset-0 z-[95] h-[100dvh] max-h-[100dvh] bg-slate-950 text-white flex flex-col select-none overscroll-none"
      style={{
        touchAction: step === "crop" ? "none" : "auto",
        overscrollBehavior: "contain",
      }}
    >
      {/* Hidden native camera & gallery fallbacks */}
      <input
        ref={fallbackCameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) handlePickFile(f);
        }}
      />
      <input
        ref={galleryRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) handlePickFile(f);
        }}
      />

      {/* Top Bar (Safe-area aware for iPhone notch / Dynamic Island / Android status bar) */}
      <div
        className="px-3.5 pb-2.5 bg-slate-950/90 border-b border-white/10 flex items-center justify-between gap-2 shrink-0"
        style={{ paddingTop: "max(0.625rem, env(safe-area-inset-top))" }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
            style={{ backgroundColor: accentHex }}
          >
            <ScanLine className="w-4 h-4 text-white" />
          </div>
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-black truncate">
              {isJl
                ? lbl("سكنر ذكي — جورني لوق (JL)", "Smart Scanner — Journey Log (JL)")
                : lbl("سكنر ذكي — تي إف إل (TFL)", "Smart Scanner — TFL")}
            </div>
            <div className="text-[10.5px] font-mono text-white/65 truncate">
              {flight?.flightNo || "—"} {flight?.dep && flight?.arr ? `· ${flight.dep}→${flight.arr}` : ""}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {step === "camera" && !needsOneTimeConsent && !cameraError && (
            <button
              type="button"
              onClick={handleToggleCameraFacing}
              className="p-2 rounded-lg bg-white/10 hover:bg-white/20 transition cursor-pointer"
              title={lbl("تبديل الكاميرا", "Switch Camera")}
            >
              <SwitchCamera className="w-4 h-4 text-sky-300" />
            </button>
          )}
          {step === "camera" && torchSupported && (
            <button
              type="button"
              onClick={toggleTorch}
              className="p-2 rounded-lg bg-white/10 hover:bg-white/20 transition cursor-pointer"
              title={lbl("الفلاش", "Flash")}
            >
              {torchOn ? (
                <Flashlight className="w-4 h-4 text-amber-400" />
              ) : (
                <FlashlightOff className="w-4 h-4 text-white/75" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose?.();
            }}
            className="p-2 rounded-lg bg-white/10 hover:bg-white/20 transition cursor-pointer"
            title={lbl("إغلاق", "Close")}
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Viewport */}
      <div className="flex-1 relative overflow-hidden bg-black flex items-center justify-center">
        {/* ═══ STAGE 1: LIVE CAMERA WITH EDGE OVERLAY ═══ */}
        {step === "camera" && (
          <>
            {/* Always keep <video> mounted in camera step so first-click stream attaches reliably */}
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover ${
                needsOneTimeConsent || cameraError ? "hidden" : "block"
              }`}
            />

            {needsOneTimeConsent && !cameraError ? (
              <div className="p-6 max-w-sm text-center space-y-4">
                <div
                  className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto shadow-lg"
                  style={{ backgroundColor: accentHex }}
                >
                  <Camera className="w-8 h-8 text-white" />
                </div>
                <div className="space-y-1">
                  <div className="text-base font-black">
                    {lbl("تفعيل تصريح الكاميرا (مرة واحدة)", "Enable Camera (One-Time Setup)")}
                  </div>
                  <p className="text-xs text-white/75 leading-relaxed">
                    {lbl(
                      "سيُطلب التصريح لمرة واحدة فقط، وسيتم حفظه دائماً لتشغيل السكنر الذكي مباشرة في كل مرة.",
                      "Permission is requested once and remembered automatically for future smart scans."
                    )}
                  </p>
                </div>
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    disabled={requestingPerm}
                    onClick={openLiveStream}
                    className="min-h-[46px] px-4 py-2.5 rounded-xl font-bold text-sm text-white flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                    style={{ backgroundColor: accentHex }}
                  >
                    {requestingPerm ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <ScanLine className="w-4 h-4" />
                    )}
                    <span>{lbl("السماح بالكاميرا دائماً", "Allow Camera Once")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fallbackCameraRef.current?.click()}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Camera className="w-4 h-4 text-emerald-400" />
                    <span>{lbl("فتح كاميرا الهاتف مباشرة", "Open Phone Camera")}</span>
                  </button>
                </div>
              </div>
            ) : !cameraError ? (
              <>
                {/* Live detected edge quad overlay */}
                <svg
                  className="absolute inset-0 w-full h-full pointer-events-none"
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                >
                  {liveCorners ? (
                    <>
                      <polygon
                        points={liveCorners
                          .map((p) => `${p.x * 100},${p.y * 100}`)
                          .join(" ")}
                        fill="rgba(16, 185, 129, 0.16)"
                        stroke="#10b981"
                        strokeWidth="0.8"
                        strokeLinejoin="round"
                      />
                    </>
                  ) : (
                    <rect
                      x="8"
                      y="12"
                      width="84"
                      height="76"
                      rx="2"
                      fill="none"
                      stroke="rgba(255,255,255,0.45)"
                      strokeWidth="0.5"
                      strokeDasharray="3 2"
                    />
                  )}
                </svg>

                <div className="absolute top-3 inset-x-0 flex justify-center pointer-events-none px-4">
                  <div
                    className={`px-3 py-1 rounded-full text-[11px] font-bold backdrop-blur-md border ${
                      liveCorners
                        ? "bg-emerald-600/80 border-emerald-300/60 text-white"
                        : "bg-black/55 border-white/20 text-white/90"
                    }`}
                  >
                    {liveCorners
                      ? lbl(
                          `تم تحديد حواف النموذج (${Math.round(liveConf * 100)}%) — اضغط للتصوير`,
                          `Document detected (${Math.round(liveConf * 100)}%) — Tap shutter`
                        )
                      : lbl(
                          "وجّه الكاميرا نحو ورقة النموذج",
                          "Point camera at the document form"
                        )}
                  </div>
                </div>
              </>
            ) : (
              <div className="p-6 max-w-sm text-center space-y-4">
                <div className="w-14 h-14 rounded-2xl bg-white/10 flex items-center justify-center mx-auto">
                  <Camera className="w-7 h-7 text-sky-400" />
                </div>
                <p className="text-xs sm:text-sm text-white/85 leading-relaxed">
                  {cameraError}
                </p>
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => fallbackCameraRef.current?.click()}
                    className="min-h-[46px] px-4 py-2.5 rounded-xl font-bold text-sm text-white flex items-center justify-center gap-2 cursor-pointer"
                    style={{ backgroundColor: accentHex }}
                  >
                    <Camera className="w-4 h-4" />
                    <span>{lbl("فتح كاميرا الهاتف", "Open Phone Camera")}</span>
                  </button>
                  <button
                    type="button"
                    disabled={requestingPerm}
                    onClick={openLiveStream}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {requestingPerm ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <RefreshCw className="w-4 h-4 text-emerald-400" />
                    )}
                    <span>{lbl("إعادة المحاولة", "Retry Live Camera")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => galleryRef.current?.click()}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <ImageIcon className="w-4 h-4" />
                    <span>{lbl("اختيار صورة من الجهاز", "Choose from Gallery")}</span>
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        {/* ═══ STAGE 2: ADJUST DETECTED CORNERS ═══ */}
        {step === "crop" && (
          <div
            ref={cropContainerRef}
            className="w-full h-full relative flex items-center justify-center overflow-hidden p-3"
            onPointerMove={(e) => {
              if (draggingIdx >= 0) {
                e.preventDefault();
                updateCornerFromPointer(e.clientX, e.clientY, draggingIdx);
              }
            }}
            onPointerUp={() => setDraggingIdx(-1)}
            onPointerCancel={() => setDraggingIdx(-1)}
          >
            {sourcePreviewUrl && (
              <img
                ref={cropImgRef}
                src={sourcePreviewUrl}
                alt="Scanned Document"
                onLoad={measureCropBox}
                draggable={false}
                className="max-w-full max-h-full object-contain pointer-events-none"
              />
            )}

            {/* SVG dark outer mask + crisp edge polygon */}
            {sourcePreviewUrl && imgBox.width > 10 && (
              <svg className="absolute inset-0 w-full h-full pointer-events-none">
                <defs>
                  <mask id="scanner-cutout-mask">
                    <rect x="0" y="0" width="100%" height="100%" fill="white" />
                    <polygon points={polygonPointsStr(corners)} fill="black" />
                  </mask>
                </defs>
                <rect
                  x="0"
                  y="0"
                  width="100%"
                  height="100%"
                  fill="rgba(0,0,0,0.52)"
                  mask="url(#scanner-cutout-mask)"
                />
                <polygon
                  points={polygonPointsStr(corners)}
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                />
              </svg>
            )}

            {/* 4 Draggable Touch Corner Handles */}
            {sourcePreviewUrl &&
              imgBox.width > 10 &&
              corners.map((p, idx) => (
                <div
                  key={idx}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                    setDraggingIdx(idx);
                  }}
                  style={{
                    left: `${imgBox.left + p.x * imgBox.width}px`,
                    top: `${imgBox.top + p.y * imgBox.height}px`,
                    touchAction: "none",
                  }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 w-12 h-12 flex items-center justify-center cursor-move z-10"
                >
                  <div
                    className={`w-6 h-6 rounded-full border-[3px] border-white shadow-lg transition-transform ${
                      draggingIdx === idx ? "scale-125 bg-emerald-400" : "bg-sky-500"
                    }`}
                  />
                </div>
              ))}

            {processing && (
              <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                <Loader2 className="w-8 h-8 animate-spin text-sky-400" />
              </div>
            )}
          </div>
        )}

        {/* ═══ STAGE 3: STRAIGHTENED ENHANCED PREVIEW ═══ */}
        {step === "enhance" && (
          <div className="w-full h-full flex flex-col items-center justify-center p-3 overflow-auto">
            {enhancedUrl ? (
              <img
                src={enhancedUrl}
                alt="Enhanced Scan"
                className="max-w-full max-h-full object-contain rounded-lg shadow-2xl border border-white/15 bg-white"
              />
            ) : (
              <div className="flex flex-col items-center gap-2 text-white/75 text-xs">
                <Loader2 className="w-8 h-8 animate-spin text-sky-400" />
                <span>{lbl("جاري تنظيم وتحسين النموذج...", "Straightening & enhancing...")}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Controls (Safe-area aware for iPhone home indicator / Android gesture bar) */}
      <div
        className="bg-slate-950/95 border-t border-white/10 px-3 pt-3 sm:px-4 sm:pt-4 shrink-0 space-y-2.5"
        style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
      >
        {step === "camera" && (
          <div className="flex items-center justify-around gap-4 max-w-md mx-auto">
            <button
              type="button"
              onClick={() => galleryRef.current?.click()}
              className="min-h-[48px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold flex flex-col items-center justify-center gap-1 cursor-pointer"
            >
              <ImageIcon className="w-5 h-5 text-sky-400" />
              <span className="text-[10px]">{lbl("المعرض", "Gallery")}</span>
            </button>

            <button
              type="button"
              disabled={Boolean(cameraError) || needsOneTimeConsent}
              onClick={handleShutterCapture}
              className="w-16 h-16 rounded-full border-4 border-white flex items-center justify-center disabled:opacity-35 transition active:scale-95 cursor-pointer shadow-lg"
              style={{ backgroundColor: accentHex }}
              title={lbl("التقاط النموذج", "Capture Document")}
            >
              <Camera className="w-7 h-7 text-white" />
            </button>

            <button
              type="button"
              onClick={() => fallbackCameraRef.current?.click()}
              className="min-h-[48px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold flex flex-col items-center justify-center gap-1 cursor-pointer"
            >
              <ScanLine className="w-5 h-5 text-emerald-400" />
              <span className="text-[10px]">{lbl("كاميرا الجهاز", "Native Cam")}</span>
            </button>
          </div>
        )}

        {step === "crop" && (
          <div className="space-y-2.5 max-w-lg mx-auto">
            <div className="text-[11px] text-center text-white/70">
              {lbl(
                "اسحب النقاط الزرقاء لتعديل حواف النموذج بدقة",
                "Drag the blue corner handles to adjust document edges"
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setStep("camera")}
                className="min-h-[44px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span className="hidden sm:inline">{lbl("إعادة", "Retake")}</span>
              </button>
              <button
                type="button"
                onClick={handleAutoDetectAgain}
                className="min-h-[44px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                title={lbl("تحديد الحواف تلقائياً", "Auto Detect")}
              >
                <Sparkles className="w-4 h-4 text-emerald-400" />
                <span>{lbl("تحديد تلقائي", "Auto")}</span>
              </button>
              <button
                type="button"
                onClick={handleRotateSource}
                className="min-h-[44px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                title={lbl("تدوير 90°", "Rotate 90°")}
              >
                <RotateCw className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={processing || !sourceCanvas}
                onClick={handleApplyCrop}
                className="flex-1 min-h-[44px] px-4 rounded-xl text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                style={{ backgroundColor: accentHex }}
              >
                <Check className="w-4 h-4" />
                <span>{lbl("تنظيم وقص النموذج", "Crop & Straighten")}</span>
              </button>
            </div>
          </div>
        )}

        {step === "enhance" && (
          <div className="space-y-2.5 max-w-lg mx-auto">
            {/* Enhancement Mode Selector */}
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { id: "color", label: lbl("ملون محسن", "Smart Color") },
                { id: "bw", label: lbl("أبيض وأسود", "B&W Scan") },
                { id: "original", label: lbl("الأصلية", "Original") },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setEnhanceMode(m.id)}
                  className={`min-h-[36px] rounded-lg text-[11.5px] font-bold border transition cursor-pointer ${
                    enhanceMode === m.id
                      ? "bg-sky-600 border-sky-400 text-white"
                      : "bg-white/5 border-white/15 text-white/75 hover:bg-white/10"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {/* Optional quick ref & note */}
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={refValue}
                onChange={(e) => setRefValue(e.target.value)}
                placeholder={
                  isJl
                    ? lbl("رقم TFL / JL (اختياري)", "TFL / JL No (optional)")
                    : lbl("مرجع TFL (اختياري)", "TFL Ref (optional)")
                }
                className="min-h-[38px] px-2.5 rounded-lg bg-white/10 border border-white/15 text-xs font-mono text-white placeholder-white/45 outline-none"
              />
              <input
                type="text"
                value={notesValue}
                onChange={(e) => setNotesValue(e.target.value)}
                placeholder={lbl("ملاحظة (اختياري)", "Note (optional)")}
                className="min-h-[38px] px-2.5 rounded-lg bg-white/10 border border-white/15 text-xs text-white placeholder-white/45 outline-none"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setStep("crop")}
                className="min-h-[44px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <SlidersHorizontal className="w-4 h-4" />
                <span>{lbl("الحواف", "Edges")}</span>
              </button>
              <button
                type="button"
                onClick={handleRotateWarped}
                className="min-h-[44px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                title={lbl("تدوير 90°", "Rotate 90°")}
              >
                <RotateCw className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={saving || processing || !warpedCanvas}
                onClick={handleSaveScan}
                className="flex-1 min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
                <span>
                  {saving
                    ? lbl("جاري الحفظ...", "Saving...")
                    : lbl("حفظ وإرفاق بالرحلة", "Save & Attach")}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
