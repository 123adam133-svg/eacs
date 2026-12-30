/* ═══════════════════════════════════════════════════════════
 * MOBILE BIOMETRIC AUTHENTICATION (WebAuthn Platform Passkeys)
 * - Strictly phone-only for Login UI (hidden on desktop & tablets)
 * - Cryptographically verified via server challenges (no client trust)
 * ═══════════════════════════════════════════════════════════ */

const BIOMETRIC_LOCAL_KEY = "aeroops.biometric.v1";

export function isMobilePhoneClient() {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return false;
  }
  const ua = String(navigator.userAgent || "");
  const isTabletUa =
    /iPad|Tablet|PlayBook|Silk/i.test(ua) ||
    (/Android/i.test(ua) && !/Mobile/i.test(ua));
  const isPhoneUa =
    /iPhone|iPod|Android.*Mobile|Windows Phone|webOS|BlackBerry|Opera Mini|IEMobile/i.test(
      ua
    );
  const width = window.innerWidth || 1024;
  const smallPhoneViewport = width <= 767;
  const coarsePointer =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(pointer: coarse)").matches;

  if (width >= 1024) return false;
  if (isTabletUa && !smallPhoneViewport) return false;
  return isPhoneUa || (smallPhoneViewport && coarsePointer);
}

export function isWebAuthnSupported() {
  return (
    typeof window !== "undefined" &&
    typeof window.PublicKeyCredential !== "undefined" &&
    typeof navigator !== "undefined" &&
    !!navigator.credentials &&
    typeof navigator.credentials.create === "function" &&
    typeof navigator.credentials.get === "function"
  );
}

export async function isPlatformBiometricAvailable() {
  if (!isWebAuthnSupported()) return false;
  try {
    if (
      typeof window.PublicKeyCredential
        .isUserVerifyingPlatformAuthenticatorAvailable !== "function"
    ) {
      return true;
    }
    const check = window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    const timeout = new Promise((resolve) => setTimeout(() => resolve(true), 1500));
    return Boolean(await Promise.race([check, timeout]));
  } catch {
    return false;
  }
}

export function getFriendlyDeviceLabel() {
  if (typeof navigator === "undefined") return "Mobile Device";
  const ua = String(navigator.userAgent || "");
  if (/iPhone/i.test(ua)) return "iPhone Biometric";
  if (/iPod/i.test(ua)) return "iPod Touch Biometric";
  if (/iPad/i.test(ua)) return "iPad Biometric";
  if (/Android/i.test(ua)) return "Android Biometric";
  return "Device Biometric";
}

