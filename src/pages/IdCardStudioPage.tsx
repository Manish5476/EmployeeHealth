import React, { useState, useEffect, useRef } from "react";
import { QRCodeSVG, QRCodeCanvas } from "qrcode.react";
import {
  CreditCard,
  Download,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Building,
  User,
  HeartPulse,
  AlertCircle,
  CheckCircle2,
  CheckSquare,
  Square,
  Sparkles,
  Layers,
  ChevronRight,
  Eye,
  Sliders,
  HelpCircle,
  Radio,
  FileDown,
  X,
  Smartphone,
  RotateCcw,
  ExternalLink,
  Copy,
  Check,
  Archive,
  Upload,
} from "lucide-react";
import { SimpleZipBuilder } from "@/lib/zip-builder";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

export interface EmployeeOption {
  id: string;
  full_name: string;
  employee_id: string;
  department: string;
  designation: string;
  user_id: string | null;
  blood_group?: string;
  card_number?: string;
  valid_until?: string;
  active_token?: string;
  phone?: string | null;
  office_phone?: string | null;
  emergency_phone?: string | null;
  date_of_birth?: string | null;
  address?: string | null;
}

export const IdCardStudioPage: React.FC = () => {
  const { organizationId, loading: authLoading } = useAuth();
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [selectedEmp, setSelectedEmp] = useState<EmployeeOption | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [issuing, setIssuing] = useState(false);
  const [rawToken, setRawToken] = useState<string | null>(null);
  const [cardNumber, setCardNumber] = useState<string>("CR80-PENDING");
  const [validUntil, setValidUntil] = useState<string>("2028-12-31");
  const [dpiOption, setDpiOption] = useState<300 | 600>(300);
  const [search, setSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("all");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Card Appearance & Interactive 3D Controls
  const [isFlipped, setIsFlipped] = useState(false);
  const [viewMode, setViewMode] = useState<"flip" | "dual">("flip");
  const [cardTheme, setCardTheme] = useState<"navy" | "slate" | "white">("navy");
  const [cardDesign, setCardDesign] = useState<"classic" | "lanyard">("classic");
  const [orgName, setOrgName] = useState<string>(
    () => localStorage.getItem("eh_org_branding_name") || "Family Health ID",
  );
  const [orgLogoDataUrl, setOrgLogoDataUrl] = useState<string | null>(
    () => localStorage.getItem("eh_org_branding_logo"),
  );

  const handleOrgNameChange = (value: string) => {
    setOrgName(value);
    localStorage.setItem("eh_org_branding_name", value);
  };

  const handleOrgLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setOrgLogoDataUrl(reader.result);
        localStorage.setItem("eh_org_branding_logo", reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const clearOrgLogo = () => {
    setOrgLogoDataUrl(null);
    localStorage.removeItem("eh_org_branding_logo");
  };

  // Mobile App Navigation Tab (< md)
  const [mobileTab, setMobileTab] = useState<"preview" | "directory" | "bulk">("preview");

  // Bulk Export State
  const [bulkExporting, setBulkExporting] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<{
    current: number;
    total: number;
    empName: string;
  } | null>(null);
  const [bulkSideChoice, setBulkSideChoice] = useState<"both" | "front" | "back">("both");
  const [bulkZipFormat, setBulkZipFormat] = useState<"combined" | "separate" | "fronts" | "backs">(
    "combined",
  );
  const [showBulkModal, setShowBulkModal] = useState(false);

  // Print Mode State
  const [printMode, setPrintMode] = useState<
    "single" | "10up-fronts" | "10up-backs" | "10up-both" | null
  >(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Load employees once auth is ready (avoids duplicate fetches on mount)
  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;

    const loadEmps = async () => {
      setLoading(true);
      try {
        let query = supabase
          .from("employees")
          .select("*")
          .eq("is_active", true)
          .is("deleted_at", null)
          .order("full_name");

        if (organizationId) {
          query = query.eq("organization_id", organizationId);
        }

        const { data, error } = await query;
        if (error) throw error;
        if (cancelled) return;

        if (data && data.length > 0) {
          const empIds = data.map((e) => e.id);
          const bloodByEmpId = new Map<string, string>();
          const bloodByUserId = new Map<string, string>();

          const { data: medData } = await supabase
            .from("medical_profiles")
            .select("employee_id, owner_user_id, blood_group")
            .in("employee_id", empIds);

          medData?.forEach((m) => {
            if (m.employee_id && m.blood_group) {
              bloodByEmpId.set(m.employee_id, m.blood_group);
            }
            if (m.owner_user_id && m.blood_group) {
              bloodByUserId.set(m.owner_user_id, m.blood_group);
            }
          });

          const mapped: EmployeeOption[] = data.map((e) => ({
            ...e,
            blood_group:
              bloodByEmpId.get(e.id) || (e.user_id && bloodByUserId.get(e.user_id)) || e.blood_group || "O+",
            card_number: `CR80-${e.employee_id || "NEW"}`,
            valid_until: "2028-12-31",
          }));

          setEmployees(mapped);
          setSelectedEmp(mapped[0]);
          setSelectedIds(new Set(mapped.map((e) => e.id)));
        } else {
          setEmployees([]);
          setSelectedEmp(null);
        }
      } catch (err) {
        console.error("Failed to load employees:", err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadEmps();
    return () => {
      cancelled = true;
    };
  }, [organizationId, authLoading]);

  // Load active card details when target employee changes
  useEffect(() => {
    if (!selectedEmp) return;

    const loadCardAndToken = async () => {
      if (!selectedEmp.id) {
        setCardNumber(selectedEmp.card_number || `CR80-${selectedEmp.employee_id || "7810"}`);
        setValidUntil(selectedEmp.valid_until || "2028-12-31");
        return;
      }

      try {
        const { data: card } = await supabase
          .from("id_cards")
          .select("id, card_number, valid_until, status")
          .eq("employee_id", selectedEmp.id)
          .eq("status", "active")
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (card) {
          setCardNumber(card.card_number);
          setValidUntil(card.valid_until || "2028-12-31");
        } else {
          setCardNumber(`CR80-${selectedEmp.employee_id || "7810"}`);
          setValidUntil("2028-12-31");
        }
      } catch (e) {
        console.warn("Card load error:", e);
      }
    };

    loadCardAndToken();
  }, [selectedEmp?.id]);

  // Token Issuance / Reissue RPC
  const handleIssueToken = async () => {
    if (!selectedEmp) return;
    setIssuing(true);
    setStatusMessage(null);

    try {
      const { data, error } = await supabase.rpc("issue_qr_token", {
        _employee_id: selectedEmp.id,
      });

      if (error) throw error;

      if (data?.raw_token) {
        setRawToken(data.raw_token);
        setStatusMessage(`New cryptographic 128-bit token issued for ${selectedEmp.full_name}.`);
      }
    } catch (err: unknown) {
      console.error("Failed to issue token:", err);
      setStatusMessage(`Issuance failed: ${(err as Error).message}`);
    } finally {
      setIssuing(false);
    }
  };

  // Compute public emergency QR token link
  const getEmployeeQrUrl = (emp: EmployeeOption, customToken?: string | null) => {
    const code =
      customToken ||
      (emp.id === selectedEmp?.id && rawToken ? rawToken : emp.employee_id || emp.id);

    // If running on localhost, use public GitHub Pages deployment so smartphone camera scans work immediately
    const isLocalhost =
      window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
    const baseUrl = isLocalhost
      ? "https://manish5476.github.io/EmployeeHealth/"
      : `${window.location.origin}${
          window.location.pathname.endsWith("/")
            ? window.location.pathname
            : window.location.pathname + "/"
        }`;

    return `${baseUrl}#/e/${code}`;
  };

  const activeQrTargetUrl = selectedEmp ? getEmployeeQrUrl(selectedEmp, rawToken) : "";

  // Bulk Selection Handlers
  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleSelectAll = () => {
    setSelectedIds(new Set(filteredEmployees.map((e) => e.id)));
  };

  const handleDeselectAll = () => {
    setSelectedIds(new Set());
  };

  // Filtered employees list
  const departments = Array.from(new Set(employees.map((e) => e.department).filter(Boolean)));

  const filteredEmployees = employees.filter((e) => {
    const matchesSearch =
      e.full_name.toLowerCase().includes(search.toLowerCase()) ||
      e.employee_id?.toLowerCase().includes(search.toLowerCase()) ||
      e.department?.toLowerCase().includes(search.toLowerCase()) ||
      e.designation?.toLowerCase().includes(search.toLowerCase());

    const matchesDept = departmentFilter === "all" || e.department === departmentFilter;

    return matchesSearch && matchesDept;
  });

  const selectedEmployeesList = employees.filter((e) => selectedIds.has(e.id));

  // Portrait Lanyard Badge Canvas Generator (54mm x 85.6mm -> 638 x 1012 px @ 300 DPI)
  const drawLanyardCardToCanvas = async (
    side: "front" | "back",
    emp: EmployeeOption,
    cardNum: string,
    validDate: string,
    dpi: 300 | 600,
  ): Promise<HTMLCanvasElement> => {
    const scale = dpi === 600 ? 2 : 1;
    const width = 638 * scale;
    const height = 1012 * scale;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Could not acquire 2D canvas context");

    // Bright Golden Amber Card Background
    ctx.fillStyle = "#F5A623";
    ctx.fillRect(0, 0, width, height);

    // Top Lanyard Punch Slot
    ctx.fillStyle = "rgba(15, 23, 42, 0.22)";
    ctx.beginPath();
    ctx.roundRect(width / 2 - 68 * scale, 26 * scale, 136 * scale, 22 * scale, 11 * scale);
    ctx.fill();
    ctx.strokeStyle = "rgba(0, 0, 0, 0.18)";
    ctx.lineWidth = 2 * scale;
    ctx.stroke();

    const drawDiagonalArrows = (x: number, y: number) => {
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 5 * scale;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      [0, 44 * scale].forEach((offset) => {
        const ax = x + offset;
        const ay = y;
        ctx.beginPath();
        ctx.moveTo(ax + 26 * scale, ay + 26 * scale);
        ctx.lineTo(ax, ay);
        ctx.moveTo(ax, ay + 18 * scale);
        ctx.lineTo(ax, ay);
        ctx.lineTo(ax + 18 * scale, ay);
        ctx.stroke();
      });
    };

    const yearText = (validDate || "2028").slice(0, 4);

    if (side === "front") {
      // Top White Rounded Card
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.roundRect(38 * scale, 78 * scale, width - 76 * scale, 470 * scale, 26 * scale);
      ctx.fill();

      // Year Circle Badge
      ctx.strokeStyle = "#0F172A";
      ctx.lineWidth = 3 * scale;
      ctx.beginPath();
      ctx.arc(96 * scale, 150 * scale, 30 * scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "#0F172A";
      ctx.font = `bold ${18 * scale}px sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText(yearText, 96 * scale, 156 * scale);
      ctx.textAlign = "left";

      // Blood Group Pill
      ctx.fillStyle = "#E11D48";
      ctx.beginPath();
      ctx.roundRect(140 * scale, 132 * scale, 72 * scale, 36 * scale, 18 * scale);
      ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      ctx.font = `bold ${18 * scale}px sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText(emp.blood_group || "O+", 176 * scale, 156 * scale);
      ctx.textAlign = "left";

      // Portrait Photo Placeholder (Top Right)
      ctx.fillStyle = "#E2E8F0";
      ctx.beginPath();
      ctx.roundRect(width - 280 * scale, 108 * scale, 212 * scale, 240 * scale, 20 * scale);
      ctx.fill();
      ctx.fillStyle = "#475569";
      ctx.font = `bold ${56 * scale}px sans-serif`;
      ctx.textAlign = "center";
      const initials = (emp.full_name || "EMP")
        .split(" ")
        .map((n) => n[0])
        .slice(0, 2)
        .join("")
        .toUpperCase();
      ctx.fillText(initials, width - 174 * scale, 244 * scale);
      ctx.textAlign = "left";

      // Bold Uppercase Name
      ctx.fillStyle = "#0F172A";
      ctx.font = `900 ${42 * scale}px sans-serif`;
      const nameParts = (emp.full_name || "EMPLOYEE").toUpperCase().split(" ");
      ctx.fillText(nameParts[0] || "", 66 * scale, 412 * scale, width - 132 * scale);
      if (nameParts.length > 1) {
        ctx.fillText(nameParts.slice(1).join(" "), 66 * scale, 462 * scale, width - 132 * scale);
      }
      ctx.fillStyle = "#64748B";
      ctx.font = `bold ${18 * scale}px sans-serif`;
      ctx.fillText(
        `${emp.designation || "Staff"} · ${emp.department || "General"}`.toUpperCase(),
        66 * scale,
        508 * scale,
        width - 132 * scale,
      );

      // Bottom-Left White Info Card
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.roundRect(38 * scale, 578 * scale, 310 * scale, 368 * scale, 24 * scale);
      ctx.fill();

      ctx.fillStyle = "#64748B";
      ctx.font = `bold ${16 * scale}px sans-serif`;
      ctx.fillText("ID Number:", 64 * scale, 634 * scale);
      ctx.fillStyle = "#0F172A";
      ctx.font = `bold ${22 * scale}px sans-serif`;
      ctx.fillText(emp.employee_id || cardNum, 64 * scale, 666 * scale, 260 * scale);

      ctx.fillStyle = "#64748B";
      ctx.font = `bold ${16 * scale}px sans-serif`;
      ctx.fillText("Mobile:", 64 * scale, 724 * scale);
      ctx.fillStyle = "#0F172A";
      ctx.font = `bold ${19 * scale}px sans-serif`;
      ctx.fillText(emp.phone || "Not listed", 64 * scale, 754 * scale, 260 * scale);

      ctx.fillStyle = "#64748B";
      ctx.font = `bold ${16 * scale}px sans-serif`;
      ctx.fillText("Office / DOB:", 64 * scale, 812 * scale);
      ctx.fillStyle = "#0F172A";
      ctx.font = `bold ${18 * scale}px sans-serif`;
      ctx.fillText(
        emp.office_phone || emp.date_of_birth || "Family Portal",
        64 * scale,
        842 * scale,
        260 * scale,
      );

      ctx.fillStyle = "#475569";
      ctx.font = `600 ${15 * scale}px monospace`;
      ctx.fillText(cardNum, 64 * scale, 912 * scale, 260 * scale);

      // Bottom-Right White QR Card
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.roundRect(374 * scale, 578 * scale, 226 * scale, 226 * scale, 24 * scale);
      ctx.fill();

      const qrCanvasElem = document.getElementById(`qr-canvas-${emp.id}`) as HTMLCanvasElement | null;
      if (qrCanvasElem) {
        ctx.drawImage(qrCanvasElem, 392 * scale, 596 * scale, 190 * scale, 190 * scale);
      }

      // Diagonal Arrows below QR
      drawDiagonalArrows(446 * scale, 858 * scale);
    } else {
      // BACK SIDE
      ctx.fillStyle = "#0F172A";
      ctx.font = `900 ${46 * scale}px sans-serif`;
      ctx.fillText("TERM AND", 50 * scale, 152 * scale);
      ctx.fillText("CONDITION", 50 * scale, 204 * scale);

      ctx.fillStyle = "#1E293B";
      ctx.font = `bold ${22 * scale}px sans-serif`;
      ctx.fillText("Emergency & Usage Guidelines", 50 * scale, 252 * scale);

      const bullets = [
        "Authorized staff health badge. Present at facility entry and clinical triage.",
        "Scan QR code for blood group, allergies & emergency SOS contacts.",
        "If found, return immediately to HR Operations. DPDP Act 2023 protected.",
      ];
      let by = 320 * scale;
      bullets.forEach((line) => {
        ctx.fillStyle = "#0F172A";
        ctx.beginPath();
        ctx.arc(62 * scale, by - 6 * scale, 8 * scale, 0, Math.PI * 2);
        ctx.fill();

        ctx.font = `600 ${19 * scale}px sans-serif`;
        const words = line.split(" ");
        let current = "";
        let lineY = by;
        words.forEach((w) => {
          const test = current ? `${current} ${w}` : w;
          if (ctx.measureText(test).width > width - 140 * scale) {
            ctx.fillText(current, 90 * scale, lineY);
            current = w;
            lineY += 28 * scale;
          } else {
            current = test;
          }
        });
        if (current) ctx.fillText(current, 90 * scale, lineY);
        by = lineY + 54 * scale;
      });

      // Year Circle + Arrows
      ctx.strokeStyle = "#0F172A";
      ctx.lineWidth = 3 * scale;
      ctx.beginPath();
      ctx.arc(96 * scale, 740 * scale, 34 * scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "#0F172A";
      ctx.font = `bold ${18 * scale}px sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText(yearText, 96 * scale, 746 * scale);
      ctx.textAlign = "left";

      drawDiagonalArrows(468 * scale, 726 * scale);

      // Bottom White Contact Pill
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.roundRect(38 * scale, 824 * scale, width - 76 * scale, 134 * scale, 24 * scale);
      ctx.fill();

      ctx.fillStyle = "#64748B";
      ctx.font = `bold ${16 * scale}px sans-serif`;
      ctx.fillText("Emergency SOS:", 66 * scale, 874 * scale);
      ctx.fillText("Office / Return:", 330 * scale, 874 * scale);

      ctx.fillStyle = "#0F172A";
      ctx.font = `bold ${20 * scale}px sans-serif`;
      ctx.fillText(emp.emergency_phone || "1800-123-456", 66 * scale, 912 * scale, 240 * scale);
      ctx.fillText(emp.office_phone || "HR Operations", 330 * scale, 912 * scale, 240 * scale);
    }

    return canvas;
  };

  // Canvas PNG Generator (Native 2D Canvas Drawing with CR80 Standard)
  const drawCardToCanvas = async (
    side: "front" | "back",
    emp: EmployeeOption,
    cardNum: string,
    validDate: string,
    dpi: 300 | 600,
    theme: "navy" | "slate" | "white",
    design: "classic" | "lanyard" = cardDesign,
  ): Promise<HTMLCanvasElement> => {
    if (design === "lanyard") {
      return drawLanyardCardToCanvas(side, emp, cardNum, validDate, dpi);
    }
    const scale = dpi === 600 ? 2 : 1;
    // Standard CR80 at 300 DPI = 1012 x 638 px
    const width = 1012 * scale;
    const height = 638 * scale;

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Could not acquire 2D canvas context");

    // Background Styling
    if (theme === "navy") {
      const grad = ctx.createLinearGradient(0, 0, width, height);
      grad.addColorStop(0, "#081325");
      grad.addColorStop(0.5, "#0F264A");
      grad.addColorStop(1, "#0B192C");
      ctx.fillStyle = grad;
    } else if (theme === "slate") {
      const grad = ctx.createLinearGradient(0, 0, width, height);
      grad.addColorStop(0, "#0F172A");
      grad.addColorStop(1, "#1E293B");
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = "#FFFFFF";
    }
    ctx.fillRect(0, 0, width, height);

    // Subtle Anti-Counterfeit Guilloche Grid Lines
    ctx.strokeStyle = theme === "white" ? "rgba(0,0,0,0.03)" : "rgba(255,255,255,0.04)";
    ctx.lineWidth = 1 * scale;
    for (let x = 0; x < width; x += 30 * scale) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 0; y < height; y += 30 * scale) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    // Outer Precision Perimeter Border
    ctx.strokeStyle =
      theme === "navy"
        ? "rgba(59, 130, 246, 0.4)"
        : theme === "slate"
          ? "rgba(100, 116, 139, 0.4)"
          : "rgba(203, 213, 225, 0.8)";
    ctx.lineWidth = 4 * scale;
    ctx.strokeRect(12 * scale, 12 * scale, width - 24 * scale, height - 24 * scale);

    if (side === "front") {
      // FRONT SIDE DRAWING
      // 1. Top Header Accent Banner
      ctx.fillStyle = theme === "white" ? "#F1F5F9" : "rgba(255, 255, 255, 0.05)";
      ctx.fillRect(16 * scale, 16 * scale, width - 32 * scale, 84 * scale);

      // Brand Logo & Title
      let titleOffsetX = 45 * scale;
      if (orgLogoDataUrl) {
        try {
          const logoImg = await new Promise<HTMLImageElement>((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = reject;
            img.src = orgLogoDataUrl;
          });
          ctx.fillStyle = "#FFFFFF";
          ctx.beginPath();
          ctx.roundRect(45 * scale, 28 * scale, 56 * scale, 56 * scale, 10 * scale);
          ctx.fill();
          ctx.drawImage(logoImg, 49 * scale, 32 * scale, 48 * scale, 48 * scale);
          titleOffsetX = 114 * scale;
        } catch {
          // ignore invalid image
        }
      }

      ctx.fillStyle = theme === "white" ? "#0F172A" : "#FFFFFF";
      ctx.font = `bold ${28 * scale}px sans-serif`;
      ctx.fillText((orgName || "FAMILY HEALTH SYSTEM").toUpperCase(), titleOffsetX, 62 * scale, 650 * scale);

      ctx.fillStyle = theme === "white" ? "#2563EB" : "#38BDF8";
      ctx.font = `bold ${14 * scale}px sans-serif`;
      ctx.fillText("CR80 IDENTITY · ISO/IEC 7810 ID-1 COMPLIANT", titleOffsetX, 86 * scale);

      // Blood Group Pill (Top Right)
      const bloodPillW = 160 * scale;
      const bloodPillH = 54 * scale;
      const bloodPillX = width - bloodPillW - 35 * scale;
      const bloodPillY = 32 * scale;

      ctx.fillStyle = "#E11D48"; // Medical Ruby
      ctx.beginPath();
      ctx.roundRect(bloodPillX, bloodPillY, bloodPillW, bloodPillH, 12 * scale);
      ctx.fill();

      ctx.fillStyle = "#FFFFFF";
      ctx.font = `bold ${13 * scale}px sans-serif`;
      ctx.fillText("BLOOD TYPE", bloodPillX + 16 * scale, bloodPillY + 22 * scale);
      ctx.font = `bold ${26 * scale}px sans-serif`;
      ctx.fillText(emp.blood_group || "O+", bloodPillX + 16 * scale, bloodPillY + 46 * scale);

      // 2. Smart EMV Microchip Graphic
      const chipX = 45 * scale;
      const chipY = 125 * scale;
      const chipW = 84 * scale;
      const chipH = 68 * scale;

      const chipGrad = ctx.createLinearGradient(chipX, chipY, chipX + chipW, chipY + chipH);
      chipGrad.addColorStop(0, "#FDE68A");
      chipGrad.addColorStop(0.5, "#F59E0B");
      chipGrad.addColorStop(1, "#D97706");
      ctx.fillStyle = chipGrad;
      ctx.beginPath();
      ctx.roundRect(chipX, chipY, chipW, chipH, 8 * scale);
      ctx.fill();

      ctx.strokeStyle = "rgba(180, 83, 9, 0.6)";
      ctx.lineWidth = 1.5 * scale;
      ctx.beginPath();
      ctx.moveTo(chipX, chipY + chipH * 0.5);
      ctx.lineTo(chipX + chipW, chipY + chipH * 0.5);
      ctx.moveTo(chipX + chipW * 0.35, chipY);
      ctx.lineTo(chipX + chipW * 0.35, chipY + chipH);
      ctx.moveTo(chipX + chipW * 0.65, chipY);
      ctx.lineTo(chipX + chipW * 0.65, chipY + chipH);
      ctx.stroke();

      // Contactless Waveform Icon (right of chip)
      ctx.strokeStyle = theme === "white" ? "#64748B" : "#94A3B8";
      ctx.lineWidth = 2 * scale;
      for (let i = 1; i <= 3; i++) {
        ctx.beginPath();
        ctx.arc(chipX + chipW + 20 * scale, chipY + chipH * 0.5, (10 + i * 8) * scale, -0.6, 0.6);
        ctx.stroke();
      }

      // 3. Employee Photo Silhouette Frame
      const photoX = 45 * scale;
      const photoY = 220 * scale;
      const photoW = 160 * scale;
      const photoH = 200 * scale;

      ctx.fillStyle = theme === "white" ? "#E2E8F0" : "#1E293B";
      ctx.beginPath();
      ctx.roundRect(photoX, photoY, photoW, photoH, 14 * scale);
      ctx.fill();
      ctx.strokeStyle = theme === "white" ? "#CBD5E1" : "rgba(255, 255, 255, 0.2)";
      ctx.lineWidth = 2 * scale;
      ctx.stroke();

      ctx.fillStyle = theme === "white" ? "#64748B" : "#94A3B8";
      ctx.font = `bold ${16 * scale}px sans-serif`;
      ctx.fillText("SECURE", photoX + 46 * scale, photoY + 95 * scale);
      ctx.fillText("PHOTO", photoX + 48 * scale, photoY + 120 * scale);

      // Verified Badge on Photo
      ctx.fillStyle = "#10B981";
      ctx.beginPath();
      ctx.arc(
        photoX + photoW - 14 * scale,
        photoY + photoH - 14 * scale,
        12 * scale,
        0,
        Math.PI * 2,
      );
      ctx.fill();

      // 4. Employee Information Details
      const textX = 235 * scale;
      ctx.fillStyle = theme === "white" ? "#0F172A" : "#FFFFFF";
      ctx.font = `bold ${34 * scale}px sans-serif`;
      ctx.fillText(emp.full_name || "Employee Name", textX, 260 * scale);

      ctx.fillStyle = theme === "white" ? "#2563EB" : "#38BDF8";
      ctx.font = `bold ${22 * scale}px sans-serif`;
      ctx.fillText(
        `${emp.designation || "Staff"} · ${emp.department || "Operations"}`,
        textX,
        305 * scale,
      );

      ctx.fillStyle = theme === "white" ? "#475569" : "#CBD5E1";
      ctx.font = `${20 * scale}px monospace`;
      ctx.fillText(`EMP ID: ${emp.employee_id || "EMP-0000"}`, textX, 355 * scale);
      ctx.fillText(`CARD NO: ${cardNum}`, textX, 395 * scale);

      // 5. Bottom Security Hologram Strip & Footer
      const footerY = height - 70 * scale;
      ctx.fillStyle = theme === "white" ? "#F8FAFC" : "rgba(255, 255, 255, 0.05)";
      ctx.fillRect(16 * scale, footerY, width - 32 * scale, 54 * scale);

      ctx.fillStyle = theme === "white" ? "#64748B" : "#94A3B8";
      ctx.font = `${16 * scale}px monospace`;
      ctx.fillText(`VALID THRU: ${validDate}`, 45 * scale, footerY + 34 * scale);
      ctx.fillText("ISSUED BY FAMILY SECURITY", width - 340 * scale, footerY + 34 * scale);
    } else {
      // BACK SIDE DRAWING
      // 1. Top Full Magnetic Stripe
      ctx.fillStyle = "#0A0A0A";
      ctx.fillRect(0, 30 * scale, width, 80 * scale);

      // 2. White Signature Panel with Security Hatch
      const sigX = 40 * scale;
      const sigY = 135 * scale;
      const sigW = width - 80 * scale;
      const sigH = 50 * scale;

      ctx.fillStyle = "#F1F5F9";
      ctx.fillRect(sigX, sigY, sigW, sigH);

      ctx.fillStyle = "#64748B";
      ctx.font = `italic ${14 * scale}px sans-serif`;
      ctx.fillText(
        "AUTHORIZED SIGNATURE · NOT VALID UNLESS SIGNED",
        sigX + 16 * scale,
        sigY + 32 * scale,
      );

      ctx.fillStyle = "#0F172A";
      ctx.font = `bold ${16 * scale}px monospace`;
      ctx.fillText(`SEC-ID: ${emp.employee_id}`, sigX + sigW - 190 * scale, sigY + 32 * scale);

      // 3. QR Code Area (Render real QR Canvas directly)
      const qrBoxX = 45 * scale;
      const qrBoxY = 210 * scale;
      const qrBoxSize = 220 * scale;

      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.roundRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 14 * scale);
      ctx.fill();

      // Look up cached QR canvas from DOM
      const qrCanvasElem = document.getElementById(
        `qr-canvas-${emp.id}`,
      ) as HTMLCanvasElement | null;
      if (qrCanvasElem) {
        ctx.drawImage(
          qrCanvasElem,
          qrBoxX + 10 * scale,
          qrBoxY + 10 * scale,
          qrBoxSize - 20 * scale,
          qrBoxSize - 20 * scale,
        );
      }

      // 4. Emergency Medical Instructions (Right of QR Code)
      const infoX = 295 * scale;
      ctx.fillStyle = theme === "white" ? "#E11D48" : "#FB7185";
      ctx.font = `bold ${22 * scale}px sans-serif`;
      ctx.fillText("EMERGENCY MEDICAL SCAN PROTOCOL", infoX, 245 * scale);

      ctx.fillStyle = theme === "white" ? "#1E293B" : "#F8FAFC";
      ctx.font = `${17 * scale}px sans-serif`;
      ctx.fillText(
        "Scan QR code above with any mobile camera for immediate emergency triage.",
        infoX,
        285 * scale,
      );
      ctx.fillText(
        "Instant zero-knowledge access to Blood Group, Allergies, and Primary Contacts.",
        infoX,
        315 * scale,
      );

      ctx.fillStyle = theme === "white" ? "#2563EB" : "#38BDF8";
      ctx.font = `bold ${18 * scale}px sans-serif`;
      ctx.fillText("24/7 HELPLINE: 1800-123-456  ·  TOLL-FREE", infoX, 360 * scale);

      // 5. Legal DPDP Act Compliance & Return Guarantee Notice
      ctx.fillStyle = theme === "white" ? "#64748B" : "#94A3B8";
      ctx.font = `${14 * scale}px sans-serif`;
      ctx.fillText(
        "Protected under the Digital Personal Data Protection Act 2023.",
        infoX,
        400 * scale,
      );
      ctx.fillText(
        "Property of issuing organization. If found, please return to any HR department.",
        45 * scale,
        height - 45 * scale,
      );
      ctx.fillText("Return postage guaranteed.", width - 230 * scale, height - 45 * scale);
    }

    return canvas;
  };

  // Single PNG Export Handler
  const handleSingleExportPng = async (side: "front" | "back") => {
    if (!selectedEmp) return;
    try {
      const canvas = await drawCardToCanvas(
        side,
        selectedEmp,
        cardNumber,
        validUntil,
        dpiOption,
        cardTheme,
      );
      const link = document.createElement("a");
      link.download = `IDCard_${selectedEmp.employee_id || "EMP"}_${side}_${dpiOption}DPI.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
    } catch (e) {
      console.error("Failed to export card:", e);
      alert("Failed to export card. Please try again.");
    }
  };

  // Convert Canvas PNG to Uint8Array for zero-dependency ZIP archive building
  const canvasToUint8Array = (canvas: HTMLCanvasElement): Uint8Array => {
    const dataUrl = canvas.toDataURL("image/png");
    const base64 = dataUrl.split(",")[1];
    const binaryStr = atob(base64);
    const len = binaryStr.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryStr.charCodeAt(i);
    }
    return bytes;
  };

  // Reusable Combined Master Canvas Generator (Side-by-Side Front and Back with Cutting Guide)
  const drawCombinedCardToCanvas = async (
    emp: EmployeeOption,
    dpi: 300 | 600,
    theme: "navy" | "slate" | "white",
    design: "classic" | "lanyard" = cardDesign,
  ): Promise<HTMLCanvasElement> => {
    const scale = dpi === 600 ? 2 : 1;
    const margin = 40 * scale;
    const headerH = 90 * scale;
    const footerH = 60 * scale;

    // Draw individual front and back cards
    const frontCanvas = await drawCardToCanvas(
      "front",
      emp,
      emp.card_number || `CR80-${emp.employee_id}`,
      emp.valid_until || "2028-12-31",
      dpi,
      theme,
      design,
    );
    const backCanvas = await drawCardToCanvas(
      "back",
      emp,
      emp.card_number || `CR80-${emp.employee_id}`,
      emp.valid_until || "2028-12-31",
      dpi,
      theme,
      design,
    );

    const cardW = frontCanvas.width;
    const cardH = frontCanvas.height;

    const combinedW = cardW * 2 + margin * 3;
    const combinedH = cardH + headerH + footerH + margin * 2;

    const master = document.createElement("canvas");
    master.width = combinedW;
    master.height = combinedH;
    const ctx = master.getContext("2d");
    if (!ctx) throw new Error("Could not acquire master canvas context");

    // Master background
    ctx.fillStyle = theme === "white" ? "#F8FAFC" : "#0B1120";
    ctx.fillRect(0, 0, combinedW, combinedH);

    // Top Master Header
    ctx.fillStyle = theme === "white" ? "#0F172A" : "#FFFFFF";
    ctx.font = `bold ${24 * scale}px sans-serif`;
    ctx.fillText(
      "FAMILY CR80 COMPLETE ID CARD · PHYSICAL SPECIFICATION (85.60 × 53.98 MM)",
      margin,
      45 * scale,
    );

    ctx.fillStyle = theme === "white" ? "#2563EB" : "#38BDF8";
    ctx.font = `bold ${16 * scale}px sans-serif`;
    ctx.fillText(
      `EMPLOYEE: ${emp.full_name}   ·   ID: ${emp.employee_id}   ·   BLOOD TYPE: ${emp.blood_group || "O+"}   ·   DEPT: ${emp.department}`,
      margin,
      75 * scale,
    );

    // Draw Front Card (Left)
    const frontX = margin;
    const cardY = headerH + margin;
    ctx.drawImage(frontCanvas, frontX, cardY, cardW, cardH);

    // Label below Front Card
    ctx.fillStyle = theme === "white" ? "#64748B" : "#94A3B8";
    ctx.font = `bold ${14 * scale}px monospace`;
    ctx.fillText(
      "▲ CR80 FRONT SIDE (EMV MICROCHIP & VERIFIED SEAL)",
      frontX,
      cardY + cardH + 28 * scale,
    );

    // Center Cutting Dotted Line & Scissor Mark
    const cutX = margin * 2 + cardW - margin * 0.5;
    ctx.strokeStyle = "rgba(148, 163, 184, 0.6)";
    ctx.lineWidth = 2 * scale;
    ctx.setLineDash([8 * scale, 6 * scale]);
    ctx.beginPath();
    ctx.moveTo(cutX, headerH);
    ctx.lineTo(cutX, cardY + cardH + 35 * scale);
    ctx.stroke();
    ctx.setLineDash([]); // reset line dash

    ctx.fillStyle = theme === "white" ? "#64748B" : "#94A3B8";
    ctx.font = `bold ${12 * scale}px monospace`;
    ctx.fillText("✁ CUT OR FOLD HERE", cutX - 60 * scale, headerH - 8 * scale);

    // Draw Back Card (Right)
    const backX = margin * 2 + cardW;
    ctx.drawImage(backCanvas, backX, cardY, cardW, cardH);

    // Label below Back Card
    ctx.fillText(
      "▲ CR80 BACK SIDE (UNIQUE EMERGENCY QR EMBEDDED)",
      backX,
      cardY + cardH + 28 * scale,
    );

    // Bottom Master Footer
    const qrLink = getEmployeeQrUrl(emp);
    const footerY = combinedH - 24 * scale;
    ctx.fillStyle = theme === "white" ? "#475569" : "#CBD5E1";
    ctx.font = `${13 * scale}px monospace`;
    ctx.fillText(`EMBEDDED EMERGENCY QR REDIRECT: ${qrLink}`, margin, footerY);
    ctx.fillText(
      "DPDP ACT 2023 COMPLIANT · READY FOR DUPLEX PRINT / LAMINATION",
      combinedW - 550 * scale,
      footerY,
    );

    return master;
  };

  // Combined Single-Image PNG Export (Both Front & Back on 1 high-res image with cutting guidelines)
  const handleDownloadCombinedCardPng = async (emp: EmployeeOption | null) => {
    if (!emp) return;
    try {
      const master = await drawCombinedCardToCanvas(emp, dpiOption, cardTheme);
      const link = document.createElement("a");
      link.download = `IDCard_${emp.employee_id || "EMP"}_Complete_Front_and_Back_${dpiOption}DPI.png`;
      link.href = master.toDataURL("image/png");
      link.click();
      setStatusMessage(`Downloaded complete combined front & back card for ${emp.full_name}!`);
    } catch (err) {
      console.error("Combined export failed:", err);
      alert("Failed to export combined card image. Please try again.");
    }
  };

  // Download both front and back PNG files sequentially in 1 single click
  const handleDownloadBothFiles = async (emp: EmployeeOption | null) => {
    if (!emp) return;
    try {
      await handleSingleExportPng("front");
      await new Promise((res) => setTimeout(res, 250));
      await handleSingleExportPng("back");
      setStatusMessage(`Downloaded both front and back files for ${emp.full_name}!`);
    } catch (e) {
      console.error("Download both failed:", e);
    }
  };

  // Bulk ZIP Package Export (Packages all selected employee cards into 1 single ZIP file with 1 save prompt)
  const handleBulkDownloadZip = async () => {
    if (selectedEmployeesList.length === 0) {
      alert("Please select at least one employee for bulk export.");
      return;
    }

    setBulkExporting(true);
    setShowBulkModal(true);

    try {
      const zip = new SimpleZipBuilder();
      const total = selectedEmployeesList.length;
      let count = 0;

      for (const emp of selectedEmployeesList) {
        count++;
        const safeName = (emp.full_name || "Employee").replace(/[^a-zA-Z0-9_-]/g, "_");
        const empId = emp.employee_id || "EMP";

        setBulkProgress({
          current: count,
          total: total,
          empName: `${emp.full_name} (${empId})`,
        });

        if (bulkZipFormat === "combined") {
          const masterCanvas = await drawCombinedCardToCanvas(emp, dpiOption, cardTheme);
          zip.addFile(`${empId}_${safeName}_Complete_Card.png`, canvasToUint8Array(masterCanvas));
        } else if (bulkZipFormat === "separate") {
          const front = await drawCardToCanvas(
            "front",
            emp,
            emp.card_number || `CR80-${emp.employee_id}`,
            emp.valid_until || "2028-12-31",
            dpiOption,
            cardTheme,
          );
          zip.addFile(`${empId}_${safeName}_Front.png`, canvasToUint8Array(front));

          const back = await drawCardToCanvas(
            "back",
            emp,
            emp.card_number || `CR80-${emp.employee_id}`,
            emp.valid_until || "2028-12-31",
            dpiOption,
            cardTheme,
          );
          zip.addFile(`${empId}_${safeName}_Back.png`, canvasToUint8Array(back));
        } else if (bulkZipFormat === "fronts") {
          const front = await drawCardToCanvas(
            "front",
            emp,
            emp.card_number || `CR80-${emp.employee_id}`,
            emp.valid_until || "2028-12-31",
            dpiOption,
            cardTheme,
          );
          zip.addFile(`${empId}_${safeName}_Front.png`, canvasToUint8Array(front));
        } else if (bulkZipFormat === "backs") {
          const back = await drawCardToCanvas(
            "back",
            emp,
            emp.card_number || `CR80-${emp.employee_id}`,
            emp.valid_until || "2028-12-31",
            dpiOption,
            cardTheme,
          );
          zip.addFile(`${empId}_${safeName}_Back.png`, canvasToUint8Array(back));
        }

        // Brief yield for browser UI responsiveness
        await new Promise((r) => setTimeout(r, 20));
      }

      setBulkProgress({
        current: total,
        total: total,
        empName: "Compiling ZIP archive...",
      });

      const zipBlob = zip.buildBlob();
      const link = document.createElement("a");
      link.download = `Family_ID_Cards_${selectedEmployeesList.length}_Employees_${dpiOption}DPI.zip`;
      link.href = URL.createObjectURL(zipBlob);
      link.click();
      URL.revokeObjectURL(link.href);

      setStatusMessage(
        `✅ Successfully packaged and downloaded all ${selectedEmployeesList.length} employee ID cards into a single ZIP file!`,
      );
    } catch (err) {
      console.error("Bulk ZIP export error:", err);
      alert("Failed to build ZIP archive. Please check console.");
    } finally {
      setBulkExporting(false);
      setTimeout(() => {
        setShowBulkModal(false);
        setBulkProgress(null);
      }, 1200);
    }
  };

  // Bulk PNG Export Handler (Sequentially generates and downloads all selected employee cards)
  const handleBulkExportPng = async () => {
    if (selectedEmployeesList.length === 0) {
      alert("Please select at least one employee for bulk export.");
      return;
    }

    setBulkExporting(true);
    setShowBulkModal(true);

    const sides: ("front" | "back")[] =
      bulkSideChoice === "both" ? ["front", "back"] : [bulkSideChoice];
    const totalOps = selectedEmployeesList.length * sides.length;
    let completedOps = 0;

    try {
      for (const emp of selectedEmployeesList) {
        for (const side of sides) {
          completedOps++;
          setBulkProgress({
            current: completedOps,
            total: totalOps,
            empName: `${emp.full_name} (${side.toUpperCase()})`,
          });

          const canvas = await drawCardToCanvas(
            side,
            emp,
            emp.card_number || `CR80-${emp.employee_id}`,
            emp.valid_until || "2028-12-31",
            dpiOption,
            cardTheme,
          );

          const link = document.createElement("a");
          link.download = `IDCard_${emp.employee_id}_${side}_${dpiOption}DPI.png`;
          link.href = canvas.toDataURL("image/png");
          link.click();

          // Small 250ms timeout between downloads to prevent browser download queue throttling
          await new Promise((r) => setTimeout(r, 250));
        }
      }

      setStatusMessage(`Successfully bulk-downloaded ${totalOps} card PNG images!`);
    } catch (err) {
      console.error("Bulk export error:", err);
      alert("Error occurred during bulk export. See console for details.");
    } finally {
      setBulkExporting(false);
      setTimeout(() => {
        setShowBulkModal(false);
        setBulkProgress(null);
      }, 1500);
    }
  };

  // Print Mode Trigger (Prepares 10-up layout and triggers native print dialog)
  const handleTriggerPrint = (mode: "single" | "10up-fronts" | "10up-backs" | "10up-both") => {
    setPrintMode(mode);
    setTimeout(() => {
      window.print();
    }, 300);
  };

  // Chunk selected employees into batches of 10 for standard A4 sheets
  const chunkedEmployees: EmployeeOption[][] = [];
  for (let i = 0; i < selectedEmployeesList.length; i += 10) {
    chunkedEmployees.push(selectedEmployeesList.slice(i, i + 10));
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Hidden QR Canvases for Instantaneous Native Canvas Export */}
      <div id="studio-interactive-ui" className="space-y-6">
      <div className="sr-only pointer-events-none" aria-hidden="true">
        {employees.map((emp) => (
          <QRCodeCanvas
            key={emp.id}
            id={`qr-canvas-${emp.id}`}
            value={getEmployeeQrUrl(emp)}
            size={256}
            level="Q"
            includeMargin={false}
          />
        ))}
      </div>

      {/* Top Header & Overview */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-4 border-b border-[var(--app-border)]">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold text-[var(--app-text)] tracking-tight flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-xl bg-[var(--app-accent-soft)] flex items-center justify-center text-[var(--app-accent-text)] shrink-0">
              <CreditCard className="h-4 w-4" />
            </div>
            <span className="truncate">CR80 Health ID Studio</span>
          </h1>
          <p className="text-[var(--app-text-muted)] text-xs sm:text-sm mt-1">
            Physical CR80 (85.6 × 54 mm) card production, 3D flip inspection, and 10-Up A4 print
            sheets.
          </p>
        </div>

        {/* Global Studio Action Toolbar */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* DPI Resolution Selector */}
          <div className="flex items-center rounded-xl border border-[var(--app-border)] p-0.5 bg-[var(--app-surface)] text-xs">
            <button
              onClick={() => setDpiOption(300)}
              className={`px-2.5 py-1.5 rounded-lg font-medium transition-colors ${
                dpiOption === 300
                  ? "bg-[var(--app-surface-2)] text-[var(--app-text)] shadow-2xs font-semibold"
                  : "text-[var(--app-text-muted)] hover:text-[var(--app-text)]"
              }`}
            >
              300 DPI
            </button>
            <button
              onClick={() => setDpiOption(600)}
              className={`px-2.5 py-1.5 rounded-lg font-medium transition-colors ${
                dpiOption === 600
                  ? "bg-[var(--app-surface-2)] text-[var(--app-text)] shadow-2xs font-semibold"
                  : "text-[var(--app-text-muted)] hover:text-[var(--app-text)]"
              }`}
            >
              600 DPI
            </button>
          </div>

          {/* Quick Print Single / 10-Up Menu */}
          <Button
            variant="outline"
            onClick={() => handleTriggerPrint("single")}
            className="border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-text)] text-xs h-9 flex items-center gap-1.5 font-medium rounded-xl"
          >
            <Printer className="h-3.5 w-3.5 text-[var(--app-text-muted)]" /> Print Single
          </Button>

          <Button
            onClick={() => handleTriggerPrint("10up-both")}
            className="bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white text-xs h-9 flex items-center gap-1.5 rounded-xl shadow-xs font-medium"
          >
            <Layers className="h-3.5 w-3.5" /> Print Front + Back Sheet
          </Button>
        </div>
      </div>

      {/* Mobile Segments Tab (< md screens for native app experience) */}
      <div className="md:hidden flex flex-row gap-1 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl">
        <button
          onClick={() => setMobileTab("preview")}
          className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
            mobileTab === "preview"
              ? "bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm"
              : "text-slate-600 dark:text-slate-400"
          }`}
        >
          <Eye className="h-4 w-4" /> 3D Preview
        </button>
        <button
          onClick={() => setMobileTab("directory")}
          className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
            mobileTab === "directory"
              ? "bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm"
              : "text-slate-600 dark:text-slate-400"
          }`}
        >
          <User className="h-4 w-4" /> Select ({selectedIds.size})
        </button>
        <button
          onClick={() => setMobileTab("bulk")}
          className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
            mobileTab === "bulk"
              ? "bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm"
              : "text-slate-600 dark:text-slate-400"
          }`}
        >
          <FileDown className="h-4 w-4" /> Bulk Export
        </button>
      </div>

      {/* Global Status Banner */}
      {statusMessage && (
        <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 text-blue-900 dark:text-blue-200 text-sm font-medium flex items-center justify-between gap-2 animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-blue-600 dark:text-blue-400 flex-shrink-0" />
            <span>{statusMessage}</span>
          </div>
          <button
            onClick={() => setStatusMessage(null)}
            className="text-slate-400 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Main Studio 3-Column / Responsive Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Column 1: Searchable Employee Directory & Multi-Select Checkboxes (Desktop: col-span-4) */}
        <div
          className={`lg:col-span-4 space-y-4 ${
            mobileTab !== "directory" ? "hidden md:block" : "block"
          }`}
        >
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <User className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                Employee Multi-Selection
              </h2>
              <Badge variant="outline" className="text-xs font-mono">
                {selectedIds.size} of {employees.length} selected
              </Badge>
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className="h-4 w-4 absolute left-3 top-3.5 text-slate-400" />
              <Input
                placeholder="Filter by name, ID, department..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 min-h-[40px] text-xs bg-slate-50 dark:bg-slate-800/50"
              />
            </div>

            {/* Department Quick Filter */}
            {departments.length > 1 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
                <button
                  onClick={() => setDepartmentFilter("all")}
                  className={`px-2.5 py-1 rounded-lg transition-colors whitespace-nowrap ${
                    departmentFilter === "all"
                      ? "bg-[var(--app-accent)] text-white font-medium"
                      : "bg-[var(--app-surface-2)] text-[var(--app-text-muted)] hover:text-[var(--app-text)]"
                  }`}
                >
                  All Depts
                </button>
                {departments.map((d) => (
                  <button
                    key={d}
                    onClick={() => setDepartmentFilter(d)}
                    className={`px-2.5 py-1 rounded-lg transition-colors whitespace-nowrap ${
                      departmentFilter === d
                        ? "bg-[var(--app-accent)] text-white font-medium"
                        : "bg-[var(--app-surface-2)] text-[var(--app-text-muted)] hover:text-[var(--app-text)]"
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            )}

            {/* Bulk Selection Quick Toggles */}
            <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500">
              <button
                onClick={handleSelectAll}
                className="text-blue-600 dark:text-blue-400 hover:underline font-medium"
              >
                Select All ({filteredEmployees.length})
              </button>
              <button
                onClick={handleDeselectAll}
                className="text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
              >
                Clear Selection
              </button>
            </div>

            {/* Employee Checkbox List */}
            <div className="max-h-[380px] overflow-y-auto space-y-1.5 pr-1 divide-y divide-slate-100 dark:divide-slate-800">
              {loading && (
                <div className="py-8 text-center text-slate-400 dark:text-slate-500 text-sm">
                  <div className="animate-spin h-6 w-6 border-2 border-blue-600 border-t-transparent rounded-full mx-auto mb-2" />
                  Loading employees…
                </div>
              )}
              {!loading && filteredEmployees.length === 0 && (
                <div className="py-8 text-center space-y-2">
                  <User className="h-10 w-10 text-slate-300 dark:text-slate-600 mx-auto" />
                  <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                    No employees found
                  </p>
                  <p className="text-xs text-slate-400 dark:text-slate-500 leading-snug">
                    Go to <strong>Employees</strong> → <strong>Add Employee</strong> to create staff
                    records first.
                  </p>
                </div>
              )}
              {!loading &&
                filteredEmployees.map((emp) => {
                  const isCurrent = selectedEmp?.id === emp.id;
                  const isChecked = selectedIds.has(emp.id);

                  return (
                    <div
                      key={emp.id}
                      className={`pt-1.5 flex items-center justify-between p-2.5 rounded-xl transition-colors ${
                        isCurrent
                          ? "bg-[var(--app-accent-soft)] border border-[var(--app-accent)]/40"
                          : "hover:bg-[var(--app-surface-2)]"
                      }`}
                    >
                      {/* Checkbox for bulk actions */}
                      <div className="flex items-center gap-2.5 flex-1 min-w-0">
                        <button
                          onClick={() => handleToggleSelect(emp.id)}
                          className="text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 flex-shrink-0"
                          aria-label={`Select ${emp.full_name} for bulk download`}
                        >
                          {isChecked ? (
                            <CheckSquare className="h-4 w-4 text-[var(--app-accent)]" />
                          ) : (
                            <Square className="h-4 w-4 text-slate-300 dark:text-slate-600" />
                          )}
                        </button>

                        {/* Clickable name to preview individually */}
                        <button
                          onClick={() => {
                            setSelectedEmp(emp);
                            setRawToken(null);
                            setIsFlipped(false);
                            if (mobileTab === "directory") setMobileTab("preview");
                          }}
                          className="text-left flex-1 min-w-0 flex items-center gap-2.5"
                        >
                          <div className="h-8 w-8 rounded-full bg-[var(--app-accent-soft)] border border-[var(--app-border)] text-[var(--app-accent-text)] font-bold text-[11px] flex items-center justify-center shrink-0">
                            {emp.full_name
                              .split(" ")
                              .map((n) => n[0])
                              .slice(0, 2)
                              .join("")
                              .toUpperCase()}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-[var(--app-text)] truncate flex items-center gap-1.5">
                              <span>{emp.full_name}</span>
                              {isCurrent && (
                                <Badge className="bg-[var(--app-accent)] text-white text-[9px] px-1.5 py-0 font-medium">
                                  Viewing
                                </Badge>
                              )}
                            </div>
                            <div className="text-[11px] text-[var(--app-text-muted)] font-mono truncate">
                              {emp.employee_id} · {emp.department}
                            </div>
                          </div>
                        </button>
                      </div>

                      {/* Blood Group Pill */}
                      <Badge
                        variant="outline"
                        className="text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-900 text-[10px] ml-2 flex-shrink-0"
                      >
                        {emp.blood_group || "O+"}
                      </Badge>
                    </div>
                  );
                })}
            </div>
          </div>

          {/* Cryptographic Reissue Actions */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <RefreshCw className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              Cryptographic QR Token
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Generates a new 128-bit pgcrypto entropy token for{" "}
              {selectedEmp?.full_name || "selected employee"} and revokes any prior physical card.
            </p>

            <Button
              onClick={handleIssueToken}
              disabled={!selectedEmp || issuing}
              className="w-full bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white min-h-[38px] text-xs font-medium flex items-center justify-center gap-2 rounded-xl shadow-xs"
            >
              <RefreshCw className={`h-4 w-4 ${issuing ? "animate-spin" : ""}`} />
              <span>{rawToken ? "Reissue & Invalidate Token" : "Issue New QR Card Token"}</span>
            </Button>

            {rawToken && (
              <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-xl text-xs space-y-1">
                <span className="font-bold text-amber-900 dark:text-amber-200 block">
                  Raw 128-bit Entropy Token (Shown ONCE):
                </span>
                <span className="font-mono text-amber-800 dark:text-amber-300 break-all select-all text-[11px]">
                  {rawToken}
                </span>
              </div>
            )}
          </div>

          {/* Organization Branding Card (Logo & Name for ID Cards) */}
          <div className="bg-[var(--app-surface)] rounded-2xl border border-[var(--app-border)] p-4 shadow-2xs space-y-3">
            <h2 className="text-xs font-semibold text-[var(--app-text)] uppercase tracking-wider flex items-center gap-2">
              <Building className="h-3.5 w-3.5 text-[var(--app-accent)]" />
              Organization Branding
            </h2>
            <div className="space-y-2.5">
              <div>
                <label className="text-[11px] font-medium text-[var(--app-text-muted)] block mb-1">
                  Company / Organization Name
                </label>
                <input
                  type="text"
                  value={orgName}
                  onChange={(e) => handleOrgNameChange(e.target.value)}
                  placeholder="e.g., Acme Corp Health ID"
                  className="w-full h-9 px-3 text-xs rounded-xl border border-[var(--app-border)] bg-[var(--app-surface-2)] text-[var(--app-text)] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent)]/30"
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {orgLogoDataUrl ? (
                    <img
                      src={orgLogoDataUrl}
                      alt="Company logo"
                      className="h-9 w-9 rounded-lg object-contain bg-white border border-[var(--app-border)] p-0.5 shrink-0"
                    />
                  ) : (
                    <div className="h-9 w-9 rounded-lg bg-[var(--app-surface-2)] border border-[var(--app-border)] flex items-center justify-center text-[var(--app-text-muted)] shrink-0">
                      <Building className="h-4 w-4" />
                    </div>
                  )}
                  <span className="text-[11px] text-[var(--app-text-muted)] truncate">
                    {orgLogoDataUrl ? "Custom logo active" : "No logo uploaded"}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <label className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--app-surface-2)] hover:bg-[var(--app-border)]/50 border border-[var(--app-border)] text-[11px] font-medium text-[var(--app-text)]">
                    <Upload className="h-3 w-3 text-[var(--app-accent)]" />
                    <span>{orgLogoDataUrl ? "Change" : "Upload Icon"}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      onChange={handleOrgLogoUpload}
                      className="hidden"
                    />
                  </label>
                  {orgLogoDataUrl && (
                    <button
                      type="button"
                      onClick={clearOrgLogo}
                      title="Remove logo"
                      className="p-1.5 rounded-xl border border-[var(--app-border)] text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Column 2: Interactive 3D Card Studio & Live Preview Stage (Desktop: col-span-5) */}
        <div
          className={`lg:col-span-5 space-y-4 ${
            mobileTab !== "preview" ? "hidden md:block" : "block"
          }`}
        >
          {!selectedEmp && !loading && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-10 shadow-sm flex flex-col items-center justify-center text-center space-y-3">
              <CreditCard className="h-12 w-12 text-slate-200 dark:text-slate-700" />
              <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">
                No Employee Selected
              </p>
              <p className="text-xs text-slate-400 leading-snug max-w-xs">
                Add employees from the <strong>Employees</strong> page, then come back here to
                generate and download their ID cards.
              </p>
            </div>
          )}
          {selectedEmp && (
            <>
              {/* Card Style Controls Bar (Design Selector + Circular Theme Swatches + Flip View) */}
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[var(--app-surface)] px-3.5 py-2.5 rounded-2xl border border-[var(--app-border)] shadow-2xs text-xs">
                <div className="flex flex-wrap items-center gap-3">
                  {/* Design Style Switcher */}
                  <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)]">
                    <button
                      type="button"
                      onClick={() => setCardDesign("classic")}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                        cardDesign === "classic"
                          ? "bg-[var(--app-accent)] text-white shadow-2xs"
                          : "text-[var(--app-text-muted)] hover:text-[var(--app-text)]"
                      }`}
                    >
                      Classic CR80
                    </button>
                    <button
                      type="button"
                      onClick={() => setCardDesign("lanyard")}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer flex items-center gap-1 ${
                        cardDesign === "lanyard"
                          ? "bg-amber-500 text-slate-950 shadow-2xs"
                          : "text-[var(--app-text-muted)] hover:text-[var(--app-text)]"
                      }`}
                    >
                      <span className="h-2 w-2 rounded-full bg-amber-400 border border-slate-900/30 inline-block" />
                      Lanyard Badge
                    </button>
                  </div>

                  {cardDesign === "classic" && (
                    <div className="flex items-center gap-2">
                      <span className="text-[var(--app-text-muted)] font-semibold">Theme</span>
                      <div className="flex items-center gap-1.5 p-1 rounded-full bg-[var(--app-surface-2)] border border-[var(--app-border)]">
                        <button
                          onClick={() => setCardTheme("navy")}
                          title="Navy Card Theme"
                          aria-label="Navy Card Theme"
                          className={`h-5 w-5 rounded-full bg-[#0B1E3F] transition-transform cursor-pointer ${
                            cardTheme === "navy" ? "ring-2 ring-[var(--app-accent)] ring-offset-1 scale-110" : "opacity-80 hover:opacity-100"
                          }`}
                        />
                        <button
                          onClick={() => setCardTheme("slate")}
                          title="Slate Card Theme"
                          aria-label="Slate Card Theme"
                          className={`h-5 w-5 rounded-full bg-slate-600 transition-transform cursor-pointer ${
                            cardTheme === "slate" ? "ring-2 ring-[var(--app-accent)] ring-offset-1 scale-110" : "opacity-80 hover:opacity-100"
                          }`}
                        />
                        <button
                          onClick={() => setCardTheme("white")}
                          title="White Card Theme"
                          aria-label="White Card Theme"
                          className={`h-5 w-5 rounded-full bg-white border border-slate-300 transition-transform cursor-pointer ${
                            cardTheme === "white" ? "ring-2 ring-[var(--app-accent)] ring-offset-1 scale-110" : "opacity-80 hover:opacity-100"
                          }`}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Flip / Dual View Switcher */}
                <button
                  onClick={() => setViewMode(viewMode === "flip" ? "dual" : "flip")}
                  className="px-3 py-1.5 rounded-xl bg-[var(--app-surface-2)] hover:bg-[var(--app-border)]/50 border border-[var(--app-border)] text-[var(--app-text)] font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-[var(--app-accent)]" />
                  <span>{viewMode === "flip" ? "Side-by-Side View" : "Flip 3D View"}</span>
                </button>
              </div>

              {/* 3D INTERACTIVE CARD CONTAINER */}
              {viewMode === "flip" ? (
                <div className="flex flex-col items-center space-y-4">
                  <div className="w-full rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4 sm:p-6 shadow-2xs flex items-center justify-center bg-[radial-gradient(var(--app-border)_1px,transparent_1px)] [background-size:14px_14px]">
                  <div
                    className={`relative w-full cursor-pointer select-none group drop-shadow-xl ${
                      cardDesign === "lanyard"
                        ? "max-w-[290px] aspect-[54/85.6]"
                        : "max-w-[420px] aspect-[85.6/54]"
                    }`}
                    style={{ perspective: "1200px" }}
                    onClick={() => setIsFlipped(!isFlipped)}
                    title="Click card to flip in 3D"
                  >
                    <div
                      className="w-full h-full relative"
                      style={{
                        transformStyle: "preserve-3d",
                        WebkitTransformStyle: "preserve-3d",
                        transition: "transform 0.6s cubic-bezier(0.4, 0, 0.2, 1)",
                        transform: isFlipped ? "rotateY(180deg)" : "rotateY(0deg)",
                      }}
                    >
                      {cardDesign === "lanyard" ? (
                        <>
                          {/* LANYARD PORTRAIT FRONT (3D) */}
                          <div
                            style={{
                              backfaceVisibility: "hidden",
                              WebkitBackfaceVisibility: "hidden",
                              transform: "rotateY(0deg)",
                            }}
                            className="absolute inset-0 w-full h-full rounded-[22px] overflow-hidden shadow-xl bg-amber-500 text-slate-900 p-3.5 flex flex-col justify-between border-2 border-amber-600/40"
                          >
                            {/* Top Lanyard Slot */}
                            <div className="mx-auto w-14 h-2.5 rounded-full bg-slate-900/20 border border-black/15 shrink-0" />

                            {/* Top White Card */}
                            <div className="bg-white rounded-2xl p-3 shadow-xs space-y-2 mt-1.5">
                              {/* Org Branding Bar */}
                              <div className="flex items-center gap-1.5 border-b border-slate-100 pb-1.5">
                                {orgLogoDataUrl ? (
                                  <img
                                    src={orgLogoDataUrl}
                                    alt={orgName}
                                    className="h-5 w-5 rounded object-contain shrink-0"
                                  />
                                ) : (
                                  <HeartPulse className="h-4 w-4 text-amber-600 shrink-0" />
                                )}
                                <span className="text-[9.5px] font-black uppercase tracking-wider text-slate-900 truncate">
                                  {orgName || "Family Health ID"}
                                </span>
                              </div>
                              <div className="flex items-start justify-between gap-2">
                                <div className="space-y-1.5">
                                  <div className="h-7 w-7 rounded-full border-2 border-slate-900 flex items-center justify-center text-[8.5px] font-black">
                                    {(validUntil || "2028").slice(0, 4)}
                                  </div>
                                  <span className="inline-block px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-extrabold">
                                    {selectedEmp.blood_group || "O+"}
                                  </span>
                                </div>
                                <div className="w-20 aspect-[4/4.5] rounded-xl bg-slate-100 border border-slate-200 flex flex-col items-center justify-center text-slate-500 shrink-0">
                                  <User className="h-7 w-7 text-slate-600" />
                                  <span className="text-[7px] font-mono mt-0.5 uppercase">Photo</span>
                                </div>
                              </div>
                              <div>
                                <h3 className="font-black text-base leading-tight tracking-tight uppercase text-slate-900 line-clamp-2">
                                  {selectedEmp.full_name}
                                </h3>
                                <p className="text-[9.5px] font-bold uppercase text-slate-500 truncate mt-0.5">
                                  {selectedEmp.designation || "Staff"} · {selectedEmp.department || "General"}
                                </p>
                              </div>
                            </div>

                            {/* Bottom 2-Column Row */}
                            <div className="grid grid-cols-12 gap-2.5 mt-2 flex-1">
                              {/* Bottom-Left White Info Card */}
                              <div className="col-span-7 bg-white rounded-2xl p-2.5 shadow-xs flex flex-col justify-between text-[9px] leading-tight">
                                <div>
                                  <p className="text-slate-500 font-semibold">ID Number:</p>
                                  <p className="font-extrabold text-slate-900 text-[10.5px] truncate">
                                    {selectedEmp.employee_id}
                                  </p>
                                </div>
                                <div>
                                  <p className="text-slate-500 font-semibold">Mobile:</p>
                                  <p className="font-bold text-slate-900 truncate">
                                    {selectedEmp.phone || "Not listed"}
                                  </p>
                                </div>
                                <div>
                                  <p className="text-slate-500 font-semibold">Office / DOB:</p>
                                  <p className="font-bold text-slate-900 truncate">
                                    {selectedEmp.office_phone || selectedEmp.date_of_birth || "Family Portal"}
                                  </p>
                                </div>
                              </div>

                              {/* Bottom-Right White QR + Diagonal Arrows */}
                              <div className="col-span-5 flex flex-col items-center justify-between">
                                <div className="bg-white p-1.5 rounded-2xl shadow-xs w-full aspect-square flex items-center justify-center">
                                  <QRCodeSVG
                                    value={activeQrTargetUrl}
                                    size={78}
                                    level="Q"
                                    fgColor="#0f172a"
                                    bgColor="#ffffff"
                                  />
                                </div>
                                <div className="flex items-center gap-1.5 text-white font-black text-lg leading-none pb-0.5 select-none">
                                  <span>↖</span>
                                  <span>↖</span>
                                </div>
                              </div>
                            </div>
                          </div>

                          {/* LANYARD PORTRAIT BACK (3D) */}
                          <div
                            style={{
                              backfaceVisibility: "hidden",
                              WebkitBackfaceVisibility: "hidden",
                              transform: "rotateY(180deg)",
                            }}
                            className="absolute inset-0 w-full h-full rounded-[22px] overflow-hidden shadow-xl bg-amber-500 text-slate-900 p-3.5 flex flex-col justify-between border-2 border-amber-600/40"
                          >
                            <div className="mx-auto w-14 h-2.5 rounded-full bg-slate-900/20 border border-black/15 shrink-0" />

                            <div className="space-y-2 px-1 pt-1">
                              <div>
                                <h3 className="font-black text-lg leading-none tracking-tight uppercase text-slate-900">
                                  TERM AND
                                  <br />
                                  CONDITION
                                </h3>
                                <p className="text-[10px] font-bold text-slate-800 mt-1">
                                  Emergency &amp; Usage Guidelines
                                </p>
                              </div>

                              <ul className="space-y-1.5 text-[9.5px] font-medium text-slate-900 leading-snug">
                                <li className="flex items-start gap-1.5">
                                  <span className="mt-1 h-1.5 w-1.5 rounded-full bg-slate-900 shrink-0" />
                                  <span>Authorized staff health badge. Present at facility entry &amp; triage.</span>
                                </li>
                                <li className="flex items-start gap-1.5">
                                  <span className="mt-1 h-1.5 w-1.5 rounded-full bg-slate-900 shrink-0" />
                                  <span>Scan QR code for blood group, allergies &amp; SOS emergency contacts.</span>
                                </li>
                                <li className="flex items-start gap-1.5">
                                  <span className="mt-1 h-1.5 w-1.5 rounded-full bg-slate-900 shrink-0" />
                                  <span>If found, return to HR Operations. DPDP Act 2023 protected.</span>
                                </li>
                              </ul>
                            </div>

                            <div className="flex items-center justify-between px-1">
                              <div className="h-8 w-8 rounded-full border-2 border-slate-900 flex items-center justify-center text-[9px] font-black">
                                {(validUntil || "2028").slice(0, 4)}
                              </div>
                              <div className="flex items-center gap-1.5 text-white font-black text-lg leading-none select-none">
                                <span>↖</span>
                                <span>↖</span>
                              </div>
                            </div>

                            {/* Bottom White Contact Pill */}
                            <div className="bg-white rounded-2xl p-2.5 shadow-xs grid grid-cols-2 gap-2 text-[9px] leading-tight">
                              <div className="min-w-0">
                                <p className="text-slate-500 font-semibold">Emergency SOS:</p>
                                <p className="font-extrabold text-rose-600 truncate">
                                  {selectedEmp.emergency_phone || "1800-123-456"}
                                </p>
                              </div>
                              <div className="min-w-0">
                                <p className="text-slate-500 font-semibold">Office / Return:</p>
                                <p className="font-bold text-slate-900 truncate">
                                  {selectedEmp.office_phone || "HR Operations"}
                                </p>
                              </div>
                            </div>
                          </div>
                        </>
                      ) : (
                        <>
                      {/* FRONT SIDE (3D) */}
                      <div
                        style={{
                          backfaceVisibility: "hidden",
                          WebkitBackfaceVisibility: "hidden",
                          transform: "rotateY(0deg)",
                        }}
                        className={`absolute inset-0 w-full h-full rounded-2xl overflow-hidden shadow-xl border-2 flex flex-col justify-between p-4 sm:p-5 transition-all ${
                          cardTheme === "navy"
                            ? "bg-gradient-to-br from-slate-950 via-[#0B1E3F] to-slate-900 text-white border-blue-500/40"
                            : cardTheme === "slate"
                              ? "bg-gradient-to-br from-slate-900 to-slate-800 text-white border-slate-700"
                              : "bg-white text-slate-900 border-slate-300 shadow-md"
                        }`}
                      >
                        {/* Header */}
                        <div className="flex items-center justify-between border-b pb-2 border-white/10 dark:border-white/10">
                          <div className="flex items-center gap-2 min-w-0">
                            {orgLogoDataUrl ? (
                              <img
                                src={orgLogoDataUrl}
                                alt={orgName}
                                className="h-6 w-6 rounded-md object-contain bg-white/95 p-0.5 shrink-0"
                              />
                            ) : (
                              <HeartPulse className="h-5 w-5 text-blue-400 shrink-0" />
                            )}
                            <div className="min-w-0">
                              <span className="font-extrabold text-xs sm:text-sm tracking-wider uppercase block truncate">
                                {orgName || "Family Health ID"}
                              </span>
                              <span className="text-[9px] text-blue-300 block font-mono">
                                ISO/IEC 7810 ID-1
                              </span>
                            </div>
                          </div>
                          <Badge className="bg-rose-600 text-white font-extrabold text-xs px-2.5 py-0.5 shadow-sm">
                            {selectedEmp?.blood_group || "O+"}
                          </Badge>
                        </div>

                        {/* Middle Section: Chip, NFC & Photo */}
                        <div className="flex items-center gap-3 sm:gap-4 my-auto">
                          {/* Photo Placeholder */}
                          <div
                            className={`w-16 sm:w-20 aspect-[3/4] rounded-xl flex flex-col items-center justify-center relative overflow-hidden shadow-inner flex-shrink-0 ${
                              cardTheme === "white"
                                ? "bg-slate-100 border border-slate-300 text-slate-500"
                                : "bg-slate-800/80 border border-white/20 text-slate-400"
                            }`}
                          >
                            <User className="h-8 w-8 text-blue-400" />
                            <span className="text-[9px] mt-1 font-mono uppercase">PHOTO</span>
                            <div className="absolute bottom-1 right-1 h-3 w-3 rounded-full bg-emerald-500 border border-white" />
                          </div>

                          {/* Identity Details */}
                          <div className="space-y-1 overflow-hidden flex-1">
                            {/* EMV Microchip graphic */}
                            <div className="flex items-center gap-2 mb-1">
                              <div className="w-8 h-6 rounded bg-gradient-to-br from-amber-200 via-amber-400 to-amber-600 border border-amber-600/50 shadow-2xs relative">
                                <div className="absolute inset-x-0 top-1/2 h-px bg-amber-800/40" />
                                <div className="absolute inset-y-0 left-1/2 w-px bg-amber-800/40" />
                              </div>
                              <Radio className="h-4 w-4 text-blue-400 rotate-90" />
                              <span className="text-[9px] font-mono opacity-60">CHIP SECURE</span>
                            </div>

                            <h3 className="font-extrabold text-sm sm:text-base truncate leading-tight">
                              {selectedEmp?.full_name || "Employee Name"}
                            </h3>
                            <p className="text-xs text-blue-300 truncate font-medium">
                              {selectedEmp?.designation || "Staff"} ·{" "}
                              {selectedEmp?.department || "General"}
                            </p>
                            <p className="text-[10px] font-mono opacity-70 truncate">
                              ID: {selectedEmp?.employee_id || "EMP-0000"}
                              {selectedEmp?.date_of_birth ? ` · DOB: ${selectedEmp.date_of_birth}` : ""}
                            </p>
                            {(selectedEmp?.phone || selectedEmp?.office_phone) && (
                              <p className="text-[9.5px] font-mono opacity-75 truncate">
                                {selectedEmp.phone ? `Mob: ${selectedEmp.phone}` : ""}
                                {selectedEmp.phone && selectedEmp.office_phone ? " · " : ""}
                                {selectedEmp.office_phone ? `Off: ${selectedEmp.office_phone}` : ""}
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Footer Row */}
                        <div className="pt-2 border-t border-white/10 flex items-center justify-between text-[10px] font-mono opacity-80">
                          <span>{cardNumber}</span>
                          <span>EXP: {validUntil}</span>
                        </div>
                      </div>

                      {/* BACK SIDE (3D) */}
                      <div
                        style={{
                          backfaceVisibility: "hidden",
                          WebkitBackfaceVisibility: "hidden",
                          transform: "rotateY(180deg)",
                        }}
                        className={`absolute inset-0 w-full h-full rounded-2xl overflow-hidden shadow-xl border-2 flex flex-col justify-between p-4 sm:p-5 transition-all ${
                          cardTheme === "navy"
                            ? "bg-slate-950 text-slate-100 border-blue-500/40"
                            : cardTheme === "slate"
                              ? "bg-slate-900 text-slate-100 border-slate-700"
                              : "bg-slate-50 text-slate-900 border-slate-300 shadow-md"
                        }`}
                      >
                        {/* Magnetic Stripe */}
                        <div className="bg-slate-950 -mx-5 -mt-5 h-7 border-b border-slate-800 flex items-center px-4">
                          <span className="text-[8px] text-slate-500 font-mono tracking-widest">
                            MAGNETIC ENCODED EMERGENCY TRACK
                          </span>
                        </div>

                        {/* QR Code and Medical Scan Notice */}
                        <div className="flex items-center gap-3.5 sm:gap-4 my-auto">
                          {/* Modern Scanner-Framed QR Code */}
                          <div className="relative flex-shrink-0 p-1.5">
                            {/* Corner Viewfinder Brackets */}
                            <span className="pointer-events-none absolute top-0 left-0 h-3.5 w-3.5 border-t-2 border-l-2 border-cyan-400 rounded-tl-md" />
                            <span className="pointer-events-none absolute top-0 right-0 h-3.5 w-3.5 border-t-2 border-r-2 border-cyan-400 rounded-tr-md" />
                            <span className="pointer-events-none absolute bottom-0 left-0 h-3.5 w-3.5 border-b-2 border-l-2 border-cyan-400 rounded-bl-md" />
                            <span className="pointer-events-none absolute bottom-0 right-0 h-3.5 w-3.5 border-b-2 border-r-2 border-cyan-400 rounded-br-md" />

                            <div className="bg-white p-2 rounded-2xl shadow-lg flex flex-col items-center justify-center ring-1 ring-white/20">
                              <QRCodeSVG
                                value={activeQrTargetUrl}
                                size={82}
                                level="Q"
                                fgColor="#0f172a"
                                bgColor="#ffffff"
                                includeMargin={false}
                              />
                              <span className="mt-1 px-1.5 py-0.5 rounded-full bg-slate-900 text-cyan-300 text-[7px] font-bold tracking-[0.14em] uppercase leading-none">
                                SCAN FOR EMERGENCY
                              </span>
                            </div>
                          </div>

                          <div className="space-y-1 text-xs min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 text-rose-400 font-bold uppercase tracking-wider text-[10px]">
                              <HeartPulse className="h-3.5 w-3.5 flex-shrink-0" />
                              <span className="truncate">Emergency Medical Dossier</span>
                            </div>
                            <p className="text-[9.5px] opacity-80 leading-snug">
                              Scan with any smartphone camera for acute blood type, allergies &amp; emergency alerts.
                            </p>
                            <div className="grid grid-cols-1 gap-0.5 pt-0.5 text-[9.5px] font-mono">
                              {selectedEmp.emergency_phone && (
                                <p className="text-rose-300 font-semibold truncate">
                                  SOS: {selectedEmp.emergency_phone}
                                </p>
                              )}
                              {selectedEmp.office_phone && (
                                <p className="text-cyan-300 font-semibold truncate">
                                  Office: {selectedEmp.office_phone}
                                </p>
                              )}
                              {!selectedEmp.office_phone && (
                                <p className="text-blue-400 font-semibold truncate">
                                  Helpline: 1800-123-456 (24/7)
                                </p>
                              )}
                              {selectedEmp.address && (
                                <p className="text-[8.5px] opacity-70 truncate font-sans">
                                  {selectedEmp.address}
                                </p>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Back Footer */}
                        <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-[9px] opacity-75">
                          <span className="truncate">
                            {selectedEmp.phone ? `Mob: ${selectedEmp.phone}` : "If found, return to HR Operations"}
                          </span>
                          <span className="font-mono flex-shrink-0 ml-2">DPDP Act 2023 · Verified</span>
                        </div>
                      </div>
                        </>
                      )}
                    </div>
                  </div>
                  </div>

                  {/* 1-Go Download Actions & Card Flip */}
                  <div className="w-full max-w-[440px] space-y-2.5 pt-1">
                    {/* Single Go Master Download Button */}
                    <Button
                      onClick={() => handleDownloadCombinedCardPng(selectedEmp)}
                      className="w-full bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white min-h-[42px] font-semibold text-xs rounded-xl shadow-xs flex items-center justify-center gap-2 transition-all"
                    >
                      <FileDown className="h-4 w-4" />
                      <span>Download Front & Back (Combined 1-Go PNG)</span>
                    </Button>

                    {/* Sub-actions Row */}
                    <div className="grid grid-cols-3 gap-1.5">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleDownloadBothFiles(selectedEmp)}
                        className="text-xs flex items-center justify-center gap-1 min-h-[36px] rounded-lg font-medium"
                        title="Download both front.png and back.png files in one click"
                      >
                        <Download className="h-3.5 w-3.5 text-blue-600" />
                        <span>Both (2 PNGs)</span>
                      </Button>

                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleSingleExportPng(isFlipped ? "back" : "front")}
                        className="text-xs flex items-center justify-center gap-1 min-h-[36px] rounded-lg font-medium"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>{isFlipped ? "Back" : "Front"} Only</span>
                      </Button>

                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setIsFlipped(!isFlipped)}
                        className="text-xs flex items-center justify-center gap-1 min-h-[36px] rounded-lg font-medium"
                      >
                        <RotateCcw className="h-3.5 w-3.5 text-slate-500" />
                        <span>Flip 3D</span>
                      </Button>
                    </div>
                  </div>

                  {/* Unique Public QR Redirect Link Card */}
                  <div className="w-full max-w-[440px] p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-slate-100">
                        <HeartPulse className="h-4 w-4 text-rose-500" />
                        <span>Unique Public QR Emergency Link</span>
                      </div>
                      <Badge
                        variant="outline"
                        className="text-[10px] text-emerald-600 border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40"
                      >
                        Live & Verified
                      </Badge>
                    </div>

                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                      This exact link is encoded into the QR code on the back of{" "}
                      {selectedEmp?.full_name}&apos;s card. Scanning with any smartphone redirects
                      here to showcase verified emergency medical data.
                    </p>

                    <div className="p-2 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700 font-mono text-[11px] text-blue-600 dark:text-blue-400 break-all select-all flex items-center justify-between gap-2">
                      <span className="truncate">{activeQrTargetUrl}</span>
                    </div>

                    <div className="flex items-center gap-2 pt-0.5">
                      <a
                        href={activeQrTargetUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="flex-1 inline-flex items-center justify-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 font-semibold py-2 px-3 rounded-lg transition-colors text-xs shadow-2xs"
                      >
                        <span>Test Public Emergency Page</span>
                        <ExternalLink className="h-3.5 w-3.5 text-blue-500" />
                      </a>
                      <button
                        onClick={() => {
                          if (activeQrTargetUrl) {
                            navigator.clipboard.writeText(activeQrTargetUrl);
                            setCopiedLink(true);
                            setTimeout(() => setCopiedLink(false), 2000);
                          }
                        }}
                        className="px-3 py-2 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 font-medium rounded-lg text-xs transition-colors flex items-center gap-1"
                      >
                        {copiedLink ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>{copiedLink ? "Copied" : "Copy"}</span>
                      </button>
                    </div>
                  </div>

                  <span className="text-[11px] text-slate-400 text-center">
                    Tip: Click or tap the card directly to flip between Front and Back in 3D.
                  </span>
                </div>
              ) : cardDesign === "lanyard" ? (
                /* SIDE-BY-SIDE DUAL VIEW (LANYARD PORTRAIT) */
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-[600px] mx-auto">
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-bold text-[var(--app-text-muted)] uppercase tracking-wider">
                      Front Side Preview
                    </span>
                    <div className="w-full aspect-[54/85.6] rounded-[22px] overflow-hidden shadow-md bg-amber-500 text-slate-900 p-3.5 flex flex-col justify-between border-2 border-amber-600/40">
                      <div className="mx-auto w-14 h-2.5 rounded-full bg-slate-900/20 border border-black/15 shrink-0" />
                      <div className="bg-white rounded-2xl p-2.5 shadow-xs space-y-1.5 mt-1">
                        <div className="flex items-center gap-1.5 border-b border-slate-100 pb-1">
                          {orgLogoDataUrl ? (
                            <img
                              src={orgLogoDataUrl}
                              alt={orgName}
                              className="h-4 w-4 rounded object-contain shrink-0"
                            />
                          ) : (
                            <HeartPulse className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                          )}
                          <span className="text-[8.5px] font-black uppercase tracking-wider text-slate-900 truncate">
                            {orgName || "Family Health ID"}
                          </span>
                        </div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="space-y-1">
                            <div className="h-7 w-7 rounded-full border-2 border-slate-900 flex items-center justify-center text-[8px] font-black">
                              {(validUntil || "2028").slice(0, 4)}
                            </div>
                            <span className="inline-block px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[9px] font-extrabold">
                              {selectedEmp?.blood_group || "O+"}
                            </span>
                          </div>
                          <div className="w-16 aspect-[4/4.5] rounded-xl bg-slate-100 border border-slate-200 flex flex-col items-center justify-center text-slate-500 shrink-0">
                            <User className="h-6 w-6 text-slate-600" />
                          </div>
                        </div>
                        <div>
                          <h4 className="font-black text-sm leading-tight uppercase text-slate-900 line-clamp-2">
                            {selectedEmp?.full_name}
                          </h4>
                          <p className="text-[8.5px] font-bold uppercase text-slate-500 truncate">
                            {selectedEmp?.designation} · {selectedEmp?.department}
                          </p>
                        </div>
                      </div>
                      <div className="grid grid-cols-12 gap-2 mt-1.5 flex-1">
                        <div className="col-span-7 bg-white rounded-2xl p-2 shadow-xs flex flex-col justify-between text-[8.5px] leading-tight">
                          <div>
                            <p className="text-slate-500 font-semibold">ID Number:</p>
                            <p className="font-extrabold text-slate-900 truncate">{selectedEmp?.employee_id}</p>
                          </div>
                          <div>
                            <p className="text-slate-500 font-semibold">Mobile:</p>
                            <p className="font-bold text-slate-900 truncate">{selectedEmp?.phone || "Not listed"}</p>
                          </div>
                          <div>
                            <p className="text-slate-500 font-semibold">Office / DOB:</p>
                            <p className="font-bold text-slate-900 truncate">
                              {selectedEmp?.office_phone || selectedEmp?.date_of_birth || "Family Portal"}
                            </p>
                          </div>
                        </div>
                        <div className="col-span-5 flex flex-col items-center justify-between">
                          <div className="bg-white p-1.5 rounded-xl shadow-xs w-full aspect-square flex items-center justify-center">
                            <QRCodeSVG value={activeQrTargetUrl} size={64} level="Q" fgColor="#0f172a" bgColor="#ffffff" />
                          </div>
                          <div className="flex items-center gap-1 text-white font-black text-base leading-none">
                            <span>↖</span>
                            <span>↖</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[11px] font-bold text-[var(--app-text-muted)] uppercase tracking-wider">
                      Back Side (Guidelines &amp; SOS)
                    </span>
                    <div className="w-full aspect-[54/85.6] rounded-[22px] overflow-hidden shadow-md bg-amber-500 text-slate-900 p-3.5 flex flex-col justify-between border-2 border-amber-600/40">
                      <div className="mx-auto w-14 h-2.5 rounded-full bg-slate-900/20 border border-black/15 shrink-0" />
                      <div className="space-y-1.5 px-0.5">
                        <h4 className="font-black text-base leading-none uppercase text-slate-900">
                          TERM AND
                          <br />
                          CONDITION
                        </h4>
                        <p className="text-[9px] font-bold text-slate-800">Emergency &amp; Usage Guidelines</p>
                        <ul className="space-y-1 text-[8.5px] font-medium text-slate-900 leading-snug">
                          <li className="flex items-start gap-1">
                            <span className="mt-1 h-1 w-1 rounded-full bg-slate-900 shrink-0" />
                            <span>Authorized staff health badge. Present at facility entry &amp; triage.</span>
                          </li>
                          <li className="flex items-start gap-1">
                            <span className="mt-1 h-1 w-1 rounded-full bg-slate-900 shrink-0" />
                            <span>Scan QR code for blood group, allergies &amp; SOS contacts.</span>
                          </li>
                          <li className="flex items-start gap-1">
                            <span className="mt-1 h-1 w-1 rounded-full bg-slate-900 shrink-0" />
                            <span>Return to HR Operations if found. DPDP Act 2023 protected.</span>
                          </li>
                        </ul>
                      </div>
                      <div className="flex items-center justify-between px-0.5">
                        <div className="h-7 w-7 rounded-full border-2 border-slate-900 flex items-center justify-center text-[8px] font-black">
                          {(validUntil || "2028").slice(0, 4)}
                        </div>
                        <div className="flex items-center gap-1 text-white font-black text-base leading-none">
                          <span>↖</span>
                          <span>↖</span>
                        </div>
                      </div>
                      <div className="bg-white rounded-2xl p-2 shadow-xs grid grid-cols-2 gap-1.5 text-[8.5px] leading-tight">
                        <div className="min-w-0">
                          <p className="text-slate-500 font-semibold">Emergency SOS:</p>
                          <p className="font-extrabold text-rose-600 truncate">
                            {selectedEmp?.emergency_phone || "1800-123-456"}
                          </p>
                        </div>
                        <div className="min-w-0">
                          <p className="text-slate-500 font-semibold">Office / Return:</p>
                          <p className="font-bold text-slate-900 truncate">
                            {selectedEmp?.office_phone || "HR Operations"}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                /* SIDE-BY-SIDE DUAL VIEW */
                <div className="space-y-4 max-w-[400px] mx-auto">
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-bold text-[var(--app-text-muted)] uppercase tracking-wider">
                      Front Side Preview
                    </span>
                    <div
                      className={`w-full aspect-[85.6/54] rounded-2xl p-4 flex flex-col justify-between border shadow-md ${
                        cardTheme === "navy"
                          ? "bg-gradient-to-br from-slate-950 via-[#0B1E3F] to-slate-900 text-white border-blue-500/40"
                          : cardTheme === "slate"
                            ? "bg-slate-900 text-white border-slate-700"
                            : "bg-white text-slate-900 border-slate-300"
                      }`}
                    >
                      <div className="flex items-center justify-between pb-2 border-b border-current/10">
                        <div className="flex items-center gap-2 min-w-0">
                          {orgLogoDataUrl ? (
                            <img
                              src={orgLogoDataUrl}
                              alt={orgName}
                              className="h-5 w-5 rounded object-contain bg-white/95 p-0.5 shrink-0"
                            />
                          ) : (
                            <HeartPulse className="h-4 w-4 text-blue-400 shrink-0" />
                          )}
                          <span className="font-extrabold text-xs uppercase tracking-wider truncate">
                            {orgName || "Family Health ID"}
                          </span>
                        </div>
                        <Badge className="bg-rose-600 text-white font-extrabold text-[11px] px-2 py-0.5">
                          {selectedEmp?.blood_group || "O+"}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-3 my-auto">
                        <div className="w-14 aspect-[3/4] rounded-xl bg-slate-800/80 border border-white/20 flex flex-col items-center justify-center text-slate-300 shrink-0">
                          <User className="h-5 w-5 text-blue-400" />
                          <span className="text-[8px] mt-1 font-mono">PHOTO</span>
                        </div>
                        <div className="space-y-0.5 overflow-hidden">
                          <h4 className="font-bold text-sm truncate">{selectedEmp?.full_name}</h4>
                          <p className="text-xs text-blue-300 truncate">
                            {selectedEmp?.designation} · {selectedEmp?.department}
                          </p>
                          <p className="text-[10px] font-mono opacity-75 truncate">
                            ID: {selectedEmp?.employee_id}
                            {selectedEmp?.date_of_birth ? ` · DOB: ${selectedEmp.date_of_birth}` : ""}
                          </p>
                          {(selectedEmp?.phone || selectedEmp?.office_phone) && (
                            <p className="text-[9px] font-mono opacity-75 truncate">
                              {selectedEmp.phone ? `Mob: ${selectedEmp.phone}` : ""}
                              {selectedEmp.phone && selectedEmp.office_phone ? " · " : ""}
                              {selectedEmp.office_phone ? `Off: ${selectedEmp.office_phone}` : ""}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="pt-2 border-t border-current/10 flex justify-between text-[10px] font-mono opacity-75">
                        <span>{cardNumber}</span>
                        <span>EXP: {validUntil}</span>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[11px] font-bold text-[var(--app-text-muted)] uppercase tracking-wider">
                      Back Side (QR Code &amp; Emergency Scan)
                    </span>
                    <div
                      className={`w-full aspect-[85.6/54] rounded-2xl p-4 flex flex-col justify-between border shadow-md ${
                        cardTheme === "navy"
                          ? "bg-gradient-to-br from-slate-950 via-[#0B1E3F] to-slate-900 text-white border-blue-500/40"
                          : cardTheme === "slate"
                            ? "bg-slate-900 text-white border-slate-700"
                            : "bg-white text-slate-900 border-slate-300"
                      }`}
                    >
                      <div className="flex items-center justify-between pb-1.5 border-b border-current/10">
                        <span className="text-[11px] font-bold text-rose-400 uppercase tracking-wider">
                          Emergency Protocol
                        </span>
                        <span className="text-[9px] font-mono opacity-75">DPDP 2023</span>
                      </div>
                      <div className="flex items-center gap-3.5 my-auto">
                        <div className="relative shrink-0 p-1">
                          <span className="pointer-events-none absolute top-0 left-0 h-3 w-3 border-t-2 border-l-2 border-cyan-400 rounded-tl-md" />
                          <span className="pointer-events-none absolute top-0 right-0 h-3 w-3 border-t-2 border-r-2 border-cyan-400 rounded-tr-md" />
                          <span className="pointer-events-none absolute bottom-0 left-0 h-3 w-3 border-b-2 border-l-2 border-cyan-400 rounded-bl-md" />
                          <span className="pointer-events-none absolute bottom-0 right-0 h-3 w-3 border-b-2 border-r-2 border-cyan-400 rounded-br-md" />
                          <div className="bg-white p-1.5 rounded-xl flex flex-col items-center justify-center shadow-md">
                            <QRCodeSVG value={activeQrTargetUrl} size={68} level="Q" fgColor="#0f172a" bgColor="#ffffff" />
                            <span className="mt-1 px-1.5 py-0.5 rounded-full bg-slate-900 text-cyan-300 text-[6.5px] font-bold tracking-[0.12em] uppercase leading-none">
                              SCAN FOR EMERGENCY
                            </span>
                          </div>
                        </div>
                        <div className="text-[10px] space-y-0.5 min-w-0 flex-1">
                          <p className="font-bold text-xs truncate">{selectedEmp?.full_name}</p>
                          <p className="opacity-85 leading-snug text-[9.5px]">
                            Scan with phone camera for acute emergency health dossier.
                          </p>
                          {selectedEmp?.emergency_phone && (
                            <p className="text-rose-300 font-mono text-[9.5px] truncate">
                              SOS: {selectedEmp.emergency_phone}
                            </p>
                          )}
                          <p className="text-cyan-300 font-mono text-[9.5px] truncate">
                            {selectedEmp?.office_phone ? `Office: ${selectedEmp.office_phone}` : "Helpline: 1800-123-456"}
                          </p>
                        </div>
                      </div>
                      <div className="pt-1.5 border-t border-current/10 flex justify-between text-[9px] font-mono opacity-75">
                        <span className="truncate">
                          {selectedEmp?.address || "Return to Family Portal"}
                        </span>
                        <span>{selectedEmp?.employee_id}</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Column 3: Bulk Export Studio & Print Deck Actions (Desktop: col-span-3) */}
        <div
          className={`lg:col-span-3 space-y-4 ${
            mobileTab !== "bulk" ? "hidden md:block" : "block"
          }`}
        >
          {/* Bulk ZIP Package Download Card */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Archive className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                Bulk ZIP Download
              </h2>
              <Badge className="bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-200 text-[10px]">
                1 Save Click
              </Badge>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-snug">
              Packages all {selectedIds.size} selected cards into a single `.zip` file with embedded
              QR codes so your browser only asks to save once!
            </p>

            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block">
                ZIP Package Layout:
              </label>
              <div className="grid grid-cols-2 gap-1 bg-[var(--app-surface-2)] p-1 rounded-xl text-xs">
                <button
                  onClick={() => setBulkZipFormat("combined")}
                  className={`py-1.5 px-2 rounded-lg font-medium transition-colors text-[11px] text-center whitespace-nowrap ${
                    bulkZipFormat === "combined"
                      ? "bg-[var(--app-surface)] text-[var(--app-accent)] shadow-2xs font-bold"
                      : "text-[var(--app-text-muted)]"
                  }`}
                  title="Each employee gets 1 combined high-res PNG with both Front and Back sides"
                >
                  Combined (1 PNG)
                </button>
                <button
                  onClick={() => setBulkZipFormat("separate")}
                  className={`py-1.5 px-2 rounded-lg font-medium transition-colors text-[11px] text-center whitespace-nowrap ${
                    bulkZipFormat === "separate"
                      ? "bg-[var(--app-surface)] text-[var(--app-accent)] shadow-2xs font-bold"
                      : "text-[var(--app-text-muted)]"
                  }`}
                  title="Each employee gets separate Front.png and Back.png files"
                >
                  2 Separate PNGs
                </button>
                <button
                  onClick={() => setBulkZipFormat("fronts")}
                  className={`py-1.5 px-2 rounded-lg font-medium transition-colors text-[11px] text-center whitespace-nowrap ${
                    bulkZipFormat === "fronts"
                      ? "bg-[var(--app-surface)] text-[var(--app-accent)] shadow-2xs font-bold"
                      : "text-[var(--app-text-muted)]"
                  }`}
                >
                  Fronts Only
                </button>
                <button
                  onClick={() => setBulkZipFormat("backs")}
                  className={`py-1.5 px-2 rounded-lg font-medium transition-colors text-[11px] text-center whitespace-nowrap ${
                    bulkZipFormat === "backs"
                      ? "bg-[var(--app-surface)] text-[var(--app-accent)] shadow-2xs font-bold"
                      : "text-[var(--app-text-muted)]"
                  }`}
                >
                  Backs Only
                </button>
              </div>
            </div>

            {/* Primary Action: Download 1 ZIP File */}
            <Button
              onClick={handleBulkDownloadZip}
              disabled={bulkExporting || selectedIds.size === 0}
              className="w-full bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white min-h-[42px] text-xs font-semibold flex items-center justify-center gap-2 rounded-xl shadow-xs transition-all"
            >
              <Archive className="h-4 w-4" />
              <span>Download All ({selectedIds.size}) Cards in 1 ZIP</span>
            </Button>

            {/* Secondary Action: Sequential Individual Downloads */}
            <Button
              variant="outline"
              size="sm"
              onClick={handleBulkExportPng}
              disabled={bulkExporting || selectedIds.size === 0}
              className="w-full text-[11px] min-h-[34px] flex items-center justify-center gap-1.5 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              title="Download separate files sequentially"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download as Individual PNG Files</span>
            </Button>
          </div>

          {/* Bulk 10-Up A4 Print Sheet Options */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Printer className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              10-Up A4 Print Sheets
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Standard 2×5 CR80 cards formatted per A4 page with cutting crop marks and bleed
              margins.
            </p>

            {/* Visual Miniature A4 Layout Diagrams */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleTriggerPrint("10up-both")}
                disabled={selectedIds.size === 0}
                className="p-2 rounded-xl border-2 border-[var(--app-accent)] bg-[var(--app-accent-soft)]/50 hover:bg-[var(--app-accent-soft)] transition-colors flex flex-col items-center gap-1.5 cursor-pointer disabled:opacity-50"
                title="Print Front + Back side-by-side per row"
              >
                <div className="w-full space-y-1">
                  {[0, 1, 2].map((r) => (
                    <div key={r} className="grid grid-cols-2 gap-1">
                      <div className="h-2.5 rounded-[2px] bg-[var(--app-accent)]/70" />
                      <div className="h-2.5 rounded-[2px] bg-[var(--app-accent)]/35 border border-[var(--app-accent)]/50" />
                    </div>
                  ))}
                </div>
                <span className="text-[9px] font-bold text-[var(--app-text)]">Row Pair</span>
              </button>

              <button
                type="button"
                onClick={() => handleTriggerPrint("10up-fronts")}
                disabled={selectedIds.size === 0}
                className="p-2 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface-2)]/60 hover:border-[var(--app-accent)] transition-colors flex flex-col items-center gap-1.5 cursor-pointer disabled:opacity-50"
                title="Print 10-Up Fronts Sheet"
              >
                <div className="w-full space-y-1">
                  {[0, 1, 2].map((r) => (
                    <div key={r} className="grid grid-cols-2 gap-1">
                      <div className="h-2.5 rounded-[2px] bg-slate-400/60" />
                      <div className="h-2.5 rounded-[2px] bg-slate-400/60" />
                    </div>
                  ))}
                </div>
                <span className="text-[9px] font-semibold text-[var(--app-text-muted)]">10-Up Front</span>
              </button>

              <button
                type="button"
                onClick={() => handleTriggerPrint("10up-backs")}
                disabled={selectedIds.size === 0}
                className="p-2 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface-2)]/60 hover:border-[var(--app-accent)] transition-colors flex flex-col items-center gap-1.5 cursor-pointer disabled:opacity-50"
                title="Print 10-Up Backs (Duplex)"
              >
                <div className="w-full space-y-1">
                  {[0, 1, 2].map((r) => (
                    <div key={r} className="grid grid-cols-2 gap-1">
                      <div className="h-2.5 rounded-[2px] border border-slate-400/60 bg-white/70" />
                      <div className="h-2.5 rounded-[2px] border border-slate-400/60 bg-white/70" />
                    </div>
                  ))}
                </div>
                <span className="text-[9px] font-semibold text-[var(--app-text-muted)]">Duplex Back</span>
              </button>
            </div>

            <div className="space-y-2">
              <Button
                onClick={() => handleTriggerPrint("10up-both")}
                disabled={selectedIds.size === 0}
                className="w-full bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white text-xs min-h-[38px] flex items-center justify-between font-semibold rounded-xl shadow-xs"
              >
                <span>Front + Back (Side-by-Side Row)</span>
                <Badge className="bg-white/20 text-white border-0 text-[10px]">
                  {Math.max(1, Math.ceil(selectedEmployeesList.length / 4))} Page
                  {Math.ceil(selectedEmployeesList.length / 4) > 1 ? "s" : ""}
                </Badge>
              </Button>

              <Button
                variant="outline"
                onClick={() => handleTriggerPrint("10up-fronts")}
                disabled={selectedIds.size === 0}
                className="w-full text-xs min-h-[38px] flex items-center justify-between font-medium rounded-xl"
              >
                <span>Print Fronts Sheet</span>
                <Badge variant="secondary" className="text-[10px]">
                  {chunkedEmployees.length} Page{chunkedEmployees.length > 1 ? "s" : ""}
                </Badge>
              </Button>

              <Button
                variant="outline"
                onClick={() => handleTriggerPrint("10up-backs")}
                disabled={selectedIds.size === 0}
                className="w-full text-xs min-h-[38px] flex items-center justify-between font-medium rounded-xl"
              >
                <span>Print Backs (Duplex Aligned)</span>
                <Badge variant="secondary" className="text-[10px]">
                  Duplex Ready
                </Badge>
              </Button>
            </div>
          </div>

          {/* CR80 Standard Specification Info */}
          <div className="p-3.5 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-200 dark:border-slate-800 text-xs space-y-1.5 text-slate-600 dark:text-slate-400">
            <div className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              CR80 Specifications
            </div>
            <ul className="space-y-1 text-[11px] list-disc list-inside">
              <li>Dimensions: 85.60 mm × 53.98 mm</li>
              <li>Corner Radius: 3.18 mm (1/8 inch)</li>
              <li>Aspect Ratio: 1.586 (Credit Card Standard)</li>
              <li>Resolution: 1012 × 638 px @ 300 DPI</li>
            </ul>
          </div>
        </div>
      </div>

      {/* Bulk Export Progress Modal */}
      {showBulkModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 max-w-sm w-full space-y-4 shadow-2xl animate-in zoom-in-95">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-blue-100 dark:bg-blue-900/50 flex items-center justify-center text-blue-600 dark:text-blue-400 flex-shrink-0">
                <FileDown className="h-5 w-5 animate-bounce" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                  Generating Bulk ID Cards
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Rendering 300 DPI canvas images...
                </p>
              </div>
            </div>

            {bulkProgress && (
              <div className="space-y-2">
                <div className="flex justify-between text-xs font-mono text-slate-600 dark:text-slate-300">
                  <span>
                    Card {bulkProgress.current} of {bulkProgress.total}
                  </span>
                  <span>{Math.round((bulkProgress.current / bulkProgress.total) * 100)}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-blue-600 transition-all duration-200 rounded-full"
                    style={{
                      width: `${(bulkProgress.current / bulkProgress.total) * 100}%`,
                    }}
                  />
                </div>
                <p className="text-[11px] text-slate-400 truncate">
                  Processing: {bulkProgress.empName}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
      </div>

      {/* PRINT CONTAINER (Only visible in Print Window Dialog) */}
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 10mm;
          }
          html, body, #root, #root > div, #root > div > div, #main-content, #main-content > div {
            display: block !important;
            height: auto !important;
            min-height: 0 !important;
            overflow: visible !important;
            background: #ffffff !important;
            margin: 0 !important;
            padding: 0 !important;
            max-width: none !important;
          }
          aside, header, nav {
            display: none !important;
          }
          #studio-interactive-ui {
            display: none !important;
          }
          #print-deck-container, #print-deck-container * {
            visibility: visible !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            color-adjust: exact !important;
          }
          #print-deck-container {
            display: block !important;
            position: static !important;
            width: 100% !important;
            background: #ffffff !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          .a4-page-break {
            page-break-after: always;
            break-after: page;
            break-inside: avoid;
            padding-top: 2mm;
          }
          .a4-page-break:last-child {
            page-break-after: auto;
            break-after: auto;
          }
        }
      `}</style>

      <div id="print-deck-container" className="hidden print:block">
        {(() => {
          const classicBg =
            cardTheme === "navy"
              ? "linear-gradient(135deg, #09152B 0%, #10284E 60%, #173B6D 100%)"
              : cardTheme === "slate"
                ? "linear-gradient(135deg, #0F172A 0%, #1E293B 100%)"
                : "#FFFFFF";
          const classicText = cardTheme === "white" ? "#0F172A" : "#FFFFFF";
          const classicSub = cardTheme === "white" ? "#2563EB" : "#93C5FD";
          const classicMuted = cardTheme === "white" ? "#475569" : "#CBD5E1";
          const classicBorder =
            cardTheme === "white" ? "1px solid #E2E8F0" : "1px solid rgba(255,255,255,0.18)";

          const renderPrintCardFront = (emp: EmployeeOption) => {
            if (cardDesign === "lanyard") {
              return (
                <div
                  className="w-[54mm] h-[85.6mm] rounded-[14px] p-2.5 flex flex-col justify-between"
                  style={{ backgroundColor: "#F59E0B", color: "#0F172A" }}
                >
                  <div
                    className="mx-auto w-10 h-2 rounded-full shrink-0"
                    style={{
                      backgroundColor: "rgba(15,23,42,0.22)",
                      border: "1px solid rgba(0,0,0,0.15)",
                    }}
                  />
                  <div
                    className="rounded-xl p-2 flex flex-col justify-between"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    <div
                      className="flex items-center gap-1.5 pb-1 mb-1.5"
                      style={{ borderBottom: "1px solid #F1F5F9" }}
                    >
                      {orgLogoDataUrl ? (
                        <img
                          src={orgLogoDataUrl}
                          alt={orgName}
                          className="h-3.5 w-3.5 rounded object-contain shrink-0"
                        />
                      ) : (
                        <HeartPulse className="h-3 w-3 shrink-0" style={{ color: "#D97706" }} />
                      )}
                      <span className="text-[7.5px] font-black uppercase tracking-wider truncate">
                        {orgName || "Family Health ID"}
                      </span>
                    </div>
                    <div className="flex items-start justify-between gap-1.5">
                      <div className="space-y-1">
                        <div
                          className="h-6 w-6 rounded-full flex items-center justify-center text-[7px] font-black"
                          style={{ border: "1.5px solid #0F172A" }}
                        >
                          {(validUntil || "2028").slice(0, 4)}
                        </div>
                        <span
                          className="inline-block px-1.5 py-0.5 rounded-full text-[8px] font-extrabold"
                          style={{ backgroundColor: "#E11D48", color: "#FFFFFF" }}
                        >
                          {emp.blood_group || "O+"}
                        </span>
                      </div>
                      <div
                        className="w-11 h-12 rounded-lg flex items-center justify-center font-bold text-[10px] shrink-0"
                        style={{ backgroundColor: "#F1F5F9", border: "1px solid #E2E8F0", color: "#475569" }}
                      >
                        {emp.full_name.slice(0, 2).toUpperCase()}
                      </div>
                    </div>
                    <div className="mt-1.5">
                      <div className="text-[10px] font-black uppercase leading-tight truncate">
                        {emp.full_name}
                      </div>
                      <div className="text-[7.5px] font-bold uppercase truncate" style={{ color: "#64748B" }}>
                        {emp.designation || "Member"} · {emp.department || "General"}
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-12 gap-1.5 flex-1 mt-1.5">
                    <div
                      className="col-span-7 rounded-xl p-1.5 flex flex-col justify-between text-[7px] leading-tight"
                      style={{ backgroundColor: "#FFFFFF" }}
                    >
                      <div>
                        <div style={{ color: "#64748B" }}>ID Number:</div>
                        <div className="font-extrabold truncate">{emp.employee_id}</div>
                      </div>
                      <div>
                        <div style={{ color: "#64748B" }}>Mobile:</div>
                        <div className="font-bold truncate">{emp.phone || "Not listed"}</div>
                      </div>
                      <div>
                        <div style={{ color: "#64748B" }}>Office / DOB:</div>
                        <div className="font-bold truncate">
                          {emp.office_phone || emp.date_of_birth || "Family Portal"}
                        </div>
                      </div>
                    </div>
                    <div className="col-span-5 flex flex-col items-center justify-between">
                      <div
                        className="p-1 rounded-xl w-full aspect-square flex items-center justify-center"
                        style={{ backgroundColor: "#FFFFFF" }}
                      >
                        <QRCodeSVG value={getEmployeeQrUrl(emp)} size={48} level="Q" fgColor="#0f172a" />
                      </div>
                      <div className="text-[11px] font-black leading-none" style={{ color: "#FFFFFF" }}>
                        ↖ ↖
                      </div>
                    </div>
                  </div>
                </div>
              );
            }

            return (
              <div
                className="w-[85.6mm] h-[54mm] rounded-lg p-3 flex flex-col justify-between"
                style={{ background: classicBg, color: classicText, border: classicBorder }}
              >
                <div className="flex justify-between items-center text-[10px]">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {orgLogoDataUrl && (
                      <img
                        src={orgLogoDataUrl}
                        alt={orgName}
                        className="h-4 w-4 rounded object-contain bg-white p-0.5 shrink-0"
                      />
                    )}
                    <span className="font-extrabold tracking-wider uppercase truncate">
                      {orgName || "FAMILY HEALTH ID"}
                    </span>
                  </div>
                  <span
                    className="font-bold px-1.5 py-0.5 rounded text-[9px] shrink-0"
                    style={{ backgroundColor: "#E11D48", color: "#FFFFFF" }}
                  >
                    {emp.blood_group || "O+"}
                  </span>
                </div>
                <div className="flex items-center gap-2.5 my-auto">
                  <div
                    className="w-10 h-12 rounded-md flex items-center justify-center font-bold text-xs shrink-0"
                    style={{
                      backgroundColor: cardTheme === "white" ? "#F1F5F9" : "rgba(255,255,255,0.12)",
                      border: cardTheme === "white" ? "1px solid #CBD5E1" : "1px solid rgba(255,255,255,0.25)",
                      color: classicText,
                    }}
                  >
                    {emp.full_name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-black truncate" style={{ color: classicText }}>
                      {emp.full_name}
                    </div>
                    <div className="text-[10px] truncate" style={{ color: classicSub }}>
                      {emp.designation || "Member"} · {emp.department || "General"}
                    </div>
                    <div className="text-[9px] font-mono truncate" style={{ color: classicMuted }}>
                      ID: {emp.employee_id}
                      {emp.date_of_birth ? ` · DOB: ${emp.date_of_birth}` : ""}
                    </div>
                    {(emp.phone || emp.office_phone) && (
                      <div className="text-[8px] font-mono truncate" style={{ color: classicMuted }}>
                        {emp.phone ? `Mob: ${emp.phone}` : ""}
                        {emp.phone && emp.office_phone ? " · " : ""}
                        {emp.office_phone ? `Off: ${emp.office_phone}` : ""}
                      </div>
                    )}
                  </div>
                </div>
                <div
                  className="text-[8px] font-mono pt-1 flex justify-between"
                  style={{ borderTop: classicBorder, color: classicMuted }}
                >
                  <span>{emp.card_number || `CR80-${emp.employee_id}`}</span>
                  <span>EXP: {validUntil}</span>
                </div>
              </div>
            );
          };

          const renderPrintCardBack = (emp: EmployeeOption) => {
            if (cardDesign === "lanyard") {
              return (
                <div
                  className="w-[54mm] h-[85.6mm] rounded-[14px] p-2.5 flex flex-col justify-between"
                  style={{ backgroundColor: "#F59E0B", color: "#0F172A" }}
                >
                  <div
                    className="mx-auto w-10 h-2 rounded-full shrink-0"
                    style={{
                      backgroundColor: "rgba(15,23,42,0.22)",
                      border: "1px solid rgba(0,0,0,0.15)",
                    }}
                  />
                  <div className="space-y-1 px-0.5">
                    <div className="text-[12px] font-black leading-none uppercase">
                      TERM AND
                      <br />
                      CONDITION
                    </div>
                    <div className="text-[7.5px] font-bold" style={{ color: "#1E293B" }}>
                      Emergency &amp; Usage Guidelines
                    </div>
                    <ul className="space-y-1 text-[7px] font-medium leading-snug">
                      <li>• Authorized staff health badge. Present at entry &amp; triage.</li>
                      <li>• Scan QR for blood group, allergies &amp; SOS contacts.</li>
                      <li>• Return to {orgName || "HR Operations"} if found. DPDP 2023.</li>
                    </ul>
                  </div>
                  <div className="flex items-center justify-between px-0.5">
                    <div
                      className="h-6 w-6 rounded-full flex items-center justify-center text-[7px] font-black"
                      style={{ border: "1.5px solid #0F172A" }}
                    >
                      {(validUntil || "2028").slice(0, 4)}
                    </div>
                    <div className="text-[11px] font-black leading-none" style={{ color: "#FFFFFF" }}>
                      ↖ ↖
                    </div>
                  </div>
                  <div
                    className="rounded-xl p-1.5 grid grid-cols-2 gap-1 text-[7px] leading-tight"
                    style={{ backgroundColor: "#FFFFFF" }}
                  >
                    <div className="min-w-0">
                      <div style={{ color: "#64748B" }}>Emergency SOS:</div>
                      <div className="font-extrabold truncate" style={{ color: "#E11D48" }}>
                        {emp.emergency_phone || "1800-123-456"}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div style={{ color: "#64748B" }}>Office / Return:</div>
                      <div className="font-bold truncate">
                        {emp.office_phone || orgName || "HR Ops"}
                      </div>
                    </div>
                  </div>
                </div>
              );
            }

            return (
              <div
                className="w-[85.6mm] h-[54mm] rounded-lg p-2.5 flex flex-col justify-between"
                style={{ background: classicBg, color: classicText, border: classicBorder }}
              >
                <div
                  className="text-[9px] font-bold uppercase tracking-wider flex justify-between"
                  style={{ color: cardTheme === "white" ? "#E11D48" : "#FDA4AF" }}
                >
                  <span>Emergency Medical Scan</span>
                  <span className="font-mono" style={{ color: classicMuted }}>
                    DPDP 2023
                  </span>
                </div>
                <div className="flex items-center gap-2.5 my-auto">
                  <div className="p-1 rounded-lg shrink-0" style={{ backgroundColor: "#FFFFFF" }}>
                    <QRCodeSVG value={getEmployeeQrUrl(emp)} size={50} level="Q" fgColor="#0f172a" />
                  </div>
                  <div className="text-[8.5px] space-y-0.5 min-w-0">
                    <div className="font-bold truncate" style={{ color: classicText }}>
                      {emp.full_name}
                    </div>
                    {emp.emergency_phone && (
                      <div className="font-mono truncate" style={{ color: "#FB7185" }}>
                        SOS: {emp.emergency_phone}
                      </div>
                    )}
                    <div className="font-mono truncate" style={{ color: classicSub }}>
                      {emp.office_phone ? `Office: ${emp.office_phone}` : "Helpline: 1800-123-456"}
                    </div>
                    {emp.address && (
                      <div className="text-[7.5px] truncate" style={{ color: classicMuted }}>
                        {emp.address}
                      </div>
                    )}
                  </div>
                </div>
                <div
                  className="text-[8px] pt-0.5 flex justify-between"
                  style={{ borderTop: classicBorder, color: classicMuted }}
                >
                  <span className="truncate">Return to {orgName || "Family Portal"}</span>
                  <span>{emp.employee_id}</span>
                </div>
              </div>
            );
          };

          const rowPerPage = cardDesign === "lanyard" ? 3 : 4;
          const gridPerPage = cardDesign === "lanyard" ? 9 : 10;

          return (
            <>
              {/* SINGLE BLEED CARD PRINT */}
              {printMode === "single" && selectedEmp && (
                <div className="p-6 flex flex-col items-center justify-start">
                  <div className="text-[11px] text-slate-600 font-mono mb-4 uppercase tracking-wider">
                    {cardDesign === "lanyard"
                      ? "Lanyard Portrait Bleed Print · 54mm × 85.6mm"
                      : "CR80 Physical Bleed Print · 85.6mm × 54mm"}
                  </div>
                  <div className="flex flex-wrap gap-4 justify-center">
                    <div className="border border-dashed border-slate-400 p-1.5 rounded">
                      {renderPrintCardFront(selectedEmp)}
                    </div>
                    <div className="border border-dashed border-slate-400 p-1.5 rounded">
                      {renderPrintCardBack(selectedEmp)}
                    </div>
                  </div>
                </div>
              )}

              {/* FRONT + BACK SIDE-BY-SIDE ROW SHEET */}
              {printMode === "10up-both" &&
                Array.from(
                  { length: Math.ceil(selectedEmployeesList.length / rowPerPage) },
                  (_, pageIdx) =>
                    selectedEmployeesList.slice(pageIdx * rowPerPage, (pageIdx + 1) * rowPerPage),
                ).map((pageGroup, pageIdx, allPages) => (
                  <div key={pageIdx} className="a4-page-break mx-auto max-w-[190mm] flex flex-col">
                    <div className="text-[10px] font-mono text-slate-600 pb-2 mb-3 border-b border-slate-300 flex justify-between">
                      <span className="font-semibold">
                        {(orgName || "FAMILY CR80").toUpperCase()} PRODUCTION · SHEET {pageIdx + 1} OF{" "}
                        {allPages.length}
                      </span>
                      <span>
                        {cardDesign === "lanyard"
                          ? "LANYARD PORTRAIT · FRONT & BACK"
                          : "CLASSIC CR80 · FRONT & BACK"}
                      </span>
                    </div>

                    <div className="space-y-3">
                      {pageGroup.map((emp) => (
                        <div
                          key={emp.id}
                          className="grid grid-cols-2 gap-x-5 justify-items-center items-center"
                        >
                          <div className="border border-dashed border-slate-400 p-1 rounded-sm">
                            {renderPrintCardFront(emp)}
                          </div>
                          <div className="border border-dashed border-slate-400 p-1 rounded-sm">
                            {renderPrintCardBack(emp)}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="text-[9px] font-mono text-slate-500 pt-2.5 mt-3 border-t border-slate-300 flex justify-between">
                      <span>{orgName || "Family Health"} &amp; Emergency Identity Production</span>
                      <span>ISO/IEC 7810 CR80 Side-by-Side Row Layout</span>
                    </div>
                  </div>
                ))}

              {/* MULTI-PAGE FRONTS / DUPLEX BACKS */}
              {(printMode === "10up-fronts" || printMode === "10up-backs") &&
                Array.from(
                  { length: Math.ceil(selectedEmployeesList.length / gridPerPage) },
                  (_, pageIdx) =>
                    selectedEmployeesList.slice(pageIdx * gridPerPage, (pageIdx + 1) * gridPerPage),
                ).map((pageGroup, pageIdx, allPages) => {
                  const cols = cardDesign === "lanyard" ? 3 : 2;
                  const displayGroup =
                    printMode === "10up-backs" && cols === 2
                      ? pageGroup.reduce<EmployeeOption[]>((acc, curr, idx, arr) => {
                          if (idx % 2 === 0) {
                            const next = arr[idx + 1];
                            if (next) acc.push(next);
                            acc.push(curr);
                          }
                          return acc;
                        }, [])
                      : pageGroup;

                  return (
                    <div key={pageIdx} className="a4-page-break mx-auto max-w-[190mm] flex flex-col">
                      <div className="text-[10px] font-mono text-slate-600 pb-2 mb-3 border-b border-slate-300 flex justify-between">
                        <span className="font-semibold">
                          {(orgName || "FAMILY CR80").toUpperCase()} BATCH PRODUCTION · SHEET{" "}
                          {pageIdx + 1} OF {allPages.length}
                        </span>
                        <span>
                          {printMode === "10up-fronts" ? "FRONT SIDES" : "BACK SIDES"}
                        </span>
                      </div>

                      <div
                        className={`grid gap-x-4 gap-y-3 justify-items-center ${
                          cardDesign === "lanyard" ? "grid-cols-3" : "grid-cols-2"
                        }`}
                      >
                        {displayGroup.map((emp) => (
                          <div
                            key={emp.id}
                            className="border border-dashed border-slate-400 p-1 rounded-sm relative"
                          >
                            {printMode === "10up-fronts"
                              ? renderPrintCardFront(emp)
                              : renderPrintCardBack(emp)}
                          </div>
                        ))}
                      </div>

                      <div className="text-[9px] font-mono text-slate-500 pt-2.5 mt-3 border-t border-slate-300 flex justify-between">
                        <span>{orgName || "Family Health"} &amp; Emergency Identity Production</span>
                        <span>ISO/IEC 7810 CR80 Compliant Crop System</span>
                      </div>
                    </div>
                  );
                })}
            </>
          );
        })()}
      </div>
    </div>
  );
};
