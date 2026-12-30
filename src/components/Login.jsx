/* ═══════════════════════════════════════════════════════════
 * LOGIN Component
 * v5.1 — Credentials + Google Cloud Auth (Firebase) Sign-In
 * - Disables inputs & buttons with inline spinner during sign-in
 * - Strict try / catch / finally + 10s network timeout guard
 * - Modern system-branded card (logo, operator code, RTL & mobile)
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useEffect, useRef, useCallback } from "react";
import QRCode from "qrcode";
import {
  User,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  RefreshCw,
  Cloud,
  Plane,
  WifiOff,
  QrCode,
  Smartphone,
  CheckCircle2,
  Clock,
  Fingerprint,
} from "lucide-react";
import { useT, useBiText, useLangMode } from "../contexts";
import { useFirebase } from "../contexts/FirebaseProvider";
import { Field } from "./ui/Field";
import { Input } from "./ui/Input";
import { logLoginSafe, logSafe } from "../utils/audit";
import { alertSuccess, alertError } from "../utils/sounds";
import { usersAPI, readSheetCache, toDisplayImageUrl } from "../api";
import { isNavigatorOnline } from "../utils/offlineSyncService";
import {
  isMobilePhoneClient,
  isWebAuthnSupported,
  isPlatformBiometricAvailable,
  getLocalBiometricBinding,
  loginWithBiometricCredential,
} from "../utils/biometricAuth";

const BOOTSTRAPPED_ADMIN_EMAIL = "123adam133@gmail.com";

const isActiveValue = (v) => {
  if (v === true || v === 1 || v === undefined || v === null || v === "") {
    return true;
  }
  const s = String(v).toLowerCase().trim();
  return s === "true" || s === "1" || s === "yes" || s === "active";
};

function withLoginTimeout(promise, ms = 10000) {
  let timerId;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timerId = setTimeout(() => {
        const err = new Error("LOGIN_TIMEOUT");
        err.code = "TIMEOUT";
        reject(err);
      }, ms);
    }),
  ]).finally(() => clearTimeout(timerId));
}

export function Login({ users, onLogin, settings, loading }) {
  const t = useT();
  const lbl = useBiText();
  const langMode = useLangMode();
  const isRtl = langMode !== "en";
  const { signInWithGoogle } = useFirebase();
  const [u, setU] = useState("");
  const [p, setP] = useState("");
  const [showP, setShowP] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [bioBusy, setBioBusy] = useState(false);
  const [err, setErr] = useState("");
  const [isOnline, setIsOnline] = useState(() => isNavigatorOnline());
  const [loginMode, setLoginMode] = useState("credentials"); // "credentials" | "qr"
  const [isMobilePhone, setIsMobilePhone] = useState(() => isMobilePhoneClient());
  const [bioPlatformOk, setBioPlatformOk] = useState(() => isWebAuthnSupported());
  const [bioBinding, setBioBinding] = useState(() => getLocalBiometricBinding());

  // QR / Barcode Desktop Login state
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [qrPairCode, setQrPairCode] = useState("");
  const [qrStatus, setQrStatus] = useState("idle"); // "idle" | "loading" | "waiting" | "approved" | "expired" | "error"
  const [qrError, setQrError] = useState("");
  const [qrSecondsLeft, setQrSecondsLeft] = useState(0);
  const qrSessionRef = useRef(null);
  const qrPollRef = useRef(null);
  const qrCountdownRef = useRef(null);
  const qrCompletedRef = useRef(false);

  const stopQrTimers = useCallback(() => {
    if (qrPollRef.current) {
      clearInterval(qrPollRef.current);
      qrPollRef.current = null;
    }
    if (qrCountdownRef.current) {
      clearInterval(qrCountdownRef.current);
      qrCountdownRef.current = null;
    }
  }, []);

  const startQrSession = useCallback(async () => {
    stopQrTimers();
    qrCompletedRef.current = false;
    qrSessionRef.current = null;
    setQrDataUrl("");
    setQrPairCode("");
    setQrError("");
    setQrStatus("loading");
    setQrSecondsLeft(0);

    try {
      const resp = await fetch("/api/qr-login/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const data = await resp.json();
      if (!resp.ok || !data?.ok || !data?.qrPayload) {
        throw new Error(data?.error || lbl("تعذر إنشاء الباركود", "Could not create QR code"));
      }
      const dataUrl = await QRCode.toDataURL(data.qrPayload, {
        width: 240,
        margin: 2,
        errorCorrectionLevel: "M",
        color: { dark: "#0f172a", light: "#ffffff" },
      });
      qrSessionRef.current = {
        sessionId: data.sessionId,
        pollSecret: data.pollSecret,
        expiresAt: data.expiresAt,
      };
      setQrDataUrl(dataUrl);
      setQrPairCode(String(data.pairCode || ""));
      setQrSecondsLeft(Math.max(1, Math.round((data.expiresAt - Date.now()) / 1000)));
      setQrStatus("waiting");

      qrCountdownRef.current = setInterval(() => {
        const exp = qrSessionRef.current?.expiresAt || 0;
        const left = Math.max(0, Math.ceil((exp - Date.now()) / 1000));
        setQrSecondsLeft(left);
        if (left <= 0 && !qrCompletedRef.current) {
          stopQrTimers();
          setQrStatus("expired");
        }
      }, 1000);

      qrPollRef.current = setInterval(async () => {
        const cur = qrSessionRef.current;
        if (!cur || qrCompletedRef.current) return;
        try {
          const sr = await fetch("/api/qr-login/status", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              sessionId: cur.sessionId,
              pollSecret: cur.pollSecret,
            }),
          });
          const sd = await sr.json();
          if (qrCompletedRef.current) return;
          if (sd?.status === "EXPIRED") {
            stopQrTimers();
            setQrStatus("expired");
            return;
          }
          if (sd?.status === "APPROVED" && sd?.user) {
            qrCompletedRef.current = true;
            stopQrTimers();
            setQrStatus("approved");
            logLoginSafe(sd.user, "LOGIN_QR", true);
            logSafe(sd.user, "LOGIN", "Auth", sd.user.id, sd.user.fullName, {
              username: sd.user.username,
              role: sd.user.role,
              method: "QR",
            });
            alertSuccess();
            setTimeout(() => {
              onLogin(sd.user);
            }, 350);
          }
        } catch {
          // Ignore transient polling hiccups while waiting
        }
      }, 2000);
    } catch (e) {
      setQrStatus("error");
      setQrError(e?.message || lbl("تعذر توليد باركود الدخول", "Failed to generate login QR"));
    }
  }, [lbl, onLogin, stopQrTimers]);

  useEffect(() => {
    if (loginMode === "qr") {
      startQrSession();
    } else {
      stopQrTimers();
    }
    return () => stopQrTimers();
  }, [loginMode]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  useEffect(() => {
    const onResize = () => setIsMobilePhone(isMobilePhoneClient());
    window.addEventListener("resize", onResize);
    isPlatformBiometricAvailable().then((ok) => {
      if (ok) setBioPlatformOk(true);
    });
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const hasCachedUsers =
    (Array.isArray(users) && users.length > 0) ||
    readSheetCache("Users", []).length > 0;

  const isBusy = submitting || googleBusy || bioBusy;
  const showMobileBiometric = isMobilePhone && bioPlatformOk;

  const cached = (() => {
    if (typeof window === "undefined") return null;
    try {
      const raw = window.localStorage.getItem("aeroops.settingsCache");
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  })();

  const rawLogo = settings?.logo || cached?.logo;
  const logoUrl = toDisplayImageUrl(rawLogo) || "/api/app-logo.png";
  const companyNameEn =
    settings?.companyName || cached?.companyName || "Flight Operations";
  const companyNameAr =
    settings?.companyNameAr || cached?.companyNameAr || "إدارة العمليات الجوية";
  const operatorCode = (settings?.operatorCode || cached?.operatorCode || "")
    .toString()
    .trim()
    .toUpperCase();

  const submit = async (e) => {
    e.preventDefault();
    if (isBusy) return;
    setErr("");

    const loginInput = String(u || "").trim().toLowerCase();
    const passInput = String(p ?? "");
    if (!loginInput || !passInput) {
      setErr(
        lbl(
          "يرجى إدخال اسم المستخدم وكلمة المرور",
          t.invalidLogin || "Please enter username and password"
        )
      );
      alertError();
      return;
    }

    setSubmitting(true);
    try {
      let directory =
        Array.isArray(users) && users.length > 0
          ? users
          : readSheetCache("Users", []);
      let networkFailed = false;

      if (directory.length === 0) {
        if (typeof navigator !== "undefined" && navigator.onLine === false) {
          throw new Error("OFFLINE");
        }
        try {
          const remote = await withLoginTimeout(usersAPI.list(), 10000);
          directory = Array.isArray(remote) ? remote : [];
        } catch {
          networkFailed = true;
        }
      }

      if (networkFailed && directory.length === 0) {
        throw new Error("NETWORK_ERROR");
      }

      const matchUser = (list) =>
        list.find((x) => {
          const uname = String(x.username ?? "").trim().toLowerCase();
          const uemail = String(x.email ?? "").trim().toLowerCase();
          const idMatch =
            (uname && uname === loginInput) ||
            (uemail && uemail === loginInput);
          if (!idMatch) return false;
          const storedPass = String(x.password ?? "");
          return (
            storedPass === passInput ||
            storedPass.trim() === passInput.trim()
          );
        });

      let foundRaw = matchUser(directory);

      // If cached directory didn't match (e.g. password or user just added), verify fresh once
      if (!foundRaw) {
        try {
          if (typeof navigator === "undefined" || navigator.onLine !== false) {
            const freshUsers = await withLoginTimeout(usersAPI.list(), 10000);
            if (Array.isArray(freshUsers) && freshUsers.length > 0) {
              foundRaw = matchUser(freshUsers);
            }
          }
        } catch (refreshErr) {
          if (directory.length === 0) {
            throw refreshErr;
          }
        }
      }

      if (!foundRaw) {
        setErr(
          lbl(
            "اسم المستخدم أو كلمة المرور غير صحيحة",
            t.invalidLogin || "Invalid username or password"
          )
        );
        alertError();
        logLoginSafe(
          { id: "unknown", fullName: u, username: u, role: "unknown" },
          "LOGIN_FAILED",
          false,
          "Invalid credentials"
        );
        return;
      }

      if (!isActiveValue(foundRaw.active)) {
        const msg = lbl(
          `هذا المستخدم غير مفعّل (${String(foundRaw.active)}). يرجى التواصل مع المسؤول.`,
          `User account is inactive (${String(foundRaw.active)}).`
        );
        setErr(msg);
        alertError();
        logLoginSafe(foundRaw, "LOGIN_FAILED", false, "User inactive");
        return;
      }

      setErr("");
      logLoginSafe(foundRaw, "LOGIN", true);
      logSafe(foundRaw, "LOGIN", "Auth", foundRaw.id, foundRaw.fullName, {
        username: foundRaw.username,
        role: foundRaw.role,
      });

      alertSuccess();
      await Promise.resolve(onLogin(foundRaw));
    } catch (loginErr) {
      const isNet =
        loginErr?.message === "OFFLINE" ||
        loginErr?.message === "NETWORK_ERROR" ||
        loginErr?.code === "TIMEOUT" ||
        String(loginErr?.message || "").toLowerCase().includes("fetch");
      setErr(
        isNet
          ? lbl(
              "تعذر الاتصال للتحقق من الدخول، يرجى التحقق من الإنترنت",
              "Connection failed while signing in, please check your network"
            )
          : loginErr?.message ||
              lbl("تعذر تسجيل الدخول، حاول مرة أخرى", "Sign in failed, please try again")
      );
      alertError();
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    if (isBusy) return;
    setErr("");
    setGoogleBusy(true);
    try {
      const fbUser = await signInWithGoogle();
      if (!fbUser?.email) {
        throw new Error(
          lbl(
            "لم يتم استرجاع البريد الإلكتروني من حساب Google.",
            "No email returned from Google account."
          )
        );
      }
      const emailLower = fbUser.email.toLowerCase();

      let directory =
        Array.isArray(users) && users.length > 0
          ? users
          : await withLoginTimeout(usersAPI.list(), 10000).catch(() =>
              readSheetCache("Users", [])
            );

      // Match against AeroOps Users directory by email
      let matchedUser = directory.find(
        (x) => String(x.email || "").trim().toLowerCase() === emailLower
      );

      // Bootstrapped Admin fallback
      if (!matchedUser && emailLower === BOOTSTRAPPED_ADMIN_EMAIL) {
        matchedUser =
          directory.find(
            (x) =>
              String(x.role || "").toLowerCase() === "superadmin" ||
              String(x.username || "").toLowerCase() === "admin"
          ) || {
            id: fbUser.uid,
            username: "admin",
            fullName: fbUser.displayName || "System Administrator",
            email: fbUser.email,
            role: "superAdmin",
            perms: ["*"],
            active: true,
          };
      }

      if (!matchedUser) {
        setErr(
          lbl(
            `تم الدخول عبر Google (${fbUser.email})، لكنه غير مرتبط بمستخدم في النظام. استخدم اسم المستخدم أدناه أو اربط البريد من الإعدادات.`,
            `Signed in to Google (${fbUser.email}) for Cloud Sync. Sign in with your username below or link this email in Settings.`
          )
        );
        return;
      }

      if (!isActiveValue(matchedUser.active)) {
        setErr(lbl("الحساب غير مفعّل.", "Account is inactive."));
        alertError();
        return;
      }

      const enriched = {
        ...matchedUser,
        uid: fbUser.uid,
        email: matchedUser.email || fbUser.email,
      };
      logLoginSafe(enriched, "LOGIN_GOOGLE", true);
      alertSuccess();
      await Promise.resolve(onLogin(enriched));
    } catch (e) {
      if (e?.code !== "auth/popup-closed-by-user") {
        setErr(
          e?.message ||
            lbl("فشل تسجيل الدخول عبر Google", "Google sign-in failed")
        );
        alertError();
      }
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleBiometricLogin = async () => {
    if (isBusy || !showMobileBiometric) return;
    setErr("");
    setBioBusy(true);
    try {
      const bioUser = await loginWithBiometricCredential(lbl, String(u || "").trim());
      setBioBinding(getLocalBiometricBinding());
      logLoginSafe(bioUser, "LOGIN_BIOMETRIC", true);
      logSafe(bioUser, "LOGIN", "Auth", bioUser.id, bioUser.fullName, {
        username: bioUser.username,
        role: bioUser.role,
        method: "BIOMETRIC",
      });
      alertSuccess();
      await Promise.resolve(onLogin(bioUser));
    } catch (bioErr) {
      setErr(
        bioErr?.message ||
          lbl(
            "تعذر تسجيل الدخول عبر البصمة، حاول مرة أخرى أو استخدم كلمة المرور",
            "Biometric sign-in failed, please try again or use your password"
          )
      );
      alertError();
    } finally {
      setBioBusy(false);
    }
  };

  return (
    <div
      dir={isRtl ? "rtl" : "ltr"}
      className="min-h-[100dvh] flex items-center justify-center p-4 sm:p-6 relative overflow-hidden transition-colors duration-300"
      style={{ backgroundColor: "var(--bg-app)" }}
    >
      <div
        className="absolute inset-0 opacity-90 pointer-events-none"
        style={{
          background: `radial-gradient(circle at 20% 20%, var(--brand-primary), transparent 50%),
                       radial-gradient(circle at 80% 80%, var(--brand-secondary), transparent 50%),
                       var(--bg-app)`,
        }}
      />

      <div
        className="absolute w-[460px] h-[460px] rounded-full blur-3xl opacity-25 pointer-events-none -top-40 -start-40"
        style={{ backgroundColor: "var(--brand-accent)" }}
      />
      <div
        className="absolute w-[380px] h-[380px] rounded-full blur-3xl opacity-20 pointer-events-none -bottom-32 -end-32"
        style={{ backgroundColor: "var(--brand-primary)" }}
      />

      <form
        onSubmit={submit}
        className="relative w-full max-w-md rounded-3xl overflow-hidden shadow-2xl fade-in"
        style={{
          backgroundColor: "var(--bg-card)",
          border: "1px solid var(--border-default)",
          boxShadow: "var(--shadow-lg)",
        }}
      >
        {/* Top System Identity Bar */}
        <div className="h-1.5 w-full" style={{ background: "var(--brand-gradient)" }} />

        <div className="p-6 sm:p-8">
          <div className="text-center mb-6">
            <div
              className="mx-auto mb-3 w-20 h-20 rounded-2xl flex items-center justify-center overflow-hidden bg-white border"
              style={{
                borderColor: "var(--border-default)",
                boxShadow: "var(--shadow-md)",
              }}
            >
              {logoUrl ? (
                <img
                  src={logoUrl}
                  alt={companyNameEn}
                  className="w-full h-full object-contain p-1.5"
                  onError={(e) => {
                    e.currentTarget.style.display = "none";
                  }}
                />
              ) : (
                <Plane
                  className="w-9 h-9"
                  style={{ color: "var(--brand-primary)" }}
                />
              )}
            </div>

            {operatorCode && (
              <span
                className="inline-block px-2.5 py-0.5 mb-1.5 rounded-md text-[10px] font-mono font-bold tracking-wider text-white"
                style={{ background: "var(--brand-gradient)" }}
              >
                {operatorCode}
              </span>
            )}

            <div className="space-y-0.5">
              <h1
                className="font-black text-xl sm:text-2xl"
                style={{ color: "var(--text-primary)" }}
              >
                {companyNameEn}
              </h1>
              {companyNameAr && (
                <p
                  className="text-xs sm:text-sm font-semibold"
                  style={{ color: "var(--text-muted)" }}
                >
                  {companyNameAr}
                </p>
              )}
            </div>
          </div>

          {!isOnline && (
            <div
              className="mb-4 p-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 border"
              style={{
                backgroundColor: hasCachedUsers
                  ? "rgba(245, 158, 11, 0.12)"
                  : "rgba(239, 68, 68, 0.10)",
                borderColor: hasCachedUsers
                  ? "rgba(245, 158, 11, 0.4)"
                  : "rgba(239, 68, 68, 0.35)",
                color: hasCachedUsers ? "#d97706" : "#e11d48",
              }}
            >
              <WifiOff className="w-4 h-4 shrink-0" />
              <span>
                {hasCachedUsers
                  ? lbl(
                      "وضع عدم الاتصال — يمكنك الدخول بالحساب المحفوظ مسبقاً",
                      "Offline Mode — Sign in with your cached account"
                    )
                  : lbl(
                      "لا يوجد اتصال بالإنترنت ولا توجد بيانات دخول محفوظة محلياً",
                      "You are offline and no local account cache exists"
                    )}
              </span>
            </div>
          )}

          {loading && (
            <div
              className="mb-4 p-2.5 rounded-xl text-xs font-semibold flex items-center gap-2"
              style={{
                backgroundColor: "var(--bg-app)",
                border: "1px solid var(--border-default)",
                color: "var(--brand-primary)",
              }}
            >
              <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
              <span>{t.loadingData || lbl("جاري جلب البيانات...", "Loading data...")}</span>
            </div>
          )}

          {err && (
            <div
              role="alert"
              className="mb-4 p-3 rounded-xl text-xs sm:text-sm font-semibold flex items-start gap-2 bg-rose-500/10 border border-rose-500/40 text-rose-600 dark:text-rose-400"
            >
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span className="flex-1 leading-relaxed">{err}</span>
            </div>
          )}

          {/* Sign-in Method Switcher: Password vs QR / Barcode */}
          <div
            className="grid grid-cols-2 gap-1 p-1 rounded-xl border mb-5"
            style={{
              backgroundColor: "var(--bg-app)",
              borderColor: "var(--border-default)",
            }}
            role="tablist"
          >
            <button
              type="button"
              role="tab"
              aria-selected={loginMode === "credentials"}
              onClick={() => {
                setErr("");
                setLoginMode("credentials");
              }}
              className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                loginMode === "credentials" ? "text-white shadow-sm" : "hover:opacity-80"
              }`}
              style={
                loginMode === "credentials"
                  ? { background: "var(--brand-gradient)" }
                  : { color: "var(--text-muted)" }
              }
            >
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>{lbl("بيانات الدخول", "Password")}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={loginMode === "qr"}
              onClick={() => {
                setErr("");
                setLoginMode("qr");
              }}
              className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                loginMode === "qr" ? "text-white shadow-sm" : "hover:opacity-80"
              }`}
              style={
                loginMode === "qr"
                  ? { background: "var(--brand-gradient)" }
                  : { color: "var(--text-muted)" }
              }
            >
              <QrCode className="w-3.5 h-3.5 shrink-0" />
              <span>{lbl("عبر الباركود", "QR Login")}</span>
            </button>
          </div>

          {loginMode === "qr" ? (
            <div className="space-y-4 text-center">
              <div
                className="mx-auto w-56 h-56 rounded-2xl border-2 border-dashed flex flex-col items-center justify-center p-3 relative overflow-hidden"
                style={{
                  backgroundColor: "#ffffff",
                  borderColor:
                    qrStatus === "approved"
                      ? "#10b981"
                      : qrStatus === "expired" || qrStatus === "error"
                      ? "#f43f5e"
                      : "var(--border-default)",
                }}
              >
                {qrStatus === "loading" && (
                  <div className="flex flex-col items-center gap-2 text-slate-500">
                    <RefreshCw className="w-7 h-7 animate-spin text-sky-600" />
                    <span className="text-xs font-semibold">
                      {lbl("جاري إنشاء الباركود...", "Generating QR code...")}
                    </span>
                  </div>
                )}

                {qrStatus === "waiting" && qrDataUrl && (
                  <img
                    src={qrDataUrl}
                    alt="QR Login Code"
                    className="w-full h-full object-contain rounded-lg"
                  />
                )}

                {qrStatus === "approved" && (
                  <div className="flex flex-col items-center gap-2 text-emerald-600">
                    <CheckCircle2 className="w-12 h-12" />
                    <span className="text-sm font-bold">
                      {lbl("تم التحقق! جاري الدخول...", "Verified! Signing in...")}
                    </span>
                  </div>
                )}

                {(qrStatus === "expired" || qrStatus === "error") && (
                  <div className="flex flex-col items-center gap-2.5 text-slate-700 px-2">
                    <AlertCircle className="w-8 h-8 text-rose-500" />
                    <span className="text-xs font-bold leading-relaxed">
                      {qrStatus === "expired"
                        ? lbl("انتهت صلاحية الباركود", "QR code expired")
                        : qrError || lbl("تعذر التحقق", "QR unavailable")}
                    </span>
                    <button
                      type="button"
                      onClick={startQrSession}
                      className="px-3.5 py-2 rounded-lg text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                      style={{ background: "var(--brand-gradient)" }}
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>{lbl("تحديث الباركود", "Refresh QR")}</span>
                    </button>
                  </div>
                )}
              </div>

              {qrStatus === "waiting" && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-center gap-2 text-xs font-semibold">
                    <Clock className="w-3.5 h-3.5 text-sky-500" />
                    <span
                      className="font-mono font-bold tabular-nums"
                      style={{
                        color: qrSecondsLeft <= 20 ? "#e11d48" : "var(--text-primary)",
                      }}
                    >
                      {String(Math.floor(qrSecondsLeft / 60)).padStart(2, "0")}:
                      {String(qrSecondsLeft % 60).padStart(2, "0")}
                    </span>
                    <button
                      type="button"
                      onClick={startQrSession}
                      className="ms-2 inline-flex items-center gap-1 text-[11px] font-bold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      {lbl("تحديث", "Refresh")}
                    </button>
                  </div>

                  {qrPairCode && (
                    <div
                      className="inline-flex flex-col items-center px-4 py-2 rounded-xl border"
                      style={{
                        backgroundColor: "var(--bg-app)",
                        borderColor: "var(--border-default)",
                      }}
                    >
                      <span
                        className="text-[10px] font-semibold mb-0.5"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {lbl("أو أدخل هذا الرمز من الهاتف", "Or enter this code on phone")}
                      </span>
                      <span
                        dir="ltr"
                        className="font-mono text-lg font-black tracking-[0.28em] tabular-nums"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {qrPairCode.slice(0, 3)} {qrPairCode.slice(3)}
                      </span>
                    </div>
                  )}
                </div>
              )}

              <div
                className="rounded-xl border p-3 text-start text-[11px] space-y-1.5"
                style={{
                  backgroundColor: "var(--bg-app)",
                  borderColor: "var(--border-default)",
                  color: "var(--text-muted)",
                }}
              >
                <div
                  className="font-bold flex items-center gap-1.5"
                  style={{ color: "var(--text-primary)" }}
                >
                  <Smartphone className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                  <span>{lbl("خطوات الدخول عبر الهاتف:", "How to sign in with your phone:")}</span>
                </div>
                <div>{lbl("1. افتح حسابك المسجّل في النظام على الهاتف.", "1. Open your signed-in account on your phone.")}</div>
                <div>{lbl("2. اضغط على أيقونة «مسح باركود الدخول» من الأعلى أو القائمة.", "2. Tap 'Scan Desktop QR' from the header or menu.")}</div>
                <div>{lbl("3. وجّه الكاميرا نحو الباركود أو أدخل الرمز السداسي.", "3. Point the camera at this QR code or enter the 6-digit code.")}</div>
              </div>
            </div>
          ) : (
            <>
              <div className="space-y-4">
                <Field label={t.username}>
                  <div className="relative">
                    <User
                      className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none"
                      style={{ color: "var(--text-muted)" }}
                    />
                    <Input
                      value={u}
                      onChange={(e) => setU(e.target.value)}
                      className="ps-9 min-h-[42px]"
                      disabled={isBusy}
                      autoComplete="off"
                    />
                  </div>
                </Field>

                <Field label={t.password}>
                  <div className="relative">
                    <Lock
                      className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none"
                      style={{ color: "var(--text-muted)" }}
                    />
                    <Input
                      type={showP ? "text" : "password"}
                      value={p}
                      onChange={(e) => setP(e.target.value)}
                      className="ps-9 pe-9 min-h-[42px]"
                      disabled={isBusy}
                      autoComplete="new-password"
                    />
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setShowP((s) => !s)}
                      className="absolute top-1/2 -translate-y-1/2 end-3 transition disabled:opacity-40"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {showP ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </Field>
              </div>

              <button
                type="submit"
                disabled={isBusy}
                className="w-full mt-6 min-h-[46px] py-3 rounded-xl font-bold text-sm text-white flex items-center justify-center gap-2 transition-all disabled:opacity-70 disabled:cursor-not-allowed hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
                style={{
                  background: "var(--brand-gradient)",
                  boxShadow: "var(--shadow-md)",
                }}
              >
                {submitting && <RefreshCw className="w-4 h-4 animate-spin shrink-0" />}
                <span>
                  {submitting
                    ? lbl("جاري تسجيل الدخول...", "Signing in...")
                    : lbl("تسجيل الدخول", t.signIn || "Sign In")}
                </span>
              </button>

              {showMobileBiometric && (
                <button
                  type="button"
                  onClick={handleBiometricLogin}
                  disabled={isBusy}
                  className="w-full mt-3 min-h-[54px] px-3.5 py-2.5 rounded-2xl border flex items-center gap-3 text-start transition-all active:scale-[0.99] disabled:opacity-60 cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderColor: bioBinding
                      ? "color-mix(in srgb, var(--brand-primary) 45%, var(--border-default))"
                      : "var(--border-default)",
                    boxShadow: "0 4px 18px -6px rgba(14, 165, 233, 0.22)",
                  }}
                >
                  <span
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0 shadow-sm"
                    style={{ background: "var(--brand-gradient)" }}
                  >
                    {bioBusy ? (
                      <RefreshCw className="w-5 h-5 animate-spin" />
                    ) : (
                      <Fingerprint className="w-5 h-5" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span
                      className="block text-xs sm:text-sm font-extrabold truncate"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {bioBusy
                        ? lbl("جاري التحقق من البصمة...", "Verifying biometrics...")
                        : lbl("الدخول عبر البصمة", "Sign in with Biometrics")}
                    </span>
                    <span
                      className="block text-[11px] truncate"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {bioBinding?.fullName || bioBinding?.username
                        ? lbl(
                            `مفعّلة لحساب: ${bioBinding.fullName || bioBinding.username}`,
                            `Enrolled: ${bioBinding.fullName || bioBinding.username}`
                          )
                        : lbl(
                            "بصمة الإصبع أو الوجه (الهاتف)",
                            "Touch ID / Face ID (Phone)"
                          )}
                    </span>
                  </span>
                </button>
              )}
            </>
          )}

          <div className="relative my-4 flex items-center justify-center">
            <div
              className="w-full border-t"
              style={{ borderColor: "var(--border-default)" }}
            />
            <span
              className="px-3 text-xs font-semibold"
              style={{
                backgroundColor: "var(--bg-card)",
                color: "var(--text-muted)",
              }}
            >
              {lbl("أو", "OR")}
            </span>
            <div
              className="w-full border-t"
              style={{ borderColor: "var(--border-default)" }}
            />
          </div>

          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={isBusy}
            className="w-full min-h-[42px] py-2.5 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            style={{
              backgroundColor: "var(--bg-app)",
              color: "var(--text-primary)",
              border: "1px solid var(--border-default)",
            }}
          >
            {googleBusy ? (
              <RefreshCw
                className="w-4 h-4 animate-spin shrink-0"
                style={{ color: "var(--brand-primary)" }}
              />
            ) : (
              <Cloud
                className="w-4 h-4 shrink-0"
                style={{ color: "var(--brand-primary)" }}
              />
            )}
            <span>
              {googleBusy
                ? lbl("جاري الربط مع Google...", "Connecting Google…")
                : lbl(
                    "تسجيل الدخول عبر Google (المزامنة السحابية)",
                    "Sign in with Google (Cloud Sync)"
                  )}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
}

export default Login;