export function bufferToBase64Url(buf) {
  if (!buf) return "";
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function base64UrlToUint8Array(base64url) {
  const str = String(base64url || "")
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const pad = str.length % 4 ? "=".repeat(4 - (str.length % 4)) : "";
  const bin = atob(str + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

export function getLocalBiometricBinding() {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(BIOMETRIC_LOCAL_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.credentialId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveLocalBiometricBinding(binding) {
  if (typeof window === "undefined") return;
  try {
    if (!binding || !binding.credentialId) {
      window.localStorage.removeItem(BIOMETRIC_LOCAL_KEY);
      return;
    }
    const minimal = {
      credentialId: String(binding.credentialId),
      userId: String(binding.userId || ""),
      username: String(binding.username || ""),
      fullName: String(binding.fullName || ""),
      deviceLabel: String(binding.deviceLabel || getFriendlyDeviceLabel()),
      registeredAt: binding.registeredAt || new Date().toISOString(),
    };
    window.localStorage.setItem(BIOMETRIC_LOCAL_KEY, JSON.stringify(minimal));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearLocalBiometricBinding() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(BIOMETRIC_LOCAL_KEY);
  } catch {}
}

function mapBiometricError(err, lbl) {
  const name = String(err?.name || "");
  const msg = String(err?.message || "");
  if (name === "NotAllowedError") {
    return lbl(
      "تم إلغاء التحقق بالبصمة أو انتهت المهلة، يمكنك المحاولة مجدداً",
      "Biometric verification was cancelled or timed out"
    );
  }
  if (name === "SecurityError") {
    return lbl(
      "المتصفح يحظر البصمة داخل نافذة المعاينة؛ افتح التطبيق مباشرة في متصفح الهاتف أو التطبيق المثبّت",
      "Biometrics must be run directly in your mobile browser or installed PWA"
    );
  }
  if (name === "InvalidStateError") {
    return lbl(
      "هذه البصمة معرّفة مسبقاً على هذا الجهاز",
      "Biometric credential is already registered on this device"
    );
  }
  if (name === "NotSupportedError") {
    return lbl(
      "هذا المتصفح أو الهاتف لا يدعم تسجيل الدخول بالبصمة",
      "This browser or phone does not support biometric sign-in"
    );
  }
  return msg || lbl("تعذر إتمام المصادقة بالبصمة", "Biometric authentication failed");
}

export async function registerBiometricCredential(user, lbl) {
  if (!isWebAuthnSupported()) {
    throw new Error(
      lbl(
        "المتصفح لا يدعم ميزة البصمة (WebAuthn)",
        "This browser does not support WebAuthn biometrics"
      )
    );
  }
  if (!user || (!user.id && !user.username && !user.email)) {
    throw new Error(lbl("بيانات المستخدم غير مكتملة", "Missing user account reference"));
  }

  const optRes = await fetch("/api/biometric/register/options", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      userId: user.id ?? "",
      username: user.username ?? "",
      email: user.email ?? "",
    }),
  });
  const optData = await optRes.json().catch(() => ({}));
  if (!optRes.ok || !optData?.ok || !optData?.challenge) {
    throw new Error(
      optData?.error ||
        lbl("تعذر تهيئة تسجيل البصمة", "Could not initialize biometric registration")
    );
  }

  const publicKey = {
    challenge: base64UrlToUint8Array(optData.challenge),
    rp: {
      name: optData.rp?.name || "AeroOps Flight Operations",
      id: window.location.hostname,
    },
    user: {
      id: base64UrlToUint8Array(optData.user.idB64Url),
      name: String(optData.user.name || user.username || "crew"),
      displayName: String(optData.user.displayName || user.fullName || user.username || "User"),
    },
    pubKeyCredParams: [
      { type: "public-key", alg: -7 }, // ES256 (ECDSA P-256)
      { type: "public-key", alg: -257 }, // RS256 (RSA PKCS#1 v1.5)
    ],
    authenticatorSelection: {
      authenticatorAttachment: "platform",
      userVerification: "required",
      residentKey: "preferred",
      requireResidentKey: false,
    },
    timeout: 60000,
    attestation: "none",
    excludeCredentials: Array.isArray(optData.excludeCredentials)
      ? optData.excludeCredentials.map((id) => ({
          type: "public-key",
          id: base64UrlToUint8Array(id),
          transports: ["internal"],
        }))
      : [],
  };

  let credential;
  try {
    credential = await navigator.credentials.create({ publicKey });
  } catch (err) {
    throw new Error(mapBiometricError(err, lbl));
  }

  if (!credential || !credential.response) {
    throw new Error(
      lbl("لم يتم استلام بيانات البصمة من الجهاز", "No biometric response returned from device")
    );
  }

  const resp = credential.response;
  const spkiBuf =
    typeof resp.getPublicKey === "function" ? resp.getPublicKey() : null;
  const spkiAlg =
    typeof resp.getPublicKeyAlgorithm === "function"
      ? resp.getPublicKeyAlgorithm()
      : -7;

  const verifyPayload = {
    challengeId: optData.challengeId,
    deviceLabel: getFriendlyDeviceLabel(),
    credential: {
      id: credential.id || bufferToBase64Url(credential.rawId),
      rawId: bufferToBase64Url(credential.rawId),
      response: {
        clientDataJSON: bufferToBase64Url(resp.clientDataJSON),
        attestationObject: bufferToBase64Url(resp.attestationObject),
        ...(spkiBuf ? { publicKeySpki: bufferToBase64Url(spkiBuf), alg: spkiAlg } : {}),
      },
    },
  };

  const verRes = await fetch("/api/biometric/register/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(verifyPayload),
  });
  const verData = await verRes.json().catch(() => ({}));
  if (!verRes.ok || !verData?.ok || !verData?.credential) {
    throw new Error(
      verData?.error ||
        lbl("فشل حفظ البصمة على الخادم", "Failed to verify and store biometric credential")
    );
  }

  saveLocalBiometricBinding(verData.credential);
  return verData.credential;
}

export async function loginWithBiometricCredential(lbl, usernameHint = "") {
  if (!isWebAuthnSupported()) {
    throw new Error(
      lbl(
        "هذا الهاتف لا يدعم المصادقة بالبصمة",
        "Biometric sign-in is not supported on this browser"
      )
    );
  }

  const local = getLocalBiometricBinding();
  const optRes = await fetch("/api/biometric/login/options", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      credentialId: local?.credentialId || "",
      username: usernameHint || local?.username || "",
    }),
  });
  const optData = await optRes.json().catch(() => ({}));
  if (!optRes.ok || !optData?.ok || !optData?.challenge) {
    throw new Error(
      optData?.error ||
        lbl(
          "لا توجد بصمة معرّفة على هذا الجهاز",
          "No biometric credential registered for this device"
        )
    );
  }

  const allowIds = Array.isArray(optData.allowCredentials)
    ? optData.allowCredentials.filter(Boolean)
    : [];

  if (allowIds.length === 0 && !local?.credentialId) {
    throw new Error(
      lbl(
        "لم يتم تعريف البصمة لهذا الجهاز بعد — سجّل الدخول ثم فعّلها من إعدادات القائمة",
        "Biometric login is not set up on this phone yet — sign in and enable it in Menu Settings"
      )
    );
  }

  const effectiveAllow =
    allowIds.length > 0 ? allowIds : local?.credentialId ? [local.credentialId] : [];

  const publicKey = {
    challenge: base64UrlToUint8Array(optData.challenge),
    rpId: window.location.hostname,
    userVerification: "required",
    timeout: 60000,
    ...(effectiveAllow.length > 0
      ? {
          allowCredentials: effectiveAllow.map((id) => ({
            type: "public-key",
            id: base64UrlToUint8Array(id),
            transports: ["internal"],
          })),
        }
      : {}),
  };

  let assertion;
  try {
    assertion = await navigator.credentials.get({ publicKey });
  } catch (err) {
    throw new Error(mapBiometricError(err, lbl));
  }

  if (!assertion || !assertion.response) {
    throw new Error(
      lbl("لم يكتمل التحقق من البصمة", "Biometric assertion failed")
    );
  }

  const resp = assertion.response;
  const verRes = await fetch("/api/biometric/login/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      challengeId: optData.challengeId,
      credential: {
        id: assertion.id || bufferToBase64Url(assertion.rawId),
        rawId: bufferToBase64Url(assertion.rawId),
        response: {
          clientDataJSON: bufferToBase64Url(resp.clientDataJSON),
          authenticatorData: bufferToBase64Url(resp.authenticatorData),
          signature: bufferToBase64Url(resp.signature),
          userHandle: resp.userHandle ? bufferToBase64Url(resp.userHandle) : "",
        },
      },
    }),
  });
  const verData = await verRes.json().catch(() => ({}));
  if (!verRes.ok || !verData?.ok || !verData?.user) {
    if (verRes.status === 404 && local?.credentialId) {
      clearLocalBiometricBinding();
    }
    throw new Error(
      verData?.error ||
        lbl("تعذر التحقق من البصمة، يرجى إعادة تعريفها من الإعدادات", "Biometric verification failed")
    );
  }

  saveLocalBiometricBinding({
    credentialId: assertion.id || bufferToBase64Url(assertion.rawId),
    userId: verData.user.id,
    username: verData.user.username,
    fullName: verData.user.fullName,
    deviceLabel: local?.deviceLabel || getFriendlyDeviceLabel(),
    registeredAt: local?.registeredAt || new Date().toISOString(),
  });

  return verData.user;
}

export async function revokeBiometricCredential(user, credentialId = "") {
  const local = getLocalBiometricBinding();
  const targetCredId = credentialId || local?.credentialId || "";
  if (targetCredId) {
    await fetch("/api/biometric/revoke", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        credentialId: targetCredId,
        userId: user?.id ?? "",
        username: user?.username ?? "",
        email: user?.email ?? "",
      }),
    }).catch(() => {});
  }
  clearLocalBiometricBinding();
}

export async function fetchServerBiometricStatus(user, credentialId = "") {
  try {
    const local = getLocalBiometricBinding();
    const res = await fetch("/api/biometric/status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        credentialId: credentialId || local?.credentialId || "",
        userId: user?.id ?? "",
        username: user?.username ?? "",
        email: user?.email ?? "",
      }),
    });
    const data = await res.json().catch(() => ({}));
    return data?.ok ? data : null;
  } catch {
    return null;
  }
}
