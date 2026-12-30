/* ═══════════════════════════════════════════════════════════
 * SALES & CHARTER MODULE — قسم المبيعات والرحلات العارضة
 * Features:
 * 1. Full Charter Flight Management (Pipeline, Multi-View, Dispatch to Schedule)
 * 2. Dedicated Sales Dashboard (Configurable from Settings via scope: "sales")
 * 3. Interactive Charter Pricing & Quotation Calculator + PDF Quote
 * 4. Empty Legs Marketing & Schedule Auto-Detection
 * 5. Clients & Aviation Brokers CRM
 * 6. Contracts, Deposits & Commercial Invoicing
 * ═══════════════════════════════════════════════════════════ */
import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  Briefcase,
  Plane,
  Calculator,
  Sparkles,
  Users,
  FileText,
  Gauge,
  Plus,
  Search,
  Edit3,
  Trash2,
  CheckCircle2,
  Send,
  Printer,
  ArrowRight,
  DollarSign,
  Calendar,
  Clock,
  MapPin,
  Phone,
  Mail,
  Building2,
  X,
  Check,
  TrendingUp,
  Layers,
  Tag,
} from "lucide-react";
import { jsPDF } from "jspdf";

import { useBiText, useLangMode, useAuth } from "../contexts";
import { can as checkPerm } from "../config/permissions";
import { flightsAPI, salesAPI } from "../api";
import { AIRPORTS, distanceNM } from "../airports";
import { showToast, confirmAction } from "../utils/dialog";
import { todayISO, safeArray } from "../utils/helpers";
import { EmbeddedSectionDashboard } from "../dashboard/EmbeddedSectionDashboard";

const CHARTER_CATEGORIES = [
  { id: "VIP Charter", ar: "رحلة كبار الشخصيات (VIP)", en: "VIP Charter" },
  { id: "Corporate Shuttle", ar: "نقل مؤسسي / شركات", en: "Corporate Shuttle" },
  { id: "Medevac", ar: "إخلاء طبي (MEDEVAC)", en: "Medevac / Air Ambulance" },
  { id: "Cargo Charter", ar: "شحن جوي عارض", en: "Cargo Charter" },
  { id: "Government", ar: "رحلة دبلوماسية / حكومية", en: "Government / Diplomatic" },
  { id: "Empty Leg", ar: "رحلة فارغة (Empty Leg)", en: "Empty Leg" },
];

const TRIP_STATUSES = [
  {
    id: "inquiry",
    ar: "استفسار جديد",
    en: "Inquiry",
    badge: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-300 dark:border-slate-700",
  },
  {
    id: "quoted",
    ar: "تم التسعير",
    en: "Quoted",
    badge: "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300 border-amber-300 dark:border-amber-800",
  },
  {
    id: "confirmed",
    ar: "مؤكدة",
    en: "Confirmed",
    badge: "bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300 border-sky-300 dark:border-sky-800",
  },
  {
    id: "contracted",
    ar: "متعاقد عليها",
    en: "Contracted",
    badge: "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300 border-indigo-300 dark:border-indigo-800",
  },
  {
    id: "dispatched",
    ar: "مرحّلة للعمليات",
    en: "Dispatched",
    badge: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800",
  },
];

function getStatusMeta(statusId) {
  return TRIP_STATUSES.find((s) => s.id === statusId) || TRIP_STATUSES[0];
}

function estimateBlockHours(dep, arr) {
  const dist = distanceNM(String(dep || "").toUpperCase(), String(arr || "").toUpperCase());
  if (!dist || dist <= 0) return 1.5;
  // Average jet cruise speed ~420 KTAS + 0.35h taxi/climb allowance
  return Number((dist / 420 + 0.35).toFixed(1));
}

