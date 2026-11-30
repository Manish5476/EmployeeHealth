import React, { useState, useEffect } from "react";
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
  CheckCircle2,
  CheckSquare,
  Square,
  Layers,
  Eye,
  Radio,
  FileDown,
  X,
  RotateCcw,
  ExternalLink,
  Copy,
  Check,
  Archive,
  Upload,
  Users,
  Plus,
  Pencil,
  ChevronDown,
  Sparkles,
  ArrowUpLeft,
} from "lucide-react";
import { SimpleZipBuilder } from "@/lib/zip-builder";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { FamilyMemberCardModal } from "@/components/FamilyMemberCardModal";
import {
  type FamilyMemberCardItem,
  type FamilyTheme,
  buildDefaultBobFamily,
  loadStoredFamilyMembers,
  saveStoredFamilyMembers,
  getFamilyQrUrl,
  getFamilyThemePalette,
  drawFamilyCardToCanvas,
  drawFamilyCombinedCardToCanvas,
} from "@/lib/id-card-family";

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

type StudioPrintMode = "single" | "10up-fronts" | "10up-backs" | "10up-both";
type BatchEntityFilter = "all" | "employees" | "family";

export const IdCardStudioPage: React.FC = () => {
  const { organizationId, loading: authLoading } = useAuth();
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [selectedEmp, setSelectedEmp] = useState<EmployeeOption | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Family Member (Dependent) State
  const [familyMembers, setFamilyMembers] = useState<FamilyMemberCardItem[]>(() =>
    loadStoredFamilyMembers(),
  );
  const [selectedFamilyIds, setSelectedFamilyIds] = useState<Set<string>>(new Set());
  const [activeCardTarget, setActiveCardTarget] = useState<"employee" | "family">("employee");
  const [selectedFamilyId, setSelectedFamilyId] = useState<string | null>(null);
  const [familyTheme, setFamilyTheme] = useState<FamilyTheme>("emerald");
  const [familyModalOpen, setFamilyModalOpen] = useState(false);
  const [editingFamily, setEditingFamily] = useState<FamilyMemberCardItem | null>(null);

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

  // Organization Branding
  const [orgName, setOrgName] = useState<string>(
    () => localStorage.getItem("eh_org_branding_name") || "Family Health ID",
  );
  const [orgLogoDataUrl, setOrgLogoDataUrl] = useState<string | null>(
    () => localStorage.getItem("eh_org_branding_logo"),
  );

  // Right Studio Tabs & Export Options
  const [rightTab, setRightTab] = useState<"zip" | "print">("zip");
  const [specsOpen, setSpecsOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState<"preview" | "directory" | "bulk">("preview");

  // Bulk Export State
  const [bulkExporting, setBulkExporting] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<{
    current: number;
    total: number;
    empName: string;
  } | null>(null);
  const [bulkZipFormat, setBulkZipFormat] = useState<"combined" | "separate" | "fronts" | "backs">(
    "combined",
  );
  const [includeFamilyInBulk, setIncludeFamilyInBulk] = useState(true);
  const [batchFilter, setBatchFilter] = useState<BatchEntityFilter>("all");
  const [printMode, setPrintMode] = useState<StudioPrintMode>("10up-both");
  const [copiedLink, setCopiedLink] = useState(false);

  // Scalability Pagination (1,000+ employees): Directory & Print Batching
  const [dirPage, setDirPage] = useState(1);
  const [dirPageSize, setDirPageSize] = useState<10 | 25 | 50>(25);
  const [totalEmployeesCount, setTotalEmployeesCount] = useState(0);
  const [departments, setDepartments] = useState<string[]>([]);
  const [printBatchSize, setPrintBatchSize] = useState<20 | 50 | 100>(20);
  const [printBatchPage, setPrintBatchPage] = useState(1);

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

  // Load distinct departments once for filter dropdown
  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;
    const loadDepts = async () => {
      let q = supabase
        .from("employees")
        .select("department")
        .eq("is_active", true)
        .is("deleted_at", null);
      if (organizationId) q = q.eq("organization_id", organizationId);
      const { data } = await q;
      if (cancelled || !data) return;
      const unique = Array.from(
        new Set(data.map((r) => r.department).filter((d): d is string => Boolean(d))),
      ).sort();
      setDepartments(unique);
    };
    void loadDepts();
    return () => {
      cancelled = true;
    };
  }, [organizationId, authLoading]);

  // Fetch paginated active employees + seed sample family members under Bob Kumar (EMP-102)
  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;

    const loadEmps = async () => {
      setLoading(true);
      try {
        const from = (dirPage - 1) * dirPageSize;
        const to = from + dirPageSize - 1;

        let query = supabase
          .from("employees")
          .select("*", { count: "exact" })
          .eq("is_active", true)
          .is("deleted_at", null)
          .order("full_name")
          .range(from, to);

        if (organizationId) {
          query = query.eq("organization_id", organizationId);
        }
        if (departmentFilter !== "all") {
          query = query.eq("department", departmentFilter);
        }
        const trimmedSearch = search.trim();
        if (trimmedSearch) {
          query = query.or(
            `full_name.ilike.%${trimmedSearch}%,employee_id.ilike.%${trimmedSearch}%,department.ilike.%${trimmedSearch}%,designation.ilike.%${trimmedSearch}%`,
          );
        }

        const { data, count, error } = await query;
        if (error) throw error;
        if (cancelled) return;

        setTotalEmployeesCount(count ?? data?.length ?? 0);

        if (data && data.length > 0) {
          const empIds = data.map((e) => e.id);
          const bloodByEmpId = new Map<string, string>();
          const bloodByUserId = new Map<string, string>();

          const { data: medData } = await supabase
            .from("medical_profiles")
            .select("employee_id, owner_user_id, blood_group")
            .in("employee_id", empIds);

          medData?.forEach((m) => {
            if (m.employee_id && m.blood_group) bloodByEmpId.set(m.employee_id, m.blood_group);
            if (m.owner_user_id && m.blood_group) bloodByUserId.set(m.owner_user_id, m.blood_group);
          });

          const mapped: EmployeeOption[] = data.map((e) => ({
            ...e,
            blood_group:
              bloodByEmpId.get(e.id) || (e.user_id && bloodByUserId.get(e.user_id)) || e.blood_group || "O+",
            card_number: `CR80-${e.employee_id || "NEW"}`,
            valid_until: "2028-12-31",
          }));

          setEmployees(mapped);
          setSelectedEmp((prev) => {
            if (prev && mapped.some((m) => m.id === prev.id)) return prev;
            const bobEmp =
              mapped.find((e) => e.employee_id === "EMP-102") ||
              mapped.find((e) => e.full_name.toLowerCase().includes("bob")) ||
              mapped[0];
            return bobEmp;
          });
          setSelectedIds((prev) => {
            if (prev.size > 0) return prev;
            return new Set(mapped.map((e) => e.id));
          });

          const bobRef =
            mapped.find((e) => e.employee_id === "EMP-102") ||
            mapped.find((e) => e.full_name.toLowerCase().includes("bob")) ||
            mapped[0];

          // Pre-load 2 realistic family members under Bob Kumar (EMP-102) if none stored yet
          setFamilyMembers((prev) => {
            if (prev.length > 0) {
              setSelectedFamilyIds((fPrev) => (fPrev.size > 0 ? fPrev : new Set(prev.map((f) => f.id))));
              return prev;
            }
            const seeded = buildDefaultBobFamily(
              bobRef.id,
              bobRef.employee_id || "EMP-102",
              bobRef.full_name || "Bob Kumar",
              bobRef.department || "Operations",
              bobRef.emergency_phone || bobRef.phone || "+91 9876543211",
            );
            saveStoredFamilyMembers(seeded);
            setSelectedFamilyIds(new Set(seeded.map((f) => f.id)));
            return seeded;
          });
        } else {
          setEmployees([]);
        }
      } catch (err) {
        console.error("Failed to load employees:", err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadEmps();
    return () => {
      cancelled = true;
    };
  }, [organizationId, authLoading, dirPage, dirPageSize, search, departmentFilter]);

  // Load active card details when target employee changes
  useEffect(() => {
    if (!selectedEmp) return;
    const loadCardAndToken = async () => {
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
        if (activeCardTarget === "family" && activeFamilyMember) {
          const updated = familyMembers.map((f) =>
            f.id === activeFamilyMember.id ? { ...f, activeToken: data.raw_token } : f,
          );
          setFamilyMembers(updated);
          saveStoredFamilyMembers(updated);
        }
        setStatusMessage(
          `New 128-bit cryptographic token issued for ${
            activeCardTarget === "family" && activeFamilyMember
              ? activeFamilyMember.fullName
              : selectedEmp.full_name
          }.`,
        );
      }
    } catch (err: unknown) {
      setStatusMessage(`Issuance failed: ${(err as Error).message}`);
    } finally {
      setIssuing(false);
    }
  };

  const getEmployeeQrUrl = (emp: EmployeeOption, customToken?: string | null) => {
    const code =
      customToken ||
      (emp.id === selectedEmp?.id && rawToken ? rawToken : emp.employee_id || emp.id);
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

  const activeFamilyMember =
    familyMembers.find((f) => f.id === selectedFamilyId) || null;
  const isFamilyMode = activeCardTarget === "family" && activeFamilyMember !== null;

  const activeQrTargetUrl = isFamilyMode
    ? getFamilyQrUrl(activeFamilyMember)
    : selectedEmp
      ? getEmployeeQrUrl(selectedEmp, rawToken)
      : "";

  const activeEmpFamilyList = selectedEmp
    ? familyMembers.filter(
        (f) => f.parentId === selectedEmp.id || f.parentEmployeeId === selectedEmp.employee_id,
      )
    : [];

  const handleSaveFamilyMember = (member: FamilyMemberCardItem) => {
    setFamilyMembers((prev) => {
      const exists = prev.some((f) => f.id === member.id);
      const next = exists ? prev.map((f) => (f.id === member.id ? member : f)) : [...prev, member];
      saveStoredFamilyMembers(next);
      return next;
    });
    setSelectedFamilyIds((prev) => {
      const next = new Set(prev);
      next.add(member.id);
      return next;
    });
    setSelectedFamilyId(member.id);
    setActiveCardTarget("family");
    setStatusMessage(`Saved dependent card for ${member.fullName} (${member.dependentCode}).`);
  };

  // Directory & Batch Selection Helpers (Paginated)
  const totalDirPages = Math.max(1, Math.ceil(totalEmployeesCount / dirPageSize));
  const filteredEmps = employees;

  const selectedEmployeesList = employees.filter((e) => selectedIds.has(e.id));
  const selectedFamilyList = familyMembers.filter((f) => selectedFamilyIds.has(f.id));

  const effectiveBatchEmployees =
    batchFilter === "family" ? [] : selectedEmployeesList;
  const effectiveBatchFamily =
    !includeFamilyInBulk || batchFilter === "employees" ? [] : selectedFamilyList;
  const totalBatchSelected = effectiveBatchEmployees.length + effectiveBatchFamily.length;

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleToggleFamilySelect = (id: string) => {
    setSelectedFamilyIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSelectAll = () => {
    setSelectedIds(new Set(filteredEmps.map((e) => e.id)));
    setSelectedFamilyIds(new Set(familyMembers.map((f) => f.id)));
  };

  const handleClearSelection = () => {
    setSelectedIds(new Set());
    setSelectedFamilyIds(new Set());
  };

  // Classic & Lanyard Employee Canvas Generators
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

    ctx.fillStyle = "#F5A623";
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = "rgba(15, 23, 42, 0.22)";
    ctx.beginPath();
    ctx.roundRect(width / 2 - 68 * scale, 26 * scale, 136 * scale, 22 * scale, 11 * scale);
    ctx.fill();

    const yearText = (validDate || "2028").slice(0, 4);

    if (side === "front") {
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.roundRect(38 * scale, 78 * scale, width - 76 * scale, 470 * scale, 26 * scale);
      ctx.fill();

      ctx.fillStyle = "#0F172A";
      ctx.font = `900 ${18 * scale}px sans-serif`;
      ctx.fillText((orgName || "FAMILY HEALTH ID").toUpperCase(), 66 * scale, 122 * scale, width - 132 * scale);

      ctx.strokeStyle = "#0F172A";
      ctx.lineWidth = 3 * scale;
      ctx.beginPath();
      ctx.arc(96 * scale, 178 * scale, 28 * scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.font = `bold ${16 * scale}px sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText(yearText, 96 * scale, 184 * scale);
      ctx.textAlign = "left";

      ctx.fillStyle = "#E11D48";
      ctx.beginPath();
      ctx.roundRect(140 * scale, 160 * scale, 72 * scale, 36 * scale, 18 * scale);
      ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      ctx.font = `bold ${18 * scale}px sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText(emp.blood_group || "O+", 176 * scale, 184 * scale);
      ctx.textAlign = "left";

      ctx.fillStyle = "#E2E8F0";
      ctx.beginPath();
      ctx.roundRect(width - 260 * scale, 146 * scale, 192 * scale, 210 * scale, 20 * scale);
      ctx.fill();
      ctx.fillStyle = "#475569";
      ctx.font = `bold ${48 * scale}px sans-serif`;
      ctx.textAlign = "center";
      const initials = (emp.full_name || "EMP")
        .split(" ")
        .map((n) => n[0])
        .slice(0, 2)
        .join("")
        .toUpperCase();
      ctx.fillText(initials, width - 164 * scale, 266 * scale);
      ctx.textAlign = "left";

      ctx.fillStyle = "#0F172A";
      ctx.font = `900 ${40 * scale}px sans-serif`;
      ctx.fillText((emp.full_name || "EMPLOYEE").toUpperCase(), 66 * scale, 434 * scale, width - 132 * scale);
      ctx.fillStyle = "#64748B";
      ctx.font = `bold ${18 * scale}px sans-serif`;
      ctx.fillText(
        `${emp.designation || "Staff"} · ${emp.department || "General"}`.toUpperCase(),
        66 * scale,
        482 * scale,
        width - 132 * scale,
      );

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

      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.roundRect(374 * scale, 578 * scale, 226 * scale, 226 * scale, 24 * scale);
      ctx.fill();
      const qrCanvasElem = document.getElementById(`qr-canvas-${emp.id}`) as HTMLCanvasElement | null;
      if (qrCanvasElem) {
        ctx.drawImage(qrCanvasElem, 392 * scale, 596 * scale, 190 * scale, 190 * scale);
      }
    } else {
      ctx.fillStyle = "#0F172A";
      ctx.font = `900 ${46 * scale}px sans-serif`;
      ctx.fillText("TERM AND", 50 * scale, 152 * scale);
      ctx.fillText("CONDITION", 50 * scale, 204 * scale);
      ctx.font = `600 ${19 * scale}px sans-serif`;
      ctx.fillText("• Present at facility entry & triage.", 50 * scale, 290 * scale);
      ctx.fillText("• Scan QR for blood group & SOS.", 50 * scale, 340 * scale);
      ctx.fillText(`• Return to ${orgName || "HR Ops"} if found.`, 50 * scale, 390 * scale);

      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.roundRect(38 * scale, 824 * scale, width - 76 * scale, 134 * scale, 24 * scale);
      ctx.fill();
      ctx.fillStyle = "#0F172A";
      ctx.font = `bold ${20 * scale}px sans-serif`;
      ctx.fillText(`SOS: ${emp.emergency_phone || "1800-123-456"}`, 66 * scale, 892 * scale);
      ctx.fillText(`Office: ${emp.office_phone || orgName}`, 66 * scale, 926 * scale);
    }
    return canvas;
  };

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
    const width = 1012 * scale;
    const height = 638 * scale;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Could not acquire 2D canvas context");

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

    ctx.strokeStyle = theme === "white" ? "rgba(0,0,0,0.03)" : "rgba(255,255,255,0.04)";
    ctx.lineWidth = 1 * scale;
    for (let x = 0; x < width; x += 30 * scale) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }

    if (side === "front") {
      ctx.fillStyle = theme === "white" ? "#F1F5F9" : "rgba(255, 255, 255, 0.05)";
      ctx.fillRect(16 * scale, 16 * scale, width - 32 * scale, 84 * scale);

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
      ctx.fillText((orgName || "FAMILY HEALTH ID").toUpperCase(), titleOffsetX, 62 * scale, 650 * scale);
      ctx.fillStyle = theme === "white" ? "#2563EB" : "#14B8A6";
      ctx.font = `bold ${14 * scale}px monospace`;
      ctx.fillText("CR80 IDENTITY · ISO/IEC 7810 ID-1", titleOffsetX, 86 * scale);

      ctx.fillStyle = "#E11D48";
      ctx.beginPath();
      ctx.roundRect(width - 195 * scale, 32 * scale, 160 * scale, 54 * scale, 12 * scale);
      ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      ctx.font = `bold ${13 * scale}px sans-serif`;
      ctx.fillText("BLOOD TYPE", width - 179 * scale, 54 * scale);
      ctx.font = `bold ${26 * scale}px sans-serif`;
      ctx.fillText(emp.blood_group || "O+", width - 179 * scale, 78 * scale);

      // Gold Chip
      ctx.fillStyle = "#D97706";
      ctx.beginPath();
      ctx.roundRect(45 * scale, 125 * scale, 84 * scale, 68 * scale, 10 * scale);
      ctx.fill();

      // Photo Box
      ctx.fillStyle = theme === "white" ? "#E2E8F0" : "#1E293B";
      ctx.beginPath();
      ctx.roundRect(45 * scale, 220 * scale, 210 * scale, 260 * scale, 16 * scale);
      ctx.fill();
      ctx.fillStyle = theme === "white" ? "#64748B" : "#94A3B8";
      ctx.font = `bold ${60 * scale}px sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText(
        (emp.full_name || "EMP").slice(0, 2).toUpperCase(),
        150 * scale,
        365 * scale,
      );
      ctx.textAlign = "left";

      ctx.fillStyle = theme === "white" ? "#0F172A" : "#FFFFFF";
      ctx.font = `900 ${42 * scale}px sans-serif`;
      ctx.fillText(emp.full_name || "Employee", 290 * scale, 270 * scale, 670 * scale);
      ctx.fillStyle = theme === "white" ? "#2563EB" : "#38BDF8";
      ctx.font = `bold ${24 * scale}px sans-serif`;
      ctx.fillText(`${emp.designation || "Staff"} · ${emp.department || "General"}`, 290 * scale, 315 * scale);
      ctx.fillStyle = theme === "white" ? "#475569" : "#CBD5E1";
      ctx.font = `bold ${20 * scale}px monospace`;
      ctx.fillText(`ID: ${emp.employee_id || "EMP-0000"}${emp.date_of_birth ? ` · DOB: ${emp.date_of_birth}` : ""}`, 290 * scale, 362 * scale);
      if (emp.phone || emp.office_phone) {
        ctx.font = `${18 * scale}px monospace`;
        ctx.fillText(
          `${emp.phone ? `Mob: ${emp.phone}` : ""}${emp.phone && emp.office_phone ? " · " : ""}${emp.office_phone ? `Off: ${emp.office_phone}` : ""}`,
          290 * scale,
          400 * scale,
        );
      }

      ctx.fillStyle = theme === "white" ? "#64748B" : "#94A3B8";
      ctx.font = `bold ${16 * scale}px monospace`;
      ctx.fillText(cardNum, 45 * scale, height - 38 * scale);
      ctx.fillText(`EXP: ${validDate}`, width - 195 * scale, height - 38 * scale);
    } else {
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.roundRect(45 * scale, 200 * scale, 220 * scale, 220 * scale, 16 * scale);
      ctx.fill();
      const qrCanvasElem = document.getElementById(`qr-canvas-${emp.id}`) as HTMLCanvasElement | null;
      if (qrCanvasElem) {
        ctx.drawImage(qrCanvasElem, 55 * scale, 210 * scale, 200 * scale, 200 * scale);
      }
      ctx.fillStyle = theme === "white" ? "#E11D48" : "#FB7185";
      ctx.font = `bold ${22 * scale}px sans-serif`;
      ctx.fillText("EMERGENCY MEDICAL SCAN PROTOCOL", 295 * scale, 245 * scale);
      ctx.fillStyle = theme === "white" ? "#1E293B" : "#F8FAFC";
      ctx.font = `${18 * scale}px sans-serif`;
      ctx.fillText(`SOS: ${emp.emergency_phone || "1800-123-456"}`, 295 * scale, 295 * scale);
      ctx.fillText(`Office: ${emp.office_phone || orgName}`, 295 * scale, 330 * scale);
      ctx.fillStyle = theme === "white" ? "#64748B" : "#94A3B8";
      ctx.font = `${15 * scale}px monospace`;
      ctx.fillText("DPDP Act 2023 · Verified Emergency Card", 45 * scale, height - 38 * scale);
    }

    return canvas;
  };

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
    const frontCanvas = await drawCardToCanvas("front", emp, emp.card_number || `CR80-${emp.employee_id}`, emp.valid_until || "2028-12-31", dpi, theme, design);
    const backCanvas = await drawCardToCanvas("back", emp, emp.card_number || `CR80-${emp.employee_id}`, emp.valid_until || "2028-12-31", dpi, theme, design);
    const cardW = frontCanvas.width;
    const cardH = frontCanvas.height;

    const master = document.createElement("canvas");
    master.width = cardW * 2 + margin * 3;
    master.height = cardH + headerH + footerH + margin * 2;
    const ctx = master.getContext("2d");
    if (!ctx) throw new Error("Could not acquire master canvas context");

    ctx.fillStyle = "#0B1120";
    ctx.fillRect(0, 0, master.width, master.height);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `bold ${22 * scale}px sans-serif`;
    ctx.fillText(`CR80 ID CARD · ${emp.full_name.toUpperCase()} (${emp.employee_id})`, margin, 46 * scale);
    ctx.drawImage(frontCanvas, margin, headerH + margin, cardW, cardH);
    ctx.drawImage(backCanvas, margin * 2 + cardW, headerH + margin, cardW, cardH);
    return master;
  };

  const canvasToUint8Array = (canvas: HTMLCanvasElement): Uint8Array => {
    const dataUrl = canvas.toDataURL("image/png");
    const base64 = dataUrl.split(",")[1];
    const binaryStr = atob(base64);
    const bytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i++) bytes[i] = binaryStr.charCodeAt(i);
    return bytes;
  };

  const handleSingleExportPng = async (side: "front" | "back") => {
    if (isFamilyMode && activeFamilyMember) {
      const canvas = await drawFamilyCardToCanvas(
        side,
        activeFamilyMember,
        dpiOption,
        familyTheme,
        orgName,
        orgLogoDataUrl,
      );
      const link = document.createElement("a");
      link.download = `Dependent_${activeFamilyMember.dependentCode}_${side}_${dpiOption}DPI.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
      return;
    }
    if (!selectedEmp) return;
    const canvas = await drawCardToCanvas(side, selectedEmp, cardNumber, validUntil, dpiOption, cardTheme);
    const link = document.createElement("a");
    link.download = `IDCard_${selectedEmp.employee_id}_${side}_${dpiOption}DPI.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  const handleDownloadCombined = async () => {
    if (isFamilyMode && activeFamilyMember) {
      const master = await drawFamilyCombinedCardToCanvas(
        activeFamilyMember,
        dpiOption,
        familyTheme,
        orgName,
        orgLogoDataUrl,
      );
      const link = document.createElement("a");
      link.download = `${activeFamilyMember.dependentCode}_Combined_${dpiOption}DPI.png`;
      link.href = master.toDataURL("image/png");
      link.click();
      return;
    }
    if (!selectedEmp) return;
    const master = await drawCombinedCardToCanvas(selectedEmp, dpiOption, cardTheme);
    const link = document.createElement("a");
    link.download = `${selectedEmp.employee_id}_Combined_${dpiOption}DPI.png`;
    link.href = master.toDataURL("image/png");
    link.click();
  };

  const handleDownloadBothFiles = async () => {
    await handleSingleExportPng("front");
    setTimeout(() => void handleSingleExportPng("back"), 350);
  };

  const handleBulkZipExport = async () => {
    if (totalBatchSelected === 0) return;
    setBulkExporting(true);
    const zip = new SimpleZipBuilder();
    let completed = 0;

    try {
      for (const emp of effectiveBatchEmployees) {
        completed++;
        setBulkProgress({ current: completed, total: totalBatchSelected, empName: emp.full_name });
        const safeName = `${emp.employee_id}_${emp.full_name.replace(/[^a-zA-Z0-9]/g, "_")}`;

        if (bulkZipFormat === "combined") {
          const master = await drawCombinedCardToCanvas(emp, dpiOption, cardTheme);
          zip.addFile(`employees/${safeName}_Combined.png`, canvasToUint8Array(master));
        } else {
          if (bulkZipFormat === "separate" || bulkZipFormat === "fronts") {
            const front = await drawCardToCanvas("front", emp, emp.card_number || `CR80-${emp.employee_id}`, emp.valid_until || "2028-12-31", dpiOption, cardTheme);
            zip.addFile(`employees/${safeName}_Front.png`, canvasToUint8Array(front));
          }
          if (bulkZipFormat === "separate" || bulkZipFormat === "backs") {
            const back = await drawCardToCanvas("back", emp, emp.card_number || `CR80-${emp.employee_id}`, emp.valid_until || "2028-12-31", dpiOption, cardTheme);
            zip.addFile(`employees/${safeName}_Back.png`, canvasToUint8Array(back));
          }
        }
      }

      for (const fam of effectiveBatchFamily) {
        completed++;
        setBulkProgress({ current: completed, total: totalBatchSelected, empName: `${fam.fullName} (${fam.relation})` });
        const safeName = `${fam.dependentCode}_${fam.fullName.replace(/[^a-zA-Z0-9]/g, "_")}`;

        if (bulkZipFormat === "combined") {
          const master = await drawFamilyCombinedCardToCanvas(fam, dpiOption, familyTheme, orgName, orgLogoDataUrl);
          zip.addFile(`dependents/${safeName}_Combined.png`, canvasToUint8Array(master));
        } else {
          if (bulkZipFormat === "separate" || bulkZipFormat === "fronts") {
            const front = await drawFamilyCardToCanvas("front", fam, dpiOption, familyTheme, orgName, orgLogoDataUrl);
            zip.addFile(`dependents/${safeName}_Front.png`, canvasToUint8Array(front));
          }
          if (bulkZipFormat === "separate" || bulkZipFormat === "backs") {
            const back = await drawFamilyCardToCanvas("back", fam, dpiOption, familyTheme, orgName, orgLogoDataUrl);
            zip.addFile(`dependents/${safeName}_Back.png`, canvasToUint8Array(back));
          }
        }
      }

      const blob = zip.buildBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `CR80_Health_ID_Batch_${totalBatchSelected}_Cards_${dpiOption}DPI.zip`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusMessage(`Exported ${totalBatchSelected} card(s) into a single ZIP package.`);
    } catch (err) {
      console.error("Bulk ZIP export error:", err);
    } finally {
      setBulkExporting(false);
      setBulkProgress(null);
    }
  };

  const handleTriggerPrint = (mode: StudioPrintMode) => {
    setPrintMode(mode);
    setTimeout(() => window.print(), 250);
  };

  const famPalette = getFamilyThemePalette(familyTheme);

  const renderFamilyCardFrontUI = (fam: FamilyMemberCardItem, compact = false) => (
    <div
      className="w-full h-full rounded-2xl overflow-hidden shadow-xl flex flex-col justify-between relative"
      style={{
        background: `linear-gradient(135deg, ${famPalette.bgStart} 0%, ${famPalette.bgMid} 55%, ${famPalette.bgEnd} 100%)`,
        color: famPalette.text,
        border: `1.5px solid ${famPalette.border}`,
      }}
    >
      {/* Top-Left Accent Ribbon */}
      <div
        className="absolute top-0 left-0 h-1.5 w-28"
        style={{ backgroundColor: famPalette.ribbon }}
      />

      <div className={compact ? "p-3 pb-1.5" : "p-4 pb-2"}>
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {orgLogoDataUrl ? (
              <img
                src={orgLogoDataUrl}
                alt={orgName}
                className="h-5 w-5 rounded object-contain bg-white p-0.5 shrink-0"
              />
            ) : (
              <HeartPulse className="h-4 w-4 shrink-0" style={{ color: famPalette.accent }} />
            )}
            <div className="min-w-0">
              <span className="font-extrabold text-[11px] sm:text-xs tracking-wider uppercase block truncate">
                Dependent Health ID
              </span>
              <span className="text-[8px] font-mono block truncate" style={{ color: famPalette.subText }}>
                {orgName} · ISO/IEC 7810 ID-1
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span
              className="px-2 py-0.5 rounded-lg text-[9px] font-black uppercase tracking-wider text-slate-950"
              style={{ backgroundColor: famPalette.accent }}
            >
              {fam.relation}
            </span>
            <span className="px-2 py-0.5 rounded-lg bg-rose-600 text-white text-[10px] font-extrabold">
              {fam.bloodGroup}
            </span>
          </div>
        </div>

        {/* Center Body */}
        <div className="flex items-center gap-3 mt-2.5">
          {/* Photo */}
          <div
            className="w-14 sm:w-16 aspect-[3/4] rounded-xl relative overflow-hidden flex items-center justify-center shrink-0"
            style={{
              backgroundColor: familyTheme === "pearl" ? "#E2E8F0" : "rgba(255,255,255,0.1)",
              border: `2px solid ${famPalette.accent}`,
            }}
          >
            {fam.photoDataUrl ? (
              <img src={fam.photoDataUrl} alt={fam.fullName} className="w-full h-full object-cover" />
            ) : (
              <span className="font-bold text-sm">
                {fam.fullName
                  .split(" ")
                  .map((n) => n[0])
                  .slice(0, 2)
                  .join("")
                  .toUpperCase()}
              </span>
            )}
            <span className="absolute bottom-1 right-1 h-2.5 w-2.5 rounded-full bg-emerald-400 border border-white" />
          </div>

          {/* Info */}
          <div className="flex-1 min-w-0 space-y-0.5">
            <h3 className="font-extrabold text-sm sm:text-base leading-tight truncate">
              {fam.fullName}
            </h3>
            <p className="text-[10px] font-semibold truncate" style={{ color: famPalette.subText }}>
              {fam.relation} · DOB: {fam.dateOfBirth || "N/A"}
            </p>
            <p className="text-[9.5px] font-mono truncate" style={{ color: famPalette.muted }}>
              ID: {fam.dependentCode}
            </p>
            <p
              className="text-[9.5px] font-mono font-bold truncate"
              style={{ color: familyTheme === "pearl" ? "#E11D48" : "#FDA4AF" }}
            >
              SOS: {fam.emergencyContact || "1800-123-456"}
            </p>
            <p className="text-[8.5px] truncate opacity-80">{fam.medicalNotes}</p>
          </div>

          {/* Compact QR */}
          <div className="bg-white p-1.5 rounded-xl shadow-md shrink-0">
            <QRCodeSVG
              value={getFamilyQrUrl(fam)}
              size={compact ? 50 : 60}
              level="Q"
              fgColor="#0f172a"
              bgColor="#ffffff"
            />
          </div>
        </div>
      </div>

      {/* Primary Employee Reference Strip */}
      <div
        className="px-4 py-2 flex items-center justify-between text-[8.5px] font-mono"
        style={{
          backgroundColor: famPalette.stripBg,
          borderTop: `1px solid ${famPalette.border}`,
        }}
      >
        <div className="min-w-0 truncate">
          <span className="opacity-70">PRIMARY HOLDER: </span>
          <span className="font-bold">{fam.parentName.toUpperCase()}</span>
        </div>
        <div className="shrink-0 ml-2">
          <span className="opacity-80">REF: {fam.parentEmployeeId} · </span>
          <span className="font-bold">EXP: {fam.validUntil}</span>
        </div>
      </div>
    </div>
  );

  const renderFamilyCardBackUI = (fam: FamilyMemberCardItem, compact = false) => (
    <div
      className="w-full h-full rounded-2xl overflow-hidden shadow-xl flex flex-col justify-between relative"
      style={{
        background: `linear-gradient(135deg, ${famPalette.bgStart} 0%, ${famPalette.bgMid} 55%, ${famPalette.bgEnd} 100%)`,
        color: famPalette.text,
        border: `1.5px solid ${famPalette.border}`,
      }}
    >
      <div className={compact ? "p-3 space-y-2" : "p-4 space-y-2.5"}>
        <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider">
          <span style={{ color: famPalette.subText }}>Dependent Emergency Dossier</span>
          <span className="font-mono opacity-75">DPDP 2023</span>
        </div>

        <div className="flex items-center gap-3.5 my-auto">
          <div className="bg-white p-1.5 rounded-xl shadow-md shrink-0">
            <QRCodeSVG
              value={getFamilyQrUrl(fam)}
              size={compact ? 64 : 82}
              level="Q"
              fgColor="#0f172a"
              bgColor="#ffffff"
            />
          </div>
          <div className="min-w-0 space-y-1 text-[10px]">
            <p className="font-bold text-xs truncate">{fam.fullName}</p>
            <p className="text-rose-400 font-bold">
              Blood: {fam.bloodGroup} · {fam.relation}
            </p>
            <p className="opacity-85 truncate">{fam.medicalNotes}</p>
            <p className="font-mono text-[9px]" style={{ color: famPalette.subText }}>
              Primary: {fam.parentName} ({fam.parentEmployeeId})
            </p>
            <p className="font-mono text-[9px] opacity-85">SOS: {fam.emergencyContact}</p>
          </div>
        </div>
      </div>

      <div
        className="px-4 py-1.5 flex items-center justify-between text-[8.5px] font-mono"
        style={{
          backgroundColor: famPalette.stripBg,
          borderTop: `1px solid ${famPalette.border}`,
        }}
      >
        <span>SERIAL: {fam.cardNumber}</span>
        <span>{fam.parentDepartment}</span>
      </div>
    </div>
  );

  // Unified Print Card Helpers (Supports Employees + Family Dependents)
  const renderPrintEmployeeFront = (emp: EmployeeOption) => {
    if (cardDesign === "lanyard") {
      return (
        <div
          className="w-[54mm] h-[85.6mm] rounded-[14px] p-2.5 flex flex-col justify-between"
          style={{ backgroundColor: "#F59E0B", color: "#0F172A" }}
        >
          <div
            className="mx-auto w-10 h-2 rounded-full shrink-0"
            style={{ backgroundColor: "rgba(15,23,42,0.22)" }}
          />
          <div className="rounded-xl p-2 bg-white space-y-1">
            <div className="flex items-center gap-1.5 border-b border-slate-100 pb-1">
              {orgLogoDataUrl && (
                <img src={orgLogoDataUrl} alt={orgName} className="h-3.5 w-3.5 rounded object-contain" />
              )}
              <span className="text-[7.5px] font-black uppercase truncate">{orgName}</span>
            </div>
            <div className="text-[10px] font-black uppercase truncate">{emp.full_name}</div>
            <div className="text-[7.5px] font-bold text-slate-500 uppercase truncate">
              {emp.designation} · {emp.department}
            </div>
          </div>
          <div className="grid grid-cols-12 gap-1.5 flex-1 mt-1.5">
            <div className="col-span-7 rounded-xl p-1.5 bg-white text-[7px] flex flex-col justify-between">
              <div>
                <div className="text-slate-500">ID:</div>
                <div className="font-extrabold">{emp.employee_id}</div>
              </div>
              <div>
                <div className="text-slate-500">Mob:</div>
                <div className="font-bold truncate">{emp.phone || "N/A"}</div>
              </div>
              <div>
                <div className="text-slate-500">DOB:</div>
                <div className="font-bold">{emp.date_of_birth || "N/A"}</div>
              </div>
            </div>
            <div className="col-span-5 bg-white rounded-xl p-1 flex items-center justify-center">
              <QRCodeSVG value={getEmployeeQrUrl(emp)} size={48} level="Q" fgColor="#0f172a" />
            </div>
          </div>
        </div>
      );
    }

    const bg =
      cardTheme === "navy"
        ? "linear-gradient(135deg, #09152B 0%, #10284E 60%, #173B6D 100%)"
        : cardTheme === "slate"
          ? "linear-gradient(135deg, #0F172A 0%, #1E293B 100%)"
          : "#FFFFFF";
    const text = cardTheme === "white" ? "#0F172A" : "#FFFFFF";

    return (
      <div
        className="w-[85.6mm] h-[54mm] rounded-lg p-3 flex flex-col justify-between"
        style={{ background: bg, color: text, border: "1px solid rgba(148,163,184,0.35)" }}
      >
        <div className="flex justify-between items-center text-[10px]">
          <div className="flex items-center gap-1.5 min-w-0">
            {orgLogoDataUrl && (
              <img src={orgLogoDataUrl} alt={orgName} className="h-4 w-4 rounded object-contain bg-white p-0.5" />
            )}
            <span className="font-extrabold tracking-wider uppercase truncate">{orgName}</span>
          </div>
          <span className="font-bold px-1.5 py-0.5 rounded text-[9px] bg-rose-600 text-white">
            {emp.blood_group || "O+"}
          </span>
        </div>
        <div className="my-auto">
          <div className="text-xs font-black truncate">{emp.full_name}</div>
          <div className="text-[10px] opacity-80 truncate">
            {emp.designation} · {emp.department}
          </div>
          <div className="text-[8.5px] font-mono opacity-75">
            ID: {emp.employee_id}
            {emp.date_of_birth ? ` · DOB: ${emp.date_of_birth}` : ""}
          </div>
        </div>
        <div className="text-[8px] font-mono pt-1 border-t border-current/20 flex justify-between opacity-75">
          <span>{emp.card_number || `CR80-${emp.employee_id}`}</span>
          <span>EXP: {validUntil}</span>
        </div>
      </div>
    );
  };

  const renderPrintEmployeeBack = (emp: EmployeeOption) => (
    <div
      className="w-[85.6mm] h-[54mm] rounded-lg p-2.5 flex flex-col justify-between"
      style={{
        background: "linear-gradient(135deg, #09152B 0%, #10284E 100%)",
        color: "#FFFFFF",
      }}
    >
      <div className="text-[9px] font-bold uppercase tracking-wider text-rose-300 flex justify-between">
        <span>Emergency Medical Scan</span>
        <span className="font-mono text-[var(--app-text)]">DPDP 2023</span>
      </div>
      <div className="flex items-center gap-2.5 my-auto">
        <div className="p-1 rounded-lg bg-white shrink-0">
          <QRCodeSVG value={getEmployeeQrUrl(emp)} size={50} level="Q" fgColor="#0f172a" />
        </div>
        <div className="text-[8.5px] space-y-0.5 min-w-0">
          <div className="font-bold truncate">{emp.full_name}</div>
          <div className="font-mono text-rose-300 truncate">
            SOS: {emp.emergency_phone || "1800-123-456"}
          </div>
          <div className="font-mono text-teal-300 truncate">
            Office: {emp.office_phone || orgName}
          </div>
        </div>
      </div>
      <div className="text-[8px] pt-0.5 border-t border-white/20 flex justify-between text-[var(--app-text)]">
        <span>Return to {orgName}</span>
        <span>{emp.employee_id}</span>
      </div>
    </div>
  );

  type PrintCardEntry =
    | { kind: "employee"; emp: EmployeeOption }
    | { kind: "family"; fam: FamilyMemberCardItem };

  const printEntries: PrintCardEntry[] = [
    ...effectiveBatchEmployees.map((emp) => ({ kind: "employee" as const, emp })),
    ...effectiveBatchFamily.map((fam) => ({ kind: "family" as const, fam })),
  ];

  const totalPrintBatches = Math.max(1, Math.ceil(printEntries.length / printBatchSize));
  const safePrintBatchPage = Math.min(printBatchPage, totalPrintBatches);
  const printStartIdx = (safePrintBatchPage - 1) * printBatchSize;
  const activePrintEntries = printEntries.slice(printStartIdx, printStartIdx + printBatchSize);

  return (
    <div className="space-y-5 w-full text-[var(--app-text)] print:m-0 print:p-0 print:bg-white print:text-slate-900">
      <div id="studio-interactive-ui" className="w-full space-y-5">
        {/* Hidden QR Canvases for Instantaneous Native Canvas Export */}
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
          {familyMembers.map((fam) => (
            <QRCodeCanvas
              key={fam.id}
              id={`qr-canvas-fam-${fam.id}`}
              value={getFamilyQrUrl(fam)}
              size={256}
              level="Q"
              includeMargin={false}
            />
          ))}
        </div>

        {/* TOP HEADER BAR (Dark Pro Studio) */}
        <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-[var(--app-surface)] border border-[var(--app-border)] shadow-2xs rounded-2xl px-4 py-3 shadow-lg">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-teal-500/15 border border-teal-500/30 flex items-center justify-center text-[var(--app-accent)] shrink-0">
              <CreditCard className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-[var(--app-text)] tracking-tight truncate">
                CR80 Health ID Studio
              </h1>
              <p className="text-[11px] text-[var(--app-text-muted)] truncate">
                85.6 × 54 mm physical card production · 3D flip inspection · Primary &amp; Dependent IDs
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {/* 300 DPI | 600 DPI Segmented Toggle */}
            <div className="flex items-center rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setDpiOption(300)}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                  dpiOption === 300
                    ? "bg-[var(--app-accent)] text-white"
                    : "text-[var(--app-text-muted)] hover:text-white"
                }`}
              >
                300 DPI
              </button>
              <button
                type="button"
                onClick={() => setDpiOption(600)}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                  dpiOption === 600
                    ? "bg-[var(--app-accent)] text-white"
                    : "text-[var(--app-text-muted)] hover:text-white"
                }`}
              >
                600 DPI
              </button>
            </div>

            <Button
              variant="outline"
              onClick={() => handleTriggerPrint("single")}
              className="border-white/15 bg-transparent hover:bg-white/5 text-[var(--app-text)] text-xs h-9 px-3.5 rounded-xl flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5 text-[var(--app-text-muted)]" />
              <span>Print Single</span>
            </Button>

            {/* Single Glowing Teal Primary CTA */}
            <Button
              onClick={handleBulkZipExport}
              disabled={bulkExporting || totalBatchSelected === 0}
              className="bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white font-semibold text-xs h-9 px-4 rounded-xl shadow-xs flex items-center gap-2 cursor-pointer"
            >
              <Archive className="h-3.5 w-3.5" />
              <span>
                {bulkExporting
                  ? `Exporting (${bulkProgress?.current || 0}/${bulkProgress?.total || 0})...`
                  : `Batch Export (${totalBatchSelected} Selected)`}
              </span>
            </Button>
          </div>
        </header>

        {statusMessage && (
          <div className="px-4 py-2.5 rounded-xl bg-teal-500/10 border border-teal-500/30 text-teal-300 text-xs flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {statusMessage}
            </span>
            <button
              type="button"
              onClick={() => setStatusMessage(null)}
              className="text-teal-200 hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Mobile Tab Switcher */}
        <div className="md:hidden grid grid-cols-3 gap-1 p-1 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)] shadow-2xs">
          {(["preview", "directory", "bulk"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setMobileTab(tab)}
              className={`py-2 rounded-lg text-xs font-semibold capitalize ${
                mobileTab === tab ? "bg-[var(--app-accent)] text-white" : "text-[var(--app-text-muted)]"
              }`}
            >
              {tab === "bulk" ? "Export & Print" : tab}
            </button>
          ))}
        </div>

        {/* 3-COLUMN PRO STUDIO WORKSPACE */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* LEFT PANEL: Directory & Family Manager (col-span-3) */}
          <div
            className={`xl:col-span-3 space-y-4 ${
              mobileTab !== "directory" ? "hidden md:block" : "block"
            }`}
          >
            {/* Primary Employee Directory */}
            <div className="bg-[var(--app-surface)] border border-[var(--app-border)] shadow-2xs rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--app-text)] flex items-center gap-2">
                  <Users className="h-3.5 w-3.5 text-[var(--app-accent)]" />
                  <span>Directory ({totalEmployeesCount})</span>
                </h2>
                <span className="text-[11px] font-mono text-teal-400">
                  {selectedIds.size} checked
                </span>
              </div>

              {/* Search */}
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-slate-500 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setDirPage(1);
                  }}
                  placeholder="Filter by name, ID, department..."
                  className="w-full h-9 pl-8 pr-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--app-accent)]"
                />
              </div>

              {/* Clean Department Filter Dropdown (No Horizontal Scrollbar) */}
              <select
                value={departmentFilter}
                onChange={(e) => {
                  setDepartmentFilter(e.target.value);
                  setDirPage(1);
                }}
                className="w-full h-8 px-2.5 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] text-xs text-[var(--app-text)] focus:outline-none focus:border-[var(--app-accent)]"
              >
                <option value="all">All Departments ({totalEmployeesCount})</option>
                {departments.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>

              <div className="flex items-center justify-between text-[11px]">
                <button
                  type="button"
                  onClick={handleSelectAll}
                  className="text-[var(--app-accent)] hover:underline font-medium cursor-pointer"
                >
                  Select Page ({filteredEmps.length})
                </button>
                <button
                  type="button"
                  onClick={handleClearSelection}
                  className="text-[var(--app-text-muted)] hover:text-white cursor-pointer"
                >
                  Clear Selection
                </button>
              </div>

              <div className="space-y-1.5 max-h-[270px] overflow-y-auto pr-1">
                {loading ? (
                  <p className="text-xs text-slate-500 py-6 text-center">Loading directory...</p>
                ) : (
                  filteredEmps.map((emp) => {
                    const isViewing = selectedEmp?.id === emp.id && activeCardTarget === "employee";
                    const isChecked = selectedIds.has(emp.id);
                    const famCount = familyMembers.filter(
                      (f) => f.parentId === emp.id || f.parentEmployeeId === emp.employee_id,
                    ).length;

                    return (
                      <div
                        key={emp.id}
                        onClick={() => {
                          setSelectedEmp(emp);
                          setActiveCardTarget("employee");
                          setIsFlipped(false);
                        }}
                        className={`p-2.5 rounded-xl border transition-all cursor-pointer flex items-center gap-2.5 ${
                          isViewing
                            ? "bg-teal-500/10 border-[var(--app-accent)]/60"
                            : "bg-[var(--app-surface-2)]/60 border-[var(--app-border)] hover:border-[var(--app-accent)]/40"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleSelect(emp.id);
                          }}
                          className="text-[var(--app-text-muted)] hover:text-[var(--app-accent)] shrink-0 cursor-pointer"
                        >
                          {isChecked ? (
                            <CheckSquare className="h-4 w-4 text-[var(--app-accent)]" />
                          ) : (
                            <Square className="h-4 w-4" />
                          )}
                        </button>

                        <div className="h-8 w-8 rounded-lg bg-slate-800 border border-white/10 flex items-center justify-center text-[11px] font-bold text-[var(--app-text)] shrink-0">
                          {emp.full_name.slice(0, 2).toUpperCase()}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-semibold text-[var(--app-text)] truncate">
                              {emp.full_name}
                            </span>
                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 shrink-0">
                              {emp.blood_group || "O+"}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-[var(--app-text-muted)]">
                            <span className="font-mono truncate">{emp.employee_id}</span>
                            <span>·</span>
                            <span className="truncate">{emp.department || "General"}</span>
                            {famCount > 0 && (
                              <span className="ml-auto px-1.5 py-0.2 rounded bg-teal-500/15 text-[var(--app-accent)] font-semibold shrink-0">
                                {famCount} Family
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Directory Pagination Bar */}
              <div className="pt-2 border-t border-[var(--app-border)] flex items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={dirPage <= 1 || loading}
                    onClick={() => setDirPage((p) => Math.max(1, p - 1))}
                    className="px-2 py-1 rounded-lg bg-[var(--app-surface-2)] border border-[var(--app-border)] text-[var(--app-text)] disabled:opacity-40 hover:border-white/25 cursor-pointer"
                  >
                    Prev
                  </button>
                  <span className="px-1.5 font-mono text-[var(--app-text-muted)]">
                    {dirPage}/{totalDirPages}
                  </span>
                  <button
                    type="button"
                    disabled={dirPage >= totalDirPages || loading}
                    onClick={() => setDirPage((p) => Math.min(totalDirPages, p + 1))}
                    className="px-2 py-1 rounded-lg bg-[var(--app-surface-2)] border border-[var(--app-border)] text-[var(--app-text)] disabled:opacity-40 hover:border-white/25 cursor-pointer"
                  >
                    Next
                  </button>
                </div>
                <select
                  value={dirPageSize}
                  onChange={(e) => {
                    setDirPageSize(Number(e.target.value) as 10 | 25 | 50);
                    setDirPage(1);
                  }}
                  aria-label="Employees per page"
                  className="h-7 px-1.5 rounded-lg bg-[var(--app-surface-2)] border border-[var(--app-border)] text-[10.5px] text-[var(--app-text)]"
                >
                  <option value={10}>10 / pg</option>
                  <option value={25}>25 / pg</option>
                  <option value={50}>50 / pg</option>
                </select>
              </div>
            </div>

            {/* LINKED FAMILY MEMBERS SECTION */}
            {selectedEmp && (
              <div className="bg-[var(--app-surface)] border border-[var(--app-border)] shadow-2xs rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--app-text)] flex items-center gap-1.5">
                      <HeartPulse className="h-3.5 w-3.5 text-[var(--app-accent)]" />
                      <span className="truncate">Family Dependents</span>
                    </h2>
                    <p className="text-[10px] text-[var(--app-text-muted)] truncate">
                      Linked to {selectedEmp.full_name} ({selectedEmp.employee_id})
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingFamily(null);
                      setFamilyModalOpen(true);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-[#14B8A6]/15 hover:bg-[#14B8A6]/25 border border-[var(--app-accent)]/35 text-[var(--app-accent)] text-[11px] font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <Plus className="h-3 w-3" />
                    <span>Add</span>
                  </button>
                </div>

                {activeEmpFamilyList.length === 0 ? (
                  <p className="text-[11px] text-slate-500 py-3 text-center border border-dashed border-white/10 rounded-xl">
                    No family dependents linked yet. Click + Add to create one.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {activeEmpFamilyList.map((fam) => {
                      const isViewing = activeCardTarget === "family" && selectedFamilyId === fam.id;
                      const isChecked = selectedFamilyIds.has(fam.id);

                      return (
                        <div
                          key={fam.id}
                          onClick={() => {
                            setSelectedFamilyId(fam.id);
                            setActiveCardTarget("family");
                            setIsFlipped(false);
                          }}
                          className={`p-2.5 rounded-xl border transition-all cursor-pointer flex items-center gap-2 ${
                            isViewing
                              ? "bg-teal-500/15 border-[var(--app-accent)]"
                              : "bg-[var(--app-surface-2)]/60 border-[var(--app-border)] hover:border-[var(--app-accent)]/40"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleFamilySelect(fam.id);
                            }}
                            className="text-[var(--app-text-muted)] hover:text-[var(--app-accent)] shrink-0 cursor-pointer"
                          >
                            {isChecked ? (
                              <CheckSquare className="h-4 w-4 text-[var(--app-accent)]" />
                            ) : (
                              <Square className="h-4 w-4" />
                            )}
                          </button>

                          <div className="h-8 w-8 rounded-lg bg-emerald-950 border border-teal-500/30 overflow-hidden flex items-center justify-center text-[10px] font-bold text-teal-300 shrink-0">
                            {fam.photoDataUrl ? (
                              <img src={fam.photoDataUrl} alt={fam.fullName} className="h-full w-full object-cover" />
                            ) : (
                              fam.fullName.slice(0, 2).toUpperCase()
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-semibold text-[var(--app-text)] truncate">
                                {fam.fullName}
                              </span>
                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 shrink-0">
                                {fam.bloodGroup}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 text-[10px] text-[var(--app-text-muted)]">
                              <span className="text-teal-300 font-semibold">{fam.relation}</span>
                              <span>·</span>
                              <span className="font-mono truncate">{fam.dependentCode}</span>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingFamily(fam);
                              setFamilyModalOpen(true);
                            }}
                            title="Edit dependent"
                            className="p-1 rounded-md text-[var(--app-text-muted)] hover:text-white hover:bg-white/10 shrink-0 cursor-pointer"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Organization Branding Card */}
            <div className="bg-[var(--app-surface)] border border-[var(--app-border)] shadow-2xs rounded-2xl p-4 space-y-2.5">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--app-text)] flex items-center gap-2">
                <Building className="h-3.5 w-3.5 text-[var(--app-accent)]" />
                <span>Organization Branding</span>
              </h2>
              <input
                type="text"
                value={orgName}
                onChange={(e) => handleOrgNameChange(e.target.value)}
                placeholder="Company / Organization Name"
                className="w-full h-8 px-2.5 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] text-xs text-white focus:outline-none focus:border-[var(--app-accent)]"
              />
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {orgLogoDataUrl ? (
                    <img
                      src={orgLogoDataUrl}
                      alt="Logo"
                      className="h-8 w-8 rounded-lg object-contain bg-white p-0.5 shrink-0"
                    />
                  ) : (
                    <div className="h-8 w-8 rounded-lg bg-[var(--app-surface-2)] border border-[var(--app-border)] flex items-center justify-center text-slate-500 shrink-0">
                      <Building className="h-3.5 w-3.5" />
                    </div>
                  )}
                  <span className="text-[11px] text-[var(--app-text-muted)] truncate">
                    {orgLogoDataUrl ? "Logo active" : "No logo"}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <label className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-medium text-white">
                    <Upload className="h-3 w-3 text-[var(--app-accent)]" />
                    <span>{orgLogoDataUrl ? "Change" : "Upload"}</span>
                    <input type="file" accept="image/*" onChange={handleOrgLogoUpload} className="hidden" />
                  </label>
                  {orgLogoDataUrl && (
                    <button
                      type="button"
                      onClick={clearOrgLogo}
                      className="p-1 rounded-lg text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* CENTER PANEL: 3D Inspection Stage (col-span-5) */}
          <div
            className={`xl:col-span-5 space-y-4 ${
              mobileTab !== "preview" ? "hidden md:block" : "block"
            }`}
          >
            {selectedEmp && (
              <>
                {/* Top Floating Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 bg-[var(--app-surface)] border border-[var(--app-border)] shadow-2xs rounded-2xl px-3.5 py-2.5 text-xs">
                  <div className="flex items-center gap-2">
                    <Badge
                      className={
                        isFamilyMode
                          ? "bg-teal-500/20 text-[var(--app-accent)] border border-[var(--app-accent)]/40 text-[10px] font-bold"
                          : "bg-blue-500/20 text-blue-300 border border-blue-400/30 text-[10px] font-bold"
                      }
                    >
                      {isFamilyMode ? "Family Dependent" : "Primary Employee"}
                    </Badge>

                    {!isFamilyMode ? (
                      <div className="flex items-center gap-1.5">
                        {(["navy", "slate", "white"] as const).map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setCardTheme(t)}
                            title={`${t} theme`}
                            className={`h-4 w-4 rounded-full cursor-pointer border border-white/20 ${
                              t === "navy" ? "bg-[#0B1E3F]" : t === "slate" ? "bg-slate-600" : "bg-white"
                            } ${cardTheme === t ? "ring-2 ring-[#14B8A6] ring-offset-1 ring-offset-[#111827]" : "opacity-70"}`}
                          />
                        ))}
                        <button
                          type="button"
                          onClick={() => setCardDesign(cardDesign === "classic" ? "lanyard" : "classic")}
                          className="ml-1 px-2 py-0.5 rounded-lg bg-[var(--app-surface-2)] border border-[var(--app-border)] text-[10px] font-semibold text-[var(--app-text)] hover:text-white cursor-pointer"
                        >
                          {cardDesign === "classic" ? "Classic CR80" : "Lanyard"}
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        {(
                          [
                            { id: "emerald", color: "bg-emerald-600", label: "Deep Emerald" },
                            { id: "burgundy", color: "bg-rose-700", label: "Warm Burgundy" },
                            { id: "pearl", color: "bg-slate-200", label: "Soft Pearl" },
                          ] as const
                        ).map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            title={t.label}
                            onClick={() => setFamilyTheme(t.id)}
                            className={`h-4 w-4 rounded-full cursor-pointer border border-white/20 ${t.color} ${
                              familyTheme === t.id
                                ? "ring-2 ring-[#14B8A6] ring-offset-1 ring-offset-[#111827]"
                                : "opacity-70"
                            }`}
                          />
                        ))}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setViewMode(viewMode === "flip" ? "dual" : "flip")}
                    className="px-2.5 py-1 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] text-[var(--app-text)] hover:text-white text-[11px] font-medium flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3 text-[var(--app-accent)]" />
                    <span>{viewMode === "flip" ? "Side-by-Side View" : "Interactive 3D View"}</span>
                  </button>
                </div>

                {/* Dot-Grid Studio Stage with Radial Spotlight */}
                <div className="relative rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4 sm:p-6 overflow-hidden bg-[radial-gradient(var(--app-border)_1px,transparent_1px)] [background-size:16px_16px]">
                  <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(20,184,166,0.14)_0%,transparent_65%)]" />

                  {viewMode === "flip" ? (
                    <div className="relative z-10 flex flex-col items-center space-y-4">
                      <div
                        className={`relative w-full cursor-pointer select-none drop-shadow-[0_20px_40px_rgba(0,0,0,0.65)] ${
                          !isFamilyMode && cardDesign === "lanyard"
                            ? "max-w-[270px] aspect-[54/85.6]"
                            : "max-w-[430px] aspect-[85.6/54]"
                        }`}
                        style={{ perspective: "1200px" }}
                        onClick={() => setIsFlipped(!isFlipped)}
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
                          {/* FRONT (3D) */}
                          <div
                            style={{
                              backfaceVisibility: "hidden",
                              WebkitBackfaceVisibility: "hidden",
                              transform: "rotateY(0deg)",
                            }}
                            className="absolute inset-0 w-full h-full"
                          >
                            {isFamilyMode ? (
                              renderFamilyCardFrontUI(activeFamilyMember)
                            ) : cardDesign === "lanyard" ? (
                              <div className="w-full h-full rounded-[22px] bg-amber-500 text-slate-900 p-3.5 flex flex-col justify-between border-2 border-amber-600/30 shadow-xl">
                                <div className="mx-auto w-14 h-2.5 rounded-full bg-slate-900/20 shrink-0" />
                                <div className="bg-white rounded-2xl p-2.5 space-y-1.5 shadow-2xs">
                                  <div className="flex items-center gap-1.5 border-b border-slate-100 pb-1">
                                    {orgLogoDataUrl ? (
                                      <img src={orgLogoDataUrl} alt={orgName} className="h-4 w-4 rounded object-contain" />
                                    ) : (
                                      <HeartPulse className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                                    )}
                                    <span className="text-[8.5px] font-black uppercase truncate">{orgName}</span>
                                  </div>
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="space-y-1">
                                      <div className="h-7 w-7 rounded-full border-2 border-slate-900 flex items-center justify-center text-[8px] font-black">
                                        {(validUntil || "2028").slice(0, 4)}
                                      </div>
                                      <span className="inline-block px-2 py-0.5 rounded-full bg-rose-600 text-white text-[9.5px] font-extrabold">
                                        {selectedEmp.blood_group || "O+"}
                                      </span>
                                    </div>
                                    <div className="w-16 aspect-[4/4.5] rounded-xl bg-slate-100 border border-slate-200 flex flex-col items-center justify-center text-slate-500 shrink-0">
                                      <User className="h-6 w-6 text-slate-600" />
                                      <span className="text-[6.5px] font-mono uppercase">Photo</span>
                                    </div>
                                  </div>
                                  <div>
                                    <h3 className="font-black text-sm uppercase leading-tight truncate">
                                      {selectedEmp.full_name}
                                    </h3>
                                    <p className="text-[8.5px] font-bold text-slate-500 uppercase truncate">
                                      {selectedEmp.designation} · {selectedEmp.department}
                                    </p>
                                  </div>
                                </div>
                                <div className="grid grid-cols-12 gap-2 flex-1 mt-2">
                                  <div className="col-span-7 bg-white rounded-2xl p-2.5 text-[8.5px] space-y-1.5 shadow-2xs flex flex-col justify-center">
                                    <div>
                                      <span className="text-slate-400 text-[7.5px] uppercase font-semibold block leading-none">
                                        ID Number
                                      </span>
                                      <span className="font-extrabold text-slate-900">{selectedEmp.employee_id}</span>
                                    </div>
                                    <div>
                                      <span className="text-slate-400 text-[7.5px] uppercase font-semibold block leading-none">
                                        Mobile
                                      </span>
                                      <span className="font-bold text-slate-900 truncate block">
                                        {selectedEmp.phone || "Not listed"}
                                      </span>
                                    </div>
                                    <div>
                                      <span className="text-slate-400 text-[7.5px] uppercase font-semibold block leading-none">
                                        DOB / Office
                                      </span>
                                      <span className="font-bold text-slate-900 truncate block">
                                        {selectedEmp.date_of_birth || selectedEmp.office_phone || "Family Portal"}
                                      </span>
                                    </div>
                                    <div className="pt-0.5 border-t border-slate-100">
                                      <span className="text-rose-600 text-[7.5px] uppercase font-bold block leading-none">
                                        Emergency SOS
                                      </span>
                                      <span className="font-extrabold text-rose-700 truncate block">
                                        {selectedEmp.emergency_phone || "1800-123-456"}
                                      </span>
                                    </div>
                                  </div>
                                  <div className="col-span-5 flex flex-col items-center justify-between py-0.5">
                                    <div className="bg-white rounded-2xl p-2 w-full aspect-square flex items-center justify-center shadow-2xs">
                                      <QRCodeSVG value={activeQrTargetUrl} size={66} level="Q" fgColor="#0f172a" />
                                    </div>
                                    <div className="flex items-center gap-1.5 text-white select-none">
                                      <ArrowUpLeft className="h-4 w-4 stroke-[3]" />
                                      <ArrowUpLeft className="h-4 w-4 stroke-[3]" />
                                    </div>
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <div
                                className={`w-full h-full rounded-2xl p-4 sm:p-5 flex flex-col justify-between border ${
                                  cardTheme === "navy"
                                    ? "bg-gradient-to-br from-slate-950 via-[#0B1E3F] to-slate-900 text-white border-blue-500/40"
                                    : cardTheme === "slate"
                                      ? "bg-gradient-to-br from-slate-900 to-slate-800 text-white border-slate-700"
                                      : "bg-white text-slate-900 border-slate-300"
                                }`}
                              >
                                <div className="flex items-center justify-between border-b border-current/15 pb-2">
                                  <div className="flex items-center gap-2 min-w-0">
                                    {orgLogoDataUrl ? (
                                      <img
                                        src={orgLogoDataUrl}
                                        alt={orgName}
                                        className="h-5 w-5 rounded bg-white p-0.5 object-contain shrink-0"
                                      />
                                    ) : (
                                      <HeartPulse className="h-4 w-4 text-blue-400 shrink-0" />
                                    )}
                                    <div className="min-w-0">
                                      <span className="font-extrabold text-xs uppercase tracking-wider block truncate">
                                        {orgName}
                                      </span>
                                      <span className="text-[8.5px] font-mono text-blue-300 block">
                                        ISO/IEC 7810 ID-1
                                      </span>
                                    </div>
                                  </div>
                                  <Badge className="bg-rose-600 text-white font-extrabold text-xs px-2">
                                    {selectedEmp.blood_group || "O+"}
                                  </Badge>
                                </div>

                                <div className="flex items-center gap-3.5 my-auto">
                                  <div className="w-16 aspect-[3/4] rounded-xl bg-slate-800/80 border border-white/20 flex flex-col items-center justify-center shrink-0 relative">
                                    <User className="h-7 w-7 text-blue-400" />
                                    <span className="text-[8px] font-mono mt-1 opacity-70">PHOTO</span>
                                    <span className="absolute bottom-1 right-1 h-2.5 w-2.5 rounded-full bg-emerald-400 border border-white" />
                                  </div>
                                  <div className="min-w-0 flex-1 space-y-1">
                                    <div className="flex items-center gap-1.5">
                                      <div className="w-7 h-5 rounded bg-gradient-to-br from-amber-300 to-amber-500" />
                                      <Radio className="h-3.5 w-3.5 text-blue-400 rotate-90" />
                                    </div>
                                    <h3 className="font-extrabold text-sm sm:text-base truncate">
                                      {selectedEmp.full_name}
                                    </h3>
                                    <p className="text-xs text-blue-300 truncate">
                                      {selectedEmp.designation} · {selectedEmp.department}
                                    </p>
                                    <p className="text-[10px] font-mono opacity-80 truncate">
                                      ID: {selectedEmp.employee_id}
                                      {selectedEmp.date_of_birth ? ` · DOB: ${selectedEmp.date_of_birth}` : ""}
                                    </p>
                                    <p className="text-[9.5px] font-mono opacity-85 truncate">
                                      Mob: {selectedEmp.phone || "Not listed"}
                                    </p>
                                    <p className="text-[9.5px] font-mono font-bold text-rose-400 truncate">
                                      SOS: {selectedEmp.emergency_phone || "1800-123-456"}
                                    </p>
                                  </div>
                                </div>

                                <div className="pt-2 border-t border-current/15 flex justify-between text-[10px] font-mono opacity-80">
                                  <span>{cardNumber}</span>
                                  <span>EXP: {validUntil}</span>
                                </div>
                              </div>
                            )}
                          </div>

                          {/* BACK (3D) */}
                          <div
                            style={{
                              backfaceVisibility: "hidden",
                              WebkitBackfaceVisibility: "hidden",
                              transform: "rotateY(180deg)",
                            }}
                            className="absolute inset-0 w-full h-full"
                          >
                            {isFamilyMode ? (
                              renderFamilyCardBackUI(activeFamilyMember)
                            ) : cardDesign === "lanyard" ? (
                              <div className="w-full h-full rounded-[22px] bg-amber-500 text-slate-900 p-3.5 flex flex-col justify-between border-2 border-amber-600/30 shadow-xl">
                                <div className="mx-auto w-14 h-2.5 rounded-full bg-slate-900/20 shrink-0" />
                                <div className="space-y-2 px-0.5">
                                  <div>
                                    <h3 className="font-black text-lg leading-none uppercase text-slate-900">
                                      TERM AND
                                      <br />
                                      CONDITION
                                    </h3>
                                    <p className="text-[9.5px] font-bold text-slate-800 mt-1">
                                      Emergency &amp; Usage Guidelines
                                    </p>
                                  </div>
                                  <ul className="space-y-1.5 text-[9px] font-medium text-slate-900 leading-snug">
                                    <li className="flex items-start gap-1.5">
                                      <span className="mt-1 h-1.5 w-1.5 rounded-full bg-slate-900 shrink-0" />
                                      <span>Authorized staff health badge. Present at entry &amp; clinical triage.</span>
                                    </li>
                                    <li className="flex items-start gap-1.5">
                                      <span className="mt-1 h-1.5 w-1.5 rounded-full bg-slate-900 shrink-0" />
                                      <span>Scan QR for blood group, allergies &amp; SOS emergency contacts.</span>
                                    </li>
                                    <li className="flex items-start gap-1.5">
                                      <span className="mt-1 h-1.5 w-1.5 rounded-full bg-slate-900 shrink-0" />
                                      <span>Return to {orgName || "HR Operations"} if found. DPDP Act 2023 protected.</span>
                                    </li>
                                  </ul>
                                </div>

                                <div className="flex items-center justify-between px-0.5">
                                  <div className="h-8 w-8 rounded-full border-2 border-slate-900 flex items-center justify-center text-[8.5px] font-black">
                                    {(validUntil || "2028").slice(0, 4)}
                                  </div>
                                  <div className="flex items-center gap-1.5 text-white select-none">
                                    <ArrowUpLeft className="h-4 w-4 stroke-[3]" />
                                    <ArrowUpLeft className="h-4 w-4 stroke-[3]" />
                                  </div>
                                </div>

                                <div className="bg-white rounded-2xl p-2.5 shadow-2xs grid grid-cols-2 gap-2 text-[8.5px] leading-tight">
                                  <div className="min-w-0">
                                    <span className="text-slate-500 font-semibold block">Emergency SOS:</span>
                                    <span className="font-extrabold text-rose-600 truncate block">
                                      {selectedEmp.emergency_phone || "1800-123-456"}
                                    </span>
                                  </div>
                                  <div className="min-w-0">
                                    <span className="text-slate-500 font-semibold block">Office / Return:</span>
                                    <span className="font-bold text-slate-900 truncate block">
                                      {selectedEmp.office_phone || orgName || "HR Operations"}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <div className="w-full h-full rounded-2xl bg-slate-950 text-slate-100 border border-blue-500/35 p-4 sm:p-5 flex flex-col justify-between">
                                <div className="flex justify-between text-[9px] font-mono text-slate-400">
                                  <span>EMERGENCY MEDICAL DOSSIER</span>
                                  <span>DPDP 2023</span>
                                </div>
                                <div className="flex items-center gap-4 my-auto">
                                  <div className="relative shrink-0 p-1">
                                    <span className="pointer-events-none absolute top-0 left-0 h-3 w-3 border-t-2 border-l-2 border-cyan-400 rounded-tl-md" />
                                    <span className="pointer-events-none absolute top-0 right-0 h-3 w-3 border-t-2 border-r-2 border-cyan-400 rounded-tr-md" />
                                    <span className="pointer-events-none absolute bottom-0 left-0 h-3 w-3 border-b-2 border-l-2 border-cyan-400 rounded-bl-md" />
                                    <span className="pointer-events-none absolute bottom-0 right-0 h-3 w-3 border-b-2 border-r-2 border-cyan-400 rounded-br-md" />
                                    <div className="bg-white p-1.5 rounded-xl flex flex-col items-center justify-center shadow-md">
                                      <QRCodeSVG value={activeQrTargetUrl} size={76} level="Q" fgColor="#0f172a" />
                                      <span className="mt-1 px-1.5 py-0.5 rounded-full bg-slate-900 text-cyan-300 text-[6.5px] font-bold tracking-[0.12em] uppercase leading-none">
                                        SCAN FOR EMERGENCY
                                      </span>
                                    </div>
                                  </div>
                                  <div className="space-y-1 text-xs min-w-0">
                                    <p className="font-bold text-rose-400 uppercase text-[10px]">
                                      Emergency Protocol
                                    </p>
                                    <p className="text-[10px] opacity-80 leading-snug">
                                      Scan QR for acute blood group, allergies &amp; contacts.
                                    </p>
                                    <p className="font-mono text-[10px] text-rose-300 truncate">
                                      SOS: {selectedEmp.emergency_phone || "1800-123-456"}
                                    </p>
                                    <p className="font-mono text-[10px] text-teal-300 truncate">
                                      Office: {selectedEmp.office_phone || orgName}
                                    </p>
                                  </div>
                                </div>
                                <div className="pt-2 border-t border-white/10 flex justify-between text-[9px] font-mono opacity-70">
                                  <span>Return to {orgName}</span>
                                  <span>{selectedEmp.employee_id}</span>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Floating Flip Pills */}
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setIsFlipped(!isFlipped)}
                          className="px-3 py-1 rounded-full bg-[var(--app-surface)] border border-[var(--app-border)] text-[11px] font-semibold text-[var(--app-text)] hover:border-[var(--app-accent)] flex items-center gap-1.5 cursor-pointer"
                        >
                          <RotateCcw className="h-3 w-3 text-[var(--app-accent)]" />
                          <span>Flip 3D</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsFlipped(true)}
                          className="px-3 py-1 rounded-full bg-[var(--app-surface)] border border-[var(--app-border)] text-[11px] font-semibold text-[var(--app-text)] hover:text-white flex items-center gap-1.5 cursor-pointer"
                        >
                          <Eye className="h-3 w-3 text-[var(--app-text-muted)]" />
                          <span>View Back</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* SIDE-BY-SIDE DUAL PREVIEW */
                    <div className="relative z-10 grid grid-cols-1 gap-4 max-w-[420px] mx-auto">
                      <div className="aspect-[85.6/54]">
                        {isFamilyMode ? (
                          renderFamilyCardFrontUI(activeFamilyMember, true)
                        ) : (
                          <div className="w-full h-full rounded-2xl bg-slate-900 border border-white/15 p-4 flex flex-col justify-between">
                            <div className="flex justify-between items-center text-xs font-bold">
                              <span>{orgName}</span>
                              <Badge className="bg-rose-600">{selectedEmp.blood_group || "O+"}</Badge>
                            </div>
                            <div>
                              <h4 className="font-bold text-sm">{selectedEmp.full_name}</h4>
                              <p className="text-xs text-teal-300">{selectedEmp.designation} · {selectedEmp.department}</p>
                              <p className="text-[10px] font-mono opacity-75">ID: {selectedEmp.employee_id}</p>
                            </div>
                            <div className="text-[10px] font-mono opacity-70 flex justify-between">
                              <span>{cardNumber}</span>
                              <span>EXP: {validUntil}</span>
                            </div>
                          </div>
                        )}
                      </div>
                      <div className="aspect-[85.6/54]">
                        {isFamilyMode ? (
                          renderFamilyCardBackUI(activeFamilyMember, true)
                        ) : (
                          <div className="w-full h-full rounded-2xl bg-slate-950 border border-white/15 p-4 flex items-center gap-3">
                            <div className="bg-white p-1.5 rounded-xl">
                              <QRCodeSVG value={activeQrTargetUrl} size={68} level="Q" fgColor="#0f172a" />
                            </div>
                            <div className="text-xs space-y-1">
                              <p className="font-bold text-rose-400">Emergency Protocol</p>
                              <p className="text-[10px] opacity-80">SOS: {selectedEmp.emergency_phone || "1800-123-456"}</p>
                              <p className="text-[10px] font-mono text-teal-300">{selectedEmp.employee_id}</p>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Single-Card Export Row */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <Button
                    onClick={handleDownloadCombined}
                    className="sm:col-span-3 bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white font-semibold text-xs h-10 rounded-xl flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <FileDown className="h-4 w-4" />
                    <span>Download Front &amp; Back (Combined PNG)</span>
                  </Button>
                  <Button
                    variant="outline"
                    onClick={handleDownloadBothFiles}
                    className="border-[var(--app-border)] bg-[var(--app-surface)] hover:bg-[var(--app-surface-2)] text-[var(--app-text)] text-xs h-9 rounded-xl cursor-pointer"
                  >
                    Both (2 PNGs)
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => handleSingleExportPng("front")}
                    className="border-[var(--app-border)] bg-[var(--app-surface)] hover:bg-[var(--app-surface-2)] text-[var(--app-text)] text-xs h-9 rounded-xl cursor-pointer"
                  >
                    Front Only
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => handleSingleExportPng("back")}
                    className="border-[var(--app-border)] bg-[var(--app-surface)] hover:bg-[var(--app-surface-2)] text-[var(--app-text)] text-xs h-9 rounded-xl cursor-pointer"
                  >
                    Back Only
                  </Button>
                </div>

                {/* Compact Merged Security & QR Links Panel */}
                <div className="bg-[var(--app-surface)] border border-[var(--app-border)] shadow-2xs rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--app-text)] flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 text-[var(--app-accent)]" />
                      <span>Security &amp; Public QR Emergency Link</span>
                    </span>
                    <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[10px]">
                      Live &amp; Verified
                    </Badge>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={activeQrTargetUrl}
                      className="flex-1 h-8 px-2.5 rounded-lg bg-[var(--app-surface-2)] border border-[var(--app-border)] font-mono text-[10.5px] text-[var(--app-text)] truncate"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(activeQrTargetUrl);
                        setCopiedLink(true);
                        setTimeout(() => setCopiedLink(false), 1800);
                      }}
                      className="h-8 px-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs text-white flex items-center gap-1 cursor-pointer"
                    >
                      {copiedLink ? <Check className="h-3.5 w-3.5 text-[var(--app-accent)]" /> : <Copy className="h-3.5 w-3.5" />}
                    </button>
                    <a
                      href={activeQrTargetUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="h-8 px-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs text-white flex items-center gap-1"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[var(--app-border)] text-[11px]">
                    <span className="text-[var(--app-text-muted)]">
                      128-bit pgcrypto Token:{" "}
                      <strong className="text-[var(--app-text)] font-mono">
                        {rawToken ? `${rawToken.slice(0, 12)}…` : "Active"}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={handleIssueToken}
                      disabled={issuing}
                      className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[var(--app-accent)] font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className={`h-3 w-3 ${issuing ? "animate-spin" : ""}`} />
                      <span>Reissue Token</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* RIGHT PANEL: Tabbed Export & Print Studio (col-span-4) */}
          <div
            className={`xl:col-span-4 space-y-4 ${
              mobileTab !== "bulk" ? "hidden md:block" : "block"
            }`}
          >
            <div className="bg-[var(--app-surface)] border border-[var(--app-border)] shadow-2xs rounded-2xl p-4 space-y-4">
              {/* Tabbed Switcher */}
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)]">
                <button
                  type="button"
                  onClick={() => setRightTab("zip")}
                  className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    rightTab === "zip" ? "bg-[var(--app-accent)] text-white" : "text-[var(--app-text-muted)] hover:text-white"
                  }`}
                >
                  <Archive className="h-3.5 w-3.5" />
                  <span>Bulk ZIP</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRightTab("print")}
                  className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    rightTab === "print" ? "bg-[var(--app-accent)] text-white" : "text-[var(--app-text-muted)] hover:text-white"
                  }`}
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>10-Up A4 Print</span>
                </button>
              </div>

              {rightTab === "zip" ? (
                <div className="space-y-4">
                  {/* Quick Filter Toggle */}
                  <div>
                    <label className="text-[11px] font-semibold text-[var(--app-text-muted)] block mb-1.5">
                      Batch Scope
                    </label>
                    <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] text-[11px]">
                      {(
                        [
                          { id: "all", label: "All Selected" },
                          { id: "employees", label: "Employees Only" },
                          { id: "family", label: "Family Only" },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setBatchFilter(opt.id)}
                          className={`py-1.5 rounded-lg font-semibold cursor-pointer ${
                            batchFilter === opt.id
                              ? "bg-white/10 text-[var(--app-accent)]"
                              : "text-[var(--app-text-muted)] hover:text-white"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Layout Options */}
                  <div>
                    <label className="text-[11px] font-semibold text-[var(--app-text-muted)] block mb-1.5">
                      ZIP Package Layout
                    </label>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {(
                        [
                          { id: "combined", label: "Combined 1 PNG" },
                          { id: "separate", label: "2 Separate PNGs" },
                          { id: "fronts", label: "Fronts Only" },
                          { id: "backs", label: "Backs Only" },
                        ] as const
                      ).map((fmt) => (
                        <button
                          key={fmt.id}
                          type="button"
                          onClick={() => setBulkZipFormat(fmt.id)}
                          className={`py-2 px-3 rounded-xl border text-left font-medium cursor-pointer ${
                            bulkZipFormat === fmt.id
                              ? "bg-teal-500/15 border-[var(--app-accent)] text-[var(--app-accent)]"
                              : "bg-[var(--app-surface-2)] border-[var(--app-border)] text-[var(--app-text)] hover:border-white/20"
                          }`}
                        >
                          {fmt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Include Family Toggle */}
                  <label className="flex items-center justify-between p-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] cursor-pointer">
                    <span className="text-xs font-medium text-[var(--app-text)]">
                      Include Selected Family Cards ({selectedFamilyList.length})
                    </span>
                    <input
                      type="checkbox"
                      checked={includeFamilyInBulk}
                      onChange={(e) => setIncludeFamilyInBulk(e.target.checked)}
                      className="h-4 w-4 accent-[var(--app-accent)] cursor-pointer"
                    />
                  </label>

                  <Button
                    onClick={handleBulkZipExport}
                    disabled={bulkExporting || totalBatchSelected === 0}
                    className="w-full bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white font-semibold text-xs h-10 rounded-xl shadow-xs cursor-pointer"
                  >
                    <Download className="h-4 w-4 mr-2" />
                    {bulkExporting
                      ? `Packaging ${bulkProgress?.current || 0}/${bulkProgress?.total || 0}...`
                      : `Download ZIP Package (${totalBatchSelected})`}
                  </Button>
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Visual 2x5 A4 Grid Preview Thumbnails */}
                  <div className="grid grid-cols-3 gap-2">
                    <div className="p-2 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] text-center space-y-1">
                      <div className="grid grid-cols-2 gap-1 mx-auto w-10">
                        {Array.from({ length: 6 }).map((_, i) => (
                          <div key={i} className="h-1.5 rounded-xs bg-[#14B8A6]/40" />
                        ))}
                      </div>
                      <span className="text-[9px] text-[var(--app-text-muted)] block">Row Pair</span>
                    </div>
                    <div className="p-2 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] text-center space-y-1">
                      <div className="grid grid-cols-2 gap-1 mx-auto w-10">
                        {Array.from({ length: 10 }).map((_, i) => (
                          <div key={i} className="h-1 rounded-xs bg-slate-500/60" />
                        ))}
                      </div>
                      <span className="text-[9px] text-[var(--app-text-muted)] block">10-Up Front</span>
                    </div>
                    <div className="p-2 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] text-center space-y-1">
                      <div className="grid grid-cols-2 gap-1 mx-auto w-10">
                        {Array.from({ length: 10 }).map((_, i) => (
                          <div key={i} className="h-1 rounded-xs bg-slate-600/60" />
                        ))}
                      </div>
                      <span className="text-[9px] text-[var(--app-text-muted)] block">Duplex Back</span>
                    </div>
                  </div>

                  {/* Paginated Print Batch Range (Handles 1,000+ Cards Safely) */}
                  <div className="p-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-[var(--app-text)]">Print Batch Range</span>
                      <select
                        value={printBatchSize}
                        onChange={(e) => {
                          setPrintBatchSize(Number(e.target.value) as 20 | 50 | 100);
                          setPrintBatchPage(1);
                        }}
                        className="h-6 px-1.5 rounded-md bg-[var(--app-surface)] border border-[var(--app-border)] text-[10.5px] text-[var(--app-text)]"
                      >
                        <option value={20}>20 cards / batch</option>
                        <option value={50}>50 cards / batch</option>
                        <option value={100}>100 cards / batch</option>
                      </select>
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <button
                        type="button"
                        disabled={safePrintBatchPage <= 1}
                        onClick={() => setPrintBatchPage((p) => Math.max(1, p - 1))}
                        className="px-2 py-1 rounded-lg bg-[var(--app-surface)] border border-[var(--app-border)] text-[var(--app-text)] disabled:opacity-40 cursor-pointer"
                      >
                        Prev Batch
                      </button>
                      <span className="font-mono text-teal-400">
                        Batch {safePrintBatchPage}/{totalPrintBatches} ({activePrintEntries.length}{" "}
                        cards)
                      </span>
                      <button
                        type="button"
                        disabled={safePrintBatchPage >= totalPrintBatches}
                        onClick={() => setPrintBatchPage((p) => Math.min(totalPrintBatches, p + 1))}
                        className="px-2 py-1 rounded-lg bg-[var(--app-surface)] border border-[var(--app-border)] text-[var(--app-text)] disabled:opacity-40 cursor-pointer"
                      >
                        Next Batch
                      </button>
                    </div>
                  </div>

                  <Button
                    onClick={() => handleTriggerPrint("10up-both")}
                    disabled={activePrintEntries.length === 0}
                    className="w-full bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white font-semibold text-xs h-10 rounded-xl cursor-pointer"
                  >
                    <Layers className="h-4 w-4 mr-2" />
                    Front + Back Batch {safePrintBatchPage} ({activePrintEntries.length})
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => handleTriggerPrint("10up-fronts")}
                    disabled={activePrintEntries.length === 0}
                    className="w-full border-white/15 bg-[#0B1120] hover:bg-white/5 text-[var(--app-text)] text-xs h-9 rounded-xl cursor-pointer"
                  >
                    Print Fronts Sheet (Batch {safePrintBatchPage})
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => handleTriggerPrint("10up-backs")}
                    disabled={activePrintEntries.length === 0}
                    className="w-full border-white/15 bg-[#0B1120] hover:bg-white/5 text-[var(--app-text)] text-xs h-9 rounded-xl cursor-pointer"
                  >
                    Print Backs Duplex (Batch {safePrintBatchPage})
                  </Button>
                </div>
              )}

              {/* Collapsible CR80 Specifications Accordion */}
              <div className="pt-2 border-t border-[var(--app-border)]">
                <button
                  type="button"
                  onClick={() => setSpecsOpen(!specsOpen)}
                  className="w-full flex items-center justify-between text-xs font-semibold text-[var(--app-text)] hover:text-white py-1 cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-[var(--app-accent)]" />
                    <span>CR80 Specifications</span>
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 transition-transform ${specsOpen ? "rotate-180" : ""}`}
                  />
                </button>
                {specsOpen && (
                  <div className="mt-2 p-3 rounded-xl bg-[#0B1120] border border-[var(--app-border)] text-[11px] font-mono text-[var(--app-text-muted)] space-y-1">
                    <div>Dimensions: 85.60 × 53.98 mm</div>
                    <div>Corner Radius: 3.18 mm (1/8 in)</div>
                    <div>Aspect Ratio: 1.586 (ISO/IEC 7810)</div>
                    <div className="text-[var(--app-accent)]">
                      Resolution:{" "}
                      {dpiOption === 600
                        ? "2024 × 1276 px @ 600 DPI"
                        : "1012 × 638 px @ 300 DPI"}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Add / Edit Family Member Modal */}
      {selectedEmp && (
        <FamilyMemberCardModal
          open={familyModalOpen}
          parent={{
            id: selectedEmp.id,
            employeeId: selectedEmp.employee_id,
            fullName: selectedEmp.full_name,
            department: selectedEmp.department || "General",
            emergencyPhone: selectedEmp.emergency_phone || selectedEmp.phone || "+91 1800-123-456",
          }}
          editingMember={editingFamily}
          nextIndex={activeEmpFamilyList.length + 1}
          onClose={() => setFamilyModalOpen(false)}
          onSave={handleSaveFamilyMember}
        />
      )}

      {/* PRINT DECK CONTAINER */}
      <style>{`
        @media print {
          @page { size: A4 portrait; margin: 10mm; }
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
          aside, header, nav, #studio-interactive-ui { display: none !important; }
          #print-deck-container, #print-deck-container * {
            visibility: visible !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          #print-deck-container { display: block !important; width: 100% !important; background: #ffffff !important; }
          .a4-page-break { page-break-after: always; break-after: page; break-inside: avoid; padding-top: 2mm; }
          .a4-page-break:last-child { page-break-after: auto; break-after: auto; }
        }
      `}</style>

      <div id="print-deck-container" className="hidden print:block">
        {printMode === "single" && (
          <div className="p-6 flex flex-col items-center">
            <div className="text-[11px] font-mono text-slate-600 mb-4 uppercase">
              CR80 Bleed Print · 85.6 × 54 mm · Crop Marks
            </div>
            <div className="flex flex-wrap gap-4 justify-center">
              <div className="border border-dashed border-slate-400 p-1.5">
                {isFamilyMode ? (
                  <div className="w-[85.6mm] h-[54mm]">
                    {renderFamilyCardFrontUI(activeFamilyMember, true)}
                  </div>
                ) : (
                  selectedEmp && renderPrintEmployeeFront(selectedEmp)
                )}
              </div>
              <div className="border border-dashed border-slate-400 p-1.5">
                {isFamilyMode ? (
                  <div className="w-[85.6mm] h-[54mm]">
                    {renderFamilyCardBackUI(activeFamilyMember, true)}
                  </div>
                ) : (
                  selectedEmp && renderPrintEmployeeBack(selectedEmp)
                )}
              </div>
            </div>
          </div>
        )}

        {printMode === "10up-both" &&
          Array.from(
            { length: Math.ceil(activePrintEntries.length / 4) },
            (_, pIdx) => activePrintEntries.slice(pIdx * 4, (pIdx + 1) * 4),
          ).map((pageGroup, pageIdx, allPages) => (
            <div key={pageIdx} className="a4-page-break mx-auto max-w-[190mm] flex flex-col">
              <div className="text-[10px] font-mono text-slate-600 pb-2 mb-3 border-b border-slate-300 flex justify-between">
                <span className="font-semibold">
                  {orgName.toUpperCase()} · BATCH {safePrintBatchPage}/{totalPrintBatches} · SHEET{" "}
                  {pageIdx + 1} OF {allPages.length}
                </span>
                <span>FRONT &amp; BACK (SIDE-BY-SIDE ROW)</span>
              </div>
              <div className="space-y-3">
                {pageGroup.map((entry) => (
                  <div
                    key={entry.kind === "employee" ? entry.emp.id : entry.fam.id}
                    className="grid grid-cols-2 gap-x-5 justify-items-center items-center"
                  >
                    <div className="border border-dashed border-slate-400 p-1">
                      {entry.kind === "family" ? (
                        <div className="w-[85.6mm] h-[54mm]">
                          {renderFamilyCardFrontUI(entry.fam, true)}
                        </div>
                      ) : (
                        renderPrintEmployeeFront(entry.emp)
                      )}
                    </div>
                    <div className="border border-dashed border-slate-400 p-1">
                      {entry.kind === "family" ? (
                        <div className="w-[85.6mm] h-[54mm]">
                          {renderFamilyCardBackUI(entry.fam, true)}
                        </div>
                      ) : (
                        renderPrintEmployeeBack(entry.emp)
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}

        {(printMode === "10up-fronts" || printMode === "10up-backs") &&
          Array.from(
            { length: Math.ceil(activePrintEntries.length / 10) },
            (_, pIdx) => activePrintEntries.slice(pIdx * 10, (pIdx + 1) * 10),
          ).map((pageGroup, pageIdx, allPages) => (
            <div key={pageIdx} className="a4-page-break mx-auto max-w-[190mm] flex flex-col">
              <div className="text-[10px] font-mono text-slate-600 pb-2 mb-3 border-b border-slate-300 flex justify-between">
                <span className="font-semibold">
                  {orgName.toUpperCase()} · BATCH {safePrintBatchPage}/{totalPrintBatches} · SHEET{" "}
                  {pageIdx + 1} OF {allPages.length}
                </span>
                <span>{printMode === "10up-fronts" ? "10-UP FRONTS" : "10-UP BACKS"}</span>
              </div>
              <div className="grid grid-cols-2 gap-x-5 gap-y-3 justify-items-center">
                {pageGroup.map((entry) => (
                  <div
                    key={entry.kind === "employee" ? entry.emp.id : entry.fam.id}
                    className="border border-dashed border-slate-400 p-1"
                  >
                    {printMode === "10up-fronts" ? (
                      entry.kind === "family" ? (
                        <div className="w-[85.6mm] h-[54mm]">
                          {renderFamilyCardFrontUI(entry.fam, true)}
                        </div>
                      ) : (
                        renderPrintEmployeeFront(entry.emp)
                      )
                    ) : entry.kind === "family" ? (
                      <div className="w-[85.6mm] h-[54mm]">
                        {renderFamilyCardBackUI(entry.fam, true)}
                      </div>
                    ) : (
                      renderPrintEmployeeBack(entry.emp)
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
      </div>
    </div>
  );
};
