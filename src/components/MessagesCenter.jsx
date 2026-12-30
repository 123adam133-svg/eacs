/* ═══════════════════════════════════════════════════════════
 * INTERNAL MESSAGES CENTER — مركز الرسائل الداخلية
 * Supports mode="page" (Crew Portal full view) and mode="modal"
 * (popup opened from Messages icon next to Notifications in
 * either Crew Portal header or Main System top bar).
 * - Inbox auto-saves automatically; incoming messages show only
 *   Reply & Delete actions (no manual Save/Bookmark button or tab).
 * - Non-admin users have no "Write Officer" tab (they reply directly
 *   from inside an incoming message).
 * - Messages Officer sees double small checkmarks (✓✓): grey when
 *   delivered, blue when read by the recipient — both in the Sent
 *   list and per recipient inside the message detail view.
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  Mail,
  Send,
  Inbox,
  X,
  RefreshCw,
  Trash2,
  Check,
  CheckCheck,
  Search,
  Reply,
  Users,
  Building2,
  User as UserIcon,
  AlertCircle,
  MessageSquarePlus,
  ShieldCheck,
  FolderPlus,
  UserCheck,
} from "lucide-react";
import {
  messagesAPI,
  messageGroupsAPI,
  notificationsAPI,
  canUserSeeMessage,
  getMessageUserKey,
} from "../api";
import { useBiText, useLangMode } from "../contexts";
import { showToast, confirmAction } from "../utils/dialog";

const PRIORITY_META = {
  normal: {
    ar: "عادي",
    en: "Normal",
    cls: "bg-sky-500/12 text-sky-600 dark:text-sky-400 border-sky-500/25",
  },
  important: {
    ar: "مهم",
    en: "Important",
    cls: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  },
  urgent: {
    ar: "عاجل",
    en: "Urgent",
    cls: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
  },
};

const formatMsgTime = (iso, langMode) => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso).slice(0, 16);
  const diffMin = Math.floor((Date.now() - d.getTime()) / 60000);
  if (diffMin < 1) return langMode === "en" ? "Just now" : "الآن";
  if (diffMin < 60) return langMode === "en" ? `${diffMin}m ago` : `منذ ${diffMin}د`;
  if (diffMin < 1440) {
    return langMode === "en"
      ? `${Math.floor(diffMin / 60)}h ago`
      : `منذ ${Math.floor(diffMin / 60)}س`;
  }
  return (
    d.toLocaleDateString(langMode === "en" ? "en-GB" : "ar-EG", {
      day: "2-digit",
      month: "short",
    }) +
    " " +
    d.toISOString().slice(11, 16)
  );
};

const norm = (v) => String(v || "").trim().toLowerCase();

const getOtherKeys = (arr, senderKey, senderEmail) => {
  if (!Array.isArray(arr)) return [];
  const sKey = norm(senderKey);
  const sEmail = norm(senderEmail);
  return Array.from(
    new Set(arr.map(norm).filter((x) => x && x !== sKey && x !== sEmail))
  );
};

const getReceiptStatus = (m) => {
  const deliveredKeys = getOtherKeys(m?.deliveredBy, m?.senderId, m?.senderEmail);
  const readKeys = getOtherKeys(m?.readBy, m?.senderId, m?.senderEmail);
  if (readKeys.length > 0) return { state: "read", deliveredKeys, readKeys };
  if (deliveredKeys.length > 0) return { state: "delivered", deliveredKeys, readKeys };
  return { state: "sent", deliveredKeys, readKeys };
};

const userMatchesAnyKey = (u, keySet) => {
  if (!u || !keySet || keySet.size === 0) return false;
  const candidates = [
    getMessageUserKey(u),
    norm(u.id),
    norm(u.email),
    norm(u.username),
  ].filter(Boolean);
  return candidates.some((c) => keySet.has(c));
};

function ReceiptIcon({ state, lbl, size = "w-3.5 h-3.5" }) {
  if (state === "read") {
    return (
      <span
        className="inline-flex items-center shrink-0 text-blue-500"
        title={lbl("تمت القراءة", "Read")}
      >
        <CheckCheck className={`${size} stroke-[2.5]`} />
      </span>
    );
  }
  if (state === "delivered") {
    return (
      <span
        className="inline-flex items-center shrink-0 text-slate-400 dark:text-slate-400"
        title={lbl("تم الاستلام", "Delivered")}
      >
        <CheckCheck className={`${size} stroke-[2.2]`} />
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center shrink-0 text-slate-400/75"
      title={lbl("مرسلة", "Sent")}
    >
      <Check className={`${size} stroke-[2]`} />
    </span>
  );
}

export function MessagesCenter({
  mode = "page", // "page" | "modal"
  open = true,
  onClose,
  currentUser,
  users = [],
  isMessagesAdmin = false,
  THEME,
}) {
  const lbl = useBiText();
  const langMode = useLangMode();
  const isRtl = langMode !== "en";
  const uKey = getMessageUserKey(currentUser);
  const uName = currentUser?.name || currentUser?.username || currentUser?.email || "User";
  const uEmail = norm(currentUser?.email);
  const uUsername = norm(currentUser?.username);

  const [messages, setMessages] = useState(() => messagesAPI.getCached());
  const [savedGroups, setSavedGroups] = useState(() => messageGroupsAPI.getCached());
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("inbox"); // inbox | sent | compose
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState("");

  // Compose state — defaults to Specific User ("user") so messages never accidentally broadcast to all
  const [recipientType, setRecipientType] = useState(isMessagesAdmin ? "user" : "admin");
  const [recipientId, setRecipientId] = useState("");
  const [replyRecipientMeta, setReplyRecipientMeta] = useState(null);
  const [customUserIds, setCustomUserIds] = useState([]);
  const [customSearch, setCustomSearch] = useState("");
  const [customDeptFilter, setCustomDeptFilter] = useState("");
  const [groupNameInput, setGroupNameInput] = useState("");
  const [selectedGroupName, setSelectedGroupName] = useState("");
  const [savingGroup, setSavingGroup] = useState(false);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [priority, setPriority] = useState("normal");
  const [replyToId, setReplyToId] = useState("");
  const [sending, setSending] = useState(false);

  const cBg = THEME?.card || "var(--bg-card)";
  const sBg = THEME?.surfaceSubtle || "var(--bg-app)";
  const bdr = THEME?.borderLight || "var(--border-default)";
  const txt = THEME?.text || "var(--text-primary)";
  const muted = THEME?.textMuted || "var(--text-muted)";
  const grad = THEME?.gradient || "var(--brand-gradient, linear-gradient(135deg,#0284c7,#16325c))";

  const uKeys = useMemo(
    () =>
      Array.from(
        new Set(
          [uKey, currentUser?.id, currentUser?.email, currentUser?.username, currentUser?.crewId]
            .map((x) => norm(x))
            .filter(Boolean)
        )
      ),
    [uKey, currentUser]
  );

  const isMessageMine = useCallback(
    (m) => {
      if (!m || uKeys.length === 0) return false;
      const uSet = new Set(uKeys);
      const senderKeys = [m.senderId, m.senderEmail, m.senderUsername]
        .map((x) => norm(x))
        .filter(Boolean);
      return senderKeys.some((k) => uSet.has(k));
    },
    [uKeys]
  );

  const refresh = useCallback(
    async (force = false) => {
      setLoading(true);
      try {
        const [list, groups] = await Promise.all([
          messagesAPI.list({ force }),
          messageGroupsAPI.list({ force }),
        ]);
        const safeList = Array.isArray(list) ? list : [];
        setMessages(safeList);
        if (Array.isArray(groups)) setSavedGroups(groups);

        if (uKey) {
          const toDeliver = safeList
            .filter((m) => {
              if (!m || isMessageMine(m)) return false;
              if (!canUserSeeMessage(m, currentUser, isMessagesAdmin)) return false;
              const deliveredBy = Array.isArray(m.deliveredBy) ? m.deliveredBy : [];
              return !deliveredBy.includes(uKey);
            })
            .map((m) => m.id);
          if (toDeliver.length > 0) {
            messagesAPI.markDeliveredBulk(toDeliver, uKey);
          }
        }
      } finally {
        setLoading(false);
      }
    },
    [uKey, currentUser, isMessagesAdmin, isMessageMine]
  );

  useEffect(() => {
    if (mode === "modal" && !open) return;
    refresh(false);
    const onUpdated = () => setMessages(messagesAPI.getCached());
    window.addEventListener("aeroops:messagesUpdated", onUpdated);
    return () => window.removeEventListener("aeroops:messagesUpdated", onUpdated);
  }, [mode, open, refresh]);

  const userMapByKey = useMemo(() => {
    const map = new Map();
    (Array.isArray(users) ? users : []).forEach((u) => {
      if (!u) return;
      const label = u.name || u.username || u.email || String(u.id);
      const key = getMessageUserKey(u);
      if (key) map.set(key, label);
      if (u.id) map.set(norm(u.id), label);
      if (u.email) map.set(norm(u.email), label);
      if (u.username) map.set(norm(u.username), label);
    });
    return map;
  }, [users]);

  const resolveKeyName = useCallback(
    (k) => userMapByKey.get(norm(k)) || k,
    [userMapByKey]
  );

  const departments = useMemo(() => {
    const set = new Set();
    (Array.isArray(users) ? users : []).forEach((u) => {
      const d = String(u?.department || "").trim();
      if (d) set.add(d);
    });
    return Array.from(set).sort();
  }, [users]);

  const visibleUsers = useMemo(
    () =>
      (Array.isArray(users) ? users : [])
        .filter((u) => u && u.id && u.disabled !== true && u.active !== false)
        .filter((u) => getMessageUserKey(u) !== uKey)
        .sort((a, b) =>
          String(a.name || a.email || "").localeCompare(String(b.name || b.email || ""))
        ),
    [users, uKey]
  );

  const filteredCustomUsers = useMemo(() => {
    const q = customSearch.trim().toLowerCase();
    const dFilter = norm(customDeptFilter);
    return visibleUsers.filter((u) => {
      const uDept = norm(u.department);
      if (dFilter && uDept !== dFilter) return false;
      if (!q) return true;
      return `${u.name || ""} ${u.username || ""} ${u.email || ""} ${u.role || ""} ${u.department || ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [visibleUsers, customSearch, customDeptFilter]);

  const { inboxMessages, sentMessages, unreadCount } = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matchSearch = (m) => {
      if (!q) return true;
      return `${m.subject || ""} ${m.body || ""} ${m.senderName || ""} ${m.recipientName || ""}`
        .toLowerCase()
        .includes(q);
    };

    const inbox = [];
    const sent = [];
    let unread = 0;

    for (const m of messages) {
      if (!m) continue;
      const isMine = isMessageMine(m);
      const canSee = canUserSeeMessage(m, currentUser, isMessagesAdmin);
      const deletedBy = Array.isArray(m.deletedBy) ? m.deletedBy.map(norm) : [];
      const isDeletedForMe = Boolean(
        uKeys.length > 0 && uKeys.some((k) => deletedBy.includes(k)) && !isMessagesAdmin
      );

      if (isMine && !isDeletedForMe) {
        if (matchSearch(m)) sent.push(m);
      }
      if (canSee && !isMine && !isDeletedForMe) {
        const readBy = Array.isArray(m.readBy) ? m.readBy.map(norm) : [];
        if (!uKeys.some((k) => readBy.includes(k))) unread += 1;
        if (matchSearch(m)) inbox.push(m);
      }
    }
    return {
      inboxMessages: inbox,
      sentMessages: sent,
      unreadCount: unread,
    };
  }, [messages, search, currentUser, isMessagesAdmin, uKeys, isMessageMine]);

  const currentList = activeTab === "sent" ? sentMessages : inboxMessages;

  const selectedMsg = useMemo(
    () => messages.find((m) => String(m.id) === String(selectedId)) || null,
    [messages, selectedId]
  );

  // Per-recipient receipt rows for sender/admin
  const recipientReceipts = useMemo(() => {
    if (!selectedMsg) return [];
    const { deliveredKeys, readKeys } = getReceiptStatus(selectedMsg);
    const dSet = new Set(deliveredKeys);
    const rSet = new Set(readKeys);

    const rType = String(selectedMsg.recipientType || "all").toLowerCase();
    let targets = [];

    if (rType === "user") {
      const tId = norm(selectedMsg.recipientId);
      const tEmail = norm(selectedMsg.recipientEmail);
      const found = (Array.isArray(users) ? users : []).find(
        (u) =>
          u &&
          ((tId && (norm(u.id) === tId || getMessageUserKey(u) === tId || norm(u.username) === tId)) ||
            (tEmail && norm(u.email) === tEmail))
      );
      if (found) {
        targets = [found];
      } else if (selectedMsg.recipientName || selectedMsg.recipientEmail) {
        const key = tId || tEmail;
        const st = rSet.has(key) || (tEmail && rSet.has(tEmail))
          ? "read"
          : dSet.has(key) || (tEmail && dSet.has(tEmail))
          ? "delivered"
          : "sent";
        return [{ key, name: selectedMsg.recipientName || selectedMsg.recipientEmail, state: st }];
      }
    } else if (rType === "custom") {
      const ids = new Set((selectedMsg.recipientIds || []).map(norm));
      const emails = new Set((selectedMsg.recipientEmails || []).map(norm));
      targets = (Array.isArray(users) ? users : []).filter(
        (u) =>
          u &&
          (ids.has(getMessageUserKey(u)) ||
            ids.has(norm(u.id)) ||
            ids.has(norm(u.username)) ||
            emails.has(norm(u.email)))
      );
    } else if (rType === "department") {
      const dept = norm(selectedMsg.recipientId || selectedMsg.recipientName);
      targets = (Array.isArray(users) ? users : []).filter((u) => {
        if (!u || u.disabled === true || u.active === false) return false;
        const ud = norm(u.department);
        return ud && dept && (ud === dept || ud.includes(dept) || dept.includes(ud));
      });
    } else if (rType === "all") {
      targets = visibleUsers;
    }

    const sId = norm(selectedMsg.senderId);
    const sEmail = norm(selectedMsg.senderEmail);
    const rows = targets
      .filter((u) => {
        const uk = getMessageUserKey(u);
        const ue = norm(u.email);
        return uk !== sId && (!sEmail || ue !== sEmail);
      })
      .map((u) => {
        const isRead = userMatchesAnyKey(u, rSet);
        const isDelivered = isRead || userMatchesAnyKey(u, dSet);
        return {
          key: getMessageUserKey(u) || String(u.id),
          name: u.name || u.username || u.email,
          state: isRead ? "read" : isDelivered ? "delivered" : "sent",
        };
      });

    // Sort: read first, then delivered, then sent
    const order = { read: 0, delivered: 1, sent: 2 };
    rows.sort((a, b) => order[a.state] - order[b.state] || a.name.localeCompare(b.name));
    return rows;
  }, [selectedMsg, users, visibleUsers]);

  const handleOpenMessage = (m) => {
    setSelectedId(m.id);
    if (uKey && !isMessageMine(m)) {
      const readBy = Array.isArray(m.readBy) ? m.readBy.map(norm) : [];
      const deliveredBy = Array.isArray(m.deliveredBy) ? m.deliveredBy.map(norm) : [];
      const hasRead = uKeys.some((k) => readBy.includes(k));
      const hasDelivered = uKeys.some((k) => deliveredBy.includes(k));
      if (!hasRead || !hasDelivered) {
        messagesAPI.markRead(m.id, uKey);
      }
    }
  };

  const handleMarkAllRead = () => {
    const ids = inboxMessages.map((m) => m.id);
    if (ids.length === 0) return;
    messagesAPI.markAllRead(uKey, ids);
    showToast(lbl("تم تحديد جميع الرسائل كمقروءة", "All messages marked as read"), "success");
  };

  const handleReply = (m) => {
    setReplyToId(m.id);
    setSubject(m.subject?.startsWith("Re:") ? m.subject : `Re: ${m.subject || ""}`);
    const senderTarget = m.senderId || m.senderEmail || m.senderUsername || "";
    if (senderTarget) {
      setRecipientType("user");
      setRecipientId(senderTarget);
      setReplyRecipientMeta({
        id: m.senderId || senderTarget,
        email: m.senderEmail || "",
        username: m.senderUsername || "",
        name: m.senderName || m.senderEmail || senderTarget,
      });
    } else {
      setRecipientType("admin");
      setRecipientId("");
      setReplyRecipientMeta(null);
    }
    setPriority("normal");
    setSelectedId("");
    setActiveTab("compose");
  };

  const handleDelete = async (m) => {
    const canHardDelete = isMessagesAdmin || isMessageMine(m);
    const ok = await confirmAction(
      canHardDelete
        ? lbl("هل تريد حذف هذه الرسالة نهائياً من النظام؟", "Permanently delete this message for everyone?")
        : lbl("هل تريد حذف هذه الرسالة من بريدك؟", "Remove this message from your inbox?")
    );
    if (!ok) return;
    if (canHardDelete) {
      await messagesAPI.remove(m.id);
    } else {
      await messagesAPI.hideForUser(m.id, uKey);
    }
    if (selectedId === m.id) setSelectedId("");
    showToast(lbl("تم حذف الرسالة", "Message deleted"), "success");
  };

  const toggleCustomUser = (id) => {
    const sid = String(id);
    setSelectedGroupName("");
    setCustomUserIds((prev) =>
      prev.includes(sid) ? prev.filter((x) => x !== sid) : [...prev, sid]
    );
  };

  const handleSelectAllFiltered = () => {
    const filteredIds = filteredCustomUsers.map((u) => String(u.id));
    setSelectedGroupName("");
    setCustomUserIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
  };

  const handleClearCustomUsers = () => {
    setSelectedGroupName("");
    setCustomUserIds([]);
  };

  const handleSaveGroup = async () => {
    const cleanName = groupNameInput.trim();
    if (!cleanName) {
      showToast(lbl("أدخل اسم المجموعة أولاً", "Enter a group name first"), "warning");
      return;
    }
    if (customUserIds.length === 0) {
      showToast(lbl("اختر مستخدماً واحداً على الأقل", "Select at least one user"), "warning");
      return;
    }
    const chosenUsers = visibleUsers.filter((u) => customUserIds.includes(String(u.id)));
    const userIds = chosenUsers.map((u) => getMessageUserKey(u)).filter(Boolean);
    const userEmails = chosenUsers.map((u) => norm(u.email)).filter(Boolean);
    setSavingGroup(true);
    try {
      const saved = await messageGroupsAPI.saveGroup({
        name: cleanName,
        userIds,
        userEmails,
      });
      if (saved) {
        setSavedGroups((prev) => [saved, ...prev.filter((g) => g && g.name !== saved.name)]);
        setSelectedGroupName(saved.name);
        setGroupNameInput("");
        showToast(lbl("تم حفظ المجموعة المخصصة", "Custom group saved"), "success");
      }
    } finally {
      setSavingGroup(false);
    }
  };

  const handleApplyGroup = (group) => {
    const idSet = new Set((group.userIds || []).map(norm));
    const emailSet = new Set((group.userEmails || []).map(norm));
    const matched = visibleUsers
      .filter((u) => {
        const uk = getMessageUserKey(u);
        const ue = norm(u.email);
        const uid = norm(u.id);
        return idSet.has(uk) || idSet.has(uid) || (ue && emailSet.has(ue));
      })
      .map((u) => String(u.id));
    setCustomUserIds(matched);
    setSelectedGroupName(group.name || "");
    showToast(
      lbl(
        `تم تحديد ${matched.length} مستخدم من "${group.name}"`,
        `Loaded ${matched.length} users from "${group.name}"`
      ),
      "info"
    );
  };

  const handleRemoveGroup = async (groupId, e) => {
    e.stopPropagation();
    const ok = await confirmAction(lbl("حذف هذه المجموعة المحفوظة؟", "Delete this saved group?"));
    if (!ok) return;
    await messageGroupsAPI.removeGroup(groupId);
    setSavedGroups((prev) => prev.filter((g) => String(g.id) !== String(groupId)));
    showToast(lbl("تم حذف المجموعة", "Group deleted"), "success");
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (!body.trim()) {
      showToast(lbl("اكتب نص الرسالة أولاً", "Please enter a message body"), "warning");
      return;
    }

    let rType = isMessagesAdmin
      ? recipientType
      : replyRecipientMeta
      ? "user"
      : "admin";
    let rId = "";
    let rEmail = "";
    let rUsername = "";
    let rCrewId = "";
    let rName = lbl("الرد", "Reply");
    let rIds = [];
    let rEmails = [];
    let rUsernames = [];
    let notifyTargets = [];

    if (rType === "all") {
      const confirmedBroadcast = await confirmAction(
        lbl(
          "سيتم إرسال هذه الرسالة إلى جميع مستخدمي النظام. هل تريد المتابعة أم اختيار مستخدم محدد؟",
          "This message will be broadcast to ALL system users. Continue?"
        )
      );
      if (!confirmedBroadcast) return;
      rName = lbl("جميع مستخدمي النظام", "All System Users");
      notifyTargets = visibleUsers;
    } else if (rType === "department") {
      if (!recipientId) {
        showToast(lbl("اختر القسم المستهدف", "Please choose a department"), "warning");
        return;
      }
      rId = recipientId;
      rName = recipientId;
      const targetDept = norm(recipientId);
      notifyTargets = visibleUsers.filter((u) => {
        const ud = norm(u.department);
        return ud && (ud === targetDept || ud.includes(targetDept) || targetDept.includes(ud));
      });
    } else if (rType === "custom") {
      const chosen = visibleUsers.filter((u) => customUserIds.includes(String(u.id)));
      if (chosen.length === 0) {
        showToast(
          lbl("اختر مستخدماً واحداً على الأقل في المجموعة المخصصة", "Select at least one recipient"),
          "warning"
        );
        return;
      }
      rIds = chosen.map((u) => getMessageUserKey(u)).filter(Boolean);
      rEmails = chosen.map((u) => norm(u.email)).filter(Boolean);
      rUsernames = chosen.map((u) => norm(u.username)).filter(Boolean);
      rName = selectedGroupName
        ? `${selectedGroupName} (${chosen.length})`
        : `${lbl("مجموعة مخصصة", "Custom")} (${chosen.length})`;
      notifyTargets = chosen;
    } else if (rType === "user") {
      const target =
        visibleUsers.find(
          (u) =>
            String(u.id) === String(recipientId) ||
            getMessageUserKey(u) === norm(recipientId) ||
            norm(u.email) === norm(recipientId) ||
            norm(u.username) === norm(recipientId)
        ) || replyRecipientMeta;
      if (!target) {
        showToast(lbl("اختر المستخدم المعني بالرسالة", "Please select the concerned user"), "warning");
        return;
      }
      rId = String(target.id || recipientId || "");
      rEmail = norm(target.email);
      rUsername = norm(target.username);
      rCrewId = norm(target.crewId);
      rName = target.name || target.username || target.email;
      notifyTargets = [target];
    }

    setSending(true);
    try {
      const created = await messagesAPI.send({
        subject: subject.trim() || lbl("رسالة إدارية", "System Message"),
        body: body.trim(),
        priority,
        recipientType: rType,
        recipientId: rId,
        recipientEmail: rEmail,
        recipientUsername: rUsername,
        recipientCrewId: rCrewId,
        recipientName: rName,
        recipientIds: rIds,
        recipientEmails: rEmails,
        recipientUsernames: rUsernames,
        senderId: uKey,
        senderName: uName,
        senderEmail: uEmail,
        senderUsername: uUsername,
        fromAdmin: isMessagesAdmin,
        replyToId,
      });

      if (notifyTargets.length > 0) {
        notifyTargets.slice(0, 50).forEach((t) => {
          const email = norm(t.email);
          const uname = norm(t.username);
          const cid = String(t.crewId || t.id || "").trim();
          if (!email && !uname && !cid) return;
          notificationsAPI
            .create({
              crewId: cid || undefined,
              recipientEmail: email || undefined,
              recipientUsername: uname || undefined,
              crewName: t.name || t.username || email,
              type: "GENERAL",
              message: `${lbl("رسالة جديدة من", "New message from")} ${uName}: ${created.subject}`,
            })
            .catch(() => {});
        });
      }

      setSubject("");
      setBody("");
      setReplyToId("");
      setReplyRecipientMeta(null);
      setPriority("normal");
      setCustomUserIds([]);
      setSelectedGroupName("");
      setActiveTab("sent");
      setSelectedId(created.id);
      showToast(lbl("تم إرسال الرسالة بنجاح", "Message sent successfully"), "success");
    } catch {
      showToast(lbl("تعذر إرسال الرسالة", "Failed to send message"), "error");
    } finally {
      setSending(false);
    }
  };

  if (mode === "modal" && !open) return null;

  const selectedReceipt = selectedMsg ? getReceiptStatus(selectedMsg) : null;

  const tabs = [
    { id: "inbox", icon: Inbox, label: lbl("البريد الوارد", "Inbox"), count: inboxMessages.length },
    { id: "sent", icon: Send, label: lbl("المرسل", "Sent"), count: sentMessages.length },
    ...(isMessagesAdmin
      ? [{ id: "compose", icon: MessageSquarePlus, label: lbl("رسالة جديدة", "New Message"), count: null }]
      : []),
  ];

  const content = (
    <div
      dir={isRtl ? "rtl" : "ltr"}
      className={`flex flex-col ${
        mode === "modal"
          ? "w-full max-w-4xl max-h-[88vh] rounded-2xl border shadow-2xl overflow-hidden"
          : "rounded-2xl border overflow-hidden min-h-[540px]"
      }`}
      style={{ backgroundColor: cBg, borderColor: bdr, color: txt }}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div
        className="px-3.5 py-2.5 border-b flex items-center justify-between gap-2 shrink-0"
        style={{ borderColor: bdr, backgroundColor: sBg }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-white"
            style={{ background: grad }}
          >
            <Mail className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold flex items-center gap-1.5 truncate">
              <span>{lbl("الرسائل", "Messages")}</span>
              {unreadCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-mono tabular-nums font-bold">
                  {unreadCount}
                </span>
              )}
              {isMessagesAdmin && (
                <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25">
                  <ShieldCheck className="w-3 h-3" />
                  <span className="hidden sm:inline">{lbl("مسؤول", "Officer")}</span>
                </span>
              )}
            </h3>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="px-2 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
              style={{ borderColor: bdr, color: txt }}
              title={lbl("تحديد الكل كمقروء", "Mark all read")}
            >
              <CheckCheck className="w-3.5 h-3.5 text-blue-500" />
              <span className="hidden sm:inline">{lbl("قراءة الكل", "Read All")}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => refresh(true)}
            className="p-2 rounded-lg border hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
            style={{ borderColor: bdr, color: txt }}
            title={lbl("تحديث", "Refresh")}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
          {mode === "modal" && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg border hover:bg-rose-500/10 text-rose-500 cursor-pointer"
              style={{ borderColor: bdr }}
              aria-label={lbl("إغلاق", "Close")}
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div
        className="px-3 py-2 border-b flex items-center justify-between gap-2 flex-wrap shrink-0"
        style={{ borderColor: bdr }}
      >
        <div className="flex items-center gap-1 flex-wrap">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setSelectedId("");
                  if (tab.id !== "compose") {
                    setReplyToId("");
                    setReplyRecipientMeta(null);
                  } else if (!replyToId) {
                    setRecipientType(isMessagesAdmin ? "user" : "admin");
                    setReplyRecipientMeta(null);
                  }
                }}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                  active ? "text-white" : "hover:bg-black/5 dark:hover:bg-white/5"
                }`}
                style={active ? { background: grad } : { color: muted }}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
                {tab.count !== null && (
                  <span className="font-mono text-[10px] opacity-80">({tab.count})</span>
                )}
              </button>
            );
          })}
        </div>

        {activeTab !== "compose" && (
          <div className="relative flex-1 min-w-[140px] max-w-xs">
            <Search
              className="w-3.5 h-3.5 absolute start-2.5 top-1/2 -translate-y-1/2 opacity-45"
              style={{ color: muted }}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={lbl("بحث في الرسائل...", "Search messages...")}
              className="w-full ps-8 pe-3 py-1.5 rounded-lg border text-[11px] outline-none"
              style={{ backgroundColor: sBg, borderColor: bdr, color: txt }}
            />
          </div>
        )}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3">
        {activeTab === "compose" ? (
          <form onSubmit={handleSend} className="max-w-2xl mx-auto space-y-3">
            {isMessagesAdmin ? (
              <div className="space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold" style={{ color: muted }}>
                      {lbl("الجهة المستلمة", "Recipient Scope")}
                    </label>
                    <select
                      value={recipientType}
                      onChange={(e) => {
                        setRecipientType(e.target.value);
                        setRecipientId("");
                        setSelectedGroupName("");
                      }}
                      className="w-full px-3 py-2 rounded-lg border text-xs outline-none font-semibold"
                      style={{ backgroundColor: sBg, borderColor: bdr, color: txt }}
                    >
                      <option value="user">{lbl("مستخدم محدد (المستخدم المعني)", "Specific User (Recipient Only)")}</option>
                      <option value="custom">{lbl("مجموعة مخصصة (كوستم)", "Custom Recipients")}</option>
                      <option value="department">{lbl("قسم محدد", "Specific Department")}</option>
                      <option value="all">{lbl("جميع مستخدمي النظام (تعميم للكل)", "All System Users (Broadcast)")}</option>
                    </select>
                  </div>

                  {recipientType === "department" && (
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold" style={{ color: muted }}>
                        {lbl("اختر القسم", "Department")}
                      </label>
                      <select
                        value={recipientId}
                        onChange={(e) => setRecipientId(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border text-xs outline-none"
                        style={{ backgroundColor: sBg, borderColor: bdr, color: txt }}
                      >
                        <option value="">{lbl("اختر...", "Select...")}</option>
                        {departments.map((d) => (
                          <option key={d} value={d}>{d}</option>
                        ))}
                      </select>
                    </div>
                  )}

                  {recipientType === "user" && (
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold" style={{ color: muted }}>
                        {lbl("اختر المستخدم", "User")}
                      </label>
                      <select
                        value={recipientId}
                        onChange={(e) => setRecipientId(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border text-xs outline-none"
                        style={{ backgroundColor: sBg, borderColor: bdr, color: txt }}
                      >
                        <option value="">{lbl("اختر مستخدماً...", "Select user...")}</option>
                        {visibleUsers.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name || u.username || u.email} {u.department ? `(${u.department})` : ""}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {/* Custom recipient picker with department search & saved groups */}
                {recipientType === "custom" && (
                  <div
                    className="rounded-xl border p-3 space-y-2.5"
                    style={{ backgroundColor: sBg, borderColor: bdr }}
                  >
                    {savedGroups.length > 0 && (
                      <div className="space-y-1">
                        <div className="text-[10.5px] font-bold" style={{ color: muted }}>
                          {lbl("المجموعات المحفوظة", "Saved Groups")}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {savedGroups.map((g) => (
                            <div
                              key={g.id}
                              onClick={() => handleApplyGroup(g)}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition ${
                                selectedGroupName === g.name
                                  ? "border-sky-500 bg-sky-500/15 text-sky-600 dark:text-sky-300"
                                  : "hover:bg-black/5 dark:hover:bg-white/5"
                              }`}
                              style={{ borderColor: selectedGroupName === g.name ? "#0284c7" : bdr }}
                            >
                              <Users className="w-3 h-3 shrink-0" />
                              <span>{g.name}</span>
                              <span className="font-mono text-[10px] opacity-70">
                                ({(g.userIds || []).length})
                              </span>
                              <button
                                type="button"
                                onClick={(e) => handleRemoveGroup(g.id, e)}
                                className="hover:text-rose-500 p-0.5 cursor-pointer"
                                title={lbl("حذف المجموعة", "Delete group")}
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div className="relative">
                        <Search
                          className="w-3.5 h-3.5 absolute start-2.5 top-1/2 -translate-y-1/2 opacity-45"
                          style={{ color: muted }}
                        />
                        <input
                          type="text"
                          value={customSearch}
                          onChange={(e) => setCustomSearch(e.target.value)}
                          placeholder={lbl("بحث بالاسم أو البريد أو القسم...", "Search name, email, or dept...")}
                          className="w-full ps-8 pe-3 py-1.5 rounded-lg border text-[11px] outline-none"
                          style={{ backgroundColor: cBg, borderColor: bdr, color: txt }}
                        />
                      </div>
                      <select
                        value={customDeptFilter}
                        onChange={(e) => setCustomDeptFilter(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border text-[11px] outline-none font-semibold"
                        style={{ backgroundColor: cBg, borderColor: bdr, color: txt }}
                      >
                        <option value="">{lbl("كل الأقسام", "All Departments")}</option>
                        {departments.map((d) => (
                          <option key={d} value={d}>{d}</option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[11px] flex-wrap">
                      <span className="font-bold flex items-center gap-1 text-sky-600 dark:text-sky-400">
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>
                          {lbl("المختارون:", "Selected:")} {customUserIds.length}
                        </span>
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleSelectAllFiltered}
                          className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                        >
                          {lbl("تحديد الكل", "Select all")} ({filteredCustomUsers.length})
                        </button>
                        {customUserIds.length > 0 && (
                          <button
                            type="button"
                            onClick={handleClearCustomUsers}
                            className="text-[11px] font-semibold text-rose-500 hover:underline cursor-pointer"
                          >
                            {lbl("مسح", "Clear")}
                          </button>
                        )}
                      </div>
                    </div>

                    <div
                      className="max-h-44 overflow-y-auto rounded-lg border divide-y"
                      style={{ backgroundColor: cBg, borderColor: bdr }}
                    >
                      {filteredCustomUsers.length === 0 ? (
                        <div className="py-5 text-center text-[11px]" style={{ color: muted }}>
                          {lbl("لا يوجد مستخدمون مطابقون", "No matching users")}
                        </div>
                      ) : (
                        filteredCustomUsers.map((u) => {
                          const checked = customUserIds.includes(String(u.id));
                          return (
                            <label
                              key={u.id}
                              className={`flex items-center gap-2.5 px-2.5 py-2 text-xs cursor-pointer transition ${
                                checked ? "bg-sky-500/8" : "hover:bg-black/5 dark:hover:bg-white/5"
                              }`}
                              style={{ borderColor: bdr }}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleCustomUser(u.id)}
                                className="w-3.5 h-3.5 accent-sky-500 shrink-0"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="font-semibold truncate">
                                  {u.name || u.username || u.email}
                                </div>
                                <div className="text-[10px] truncate" style={{ color: muted }}>
                                  {[u.role, u.email].filter(Boolean).join(" · ")}
                                </div>
                              </div>
                              {u.department && (
                                <span
                                  className="text-[10px] font-semibold px-1.5 py-0.5 rounded border shrink-0"
                                  style={{ borderColor: bdr, color: muted }}
                                >
                                  {u.department}
                                </span>
                              )}
                            </label>
                          );
                        })
                      )}
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={groupNameInput}
                        onChange={(e) => setGroupNameInput(e.target.value)}
                        placeholder={lbl("اسم المجموعة لحفظها...", "Group name to save...")}
                        className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border text-[11px] outline-none"
                        style={{ backgroundColor: cBg, borderColor: bdr, color: txt }}
                      />
                      <button
                        type="button"
                        onClick={handleSaveGroup}
                        disabled={savingGroup || customUserIds.length === 0}
                        className="px-3 py-1.5 rounded-lg border border-sky-500/40 text-sky-600 dark:text-sky-400 hover:bg-sky-500/10 text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-45 shrink-0"
                      >
                        <FolderPlus className="w-3.5 h-3.5" />
                        <span>{lbl("حفظ المجموعة", "Save Group")}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div
                className="px-3 py-2 rounded-lg border text-xs flex items-center gap-2"
                style={{ backgroundColor: sBg, borderColor: bdr, color: muted }}
              >
                <Reply className="w-4 h-4 text-sky-500 shrink-0" />
                <span className="font-semibold" style={{ color: txt }}>
                  {lbl("رد على الرسالة", "Reply to message")}
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-2 space-y-1">
                <label className="text-[11px] font-bold" style={{ color: muted }}>
                  {lbl("الموضوع", "Subject")}
                </label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder={lbl("عنوان الرسالة...", "Message subject...")}
                  className="w-full px-3 py-2 rounded-lg border text-xs outline-none"
                  style={{ backgroundColor: sBg, borderColor: bdr, color: txt }}
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold" style={{ color: muted }}>
                  {lbl("الأهمية", "Priority")}
                </label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border text-xs outline-none font-semibold"
                  style={{ backgroundColor: sBg, borderColor: bdr, color: txt }}
                >
                  <option value="normal">{lbl("عادي", "Normal")}</option>
                  <option value="important">{lbl("مهم", "Important")}</option>
                  <option value="urgent">{lbl("عاجل", "Urgent")}</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold" style={{ color: muted }}>
                {lbl("نص الرسالة", "Message Body")}
              </label>
              <textarea
                rows={5}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder={lbl("اكتب رسالتك هنا...", "Write your message here...")}
                className="w-full px-3 py-2 rounded-lg border text-xs outline-none resize-y"
                style={{ backgroundColor: sBg, borderColor: bdr, color: txt }}
                required
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setReplyToId("");
                  setSelectedId("");
                  setActiveTab("inbox");
                }}
                className="px-3.5 py-2 rounded-lg border text-xs font-semibold cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                style={{ borderColor: bdr, color: txt }}
              >
                {lbl("إلغاء", "Cancel")}
              </button>
              <button
                type="submit"
                disabled={sending}
                className="px-4 py-2 rounded-lg text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:opacity-90 disabled:opacity-50"
                style={{ background: grad }}
              >
                <Send className="w-3.5 h-3.5" />
                <span>{sending ? "…" : lbl("إرسال الرسالة", "Send Message")}</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
            {/* List */}
            <div
              className={`${
                selectedMsg ? "hidden md:block" : "block"
              } md:col-span-5 space-y-1.5 max-h-[58vh] overflow-y-auto`}
            >
              {currentList.length === 0 ? (
                <div
                  className="py-12 px-4 rounded-xl border border-dashed text-center text-xs space-y-2"
                  style={{ borderColor: bdr, color: muted, backgroundColor: sBg }}
                >
                  {activeTab === "sent" ? (
                    <Send className="w-8 h-8 mx-auto opacity-30" />
                  ) : (
                    <Inbox className="w-8 h-8 mx-auto opacity-30" />
                  )}
                  <div className="font-bold" style={{ color: txt }}>
                    {activeTab === "sent"
                      ? lbl("لم ترسل أي رسائل بعد", "No sent messages yet")
                      : lbl("صندوق البريد الوارد فارغ", "Your inbox is empty")}
                  </div>
                  <div className="text-[11px] opacity-80">
                    {activeTab === "sent"
                      ? lbl("الرسائل التي ترسلها ستظهر هنا مع علامات الاستلام والقراءة.", "Sent messages appear here with delivery and read checkmarks.")
                      : lbl("تُحفظ الرسائل الواردة تلقائياً فور وصولها.", "Incoming messages are saved automatically.")}
                  </div>
                </div>
              ) : (
                currentList.map((m) => {
                  const pMeta = PRIORITY_META[m.priority] || PRIORITY_META.normal;
                  const mine = isMessageMine(m);
                  const readBy = Array.isArray(m.readBy) ? m.readBy.map(norm) : [];
                  const isUnread =
                    !mine &&
                    !uKeys.some((k) => readBy.includes(k));
                  const isSel = String(selectedId) === String(m.id);
                  const receipt = mine ? getReceiptStatus(m) : null;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleOpenMessage(m)}
                      className={`w-full text-start p-2.5 rounded-xl border transition cursor-pointer space-y-1 ${
                        isSel
                          ? "ring-2 ring-sky-500 border-sky-500"
                          : "hover:bg-black/5 dark:hover:bg-white/5"
                      }`}
                      style={{
                        backgroundColor: isSel
                          ? "rgba(2,132,199,0.08)"
                          : isUnread
                          ? "rgba(2,132,199,0.04)"
                          : sBg,
                        borderColor: isSel ? "#0284c7" : bdr,
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {isUnread && (
                            <span className="w-2 h-2 rounded-full bg-sky-500 shrink-0" />
                          )}
                          <span
                            className={`text-xs truncate ${
                              isUnread ? "font-black" : "font-bold"
                            }`}
                          >
                            {m.subject || lbl("بدون عنوان", "No subject")}
                          </span>
                        </div>
                        <span
                          className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded border shrink-0 ${pMeta.cls}`}
                        >
                          {lbl(pMeta.ar, pMeta.en)}
                        </span>
                      </div>
                      <div className="text-[11px] truncate" style={{ color: muted }}>
                        {m.body}
                      </div>
                      <div
                        className="flex items-center justify-between gap-2 text-[10px]"
                        style={{ color: muted }}
                      >
                        <span className="truncate flex items-center gap-1">
                          {m.recipientType === "all" || m.recipientType === "custom" ? (
                            <Users className="w-3 h-3 shrink-0" />
                          ) : m.recipientType === "department" ? (
                            <Building2 className="w-3 h-3 shrink-0" />
                          ) : (
                            <UserIcon className="w-3 h-3 shrink-0" />
                          )}
                          <span>
                            {mine
                              ? `${lbl("إلى:", "To:")} ${m.recipientName}`
                              : m.senderName}
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1 shrink-0">
                          {receipt && <ReceiptIcon state={receipt.state} lbl={lbl} size="w-3.5 h-3.5" />}
                          <span className="font-mono">{formatMsgTime(m.createdAt, langMode)}</span>
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Detail */}
            <div className={`${selectedMsg ? "block" : "hidden md:block"} md:col-span-7`}>
              {!selectedMsg ? (
                <div
                  className="h-full min-h-[240px] rounded-xl border border-dashed flex flex-col items-center justify-center p-6 text-center text-xs gap-1.5"
                  style={{ borderColor: bdr, color: muted }}
                >
                  <Inbox className="w-8 h-8 opacity-25" />
                  <span>
                    {currentList.length === 0
                      ? activeTab === "inbox"
                        ? lbl("صندوق البريد الوارد فارغ", "Your inbox is empty")
                        : lbl("لا توجد رسائل مرسلة", "No sent messages")
                      : lbl("اختر رسالة لقراءة تفاصيلها", "Select a message to read")}
                  </span>
                </div>
              ) : (
                <div
                  className="rounded-xl border p-3.5 space-y-3"
                  style={{ backgroundColor: sBg, borderColor: bdr }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <button
                        type="button"
                        onClick={() => setSelectedId("")}
                        className="md:hidden text-[11px] font-bold text-sky-500 mb-1 cursor-pointer"
                      >
                        ← {lbl("العودة للقائمة", "Back to list")}
                      </button>
                      <h4 className="text-sm font-bold break-words">
                        {selectedMsg.subject || lbl("بدون عنوان", "No subject")}
                      </h4>
                      <div
                        className="text-[11px] flex flex-wrap items-center gap-x-2 gap-y-0.5"
                        style={{ color: muted }}
                      >
                        <span>
                          {lbl("من:", "From:")}{" "}
                          <b style={{ color: txt }}>{selectedMsg.senderName}</b>
                        </span>
                        <span>·</span>
                        <span>
                          {lbl("إلى:", "To:")}{" "}
                          <b style={{ color: txt }}>{selectedMsg.recipientName}</b>
                        </span>
                        <span>·</span>
                        <span className="font-mono">
                          {formatMsgTime(selectedMsg.createdAt, langMode)}
                        </span>
                      </div>
                    </div>
                    {selectedMsg.priority !== "normal" && (
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-md border flex items-center gap-1 shrink-0 ${
                          (PRIORITY_META[selectedMsg.priority] || PRIORITY_META.normal).cls
                        }`}
                      >
                        <AlertCircle className="w-3 h-3" />
                        {lbl(
                          PRIORITY_META[selectedMsg.priority]?.ar || "",
                          PRIORITY_META[selectedMsg.priority]?.en || ""
                        )}
                      </span>
                    )}
                  </div>

                  <div
                    className="p-3 rounded-lg border text-xs leading-relaxed whitespace-pre-wrap break-words"
                    style={{ backgroundColor: cBg, borderColor: bdr, color: txt }}
                  >
                    {selectedMsg.body}
                  </div>

                  {/* Delivery & Read Receipts (double grey = delivered, double blue = read) */}
                  {selectedReceipt && (isMessageMine(selectedMsg) || isMessagesAdmin) && (
                    <div
                      className="rounded-lg border p-2.5 space-y-2 text-[11px]"
                      style={{ backgroundColor: cBg, borderColor: bdr }}
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5 font-bold">
                          <ReceiptIcon state={selectedReceipt.state} lbl={lbl} size="w-4 h-4" />
                          <span className={selectedReceipt.state === "read" ? "text-blue-500" : ""}>
                            {selectedReceipt.state === "read"
                              ? lbl("تمت القراءة", "Read")
                              : selectedReceipt.state === "delivered"
                              ? lbl("تم الاستلام", "Delivered")
                              : lbl("تم الإرسال", "Sent")}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 text-[10.5px]" style={{ color: muted }}>
                          <span className="inline-flex items-center gap-1">
                            <CheckCheck className="w-3.5 h-3.5 text-slate-400" />
                            <span>{lbl("استلام:", "Delivered:")}</span>
                            <b className="font-mono" style={{ color: txt }}>
                              {selectedReceipt.deliveredKeys.length}
                            </b>
                          </span>
                          <span className="inline-flex items-center gap-1 text-blue-500 font-semibold">
                            <CheckCheck className="w-3.5 h-3.5 text-blue-500" />
                            <span>{lbl("قراءة:", "Read:")}</span>
                            <b className="font-mono">{selectedReceipt.readKeys.length}</b>
                          </span>
                        </div>
                      </div>

                      {recipientReceipts.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pt-1 border-t" style={{ borderColor: bdr }}>
                          {recipientReceipts.slice(0, 40).map((r) => (
                            <span
                              key={r.key}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10.5px] font-medium"
                              style={{
                                borderColor: r.state === "read" ? "rgba(59,130,246,0.35)" : bdr,
                                backgroundColor: r.state === "read" ? "rgba(59,130,246,0.06)" : sBg,
                                color: txt,
                              }}
                            >
                              <ReceiptIcon state={r.state} lbl={lbl} size="w-3 h-3" />
                              <span className="truncate max-w-[140px]">{r.name}</span>
                            </span>
                          ))}
                          {recipientReceipts.length > 40 && (
                            <span className="text-[10px] self-center px-1" style={{ color: muted }}>
                              +{recipientReceipts.length - 40}
                            </span>
                          )}
                        </div>
                      ) : (selectedReceipt.readKeys.length > 0 || selectedReceipt.deliveredKeys.length > 0) && (
                        <div className="text-[10.5px] leading-snug pt-1 border-t" style={{ borderColor: bdr, color: muted }}>
                          {Array.from(new Set([...selectedReceipt.readKeys, ...selectedReceipt.deliveredKeys]))
                            .slice(0, 15)
                            .map((k) => `${resolveKeyName(k)}`)
                            .join("، ")}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Actions: ONLY Reply & Delete */}
                  <div className="flex items-center justify-end gap-2">
                    {!isMessageMine(selectedMsg) && (
                      <button
                        type="button"
                        onClick={() => handleReply(selectedMsg)}
                        className="px-3.5 py-1.5 rounded-lg text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        style={{ background: grad }}
                      >
                        <Reply className="w-3.5 h-3.5" />
                        <span>{lbl("رد", "Reply")}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleDelete(selectedMsg)}
                      className="px-3.5 py-1.5 rounded-lg border border-rose-500/30 text-rose-500 hover:bg-rose-500/10 text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{lbl("مسح", "Delete")}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  if (mode === "modal") {
    return (
      <div
        className="fixed inset-0 z-[9999] bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4"
        onClick={onClose}
      >
        {content}
      </div>
    );
  }

  return content;
}

export default MessagesCenter;