export function SalesModule({
  flights = [],
  setFlights,
  fleet = [],
  crew = [],
  camoList = [],
  melList = [],
  users = [],
  roles = [],
  leave = [],
  roster = [],
  standby = [],
  training = [],
  auditLogs = [],
  loginHistory = [],
  settings = {},
  syncStatus = "idle",
  onRefresh,
  setTab,
  setSyncStatus,
  initialSubTab = "charter",
}) {
  const { user } = useAuth();
  const lbl = useBiText();
  const langMode = useLangMode();
  const isRtl = langMode !== "en";

  const can = useCallback(
    (perm) => {
      if (!user || !perm) return false;
      try {
        return checkPerm(user, perm);
      } catch {
        return false;
      }
    },
    [user]
  );

  const canManageCharter = can("sales.charter_manage") || can("sales.view");
  const canQuote = can("sales.quote_create") || can("sales.view");
  const canDispatch = can("sales.dispatch_schedule") || can("schedule.create");
  const canClients = can("sales.clients_manage") || can("sales.view");
  const canContracts = can("sales.contracts_invoicing") || can("sales.view");
  const canDashboard = can("sales.dashboard_view") || can("sales.view");

  const [subTab, setSubTab] = useState(initialSubTab || "charter");
  const [salesData, setSalesData] = useState({
    trips: [],
    quotes: [],
    clients: [],
    contracts: [],
    emptyLegs: [],
  });
  const [loading, setLoading] = useState(true);

  /* Load Sales Data */
  useEffect(() => {
    let active = true;
    salesAPI
      .getSalesData()
      .then((data) => {
        if (active && data) setSalesData(data);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const persistSales = useCallback(
    async (updater) => {
      let nextObj;
      setSalesData((prev) => {
        nextObj = typeof updater === "function" ? updater(prev) : updater;
        return nextObj;
      });
      setSyncStatus?.("syncing");
      try {
        await salesAPI.saveSalesData(nextObj);
        setSyncStatus?.("synced");
      } catch {
        setSyncStatus?.("local");
      }
    },
    [setSyncStatus]
  );

  /* ── Charter Trips Filters & Modals ── */
  const [tripSearch, setTripSearch] = useState("");
  const [tripStatusFilter, setTripStatusFilter] = useState("all");
  const [tripViewMode, setTripViewMode] = useState("cards"); // "cards" | "pipeline" | "table"
  const [tripModal, setTripModal] = useState(null);

  /* ── Quotes State ── */
  const [quoteModal, setQuoteModal] = useState(null);

  /* ── Clients State ── */
  const [clientSearch, setClientSearch] = useState("");
  const [clientModal, setClientModal] = useState(null);

  /* ── Empty Legs State ── */
  const [emptyLegModal, setEmptyLegModal] = useState(null);

  /* ── Contracts State ── */
  const [contractModal, setContractModal] = useState(null);

  const trips = safeArray(salesData.trips);
  const quotes = safeArray(salesData.quotes);
  const clients = safeArray(salesData.clients);
  const contracts = safeArray(salesData.contracts);
  const emptyLegs = safeArray(salesData.emptyLegs);

  /* KPI Totals */
  const kpis = useMemo(() => {
    const activeTrips = trips.filter((tItem) => tItem.status !== "cancelled");
    const pipelineValue = activeTrips.reduce((s, tItem) => s + (Number(tItem.price) || 0), 0);
    const paidTotal = contracts
      .filter((c) => c.status === "Paid")
      .reduce((s, c) => s + (Number(c.amount) || 0), 0);
    const unpaidTotal = contracts
      .filter((c) => c.status !== "Paid")
      .reduce((s, c) => s + ((Number(c.amount) || 0) - (Number(c.depositAmount) || 0)), 0);
    const availableEmptyLegs = emptyLegs.filter((e) => e.status === "Available").length;
    return {
      totalTrips: trips.length,
      confirmedTrips: trips.filter((x) => ["confirmed", "contracted", "dispatched"].includes(x.status)).length,
      pipelineValue,
      paidTotal,
      unpaidTotal,
      openQuotes: quotes.filter((q) => q.status === "Draft" || q.status === "Sent").length,
      availableEmptyLegs,
    };
  }, [trips, contracts, emptyLegs, quotes]);

  /* Filtered Trips */
  const filteredTrips = useMemo(() => {
    const q = tripSearch.trim().toLowerCase();
    return trips.filter((tr) => {
      if (tripStatusFilter !== "all" && tr.status !== tripStatusFilter) return false;
      if (!q) return true;
      return (
        String(tr.id || "").toLowerCase().includes(q) ||
        String(tr.title || "").toLowerCase().includes(q) ||
        String(tr.client || "").toLowerCase().includes(q) ||
        String(tr.dep || "").toLowerCase().includes(q) ||
        String(tr.arr || "").toLowerCase().includes(q) ||
        String(tr.aircraft || "").toLowerCase().includes(q) ||
        String(tr.category || "").toLowerCase().includes(q)
      );
    });
  }, [trips, tripSearch, tripStatusFilter]);

  /* Filtered Clients */
  const filteredClients = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) =>
        String(c.name || "").toLowerCase().includes(q) ||
        String(c.contactPerson || "").toLowerCase().includes(q) ||
        String(c.category || "").toLowerCase().includes(q) ||
        String(c.city || "").toLowerCase().includes(q) ||
        String(c.email || "").toLowerCase().includes(q)
    );
  }, [clients, clientSearch]);

  /* ═══════════════════════════════════════════════════════════
   * ACTIONS: SAVE TRIP / DISPATCH TO SCHEDULE / QUOTES / CRM
   * ═══════════════════════════════════════════════════════════ */
  const handleSaveTrip = async (form) => {
    const record = {
      ...form,
      id: form.id || `TRIP-${new Date().getFullYear()}-${String(trips.length + 1).padStart(3, "0")}`,
      dep: String(form.dep || "").toUpperCase().trim(),
      arr: String(form.arr || "").toUpperCase().trim(),
      price: Number(form.price) || 0,
      paxCount: Number(form.paxCount) || 0,
      paxNames: Array.isArray(form.paxNames)
        ? form.paxNames
        : String(form.paxNamesText || "")
            .split("\n")
            .map((s) => s.trim())
            .filter(Boolean),
      updatedAt: new Date().toISOString(),
      createdAt: form.createdAt || new Date().toISOString(),
    };
    delete record.paxNamesText;

    await persistSales((prev) => {
      const exists = prev.trips.some((x) => x.id === record.id);
      return {
        ...prev,
        trips: exists
          ? prev.trips.map((x) => (x.id === record.id ? record : x))
          : [record, ...prev.trips],
      };
    });
    setTripModal(null);
    showToast(lbl("تم حفظ طلب الرحلة العارضة", "Charter request saved"));
  };

  const handleDeleteTrip = async (id) => {
    if (!(await confirmAction(lbl("حذف طلب الرحلة العارضة نهائياً؟", "Delete this charter request?")))) {
      return;
    }
    await persistSales((prev) => ({
      ...prev,
      trips: prev.trips.filter((x) => x.id !== id),
    }));
    showToast(lbl("تم الحذف", "Deleted"));
  };

  const handleTripStatusChange = async (id, nextStatus) => {
    await persistSales((prev) => ({
      ...prev,
      trips: prev.trips.map((tItem) =>
        tItem.id === id ? { ...tItem, status: nextStatus, updatedAt: new Date().toISOString() } : tItem
      ),
    }));
  };

  /* Dispatch Charter Trip Directly into ScheduleBoard Flights */
  const handleDispatchToSchedule = async (trip) => {
    if (!canDispatch) {
      showToast(lbl("لا تملك صلاحية الترحيل للجدول", "No dispatch permission"), "warning");
      return;
    }
    if (
      !(await confirmAction(
        lbl(
          `ترحيل الرحلة العارضة (${trip.dep} ➔ ${trip.arr} · ${trip.date}) إلى جدول الرحلات التشغيلي؟`,
          `Dispatch charter (${trip.dep} -> ${trip.arr} on ${trip.date}) to Flight Schedule?`
        )
      ))
    ) {
      return;
    }

    const flightNo = `CH-${trip.id.split("-").pop() || Math.floor(100 + Math.random() * 900)}`;
    const flightPayload = {
      flightNo,
      date: trip.date || todayISO(),
      dep: trip.dep,
      arr: trip.arr,
      std: trip.std || "09:00",
      sta: trip.sta || "11:00",
      aircraft: trip.aircraft || fleet[0]?.reg || "",
      flightType: "Charter",
      status: "scheduled",
      paxCount: Number(trip.paxCount) || 0,
      paxNames: Array.isArray(trip.paxNames) ? trip.paxNames : [],
      charterTripId: trip.id,
      client: trip.client,
      notes: `[CHARTER · ${trip.client}] ${trip.handlingNotes || trip.title || ""}`.trim(),
      crew: {},
    };

    try {
      setSyncStatus?.("syncing");
      const created = await flightsAPI.create(flightPayload);
      const savedFlight = { ...flightPayload, ...(created || {}), id: created?.id || `flt_${Date.now()}` };
      if (typeof setFlights === "function") {
        setFlights((prev) => [savedFlight, ...(Array.isArray(prev) ? prev : [])]);
      }
      await persistSales((prev) => ({
        ...prev,
        trips: prev.trips.map((tItem) =>
          tItem.id === trip.id
            ? {
                ...tItem,
                status: "dispatched",
                dispatched: true,
                dispatchedFlightNo: flightNo,
                updatedAt: new Date().toISOString(),
              }
            : tItem
        ),
      }));
      setSyncStatus?.("synced");
      showToast(
        lbl(
          `تم ترحيل الرحلة بنجاح إلى جدول الرحلات برقم ${flightNo}`,
          `Dispatched to Schedule as ${flightNo}`
        )
      );
    } catch (err) {
      setSyncStatus?.("error");
      showToast(lbl("تعذر ترحيل الرحلة للجدول", "Failed to dispatch flight"), "error");
    }
  };

  /* Save Quote & Open Pricing */
  const openQuoteFromTrip = (trip) => {
    const estHours = estimateBlockHours(trip.dep, trip.arr);
    const hourlyRate = 3800;
    const baseCost = Math.round(estHours * hourlyRate);
    setQuoteModal({
      client: trip.client || "",
      dep: trip.dep || "HLLM",
      arr: trip.arr || "HECA",
      aircraft: trip.aircraft || fleet[0]?.reg || "5A-GAB",
      blockHours: estHours,
      hourlyRate,
      baseCost,
      landingFees: 1500,
      handlingFees: 1800,
      navFees: 900,
      crewHotel: 0,
      vipCatering: 600,
      marginPct: 15,
      currency: trip.currency || "USD",
      expiryDate: trip.date || todayISO(),
      status: "Draft",
      linkedTripId: trip.id,
      notes: `Quote for ${trip.title} (${trip.paxCount || 0} PAX)`,
    });
    setSubTab("quotes");
  };

  const handleSaveQuote = async (qForm) => {
    const bh = Number(qForm.blockHours) || 0;
    const hr = Number(qForm.hourlyRate) || 0;
    const baseCost = Math.round(bh * hr);
    const fees =
      (Number(qForm.landingFees) || 0) +
      (Number(qForm.handlingFees) || 0) +
      (Number(qForm.navFees) || 0) +
      (Number(qForm.crewHotel) || 0) +
      (Number(qForm.vipCatering) || 0);
    const subtotal = baseCost + fees;
    const marginPct = Number(qForm.marginPct) || 0;
    const totalPrice = Math.round(subtotal * (1 + marginPct / 100));

    const record = {
      ...qForm,
      id: qForm.id || `QT-${new Date().getFullYear()}-${String(quotes.length + 101)}`,
      dep: String(qForm.dep || "").toUpperCase().trim(),
      arr: String(qForm.arr || "").toUpperCase().trim(),
      blockHours: bh,
      hourlyRate: hr,
      baseCost,
      subtotal,
      marginPct,
      totalPrice,
      createdAt: qForm.createdAt || new Date().toISOString(),
    };

    await persistSales((prev) => {
      const exists = prev.quotes.some((x) => x.id === record.id);
      return {
        ...prev,
        quotes: exists
          ? prev.quotes.map((x) => (x.id === record.id ? record : x))
          : [record, ...prev.quotes],
      };
    });
    setQuoteModal(null);
    showToast(lbl("تم حفظ عرض السعر", "Quotation saved"));
  };

  const convertQuoteToTrip = (q) => {
    setTripModal({
      title: `Charter ${q.dep} -> ${q.arr}`,
      client: q.client,
      category: "VIP Charter",
      dep: q.dep,
      arr: q.arr,
      date: q.expiryDate || todayISO(),
      std: "09:00",
      sta: "11:30",
      aircraft: q.aircraft,
      paxCount: 6,
      paxNamesText: "",
      price: q.totalPrice,
      currency: q.currency || "USD",
      status: "confirmed",
      handlingNotes: q.notes || "",
    });
    setSubTab("charter");
  };

  /* Print PDF Quote / Invoice */
  const printQuotePDF = (q) => {
    try {
      const doc = new jsPDF({ unit: "pt", format: "a4" });
      doc.setFillColor(15, 23, 42);
      doc.rect(0, 0, 595, 84, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(18);
      doc.text(settings?.companyName || "AEROOPS AVIATION CHARTER", 40, 38);
      doc.setFontSize(10);
      doc.text(`COMMERCIAL CHARTER QUOTATION · REF: ${q.id}`, 40, 58);

      doc.setTextColor(30, 41, 59);
      doc.setFontSize(12);
      doc.text(`Client: ${q.client}`, 40, 120);
      doc.text(`Route: ${q.dep} -> ${q.arr}   |   Aircraft: ${q.aircraft}`, 40, 142);
      doc.text(`Estimated Block Time: ${q.blockHours} hrs   |   Valid Until: ${q.expiryDate}`, 40, 164);

      doc.setDrawColor(203, 213, 225);
      doc.line(40, 185, 555, 185);

      const rows = [
        [`Flight Operating Cost (${q.blockHours}h x $${q.hourlyRate}/hr)`, `$${(Number(q.baseCost) || 0).toLocaleString()}`],
        ["Airport Landing & Parking Fees", `$${(Number(q.landingFees) || 0).toLocaleString()}`],
        ["FBO Ground Handling & VIP Terminal", `$${(Number(q.handlingFees) || 0).toLocaleString()}`],
        ["Overflight & Navigation Charges", `$${(Number(q.navFees) || 0).toLocaleString()}`],
        ["Crew Accommodation & Per Diem", `$${(Number(q.crewHotel) || 0).toLocaleString()}`],
        ["In-Flight VIP Catering", `$${(Number(q.vipCatering) || 0).toLocaleString()}`],
      ];

      let y = 215;
      doc.setFontSize(10.5);
      rows.forEach(([label, val]) => {
        doc.text(label, 45, y);
        doc.text(val, 540, y, { align: "right" });
        y += 24;
      });

      doc.line(40, y + 6, 555, y + 6);
      doc.setFontSize(14);
      doc.setTextColor(79, 70, 229);
      doc.text(`TOTAL CHARTER PRICE (${q.currency || "USD"}):`, 45, y + 34);
      doc.text(`$${(Number(q.totalPrice) || 0).toLocaleString()}`, 540, y + 34, { align: "right" });

      if (q.notes) {
        doc.setFontSize(9.5);
        doc.setTextColor(100, 116, 139);
        doc.text(`Terms & Notes: ${q.notes}`, 45, y + 72, { maxWidth: 500 });
      }

      doc.save(`Charter_Quote_${q.id}.pdf`);
    } catch {
      showToast(lbl("تعذر إنشاء ملف PDF", "Failed to generate PDF"), "error");
    }
  };

  /* Empty Legs Actions */
  const detectEmptyLegsFromSchedule = async () => {
    const upcoming = safeArray(flights)
      .filter((f) => f.dep && f.arr && f.date >= todayISO())
      .slice(0, 6);
    if (upcoming.length === 0) {
      showToast(lbl("لا توجد رحلات قادمة لاقتراح مسارات عودة فارغة", "No upcoming flights to detect return legs"));
      return;
    }
    let added = 0;
    await persistSales((prev) => {
      const existingPairs = new Set(prev.emptyLegs.map((e) => `${e.dep}-${e.arr}-${e.date}`));
      const newOnes = [];
      upcoming.forEach((f, idx) => {
        const retDep = f.arr;
        const retArr = f.dep;
        const key = `${retDep}-${retArr}-${f.date}`;
        if (!existingPairs.has(key)) {
          existingPairs.add(key);
          const estHours = estimateBlockHours(retDep, retArr);
          const stdPrice = Math.round(estHours * 3800 + 2500);
          newOnes.push({
            id: `EL-AUTO-${Date.now().toString(36).slice(-4)}-${idx}`,
            dep: retDep,
            arr: retArr,
            date: f.date,
            windowStart: f.sta || "12:00",
            windowEnd: "20:00",
            aircraft: f.aircraft || fleet[0]?.reg || "5A-GAB",
            seats: 10,
            standardPrice: stdPrice,
            emptyLegPrice: Math.round(stdPrice * 0.48),
            currency: "USD",
            discountPct: 52,
            status: "Available",
            originReason: `Repositioning after ${f.flightNo || "Ops Flight"} (${f.dep}➔${f.arr})`,
          });
          added += 1;
        }
      });
      return { ...prev, emptyLegs: [...newOnes, ...prev.emptyLegs] };
    });
    showToast(
      added > 0
        ? lbl(
            `تم اكتشاف وإضافة ${added} رحلات فارغة من الجدول`,
            `Detected ${added} empty leg opportunities`
          )
        : lbl(
            "جميع مسارات العودة مضافة مسبقاً",
            "All schedule return legs already listed"
          )
    );
  };

  const bookEmptyLegAsCharter = (el) => {
    setTripModal({
      title: `Empty Leg Booking (${el.dep} ➔ ${el.arr})`,
      client: "",
      category: "Empty Leg",
      dep: el.dep,
      arr: el.arr,
      date: el.date,
      std: el.windowStart || "12:00",
      sta: el.windowEnd || "15:00",
      aircraft: el.aircraft,
      paxCount: Math.min(6, Number(el.seats) || 6),
      paxNamesText: "",
      price: el.emptyLegPrice,
      currency: el.currency || "USD",
      status: "confirmed",
      handlingNotes: `Booked from Empty Leg ${el.id} (${el.originReason})`,
      sourceEmptyLegId: el.id,
    });
    setSubTab("charter");
  };

  /* Clients CRUD */
  const handleSaveClient = async (cForm) => {
    const record = {
      ...cForm,
      id: cForm.id || `CLI-${String(clients.length + 1).padStart(2, "0")}`,
      creditLimit: Number(cForm.creditLimit) || 0,
      totalSpend: Number(cForm.totalSpend) || 0,
      bookingsCount: Number(cForm.bookingsCount) || 0,
      rating: Number(cForm.rating) || 5,
    };
    await persistSales((prev) => {
      const exists = prev.clients.some((x) => x.id === record.id);
      return {
        ...prev,
        clients: exists
          ? prev.clients.map((x) => (x.id === record.id ? record : x))
          : [record, ...prev.clients],
      };
    });
    setClientModal(null);
    showToast(lbl("تم حفظ بيانات العميل", "Client saved"));
  };

  /* Contracts & Invoices CRUD */
  const createInvoiceFromTrip = (trip) => {
    setContractModal({
      tripId: trip.id,
      invoiceNo: `INV-${new Date().getFullYear()}-${String(contracts.length + 88).padStart(3, "0")}`,
      client: trip.client,
      amount: trip.price || 0,
      depositAmount: 0,
      currency: trip.currency || "USD",
      status: "Unpaid",
      dueDate: trip.date || todayISO(),
      terms: "50% Deposit Prior to Dispatch / Balance Before Departure",
    });
    setSubTab("contracts");
  };

  const handleSaveContract = async (cntForm) => {
    const record = {
      ...cntForm,
      id: cntForm.id || `CNT-${new Date().getFullYear()}-${String(contracts.length + 1).padStart(3, "0")}`,
      amount: Number(cntForm.amount) || 0,
      depositAmount: Number(cntForm.depositAmount) || 0,
    };
    await persistSales((prev) => {
      const exists = prev.contracts.some((x) => x.id === record.id);
      return {
        ...prev,
        contracts: exists
          ? prev.contracts.map((x) => (x.id === record.id ? record : x))
          : [record, ...prev.contracts],
      };
    });
    setContractModal(null);
    showToast(lbl("تم حفظ العقد والفاتورة", "Contract / Invoice saved"));
  };

  const SUB_TABS = [
    { id: "charter", icon: Plane, ar: "الرحلات العارضة", en: "Charter Flights", show: true },
    { id: "dashboard", icon: Gauge, ar: "لوحة المبيعات", en: "Sales Dashboard", show: canDashboard },
    { id: "quotes", icon: Calculator, ar: "عروض الأسعار والحاسبة", en: "Quotes & Pricing", show: canQuote },
    { id: "emptyLegs", icon: Sparkles, ar: "الرحلات الفارغة", en: "Empty Legs", show: true },
    { id: "clients", icon: Users, ar: "العملاء والوسطاء", en: "Clients & CRM", show: canClients },
    { id: "contracts", icon: FileText, ar: "العقود والفواتير", en: "Contracts & Invoices", show: canContracts },
  ].filter((tabItem) => tabItem.show);

  return (
    <div className="space-y-4 fade-in" dir={isRtl ? "rtl" : "ltr"}>
      {/* ═══ TOP COMMAND HEADER ═══ */}
      <div
        className="rounded-xl border p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3"
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border-default)",
        }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-11 h-11 rounded-xl flex items-center justify-center text-white shrink-0"
            style={{ background: "var(--brand-gradient)" }}
          >
            <Briefcase className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg font-extrabold truncate" style={{ color: "var(--text-primary)" }}>
              {lbl("إدارة المبيعات والرحلات العارضة", "Commercial Sales & Charter Operations")}
            </h1>
            <p className="text-xs truncate" style={{ color: "var(--text-muted)" }}>
              {lbl(
                "إدارة الطلبات العارضة · التسعير الآلي · ترحيل الجدول · الرحلات الفارغة · العملاء والعقود",
                "Charter Requests · Pricing Calculator · Schedule Dispatch · Empty Legs · CRM & Invoicing"
              )}
            </p>
          </div>
        </div>

        {/* Sub-Tabs Navigation */}
        <div
          className="flex flex-wrap items-center gap-1 p-1 rounded-xl"
          style={{ backgroundColor: "var(--bg-app)" }}
        >
          {SUB_TABS.map((tb) => {
            const IconComp = tb.icon;
            const active = subTab === tb.id;
            return (
              <button
                key={tb.id}
                type="button"
                onClick={() => setSubTab(tb.id)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer"
                style={
                  active
                    ? { background: "var(--brand-gradient)", color: "#ffffff" }
                    : { color: "var(--text-muted)" }
                }
              >
                <IconComp className="w-3.5 h-3.5 shrink-0" />
                <span>{lbl(tb.ar, tb.en)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ═══ COMMERCIAL KPI STRIP ═══ */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {[
          {
            label: lbl("إجمالي الطلبات", "Charter Trips"),
            val: kpis.totalTrips,
            sub: `${kpis.confirmedTrips} ${lbl("مؤكدة", "confirmed")}`,
            color: "text-indigo-600 dark:text-indigo-400",
          },
          {
            label: lbl("قيمة خطوط المبيعات", "Pipeline Value"),
            val: `$${kpis.pipelineValue.toLocaleString()}`,
            sub: lbl("جميع الطلبات النشطة", "Active pipeline"),
            color: "text-sky-600 dark:text-sky-400",
          },
          {
            label: lbl("إيرادات محصّلة", "Collected"),
            val: `$${kpis.paidTotal.toLocaleString()}`,
            sub: lbl("فواتير مسددة", "Paid invoices"),
            color: "text-emerald-600 dark:text-emerald-400",
          },
          {
            label: lbl("مستحقات قيد التحصيل", "Receivables"),
            val: `$${kpis.unpaidTotal.toLocaleString()}`,
            sub: lbl("عقود غير مكتملة السداد", "Pending balance"),
            color: "text-amber-600 dark:text-amber-400",
          },
          {
            label: lbl("عروض أسعار مفتوحة", "Open Quotes"),
            val: kpis.openQuotes,
            sub: `${quotes.length} ${lbl("إجمالي العروض", "total quotes")}`,
            color: "text-purple-600 dark:text-purple-400",
          },
          {
            label: lbl("رحلات فارغة متاحة", "Empty Legs"),
            val: kpis.availableEmptyLegs,
            sub: lbl("جاهزة للتسويق", "Ready to sell"),
            color: "text-rose-600 dark:text-rose-400",
          },
        ].map((item, i) => (
          <div
            key={i}
            className="rounded-xl border p-3"
            style={{
              backgroundColor: "var(--bg-card)",
              borderColor: "var(--border-default)",
            }}
          >
            <div className="text-[10.5px] font-bold truncate" style={{ color: "var(--text-muted)" }}>
              {item.label}
            </div>
            <div className={`text-lg font-black font-mono tabular-nums mt-0.5 ${item.color}`}>
              {item.val}
            </div>
            <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>
              {item.sub}
            </div>
          </div>
        ))}
      </div>

      {/* ═══════════════════════════════════════════════════════════
       * SUB-TAB 1: DEDICATED SALES DASHBOARD
       * ═══════════════════════════════════════════════════════════ */}
      {subTab === "dashboard" && canDashboard && (
        <EmbeddedSectionDashboard
          scope="sales"
          flights={flights}
          crew={crew}
          fleet={fleet}
          camoList={camoList}
          melList={melList}
          users={users}
          roles={roles}
          leave={leave}
          roster={roster}
          standby={standby}
          training={training}
          auditLogs={auditLogs}
          loginHistory={loginHistory}
          settings={settings}
          syncStatus={syncStatus}
          onRefresh={onRefresh}
          setTab={setTab}
          lang={langMode}
        />
      )}

      {/* ═══════════════════════════════════════════════════════════
       * SUB-TAB 2: CHARTER FLIGHTS (الرحلات العارضة بكامل الميزات)
       * ═══════════════════════════════════════════════════════════ */}
      {subTab === "charter" && (
        <div className="space-y-3">
          {/* Toolbar */}
          <div
            className="rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2.5"
            style={{
              backgroundColor: "var(--bg-card)",
              borderColor: "var(--border-default)",
            }}
          >
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
              <div className="relative flex-1 max-w-xs">
                <Search className="w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 start-2.5 text-slate-400" />
                <input
                  type="text"
                  value={tripSearch}
                  onChange={(e) => setTripSearch(e.target.value)}
                  placeholder={lbl("بحث برقم الطلب، العميل، المطار، الطائرة...", "Search trip, client, ICAO, aircraft...")}
                  className="w-full ps-8 pe-3 py-1.5 rounded-lg border text-xs bg-transparent outline-none"
                  style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
                />
              </div>

              <select
                value={tripStatusFilter}
                onChange={(e) => setTripStatusFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border text-xs font-bold bg-transparent outline-none cursor-pointer"
                style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
              >
                <option value="all">{lbl("كل الحالات", "All Statuses")}</option>
                {TRIP_STATUSES.map((st) => (
                  <option key={st.id} value={st.id}>
                    {lbl(st.ar, st.en)}
                  </option>
                ))}
              </select>

              <div className="flex items-center p-0.5 rounded-lg" style={{ backgroundColor: "var(--bg-app)" }}>
                {[
                  { id: "cards", ar: "كروت", en: "Cards" },
                  { id: "pipeline", ar: "مسار الصفقات", en: "Pipeline" },
                  { id: "table", ar: "جدول", en: "Table" },
                ].map((vm) => (
                  <button
                    key={vm.id}
                    type="button"
                    onClick={() => setTripViewMode(vm.id)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                      tripViewMode === vm.id
                        ? "bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-xs"
                        : "text-slate-500"
                    }`}
                  >
                    {lbl(vm.ar, vm.en)}
                  </button>
                ))}
              </div>
            </div>

            {canManageCharter && (
              <button
                type="button"
                onClick={() =>
                  setTripModal({
                    title: "",
                    client: "",
                    clientContact: "",
                    category: "VIP Charter",
                    dep: "HLLM",
                    arr: "HECA",
                    date: todayISO(),
                    std: "09:00",
                    sta: "11:30",
                    aircraft: fleet[0]?.reg || "5A-GAB",
                    paxCount: 6,
                    paxNamesText: "",
                    price: 25000,
                    currency: "USD",
                    status: "inquiry",
                    handlingNotes: "",
                  })
                }
                className="px-3.5 py-2 rounded-lg text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer shrink-0"
                style={{ background: "var(--brand-gradient)" }}
              >
                <Plus className="w-4 h-4" />
                {lbl("طلب رحلة عارضة جديد", "New Charter Request")}
              </button>
            )}
          </div>

          {loading ? (
            <div className="p-8 text-center text-xs text-slate-400">
              {lbl("جاري تحميل بيانات المبيعات والرحلات العارضة...", "Loading commercial charter data...")}
            </div>
          ) : tripViewMode === "pipeline" ? (
            /* Pipeline Kanban View */
            <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-3">
              {TRIP_STATUSES.map((col) => {
                const colTrips = filteredTrips.filter((tItem) => tItem.status === col.id);
                const colSum = colTrips.reduce((s, x) => s + (Number(x.price) || 0), 0);
                return (
                  <div
                    key={col.id}
                    className="rounded-xl border p-2.5 space-y-2"
                    style={{
                      backgroundColor: "var(--bg-card)",
                      borderColor: "var(--border-default)",
                    }}
                  >
                    <div className="flex items-center justify-between pb-2 border-b" style={{ borderColor: "var(--border-default)" }}>
                      <span className="text-xs font-extrabold" style={{ color: "var(--text-primary)" }}>
                        {lbl(col.ar, col.en)} ({colTrips.length})
                      </span>
                      <span className="text-[10.5px] font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        ${colSum.toLocaleString()}
                      </span>
                    </div>
                    <div className="space-y-2 min-h-[140px]">
                      {colTrips.map((tr) => (
                        <div
                          key={tr.id}
                          className="p-2.5 rounded-lg border text-xs space-y-1.5"
                          style={{
                            backgroundColor: "var(--bg-app)",
                            borderColor: "var(--border-default)",
                          }}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400 text-[10.5px]">
                              {tr.id}
                            </span>
                            <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                              ${(Number(tr.price) || 0).toLocaleString()}
                            </span>
                          </div>
                          <div className="font-bold truncate" style={{ color: "var(--text-primary)" }}>
                            {tr.dep} ➔ {tr.arr} · {tr.aircraft}
                          </div>
                          <div className="text-[11px] truncate" style={{ color: "var(--text-muted)" }}>
                            {tr.client}
                          </div>
                          <div className="text-[10px] font-mono" style={{ color: "var(--text-muted)" }}>
                            {tr.date} · {tr.std}Z · {tr.paxCount} PAX
                          </div>
                          <div className="flex items-center gap-1 pt-1">
                            {!tr.dispatched && canDispatch && (
                              <button
                                type="button"
                                onClick={() => handleDispatchToSchedule(tr)}
                                className="flex-1 px-2 py-1 rounded bg-emerald-600 text-white text-[10px] font-bold hover:bg-emerald-700 cursor-pointer"
                              >
                                {lbl("ترحيل للجدول", "Dispatch")}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setTripModal({
                                  ...tr,
                                  paxNamesText: Array.isArray(tr.paxNames) ? tr.paxNames.join("\n") : "",
                                })
                              }
                              className="p-1 rounded border text-slate-500 hover:text-sky-600 cursor-pointer"
                              style={{ borderColor: "var(--border-default)" }}
                            >
                              <Edit3 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : tripViewMode === "table" ? (
            /* Table View */
            <div
              className="rounded-xl border overflow-x-auto"
              style={{
                backgroundColor: "var(--bg-card)",
                borderColor: "var(--border-default)",
              }}
            >
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b text-[11px] font-bold uppercase" style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}>
                    <th className="py-2.5 px-3 text-start">#</th>
                    <th className="py-2.5 px-3 text-start">{lbl("العميل / الفئة", "Client / Type")}</th>
                    <th className="py-2.5 px-3 text-start">{lbl("المسار والتوقيت", "Route & Date")}</th>
                    <th className="py-2.5 px-3 text-start">{lbl("الطائرة", "Aircraft")}</th>
                    <th className="py-2.5 px-3 text-center">PAX</th>
                    <th className="py-2.5 px-3 text-end">{lbl("السعر", "Price")}</th>
                    <th className="py-2.5 px-3 text-center">{lbl("الحالة", "Status")}</th>
                    <th className="py-2.5 px-3 text-end">{lbl("إجراءات", "Actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: "var(--border-default)" }}>
                  {filteredTrips.map((tr) => {
                    const st = getStatusMeta(tr.status);
                    return (
                      <tr key={tr.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                        <td className="py-2.5 px-3 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                          {tr.id}
                          {tr.dispatchedFlightNo && (
                            <div className="text-[10px] text-emerald-600">{tr.dispatchedFlightNo}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-bold" style={{ color: "var(--text-primary)" }}>{tr.client}</div>
                          <div className="text-[10.5px]" style={{ color: "var(--text-muted)" }}>
                            {tr.category} · {tr.title}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-mono">
                          <div className="font-bold">{tr.dep} ➔ {tr.arr}</div>
                          <div className="text-[10px] text-slate-500">{tr.date} ({tr.std}Z - {tr.sta}Z)</div>
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold">{tr.aircraft}</td>
                        <td className="py-2.5 px-3 text-center font-mono">{tr.paxCount}</td>
                        <td className="py-2.5 px-3 text-end font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          ${(Number(tr.price) || 0).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <select
                            value={tr.status}
                            disabled={!canManageCharter}
                            onChange={(e) => handleTripStatusChange(tr.id, e.target.value)}
                            className={`px-2 py-0.5 rounded-md border text-[10.5px] font-bold cursor-pointer ${st.badge}`}
                          >
                            {TRIP_STATUSES.map((s) => (
                              <option key={s.id} value={s.id}>
                                {lbl(s.ar, s.en)}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2.5 px-3 text-end">
                          <div className="inline-flex items-center gap-1">
                            {!tr.dispatched && canDispatch && (
                              <button
                                type="button"
                                onClick={() => handleDispatchToSchedule(tr)}
                                className="px-2 py-1 rounded bg-emerald-600 text-white text-[10px] font-bold hover:bg-emerald-700 cursor-pointer"
                                title={lbl("ترحيل إلى جدول الرحلات", "Dispatch to Schedule")}
                              >
                                ✈ {lbl("ترحيل", "Dispatch")}
                              </button>
                            )}
                            {canQuote && (
                              <button
                                type="button"
                                onClick={() => openQuoteFromTrip(tr)}
                                className="p-1.5 rounded border hover:bg-amber-50 dark:hover:bg-amber-950/30 cursor-pointer"
                                title={lbl("عرض سعر", "Create Quote")}
                              >
                                <Calculator className="w-3.5 h-3.5 text-amber-600" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setTripModal({
                                  ...tr,
                                  paxNamesText: Array.isArray(tr.paxNames) ? tr.paxNames.join("\n") : "",
                                })
                              }
                              className="p-1.5 rounded border hover:bg-sky-50 dark:hover:bg-sky-950/30 cursor-pointer"
                              title={lbl("تعديل", "Edit")}
                            >
                              <Edit3 className="w-3.5 h-3.5 text-sky-600" />
                            </button>
                            {canManageCharter && (
                              <button
                                type="button"
                                onClick={() => handleDeleteTrip(tr.id)}
                                className="p-1.5 rounded border hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                                title={lbl("حذف", "Delete")}
                              >
                                <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            /* Rich Dense Cards View */
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {filteredTrips.map((tr) => {
                const st = getStatusMeta(tr.status);
                const distNm = distanceNM(tr.dep, tr.arr);
                return (
                  <div
                    key={tr.id}
                    className="rounded-xl border p-3.5 flex flex-col justify-between gap-3"
                    style={{
                      backgroundColor: "var(--bg-card)",
                      borderColor: "var(--border-default)",
                    }}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                              {tr.id}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold">
                              {tr.category}
                            </span>
                            {tr.dispatchedFlightNo && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-mono text-[10px] font-bold">
                                ✈ {tr.dispatchedFlightNo}
                              </span>
                            )}
                          </div>
                          <h3 className="font-bold text-sm mt-1" style={{ color: "var(--text-primary)" }}>
                            {tr.title || tr.client}
                          </h3>
                          <div className="text-xs font-semibold text-sky-600 dark:text-sky-400">
                            {tr.client}
                          </div>
                        </div>

                        <select
                          value={tr.status}
                          disabled={!canManageCharter}
                          onChange={(e) => handleTripStatusChange(tr.id, e.target.value)}
                          className={`px-2 py-0.5 rounded-lg border text-[10.5px] font-bold cursor-pointer ${st.badge}`}
                        >
                          {TRIP_STATUSES.map((s) => (
                            <option key={s.id} value={s.id}>
                              {lbl(s.ar, s.en)}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Route Strip */}
                      <div
                        className="rounded-lg p-2.5 flex items-center justify-between gap-2 font-mono text-xs"
                        style={{ backgroundColor: "var(--bg-app)" }}
                      >
                        <div>
                          <div className="text-sm font-black" style={{ color: "var(--text-primary)" }}>
                            {tr.dep} ➔ {tr.arr}
                          </div>
                          <div className="text-[10.5px]" style={{ color: "var(--text-muted)" }}>
                            {tr.date} · {tr.std}Z - {tr.sta}Z {distNm > 0 ? `· ${distNm} NM` : ""}
                          </div>
                        </div>
                        <div className="text-end">
                          <div className="font-bold text-indigo-600 dark:text-indigo-400">{tr.aircraft}</div>
                          <div className="text-[10.5px]" style={{ color: "var(--text-muted)" }}>
                            {tr.paxCount} PAX
                          </div>
                        </div>
                      </div>

                      {tr.handlingNotes && (
                        <p className="text-[11px] line-clamp-2" style={{ color: "var(--text-muted)" }}>
                          {tr.handlingNotes}
                        </p>
                      )}
                    </div>

                    <div className="pt-2 border-t flex items-center justify-between gap-2" style={{ borderColor: "var(--border-default)" }}>
                      <div className="font-mono font-black text-base text-emerald-600 dark:text-emerald-400">
                        ${(Number(tr.price) || 0).toLocaleString()}{" "}
                        <span className="text-[10px] font-normal text-slate-400">{tr.currency || "USD"}</span>
                      </div>

                      <div className="flex items-center gap-1 flex-wrap justify-end">
                        {!tr.dispatched && canDispatch && (
                          <button
                            type="button"
                            onClick={() => handleDispatchToSchedule(tr)}
                            className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
                            title={lbl("ترحيل إلى جدول الرحلات", "Dispatch to Schedule")}
                          >
                            <Send className="w-3 h-3" />
                            {lbl("ترحيل للجدول", "Dispatch")}
                          </button>
                        )}
                        {canQuote && (
                          <button
                            type="button"
                            onClick={() => openQuoteFromTrip(tr)}
                            className="p-1.5 rounded-lg border hover:bg-amber-50 dark:hover:bg-amber-950/30 cursor-pointer"
                            style={{ borderColor: "var(--border-default)" }}
                            title={lbl("إنشاء عرض سعر", "Create Quote")}
                          >
                            <Calculator className="w-3.5 h-3.5 text-amber-600" />
                          </button>
                        )}
                        {canContracts && (
                          <button
                            type="button"
                            onClick={() => createInvoiceFromTrip(tr)}
                            className="p-1.5 rounded-lg border hover:bg-indigo-50 dark:hover:bg-indigo-950/30 cursor-pointer"
                            style={{ borderColor: "var(--border-default)" }}
                            title={lbl("إصدار فاتورة/عقد", "Create Invoice")}
                          >
                            <FileText className="w-3.5 h-3.5 text-indigo-600" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setTripModal({
                              ...tr,
                              paxNamesText: Array.isArray(tr.paxNames) ? tr.paxNames.join("\n") : "",
                            })
                          }
                          className="p-1.5 rounded-lg border hover:bg-sky-50 dark:hover:bg-sky-950/30 cursor-pointer"
                          style={{ borderColor: "var(--border-default)" }}
                          title={lbl("تعديل", "Edit")}
                        >
                          <Edit3 className="w-3.5 h-3.5 text-sky-600" />
                        </button>
                        {canManageCharter && (
                          <button
                            type="button"
                            onClick={() => handleDeleteTrip(tr.id)}
                            className="p-1.5 rounded-lg border hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                            style={{ borderColor: "var(--border-default)" }}
                            title={lbl("حذف", "Delete")}
                          >
                            <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════
       * SUB-TAB 3: QUOTATIONS & PRICING CALCULATOR
       * ═══════════════════════════════════════════════════════════ */}
      {subTab === "quotes" && canQuote && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold" style={{ color: "var(--text-primary)" }}>
                {lbl("عروض الأسعار وحاسبة تكاليف الرحلات العارضة", "Charter Quotations & Cost Calculator")}
              </h2>
              <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                {lbl(
                  "احسب ساعات البلوك والتشغيل والرسوم الأرضية والمناولة وهامش الربح وأصدر عرض سعر PDF فوراً.",
                  "Calculate block time, operating cost, airport handling, margin and generate instant PDF quotes."
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setQuoteModal({
                  client: clients[0]?.name || "",
                  dep: "HLLM",
                  arr: "LTFM",
                  aircraft: fleet[0]?.reg || "5A-GAB",
                  blockHours: estimateBlockHours("HLLM", "LTFM"),
                  hourlyRate: 3800,
                  landingFees: 1500,
                  handlingFees: 1800,
                  navFees: 900,
                  crewHotel: 0,
                  vipCatering: 600,
                  marginPct: 15,
                  currency: "USD",
                  expiryDate: todayISO(),
                  status: "Draft",
                  notes: "",
                })
              }
              className="px-3.5 py-2 rounded-lg text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
              style={{ background: "var(--brand-gradient)" }}
            >
              <Calculator className="w-4 h-4" />
              {lbl("حساب وإصدار عرض سعر جديد", "New Charter Quote")}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {quotes.map((q) => (
              <div
                key={q.id}
                className="rounded-xl border p-4 space-y-2.5"
                style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-xs text-indigo-600 dark:text-indigo-400">
                    {q.id}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      q.status === "Accepted"
                        ? "bg-emerald-500/15 text-emerald-600"
                        : q.status === "Sent"
                        ? "bg-sky-500/15 text-sky-600"
                        : "bg-slate-500/15 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {q.status}
                  </span>
                </div>
                <div className="font-bold text-sm" style={{ color: "var(--text-primary)" }}>
                  {q.client}
                </div>
                <div className="text-xs font-mono" style={{ color: "var(--text-muted)" }}>
                  {q.dep} ➔ {q.arr} · {q.aircraft} · {q.blockHours}h
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[11px] p-2 rounded-lg" style={{ backgroundColor: "var(--bg-app)" }}>
                  <div>
                    <span className="text-slate-400">{lbl("التكلفة الصافية:", "Cost:")}</span>{" "}
                    <span className="font-mono font-bold">${(Number(q.subtotal) || 0).toLocaleString()}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">{lbl("الهامش:", "Margin:")}</span>{" "}
                    <span className="font-mono font-bold text-indigo-600">{q.marginPct}%</span>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-2 border-t" style={{ borderColor: "var(--border-default)" }}>
                  <div className="text-base font-black font-mono text-emerald-600 dark:text-emerald-400">
                    ${(Number(q.totalPrice) || 0).toLocaleString()}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => printQuotePDF(q)}
                      className="p-1.5 rounded-lg border hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      title={lbl("طباعة PDF", "Download PDF")}
                    >
                      <Printer className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
                    </button>
                    <button
                      type="button"
                      onClick={() => convertQuoteToTrip(q)}
                      className="px-2 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[10.5px] font-bold cursor-pointer"
                    >
                      {lbl("تأكيد كرحلة", "Convert to Trip")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuoteModal({ ...q })}
                      className="p-1.5 rounded-lg border hover:bg-sky-50 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-sky-600" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════
       * SUB-TAB 4: EMPTY LEGS
       * ═══════════════════════════════════════════════════════════ */}
      {subTab === "emptyLegs" && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold" style={{ color: "var(--text-primary)" }}>
                {lbl("الرحلات الفارغة المتاحة للبيع (Empty Legs)", "Available Empty Legs")}
              </h2>
              <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                {lbl(
                  "استغل رحلات التمركز والعودة الفارغة بتسويقها بخصومات تصل إلى 55%.",
                  "Monetize repositioning and ferry sectors automatically detected from fleet schedule."
                )}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={detectEmptyLegsFromSchedule}
                className="px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:bg-amber-50 dark:hover:bg-amber-950/20"
                style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                {lbl("استخراج تلقائي من جدول الرحلات", "Auto-Detect from Schedule")}
              </button>
              {canManageCharter && (
                <button
                  type="button"
                  onClick={() =>
                    setEmptyLegModal({
                      dep: "HLLM",
                      arr: "DTTA",
                      date: todayISO(),
                      windowStart: "12:00",
                      windowEnd: "18:00",
                      aircraft: fleet[0]?.reg || "5A-GAB",
                      seats: 10,
                      standardPrice: 18000,
                      emptyLegPrice: 8500,
                      currency: "USD",
                      discountPct: 53,
                      status: "Available",
                      originReason: "",
                    })
                  }
                  className="px-3 py-1.5 rounded-lg text-xs font-bold text-white flex items-center gap-1 cursor-pointer"
                  style={{ background: "var(--brand-gradient)" }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  {lbl("إضافة رحلة فارغة", "Add Empty Leg")}
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {emptyLegs.map((el) => (
              <div
                key={el.id}
                className="rounded-xl border p-4 space-y-2.5"
                style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}
              >
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-600 dark:text-rose-400 font-bold text-[11px]">
                    -{el.discountPct || 50}% OFF
                  </span>
                  <span className="font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400">
                    {el.aircraft} · {el.seats} {lbl("مقاعد", "seats")}
                  </span>
                </div>
                <div className="text-base font-black font-mono" style={{ color: "var(--text-primary)" }}>
                  {el.dep} ➔ {el.arr}
                </div>
                <div className="text-xs font-mono" style={{ color: "var(--text-muted)" }}>
                  {el.date} · {el.windowStart}Z — {el.windowEnd}Z
                </div>
                {el.originReason && (
                  <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                    {el.originReason}
                  </div>
                )}
                <div className="flex items-center justify-between pt-2 border-t" style={{ borderColor: "var(--border-default)" }}>
                  <div>
                    <div className="text-[10.5px] line-through text-slate-400 font-mono">
                      ${(Number(el.standardPrice) || 0).toLocaleString()}
                    </div>
                    <div className="text-base font-black font-mono text-emerald-600 dark:text-emerald-400">
                      ${(Number(el.emptyLegPrice) || 0).toLocaleString()}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => bookEmptyLegAsCharter(el)}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                  >
                    {lbl("حجز كرحلة عارضة", "Book Charter")}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════
       * SUB-TAB 5: CLIENTS & BROKERS CRM
       * ═══════════════════════════════════════════════════════════ */}
      {subTab === "clients" && canClients && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 start-2.5 text-slate-400" />
              <input
                type="text"
                value={clientSearch}
                onChange={(e) => setClientSearch(e.target.value)}
                placeholder={lbl("بحث عن عميل أو وسيط...", "Search clients or brokers...")}
                className="w-full ps-8 pe-3 py-1.5 rounded-lg border text-xs bg-transparent outline-none"
                style={{ borderColor: "var(--border-default)", color: "var(--text-primary)" }}
              />
            </div>
            <button
              type="button"
              onClick={() =>
                setClientModal({
                  name: "",
                  category: "Corporate",
                  contactPerson: "",
                  phone: "",
                  whatsapp: "",
                  email: "",
                  city: "",
                  paymentTerms: "Prepayment in Full",
                  creditLimit: 100000,
                  totalSpend: 0,
                  bookingsCount: 0,
                  rating: 5,
                  notes: "",
                })
              }
              className="px-3.5 py-2 rounded-lg text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
              style={{ background: "var(--brand-gradient)" }}
            >
              <Plus className="w-4 h-4" />
              {lbl("إضافة عميل / وسيط جديد", "Add Client / Broker")}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {filteredClients.map((cl) => (
              <div
                key={cl.id}
                className="rounded-xl border p-4 space-y-2.5"
                style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm" style={{ color: "var(--text-primary)" }}>
                      {cl.name}
                    </div>
                    <span className="inline-block mt-0.5 px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-[10px] font-bold">
                      {cl.category}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setClientModal({ ...cl })}
                    className="p-1.5 rounded-lg border hover:bg-sky-50 cursor-pointer"
                    style={{ borderColor: "var(--border-default)" }}
                  >
                    <Edit3 className="w-3.5 h-3.5 text-sky-600" />
                  </button>
                </div>

                <div className="text-xs space-y-1" style={{ color: "var(--text-muted)" }}>
                  <div className="flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" /> {cl.contactPerson || "—"}
                  </div>
                  <div className="flex items-center gap-1.5 font-mono">
                    <Phone className="w-3.5 h-3.5" /> {cl.phone || "—"}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5" /> {cl.email || "—"}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5" /> {cl.city || "—"}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t text-xs" style={{ borderColor: "var(--border-default)" }}>
                  <div>
                    <div className="text-[10px] text-slate-400">{lbl("إجمالي التعاملات", "Total Spend")}</div>
                    <div className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                      ${(Number(cl.totalSpend) || 0).toLocaleString()}
                    </div>
                  </div>
                  <div className="text-end">
                    <div className="text-[10px] text-slate-400">{lbl("الحجوزات", "Bookings")}</div>
                    <div className="font-mono font-bold">{cl.bookingsCount || 0}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════
       * SUB-TAB 6: CONTRACTS & INVOICING
       * ═══════════════════════════════════════════════════════════ */}
      {subTab === "contracts" && canContracts && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold" style={{ color: "var(--text-primary)" }}>
                {lbl("العقود والفواتير والتحصيل المالي", "Charter Contracts & Invoices")}
              </h2>
            </div>
            <button
              type="button"
              onClick={() =>
                setContractModal({
                  tripId: trips[0]?.id || "",
                  invoiceNo: `INV-${new Date().getFullYear()}-${String(contracts.length + 90)}`,
                  client: trips[0]?.client || "",
                  amount: trips[0]?.price || 25000,
                  depositAmount: 0,
                  currency: "USD",
                  status: "Unpaid",
                  dueDate: todayISO(),
                  terms: "50% Deposit Prior to Dispatch",
                })
              }
              className="px-3.5 py-2 rounded-lg text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
              style={{ background: "var(--brand-gradient)" }}
            >
              <Plus className="w-4 h-4" />
              {lbl("إصدار عقد / فاتورة", "New Contract / Invoice")}
            </button>
          </div>

          <div
            className="rounded-xl border overflow-x-auto"
            style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}
          >
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b text-[11px] font-bold uppercase" style={{ borderColor: "var(--border-default)", color: "var(--text-muted)" }}>
                  <th className="py-2.5 px-3 text-start">{lbl("رقم الفاتورة", "Invoice #")}</th>
                  <th className="py-2.5 px-3 text-start">{lbl("الرحلة", "Trip ID")}</th>
                  <th className="py-2.5 px-3 text-start">{lbl("العميل", "Client")}</th>
                  <th className="py-2.5 px-3 text-end">{lbl("القيمة الإجمالية", "Amount")}</th>
                  <th className="py-2.5 px-3 text-start">{lbl("الاستحقاق والشروط", "Due Date & Terms")}</th>
                  <th className="py-2.5 px-3 text-center">{lbl("حالة السداد", "Payment Status")}</th>
                  <th className="py-2.5 px-3 text-end">{lbl("تعديل", "Edit")}</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: "var(--border-default)" }}>
                {contracts.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                    <td className="py-2.5 px-3 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                      {c.invoiceNo}
                    </td>
                    <td className="py-2.5 px-3 font-mono">{c.tripId || "—"}</td>
                    <td className="py-2.5 px-3 font-bold" style={{ color: "var(--text-primary)" }}>
                      {c.client}
                    </td>
                    <td className="py-2.5 px-3 text-end font-mono font-bold text-emerald-600 dark:text-emerald-400">
                      ${(Number(c.amount) || 0).toLocaleString()} {c.currency || "USD"}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-mono text-[11px]">{c.dueDate}</div>
                      <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>{c.terms}</div>
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span
                        className={`px-2 py-0.5 rounded text-[10.5px] font-bold ${
                          c.status === "Paid"
                            ? "bg-emerald-500/15 text-emerald-600"
                            : c.status === "Partial"
                            ? "bg-amber-500/15 text-amber-600"
                            : "bg-rose-500/15 text-rose-600"
                        }`}
                      >
                        {c.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-end">
                      <button
                        type="button"
                        onClick={() => setContractModal({ ...c })}
                        className="p-1.5 rounded-lg border hover:bg-sky-50 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-sky-600" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════
       * MODALS
       * ═══════════════════════════════════════════════════════════ */}

      {/* Trip Modal */}
      {tripModal && (
        <div className="fixed inset-0 z-[150] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            className="w-full max-w-2xl rounded-2xl border shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
            style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}
          >
            <div className="px-5 py-3.5 border-b flex items-center justify-between" style={{ borderColor: "var(--border-default)" }}>
              <h3 className="font-bold text-sm" style={{ color: "var(--text-primary)" }}>
                {tripModal.id
                  ? lbl(`تعديل الطلب العارض (${tripModal.id})`, `Edit Charter (${tripModal.id})`)
                  : lbl("إضافة طلب رحلة عارضة جديد", "New Charter Flight Request")}
              </h3>
              <button type="button" onClick={() => setTripModal(null)} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="md:col-span-2">
                <label className="font-bold block mb-1">{lbl("عنوان / وصف المهمة", "Charter Title")}</label>
                <input
                  type="text"
                  value={tripModal.title || ""}
                  onChange={(e) => setTripModal({ ...tripModal, title: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border bg-transparent"
                  style={{ borderColor: "var(--border-default)" }}
                  placeholder="e.g. VIP Executive Transport"
                />
              </div>

              <div>
                <label className="font-bold block mb-1">{lbl("العميل / الشركة", "Client / Broker")}</label>
                <input
                  list="sales-clients-list"
                  value={tripModal.client || ""}
                  onChange={(e) => setTripModal({ ...tripModal, client: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border bg-transparent"
                  style={{ borderColor: "var(--border-default)" }}
                />
                <datalist id="sales-clients-list">
                  {clients.map((c) => (
                    <option key={c.id} value={c.name} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="font-bold block mb-1">{lbl("تصنيف الرحلة", "Category")}</label>
                <select
                  value={tripModal.category || "VIP Charter"}
                  onChange={(e) => setTripModal({ ...tripModal, category: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border bg-transparent"
                  style={{ borderColor: "var(--border-default)" }}
                >
                  {CHARTER_CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.id}>{lbl(cat.ar, cat.en)}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-bold block mb-1">{lbl("مطار المغادرة (ICAO)", "Departure (ICAO)")}</label>
                <input
                  list="sales-airports-list"
                  value={tripModal.dep || ""}
                  onChange={(e) => setTripModal({ ...tripModal, dep: e.target.value.toUpperCase() })}
                  maxLength={4}
                  className="w-full px-3 py-2 rounded-lg border font-mono uppercase bg-transparent"
                  style={{ borderColor: "var(--border-default)" }}
                />
              </div>

              <div>
                <label className="font-bold block mb-1">{lbl("مطار الوصول (ICAO)", "Arrival (ICAO)")}</label>
                <input
                  list="sales-airports-list"
                  value={tripModal.arr || ""}
                  onChange={(e) => setTripModal({ ...tripModal, arr: e.target.value.toUpperCase() })}
                  maxLength={4}
                  className="w-full px-3 py-2 rounded-lg border font-mono uppercase bg-transparent"
                  style={{ borderColor: "var(--border-default)" }}
                />
                <datalist id="sales-airports-list">
                  {AIRPORTS.slice(0, 120).map((ap) => (
                    <option key={ap.icao} value={ap.icao}>{ap.icao} — {ap.name}</option>
                  ))}
                </datalist>
              </div>

              <div>
                <label className="font-bold block mb-1">{lbl("تاريخ الرحلة", "Flight Date")}</label>
                <input
                  type="date"
                  value={tripModal.date || ""}
                  onChange={(e) => setTripModal({ ...tripModal, date: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border font-mono bg-transparent"
                  style={{ borderColor: "var(--border-default)" }}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold block mb-1">STD (UTC)</label>
                  <input
                    type="time"
                    value={tripModal.std || "09:00"}
                    onChange={(e) => setTripModal({ ...tripModal, std: e.target.value })}
                    className="w-full px-2 py-2 rounded-lg border font-mono bg-transparent"
                    style={{ borderColor: "var(--border-default)" }}
                  />
                </div>
                <div>
                  <label className="font-bold block mb-1">STA (UTC)</label>
                  <input
                    type="time"
                    value={tripModal.sta || "11:30"}
                    onChange={(e) => setTripModal({ ...tripModal, sta: e.target.value })}
                    className="w-full px-2 py-2 rounded-lg border font-mono bg-transparent"
                    style={{ borderColor: "var(--border-default)" }}
                  />
                </div>
              </div>

              <div>
                <label className="font-bold block mb-1">{lbl("الطائرة المخصصة", "Aircraft")}</label>
                <select
                  value={tripModal.aircraft || ""}
                  onChange={(e) => setTripModal({ ...tripModal, aircraft: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border font-mono bg-transparent"
                  style={{ borderColor: "var(--border-default)" }}
                >
                  {fleet.map((a) => (
                    <option key={a.id} value={a.reg}>{a.reg} ({a.type})</option>
                  ))}
                  {fleet.length === 0 && <option value="5A-GAB">5A-GAB</option>}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold block mb-1">{lbl("عدد الركاب", "PAX Count")}</label>
                  <input
                    type="number"
                    min={0}
                    value={tripModal.paxCount ?? 0}
                    onChange={(e) => setTripModal({ ...tripModal, paxCount: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border font-mono bg-transparent"
                    style={{ borderColor: "var(--border-default)" }}
                  />
                </div>
                <div>
                  <label className="font-bold block mb-1">{lbl("القيمة (USD)", "Price (USD)")}</label>
                  <input
                    type="number"
                    min={0}
                    value={tripModal.price ?? 0}
                    onChange={(e) => setTripModal({ ...tripModal, price: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border font-mono bg-transparent"
                    style={{ borderColor: "var(--border-default)" }}
                  />
                </div>
              </div>

              <div className="md:col-span-2">
                <label className="font-bold block mb-1">{lbl("كشف أسماء الركاب (سطر لكل راكب)", "PAX Manifest (one per line)")}</label>
                <textarea
                  rows={2}
                  value={tripModal.paxNamesText || ""}
                  onChange={(e) => setTripModal({ ...tripModal, paxNamesText: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border bg-transparent"
                  style={{ borderColor: "var(--border-default)" }}
                />
              </div>

              <div className="md:col-span-2">
                <label className="font-bold block mb-1">{lbl("ملاحظات المناولة والأرضي والتموين VIP", "Handling, FBO & VIP Notes")}</label>
                <textarea
                  rows={2}
                  value={tripModal.handlingNotes || ""}
                  onChange={(e) => setTripModal({ ...tripModal, handlingNotes: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border bg-transparent"
                  style={{ borderColor: "var(--border-default)" }}
                />
              </div>
            </div>

            <div className="px-5 py-3 border-t flex items-center justify-end gap-2" style={{ borderColor: "var(--border-default)" }}>
              <button type="button" onClick={() => setTripModal(null)} className="px-4 py-1.5 rounded-lg border text-xs font-bold cursor-pointer">
                {lbl("إلغاء", "Cancel")}
              </button>
              <button
                type="button"
                onClick={() => handleSaveTrip(tripModal)}
                className="px-5 py-1.5 rounded-lg text-xs font-bold text-white cursor-pointer"
                style={{ background: "var(--brand-gradient)" }}
              >
                {lbl("حفظ الرحلة العارضة", "Save Charter")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quote Calculator Modal */}
      {quoteModal && (
        <div className="fixed inset-0 z-[150] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            className="w-full max-w-xl rounded-2xl border shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
            style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}
          >
            <div className="px-5 py-3.5 border-b flex items-center justify-between" style={{ borderColor: "var(--border-default)" }}>
              <h3 className="font-bold text-sm" style={{ color: "var(--text-primary)" }}>
                {lbl("حاسبة تكاليف وعرض سعر الرحلة العارضة", "Charter Cost & Quote Calculator")}
              </h3>
              <button type="button" onClick={() => setQuoteModal(null)} className="p-1 rounded hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto grid grid-cols-2 gap-3 text-xs">
              <div className="col-span-2">
                <label className="font-bold block mb-1">{lbl("العميل", "Client")}</label>
                <input
                  list="sales-clients-list"
                  value={quoteModal.client || ""}
                  onChange={(e) => setQuoteModal({ ...quoteModal, client: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg border bg-transparent"
                  style={{ borderColor: "var(--border-default)" }}
                />
              </div>
              <div>
                <label className="font-bold block mb-1">{lbl("المغادرة DEP", "DEP")}</label>
                <input
                  value={quoteModal.dep || ""}
                  onChange={(e) => {
                    const dep = e.target.value.toUpperCase();
                    setQuoteModal({ ...quoteModal, dep, blockHours: estimateBlockHours(dep, quoteModal.arr) });
                  }}
                  maxLength={4}
                  className="w-full px-3 py-1.5 rounded-lg border font-mono uppercase bg-transparent"
                  style={{ borderColor: "var(--border-default)" }}
                />
              </div>
              <div>
                <label className="font-bold block mb-1">{lbl("الوصول ARR", "ARR")}</label>
                <input
                  value={quoteModal.arr || ""}
                  onChange={(e) => {
                    const arr = e.target.value.toUpperCase();
                    setQuoteModal({ ...quoteModal, arr, blockHours: estimateBlockHours(quoteModal.dep, arr) });
                  }}
                  maxLength={4}
                  className="w-full px-3 py-1.5 rounded-lg border font-mono uppercase bg-transparent"
                  style={{ borderColor: "var(--border-default)" }}
                />
              </div>
              <div>
                <label className="font-bold block mb-1">{lbl("ساعات البلوك (ساعة)", "Block Hours")}</label>
                <input
                  type="number"
                  step="0.1"
                  value={quoteModal.blockHours ?? 1.5}
                  onChange={(e) => setQuoteModal({ ...quoteModal, blockHours: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg border font-mono bg-transparent"
                  style={{ borderColor: "var(--border-default)" }}
                />
              </div>
              <div>
                <label className="font-bold block mb-1">{lbl("سعر الساعة ($)", "Hourly Rate ($)")}</label>
                <input
                  type="number"
                  value={quoteModal.hourlyRate ?? 3800}
                  onChange={(e) => setQuoteModal({ ...quoteModal, hourlyRate: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg border font-mono bg-transparent"
                  style={{ borderColor: "var(--border-default)" }}
                />
              </div>
              <div>
                <label className="font-bold block mb-1">{lbl("رسوم الهبوط", "Landing Fees")}</label>
                <input
                  type="number"
                  value={quoteModal.landingFees ?? 0}
                  onChange={(e) => setQuoteModal({ ...quoteModal, landingFees: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg border font-mono bg-transparent"
                  style={{ borderColor: "var(--border-default)" }}
                />
              </div>
              <div>
                <label className="font-bold block mb-1">{lbl("المناولة الأرضية FBO", "Handling Fees")}</label>
                <input
                  type="number"
                  value={quoteModal.handlingFees ?? 0}
                  onChange={(e) => setQuoteModal({ ...quoteModal, handlingFees: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg border font-mono bg-transparent"
                  style={{ borderColor: "var(--border-default)" }}
                />
              </div>
              <div>
                <label className="font-bold block mb-1">{lbl("رسوم الملاحة والعبور", "Nav Fees")}</label>
                <input
                  type="number"
                  value={quoteModal.navFees ?? 0}
                  onChange={(e) => setQuoteModal({ ...quoteModal, navFees: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg border font-mono bg-transparent"
                  style={{ borderColor: "var(--border-default)" }}
                />
              </div>
              <div>
                <label className="font-bold block mb-1">{lbl("تموين وإقامة الطاقم", "Catering & Hotel")}</label>
                <input
                  type="number"
                  value={quoteModal.vipCatering ?? 0}
                  onChange={(e) => setQuoteModal({ ...quoteModal, vipCatering: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg border font-mono bg-transparent"
                  style={{ borderColor: "var(--border-default)" }}
                />
              </div>
              <div>
                <label className="font-bold block mb-1">{lbl("هامش الربح (%)", "Margin (%)")}</label>
                <input
                  type="number"
                  value={quoteModal.marginPct ?? 15}
                  onChange={(e) => setQuoteModal({ ...quoteModal, marginPct: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg border font-mono bg-transparent"
                  style={{ borderColor: "var(--border-default)" }}
                />
              </div>
              <div>
                <label className="font-bold block mb-1">{lbl("الحالة", "Status")}</label>
                <select
                  value={quoteModal.status || "Draft"}
                  onChange={(e) => setQuoteModal({ ...quoteModal, status: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg border bg-transparent"
                  style={{ borderColor: "var(--border-default)" }}
                >
                  <option value="Draft">Draft</option>
                  <option value="Sent">Sent</option>
                  <option value="Accepted">Accepted</option>
                </select>
              </div>
              {/* Live Calculated Price */}
              <div className="col-span-2 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between">
                <span className="font-bold text-emerald-700 dark:text-emerald-300">
                  {lbl("الإجمالي النهائي المقترح للعميل:", "Total Quoted Price:")}
                </span>
                <span className="text-lg font-black font-mono text-emerald-600 dark:text-emerald-400">
                  $
                  {Math.round(
                    ((Number(quoteModal.blockHours) || 0) * (Number(quoteModal.hourlyRate) || 0) +
                      (Number(quoteModal.landingFees) || 0) +
                      (Number(quoteModal.handlingFees) || 0) +
                      (Number(quoteModal.navFees) || 0) +
                      (Number(quoteModal.crewHotel) || 0) +
                      (Number(quoteModal.vipCatering) || 0)) *
                      (1 + (Number(quoteModal.marginPct) || 0) / 100)
                  ).toLocaleString()}
                </span>
              </div>
            </div>
            <div className="px-5 py-3 border-t flex justify-end gap-2" style={{ borderColor: "var(--border-default)" }}>
              <button type="button" onClick={() => setQuoteModal(null)} className="px-4 py-1.5 rounded-lg border text-xs font-bold cursor-pointer">
                {lbl("إلغاء", "Cancel")}
              </button>
              <button
                type="button"
                onClick={() => handleSaveQuote(quoteModal)}
                className="px-5 py-1.5 rounded-lg text-xs font-bold text-white cursor-pointer"
                style={{ background: "var(--brand-gradient)" }}
              >
                {lbl("حفظ عرض السعر", "Save Quote")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Client CRM Modal */}
      {clientModal && (
        <div className="fixed inset-0 z-[150] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            className="w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden"
            style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}
          >
            <div className="px-5 py-3.5 border-b flex items-center justify-between" style={{ borderColor: "var(--border-default)" }}>
              <h3 className="font-bold text-sm">{lbl("بيانات العميل / الوسيط", "Client / Broker Details")}</h3>
              <button type="button" onClick={() => setClientModal(null)} className="p-1 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 grid grid-cols-2 gap-3 text-xs">
              <div className="col-span-2">
                <label className="font-bold block mb-1">{lbl("اسم الجهة / الشركة", "Company / Client Name")}</label>
                <input
                  value={clientModal.name || ""}
                  onChange={(e) => setClientModal({ ...clientModal, name: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg border bg-transparent"
                  style={{ borderColor: "var(--border-default)" }}
                />
              </div>
              <div>
                <label className="font-bold block mb-1">{lbl("المسؤول", "Contact Person")}</label>
                <input
                  value={clientModal.contactPerson || ""}
                  onChange={(e) => setClientModal({ ...clientModal, contactPerson: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg border bg-transparent"
                  style={{ borderColor: "var(--border-default)" }}
                />
              </div>
              <div>
                <label className="font-bold block mb-1">{lbl("الفئة", "Category")}</label>
                <input
                  value={clientModal.category || "Corporate"}
                  onChange={(e) => setClientModal({ ...clientModal, category: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg border bg-transparent"
                  style={{ borderColor: "var(--border-default)" }}
                />
              </div>
              <div>
                <label className="font-bold block mb-1">{lbl("الهاتف / واتساب", "Phone")}</label>
                <input
                  value={clientModal.phone || ""}
                  onChange={(e) => setClientModal({ ...clientModal, phone: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg border bg-transparent"
                  style={{ borderColor: "var(--border-default)" }}
                />
              </div>
              <div>
                <label className="font-bold block mb-1">{lbl("البريد الإلكتروني", "Email")}</label>
                <input
                  value={clientModal.email || ""}
                  onChange={(e) => setClientModal({ ...clientModal, email: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg border bg-transparent"
                  style={{ borderColor: "var(--border-default)" }}
                />
              </div>
            </div>
            <div className="px-5 py-3 border-t flex justify-end gap-2" style={{ borderColor: "var(--border-default)" }}>
              <button type="button" onClick={() => setClientModal(null)} className="px-4 py-1.5 rounded-lg border text-xs font-bold cursor-pointer">{lbl("إلغاء", "Cancel")}</button>
              <button type="button" onClick={() => handleSaveClient(clientModal)} className="px-5 py-1.5 rounded-lg text-xs font-bold text-white cursor-pointer" style={{ background: "var(--brand-gradient)" }}>{lbl("حفظ", "Save")}</button>
            </div>
          </div>
        </div>
      )}

      {/* Empty Leg Modal */}
      {emptyLegModal && (
        <div className="fixed inset-0 z-[150] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden" style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}>
            <div className="px-5 py-3.5 border-b flex items-center justify-between" style={{ borderColor: "var(--border-default)" }}>
              <h3 className="font-bold text-sm">{lbl("إضافة رحلة فارغة", "Add Empty Leg")}</h3>
              <button type="button" onClick={() => setEmptyLegModal(null)} className="p-1 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="font-bold block mb-1">DEP</label>
                <input value={emptyLegModal.dep || ""} onChange={(e) => setEmptyLegModal({ ...emptyLegModal, dep: e.target.value.toUpperCase() })} maxLength={4} className="w-full px-3 py-1.5 rounded-lg border font-mono bg-transparent" style={{ borderColor: "var(--border-default)" }} />
              </div>
              <div>
                <label className="font-bold block mb-1">ARR</label>
                <input value={emptyLegModal.arr || ""} onChange={(e) => setEmptyLegModal({ ...emptyLegModal, arr: e.target.value.toUpperCase() })} maxLength={4} className="w-full px-3 py-1.5 rounded-lg border font-mono bg-transparent" style={{ borderColor: "var(--border-default)" }} />
              </div>
              <div>
                <label className="font-bold block mb-1">{lbl("التاريخ", "Date")}</label>
                <input type="date" value={emptyLegModal.date || ""} onChange={(e) => setEmptyLegModal({ ...emptyLegModal, date: e.target.value })} className="w-full px-3 py-1.5 rounded-lg border font-mono bg-transparent" style={{ borderColor: "var(--border-default)" }} />
              </div>
              <div>
                <label className="font-bold block mb-1">{lbl("السعر المخفض ($)", "Price ($)")}</label>
                <input type="number" value={emptyLegModal.emptyLegPrice || 0} onChange={(e) => setEmptyLegModal({ ...emptyLegModal, emptyLegPrice: Number(e.target.value) })} className="w-full px-3 py-1.5 rounded-lg border font-mono bg-transparent" style={{ borderColor: "var(--border-default)" }} />
              </div>
            </div>
            <div className="px-5 py-3 border-t flex justify-end gap-2" style={{ borderColor: "var(--border-default)" }}>
              <button type="button" onClick={() => setEmptyLegModal(null)} className="px-4 py-1.5 rounded-lg border text-xs font-bold cursor-pointer">{lbl("إلغاء", "Cancel")}</button>
              <button
                type="button"
                onClick={async () => {
                  const rec = { ...emptyLegModal, id: `EL-${Date.now().toString(36).slice(-4).toUpperCase()}` };
                  await persistSales((prev) => ({ ...prev, emptyLegs: [rec, ...prev.emptyLegs] }));
                  setEmptyLegModal(null);
                  showToast(lbl("تمت إضافة الرحلة الفارغة", "Empty leg added"));
                }}
                className="px-5 py-1.5 rounded-lg text-xs font-bold text-white cursor-pointer"
                style={{ background: "var(--brand-gradient)" }}
              >
                {lbl("حفظ", "Save")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Contract / Invoice Modal */}
      {contractModal && (
        <div className="fixed inset-0 z-[150] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden" style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-default)" }}>
            <div className="px-5 py-3.5 border-b flex items-center justify-between" style={{ borderColor: "var(--border-default)" }}>
              <h3 className="font-bold text-sm">{lbl("بيانات العقد / الفاتورة", "Contract / Invoice")}</h3>
              <button type="button" onClick={() => setContractModal(null)} className="p-1 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="font-bold block mb-1">{lbl("رقم الفاتورة", "Invoice #")}</label>
                <input value={contractModal.invoiceNo || ""} onChange={(e) => setContractModal({ ...contractModal, invoiceNo: e.target.value })} className="w-full px-3 py-1.5 rounded-lg border font-mono bg-transparent" style={{ borderColor: "var(--border-default)" }} />
              </div>
              <div>
                <label className="font-bold block mb-1">{lbl("حالة السداد", "Status")}</label>
                <select value={contractModal.status || "Unpaid"} onChange={(e) => setContractModal({ ...contractModal, status: e.target.value })} className="w-full px-3 py-1.5 rounded-lg border bg-transparent" style={{ borderColor: "var(--border-default)" }}>
                  <option value="Paid">Paid</option>
                  <option value="Partial">Partial</option>
                  <option value="Unpaid">Unpaid</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="font-bold block mb-1">{lbl("العميل", "Client")}</label>
                <input value={contractModal.client || ""} onChange={(e) => setContractModal({ ...contractModal, client: e.target.value })} className="w-full px-3 py-1.5 rounded-lg border bg-transparent" style={{ borderColor: "var(--border-default)" }} />
              </div>
              <div>
                <label className="font-bold block mb-1">{lbl("القيمة ($)", "Amount ($)")}</label>
                <input type="number" value={contractModal.amount || 0} onChange={(e) => setContractModal({ ...contractModal, amount: Number(e.target.value) })} className="w-full px-3 py-1.5 rounded-lg border font-mono bg-transparent" style={{ borderColor: "var(--border-default)" }} />
              </div>
              <div>
                <label className="font-bold block mb-1">{lbl("تاريخ الاستحقاق", "Due Date")}</label>
                <input type="date" value={contractModal.dueDate || ""} onChange={(e) => setContractModal({ ...contractModal, dueDate: e.target.value })} className="w-full px-3 py-1.5 rounded-lg border font-mono bg-transparent" style={{ borderColor: "var(--border-default)" }} />
              </div>
            </div>
            <div className="px-5 py-3 border-t flex justify-end gap-2" style={{ borderColor: "var(--border-default)" }}>
              <button type="button" onClick={() => setContractModal(null)} className="px-4 py-1.5 rounded-lg border text-xs font-bold cursor-pointer">{lbl("إلغاء", "Cancel")}</button>
              <button type="button" onClick={() => handleSaveContract(contractModal)} className="px-5 py-1.5 rounded-lg text-xs font-bold text-white cursor-pointer" style={{ background: "var(--brand-gradient)" }}>{lbl("حفظ", "Save")}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default SalesModule;
