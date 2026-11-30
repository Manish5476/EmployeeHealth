import React, { useState, useEffect, useCallback, useRef } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  Archive,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Grid2x2,
  KeyRound,
  Layers,
  Moon,
  PackageCheck,
  Plus,
  QrCode,
  RefreshCw,
  Rotate3d,
  Ruler,
  Search,
  ShieldPlus,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Link2,
} from "lucide-react";
import "@/styles/id-card-studio.css";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { SimpleZipBuilder } from "@/lib/zip-builder";
import {
  deleteProfilePhotoFromSupabase,
  uploadProfilePhotoToSupabase,
} from "@/lib/image-upload";
import { FamilyMemberCardModal } from "@/components/FamilyMemberCardModal";
import {
  type FamilyMemberCardItem,
  type FamilyTheme,
  buildDefaultBobFamily,
  loadStoredFamilyMembers,
  saveStoredFamilyMembers,
  getFamilyQrUrl,
  getFamilyThemePalette,
} from "@/lib/id-card-family";
import {
  EMPLOYEE_CARD_THEMES,
  type EmployeeCardThemeKey,
} from "@/lib/id-card-themes";
import {
  EmployeeCardFrontFace,
  EmployeeCardBackFace,
  FamilyCardFrontFace,
  FamilyCardBackFace,
  type CardOrientation,
  type StudioEmployeeCardData,
} from "@/components/studio/Cr80CardFaces";
import {
  renderCr80CardCanvas,
  renderCombinedCr80Canvas,
  type StudioCanvasItem,
} from "@/lib/id-card-canvas";
import {
  A4PrintSheetView,
  type A4SheetMode,
} from "@/components/studio/A4PrintSheetView";
import {
  PhoneEmergencySimulatorModal,
  type PhonePreviewTarget,
} from "@/components/studio/PhoneEmergencySimulatorModal";

type WorkspaceMode = "studio" | "print";
type InspectorTab = "properties" | "security" | "bulk";
type ViewMode = "3d" | "sbs";
type StageLighting = "auto" | "dark" | "daylight";
type BulkScopeFilter = "all" | "employees" | "family";
type ZipLayoutMode = "combined" | "separate" | "fronts" | "backs";

function getInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() || "")
      .join("") || "ID"
  );
}

function getEmployeeQrUrl(emp: StudioEmployeeCardData, customToken?: string | null): string {
  const code = customToken || emp.employee_id || emp.id;
  const isLocalhost =
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");
  const baseUrl =
    typeof window === "undefined"
      ? "https://app.example.com/"
      : isLocalhost
        ? "https://manish5476.github.io/EmployeeHealth/"
        : `${window.location.origin}${
            window.location.pathname.endsWith("/")
              ? window.location.pathname
              : window.location.pathname + "/"
          }`;
  return `${baseUrl}#/e/${encodeURIComponent(code)}`;
}

async function canvasToUint8Array(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error("Canvas toBlob failed"));
        return;
      }
      blob.arrayBuffer().then((buf) => resolve(new Uint8Array(buf))).catch(reject);
    }, "image/png");
  });
}

export const IdCardStudioPage: React.FC = () => {
  const { organizationId, loading: authLoading } = useAuth();

  // Directory & Family Data
  const [employees, setEmployees] = useState<StudioEmployeeCardData[]>([]);
  const [loading, setLoading] = useState(true);
  const [familyMembers, setFamilyMembers] = useState<FamilyMemberCardItem[]>(() =>
    loadStoredFamilyMembers(),
  );

  // Active Target on Stage
  const [activeTarget, setActiveTarget] = useState<{
    type: "employee" | "family";
    id: string;
  }>({ type: "employee", id: "" });

  // Batch Selection & Expand/Collapse Sets
  const [selectedEmpIds, setSelectedEmpIds] = useState<Set<string>>(new Set());
  const [selectedFamilyIds, setSelectedFamilyIds] = useState<Set<string>>(new Set());
  const [collapsedEmpIds, setCollapsedEmpIds] = useState<Set<string>>(new Set());

  // Directory Filters
  const [search, setSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("ALL");

  // Studio Workspace & View States
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>("studio");
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("properties");
  const [viewMode, setViewMode] = useState<ViewMode>("3d");
  const [orientation, setOrientation] = useState<CardOrientation>("landscape");
  const [stageLighting, setStageLighting] = useState<StageLighting>("auto");
  const [dpi, setDpi] = useState<300 | 600>(300);
  const [isFlipped, setIsFlipped] = useState(false);

  // Luxury Material Themes
  const [empTheme, setEmpTheme] = useState<EmployeeCardThemeKey>("carbon");
  const [famTheme, setFamTheme] = useState<FamilyTheme>("emerald");

  // Bulk & A4 Print States
  const [bulkFilter, setBulkFilter] = useState<BulkScopeFilter>("all");
  const [zipLayout, setZipLayout] = useState<ZipLayoutMode>("combined");
  const [a4Mode, setA4Mode] = useState<A4SheetMode>("both");
  const [a4CropMarks, setA4CropMarks] = useState(true);
  const [zipBusy, setZipBusy] = useState(false);

  // Security & Token State
  const [tokensByEmpId, setTokensByEmpId] = useState<Record<string, string>>({});
  const [reissueConfirmOpen, setReissueConfirmOpen] = useState(false);
  const [issuingToken, setIssuingToken] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Modals & Toast
  const [familyModalOpen, setFamilyModalOpen] = useState(false);
  const [familyModalParent, setFamilyModalParent] = useState<StudioEmployeeCardData | null>(null);
  const [editingFamily, setEditingFamily] = useState<FamilyMemberCardItem | null>(null);
  const [phoneModalOpen, setPhoneModalOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<{ text: string; kind: "success" | "info" | "error" } | null>(
    null,
  );

  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<HTMLDivElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = useCallback((text: string, kind: "success" | "info" | "error" = "info") => {
    setToastMsg({ text, kind });
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 3200);
    return () => clearTimeout(t);
  }, [toastMsg]);

  // Load Employees, Medical Blood Groups & Family Members from Supabase
  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;

    const loadDirectory = async () => {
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
            if (m.employee_id && m.blood_group) bloodByEmpId.set(m.employee_id, m.blood_group);
            if (m.owner_user_id && m.blood_group) bloodByUserId.set(m.owner_user_id, m.blood_group);
          });

          // Also load active id_cards
          const cardByEmpId = new Map<string, { card_number: string; valid_until: string }>();
          try {
            const { data: cardRows } = await supabase
              .from("id_cards")
              .select("employee_id, card_number, expires_at, status")
              .in("employee_id", empIds)
              .eq("status", "active")
              .order("created_at", { ascending: false });

            cardRows?.forEach((c) => {
              if (c.employee_id && !cardByEmpId.has(c.employee_id)) {
                cardByEmpId.set(c.employee_id, {
                  card_number: c.card_number,
                  valid_until: c.expires_at ? c.expires_at.slice(0, 10) : "2028-12-31",
                });
              }
            });
          } catch {
            // ignore optional card metadata errors
          }

          const mapped: StudioEmployeeCardData[] = data.map((e) => {
            const cardMeta = cardByEmpId.get(e.id);
            return {
              ...e,
              blood_group:
                bloodByEmpId.get(e.id) ||
                (e.user_id && bloodByUserId.get(e.user_id)) ||
                (e as { blood_group?: string }).blood_group ||
                "O+",
              card_number: cardMeta?.card_number || `CR80-${e.employee_id || "NEW"}`,
              valid_until: cardMeta?.valid_until || "2028-12-31",
            };
          });

          setEmployees(mapped);

          const defaultEmp =
            mapped.find((e) => e.employee_id === "EMP-102") ||
            mapped.find((e) => e.full_name.toLowerCase().includes("bob")) ||
            mapped[0];

          setActiveTarget((prev) =>
            prev.id && (mapped.some((e) => e.id === prev.id) || prev.type === "family")
              ? prev
              : { type: "employee", id: defaultEmp.id },
          );
          setSelectedEmpIds((prev) => (prev.size > 0 ? prev : new Set(mapped.map((e) => e.id))));

          // Load family_members from Supabase and merge with localStorage
          let dbFamilyRows: FamilyMemberCardItem[] = [];
          try {
            const { data: fmData } = await supabase
              .from("family_members")
              .select("*")
              .in("employee_id", empIds)
              .is("deleted_at", null)
              .order("created_at", { ascending: true });

            if (Array.isArray(fmData) && fmData.length > 0) {
              const empMap = new Map(mapped.map((e) => [e.id, e]));
              const perEmpCount = new Map<string, number>();
              dbFamilyRows = fmData.map((row: Record<string, unknown>) => {
                const parentEmp = empMap.get(String(row.employee_id || ""));
                const parentEmpCode = parentEmp?.employee_id || "EMP";
                const nextIdx = (perEmpCount.get(parentEmpCode) || 0) + 1;
                perEmpCount.set(parentEmpCode, nextIdx);
                const depCode =
                  (row.dependent_code as string | null) || `${parentEmpCode}-F${nextIdx}`;
                const relRaw = String(row.relation || "Dependent");
                const relLabel = (relRaw.charAt(0).toUpperCase() +
                  relRaw.slice(1).toLowerCase()) as FamilyMemberCardItem["relation"];
                return {
                  id: String(row.id),
                  parentId: String(row.employee_id || parentEmp?.id || ""),
                  parentEmployeeId: parentEmpCode,
                  parentName: parentEmp?.full_name || "Employee",
                  parentDepartment: parentEmp?.department || "Operations",
                  dependentCode: depCode,
                  cardNumber: (row.card_number as string | null) || `CR80-${depCode}`,
                  validUntil: row.valid_until
                    ? String(row.valid_until).slice(0, 10)
                    : "2028-12-31",
                  fullName: String(row.full_name || "Dependent"),
                  relation: ["Spouse", "Child", "Father", "Mother", "Dependent"].includes(relLabel)
                    ? relLabel
                    : "Dependent",
                  bloodGroup: (row.blood_group as string | null) || "O+",
                  dateOfBirth: (row.date_of_birth as string | null) || "1995-01-01",
                  medicalNotes:
                    (row.medical_notes as string | null) || "No acute alerts logged",
                  emergencyContact:
                    (row.phone as string | null) ||
                    parentEmp?.emergency_phone ||
                    parentEmp?.phone ||
                    "1800-123-456",
                  photoDataUrl: (row.photo_url as string | null) || null,
                };
              });
            }
          } catch {
            // fallback to localStorage
          }

          const syncLocalDependents = (items: FamilyMemberCardItem[]) => {
            items.forEach((m) => {
              if (!m.parentId) return;
              void (async () => {
                try {
                  const { data: res, error } = await supabase.rpc("upsert_studio_family_dependent", {
                    _employee_id: m.parentId,
                    _dependent_code: m.dependentCode,
                    _full_name: m.fullName,
                    _relation: m.relation.toLowerCase(),
                    _blood_group: m.bloodGroup,
                    _date_of_birth: m.dateOfBirth || null,
                    _medical_notes: m.medicalNotes || null,
                    _phone: m.emergencyContact || null,
                    _card_number: m.cardNumber || null,
                    _valid_until: m.validUntil || null,
                  });
                  if (!error && res && typeof res === "object" && "id" in res) {
                    const dbId = String((res as { id: string }).id);
                    if (dbId && dbId !== m.id) {
                      setFamilyMembers((curr) => {
                        const updated = curr.map((f) =>
                          f.dependentCode === m.dependentCode ? { ...f, id: dbId } : f,
                        );
                        saveStoredFamilyMembers(updated);
                        return updated;
                      });
                    }
                  }
                } catch {
                  // ignore if migration not applied yet
                }
              })();
            });
          };

          setFamilyMembers((prev) => {
            if (dbFamilyRows.length > 0) {
              const prevByCode = new Map(prev.map((p) => [p.dependentCode, p]));
              const merged = dbFamilyRows.map((dbItem) => {
                const localMatch = prevByCode.get(dbItem.dependentCode);
                return localMatch
                  ? {
                      ...dbItem,
                      photoDataUrl: localMatch.photoDataUrl ?? dbItem.photoDataUrl,
                      activeToken: localMatch.activeToken,
                    }
                  : dbItem;
              });
              const dbCodes = new Set(dbFamilyRows.map((d) => d.dependentCode));
              const localOnly = prev.filter((p) => !dbCodes.has(p.dependentCode));
              if (localOnly.length > 0) {
                syncLocalDependents(localOnly);
              }
              const combined = [...merged, ...localOnly];
              saveStoredFamilyMembers(combined);
              setSelectedFamilyIds((fPrev) =>
                fPrev.size > 0 ? fPrev : new Set(combined.map((f) => f.id)),
              );
              return combined;
            }
            if (prev.length > 0) {
              syncLocalDependents(prev);
              setSelectedFamilyIds((fPrev) =>
                fPrev.size > 0 ? fPrev : new Set(prev.map((f) => f.id)),
              );
              return prev;
            }
            const seeded = buildDefaultBobFamily(
              defaultEmp.id,
              defaultEmp.employee_id || "EMP-102",
              defaultEmp.full_name || "Bob Kumar",
              defaultEmp.department || "Operations",
              defaultEmp.emergency_phone || defaultEmp.phone || "+91 9876543211",
            );
            saveStoredFamilyMembers(seeded);
            setSelectedFamilyIds(new Set(seeded.map((f) => f.id)));
            syncLocalDependents(seeded);
            return seeded;
          });
        } else {
          setEmployees([]);
        }
      } catch (err) {
        console.error("Failed to load directory:", err);
        showToast("Failed to load employee directory.", "error");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadDirectory();
    return () => {
      cancelled = true;
    };
  }, [organizationId, authLoading, showToast]);

  // Active Context Derivation
  const activeFamily =
    activeTarget.type === "family"
      ? familyMembers.find((f) => f.id === activeTarget.id) || null
      : null;

  const activeEmployee: StudioEmployeeCardData | null = activeFamily
    ? employees.find(
        (e) => e.id === activeFamily.parentId || e.employee_id === activeFamily.parentEmployeeId,
      ) ||
      employees[0] ||
      null
    : employees.find((e) => e.id === activeTarget.id) || employees[0] || null;

  const isFamilyMode = activeTarget.type === "family" && activeFamily !== null;
  const activeToken = activeEmployee ? tokensByEmpId[activeEmployee.id] || null : null;

  const activeQrUrl = isFamilyMode && activeFamily
    ? getFamilyQrUrl(activeFamily)
    : activeEmployee
      ? getEmployeeQrUrl(activeEmployee, activeToken)
      : "";

  // Update CSS glow variable to match active card finish
  useEffect(() => {
    if (!stageRef.current) return;
    const glow = isFamilyMode
      ? famTheme === "burgundy"
        ? "rgba(244, 63, 94, 0.20)"
        : famTheme === "pearl"
          ? "rgba(245, 158, 11, 0.13)"
          : "rgba(16, 185, 129, 0.20)"
      : EMPLOYEE_CARD_THEMES[empTheme].stageGlow;
    stageRef.current.style.setProperty("--stage-glow", glow);
  }, [isFamilyMode, empTheme, famTheme]);

  // 3D Tilt Mouse Physics
  const handleSceneMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = sceneRef.current;
    const stage = stageRef.current;
    if (!el || !stage) return;
    const rect = el.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    stage.style.setProperty("--tilt-y", `${((x - 0.5) * 15).toFixed(2)}deg`);
    stage.style.setProperty("--tilt-x", `${((0.5 - y) * 13).toFixed(2)}deg`);
    stage.style.setProperty("--glare-x", `${(x * 100).toFixed(1)}%`);
    stage.style.setProperty("--glare-y", `${(y * 100).toFixed(1)}%`);
    stage.style.setProperty("--glare-opacity", "1");
  };

  const handleSceneMouseLeave = () => {
    const stage = stageRef.current;
    if (!stage) return;
    stage.style.setProperty("--tilt-x", "0deg");
    stage.style.setProperty("--tilt-y", "0deg");
    stage.style.setProperty("--glare-opacity", "0");
  };

  // Batch Selection Lists
  const selectedEmployeesList = employees.filter((e) => selectedEmpIds.has(e.id));
  const selectedFamilyList = familyMembers.filter((f) => selectedFamilyIds.has(f.id));
  const allSelectedCount = selectedEmployeesList.length + selectedFamilyList.length;

  const getScopedCanvasItems = useCallback(
    (scope: BulkScopeFilter): StudioCanvasItem[] => {
      const items: StudioCanvasItem[] = [];
      if (scope === "all" || scope === "employees") {
        selectedEmployeesList.forEach((emp) => {
          items.push({
            kind: "employee",
            emp,
            qrUrl: getEmployeeQrUrl(emp, tokensByEmpId[emp.id] || null),
          });
        });
      }
      if (scope === "all" || scope === "family") {
        selectedFamilyList.forEach((fam) => {
          const parent =
            employees.find((e) => e.id === fam.parentId || e.employee_id === fam.parentEmployeeId) ||
            employees[0];
          if (parent) {
            items.push({
              kind: "family",
              emp: parent,
              fam,
              qrUrl: getFamilyQrUrl(fam),
            });
          }
        });
      }
      return items;
    },
    [selectedEmployeesList, selectedFamilyList, employees, tokensByEmpId],
  );

  const scopedItemsCount = getScopedCanvasItems(bulkFilter).length;

  // Token Rotation via Supabase RPC
  const handleConfirmReissueToken = async () => {
    if (!activeEmployee) return;
    setIssuingToken(true);
    try {
      const { data, error } = await supabase.rpc("issue_qr_token", {
        _employee_id: activeEmployee.id,
      });
      if (error) throw error;
      if (data?.raw_token) {
        setTokensByEmpId((prev) => ({ ...prev, [activeEmployee.id]: data.raw_token }));
        if (isFamilyMode && activeFamily) {
          const updated = familyMembers.map((f) =>
            f.id === activeFamily.id ? { ...f, activeToken: data.raw_token } : f,
          );
          setFamilyMembers(updated);
          saveStoredFamilyMembers(updated);
        }
        setReissueConfirmOpen(false);
        showToast(
          `Rotated 128-bit cryptographic token for ${
            isFamilyMode && activeFamily ? activeFamily.fullName : activeEmployee.full_name
          }`,
          "success",
        );
      }
    } catch (err) {
      showToast(`Token rotation failed: ${(err as Error).message}`, "error");
    } finally {
      setIssuingToken(false);
    }
  };

  // Property Updates
  const updateActiveEmployeeField = <K extends keyof StudioEmployeeCardData>(
    field: K,
    value: StudioEmployeeCardData[K],
  ) => {
    if (!activeEmployee) return;
    setEmployees((prev) =>
      prev.map((e) => (e.id === activeEmployee.id ? { ...e, [field]: value } : e)),
    );
  };

  const familySyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const updateActiveFamilyField = <K extends keyof FamilyMemberCardItem>(
    field: K,
    value: FamilyMemberCardItem[K],
  ) => {
    if (!activeFamily) return;
    const updatedMember: FamilyMemberCardItem = { ...activeFamily, [field]: value };
    setFamilyMembers((prev) => {
      const next = prev.map((f) => (f.id === activeFamily.id ? updatedMember : f));
      saveStoredFamilyMembers(next);
      return next;
    });
    if (familySyncTimerRef.current) clearTimeout(familySyncTimerRef.current);
    familySyncTimerRef.current = setTimeout(() => {
      void supabase.rpc("upsert_studio_family_dependent", {
        _employee_id: updatedMember.parentId,
        _dependent_code: updatedMember.dependentCode,
        _full_name: updatedMember.fullName,
        _relation: updatedMember.relation.toLowerCase(),
        _blood_group: updatedMember.bloodGroup,
        _date_of_birth: updatedMember.dateOfBirth || null,
        _medical_notes: updatedMember.medicalNotes || null,
        _phone: updatedMember.emergencyContact || null,
        _card_number: updatedMember.cardNumber || null,
        _valid_until: updatedMember.validUntil || null,
      });
    }, 600);
  };

  const handleSaveFamilyMember = (member: FamilyMemberCardItem) => {
    setFamilyMembers((prev) => {
      const exists = prev.some((f) => f.id === member.id);
      const next = exists ? prev.map((f) => (f.id === member.id ? member : f)) : [...prev, member];
      saveStoredFamilyMembers(next);
      return next;
    });
    setSelectedFamilyIds((prev) => new Set(prev).add(member.id));
    setActiveTarget({ type: "family", id: member.id });
    setIsFlipped(false);
    showToast(`Saved dependent card ${member.dependentCode} for ${member.fullName}`, "success");

    void (async () => {
      try {
        const { data: res, error } = await supabase.rpc("upsert_studio_family_dependent", {
          _employee_id: member.parentId,
          _dependent_code: member.dependentCode,
          _full_name: member.fullName,
          _relation: member.relation.toLowerCase(),
          _blood_group: member.bloodGroup,
          _date_of_birth: member.dateOfBirth || null,
          _medical_notes: member.medicalNotes || null,
          _phone: member.emergencyContact || null,
          _card_number: member.cardNumber || null,
          _valid_until: member.validUntil || null,
        });
        if (!error && res && typeof res === "object" && "id" in res) {
          const dbId = String((res as { id: string }).id);
          if (dbId && dbId !== member.id) {
            setFamilyMembers((prev) => {
              const updated = prev.map((f) => (f.id === member.id ? { ...f, id: dbId } : f));
              saveStoredFamilyMembers(updated);
              return updated;
            });
            setActiveTarget({ type: "family", id: dbId });
          }
        }
      } catch (err) {
        console.warn("Failed to sync family dependent to Supabase:", err);
      }
    })();
  };

  const handleDeleteActiveFamily = () => {
    if (!activeFamily) return;
    const deletedName = activeFamily.fullName;
    const parentId = activeFamily.parentId;
    setFamilyMembers((prev) => {
      const next = prev.filter((f) => f.id !== activeFamily.id);
      saveStoredFamilyMembers(next);
      return next;
    });
    setSelectedFamilyIds((prev) => {
      const next = new Set(prev);
      next.delete(activeFamily.id);
      return next;
    });
    setActiveTarget({ type: "employee", id: parentId });
    showToast(`Removed dependent card for ${deletedName}`, "info");
  };

  // Photo Upload Handler (Compresses client-side & uploads to Supabase Storage)
  const handlePhotoUploadChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    showToast("Compressing & uploading portrait photo...", "info");
    try {
      if (isFamilyMode && activeFamily) {
        const { url, storedInSupabase } = await uploadProfilePhotoToSupabase(
          file,
          "family",
          activeFamily.dependentCode || activeFamily.id,
          activeFamily.photoDataUrl,
        );
        updateActiveFamilyField("photoDataUrl", url);
        if (storedInSupabase) {
          void supabase.rpc("upsert_studio_family_dependent", {
            _employee_id: activeFamily.parentId,
            _dependent_code: activeFamily.dependentCode,
            _full_name: activeFamily.fullName,
            _relation: activeFamily.relation.toLowerCase(),
            _blood_group: activeFamily.bloodGroup,
            _date_of_birth: activeFamily.dateOfBirth || null,
            _medical_notes: activeFamily.medicalNotes || null,
            _phone: activeFamily.emergencyContact || null,
            _card_number: activeFamily.cardNumber || null,
            _valid_until: activeFamily.validUntil || null,
            _photo_url: url,
          });
        }
        showToast(
          storedInSupabase
            ? "Portrait compressed & saved to Supabase"
            : "Portrait compressed & applied locally",
          "success",
        );
      } else if (activeEmployee) {
        const { url, storedInSupabase } = await uploadProfilePhotoToSupabase(
          file,
          "employees",
          activeEmployee.id,
          activeEmployee.photo_url,
        );
        updateActiveEmployeeField("photo_url", url);
        if (storedInSupabase) {
          const { error: dbErr } = await supabase
            .from("employees")
            .update({ photo_url: url, updated_at: new Date().toISOString() })
            .eq("id", activeEmployee.id);
          if (dbErr) console.warn("Failed to update employees.photo_url:", dbErr.message);
        }
        showToast(
          storedInSupabase
            ? "Portrait compressed & saved to Supabase"
            : "Portrait compressed & applied locally",
          "success",
        );
      }
    } catch (err) {
      showToast(`Photo upload failed: ${(err as Error).message}`, "error");
    }
  };

  // Single PNG Export
  const handleDownloadActivePng = async (mode: "front" | "back" | "combined") => {
    if (!activeEmployee) return;
    const item: StudioCanvasItem =
      isFamilyMode && activeFamily
        ? { kind: "family", emp: activeEmployee, fam: activeFamily, qrUrl: activeQrUrl }
        : { kind: "employee", emp: activeEmployee, qrUrl: activeQrUrl };

    const idTag = item.kind === "employee" ? item.emp.employee_id : item.fam.dependentCode;
    const nameTag = (item.kind === "employee" ? item.emp.full_name : item.fam.fullName).replace(
      /\s+/g,
      "_",
    );

    try {
      const canvas =
        mode === "combined"
          ? await renderCombinedCr80Canvas(item, orientation, dpi, empTheme, famTheme)
          : await renderCr80CardCanvas(item, mode, orientation, dpi, empTheme, famTheme);

      const filename =
        mode === "combined"
          ? `${idTag}_${nameTag}_Combined_${dpi}dpi.png`
          : `${idTag}_${nameTag}_${mode}_${dpi}dpi.png`;

      const link = document.createElement("a");
      link.download = filename;
      link.href = canvas.toDataURL("image/png");
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showToast(`Downloaded ${filename}`, "success");
    } catch (err) {
      console.error(err);
      showToast("PNG export failed.", "error");
    }
  };

  // Bulk ZIP Export via SimpleZipBuilder
  const handleBulkZipExport = async (overrideScope?: BulkScopeFilter) => {
    const items = getScopedCanvasItems(overrideScope || bulkFilter);
    if (items.length === 0) {
      showToast("Select at least one card in the directory to export.", "error");
      return;
    }

    setZipBusy(true);
    showToast(`Packaging ${items.length} card(s) @ ${dpi} DPI into ZIP...`, "info");

    try {
      const zip = new SimpleZipBuilder();

      for (const item of items) {
        const folder = item.kind === "employee" ? "Employees" : "Family_Dependents";
        const idTag = item.kind === "employee" ? item.emp.employee_id : item.fam.dependentCode;
        const nameTag = (item.kind === "employee" ? item.emp.full_name : item.fam.fullName).replace(
          /[^a-z0-9]/gi,
          "_",
        );

        if (zipLayout === "combined") {
          const c = await renderCombinedCr80Canvas(item, orientation, dpi, empTheme, famTheme);
          zip.addFile(`${folder}/${idTag}_${nameTag}_Combined_${dpi}dpi.png`, await canvasToUint8Array(c));
        } else if (zipLayout === "separate") {
          const f = await renderCr80CardCanvas(item, "front", orientation, dpi, empTheme, famTheme);
          const b = await renderCr80CardCanvas(item, "back", orientation, dpi, empTheme, famTheme);
          zip.addFile(`${folder}/${idTag}_${nameTag}_Front_${dpi}dpi.png`, await canvasToUint8Array(f));
          zip.addFile(`${folder}/${idTag}_${nameTag}_Back_${dpi}dpi.png`, await canvasToUint8Array(b));
        } else if (zipLayout === "fronts") {
          const f = await renderCr80CardCanvas(item, "front", orientation, dpi, empTheme, famTheme);
          zip.addFile(`${folder}/${idTag}_${nameTag}_Front_${dpi}dpi.png`, await canvasToUint8Array(f));
        } else {
          const b = await renderCr80CardCanvas(item, "back", orientation, dpi, empTheme, famTheme);
          zip.addFile(`${folder}/${idTag}_${nameTag}_Back_${dpi}dpi.png`, await canvasToUint8Array(b));
        }
      }

      const blob = zip.toBlob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `CR80_Health_IDs_${items.length}_Cards_${dpi}dpi.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      showToast(`Downloaded ZIP with ${items.length} card(s) (${dpi} DPI)`, "success");
    } catch (err) {
      console.error(err);
      showToast("Failed to build ZIP archive.", "error");
    } finally {
      setZipBusy(false);
    }
  };

  // Primary Top CTA
  const handlePrimaryExport = async () => {
    const items = getScopedCanvasItems("all");
    if (items.length === 0) {
      showToast("Select at least one card in the directory to export.", "error");
      return;
    }
    if (items.length === 1) {
      const item = items[0];
      const canvas = await renderCombinedCr80Canvas(item, orientation, dpi, empTheme, famTheme);
      const idTag = item.kind === "employee" ? item.emp.employee_id : item.fam.dependentCode;
      const nameTag = (item.kind === "employee" ? item.emp.full_name : item.fam.fullName).replace(
        /\s+/g,
        "_",
      );
      const link = document.createElement("a");
      link.download = `${idTag}_${nameTag}_Combined_${dpi}dpi.png`;
      link.href = canvas.toDataURL("image/png");
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showToast(`Exported ${idTag} at ${dpi} DPI`, "success");
    } else {
      await handleBulkZipExport("all");
    }
  };

  // A4 Print Slots Renderer
  const renderA4Slots = useCallback(
    async (mode: A4SheetMode): Promise<string[]> => {
      const items = getScopedCanvasItems("all");
      const out: string[] = [];
      for (const item of items) {
        if (mode === "both") {
          const f = await renderCr80CardCanvas(item, "front", orientation, 300, empTheme, famTheme);
          const b = await renderCr80CardCanvas(item, "back", orientation, 300, empTheme, famTheme);
          out.push(f.toDataURL("image/png"), b.toDataURL("image/png"));
        } else if (mode === "fronts") {
          const f = await renderCr80CardCanvas(item, "front", orientation, 300, empTheme, famTheme);
          out.push(f.toDataURL("image/png"));
        } else {
          const b = await renderCr80CardCanvas(item, "back", orientation, 300, empTheme, famTheme);
          out.push(b.toDataURL("image/png"));
        }
      }
      return out;
    },
    [getScopedCanvasItems, orientation, empTheme, famTheme],
  );

  // Filtered Directory
  const departments = Array.from(
    new Set(employees.map((e) => e.department).filter((d): d is string => Boolean(d))),
  );
  const q = search.trim().toLowerCase();

  const visibleEmployees = employees.filter((emp) => {
    if (departmentFilter !== "ALL" && emp.department !== departmentFilter) return false;
    if (!q) return true;
    const empMatches =
      emp.full_name.toLowerCase().includes(q) ||
      emp.employee_id.toLowerCase().includes(q) ||
      (emp.department || "").toLowerCase().includes(q);
    const kids = familyMembers.filter(
      (f) => f.parentId === emp.id || f.parentEmployeeId === emp.employee_id,
    );
    const kidMatches = kids.some(
      (k) =>
        k.fullName.toLowerCase().includes(q) ||
        k.dependentCode.toLowerCase().includes(q) ||
        k.relation.toLowerCase().includes(q),
    );
    return empMatches || kidMatches;
  });

  // Phone Simulator Target
  const phonePreviewTarget: PhonePreviewTarget | null = activeEmployee
    ? isFamilyMode && activeFamily
      ? {
          isEmployee: false,
          fullName: activeFamily.fullName,
          idCode: activeFamily.dependentCode,
          bloodGroup: activeFamily.bloodGroup,
          photoUrl: activeFamily.photoDataUrl,
          tokenPreview: (activeFamily.activeToken || activeFamily.dependentCode).slice(0, 14),
          isActive: activeEmployee.is_active !== false,
          relation: activeFamily.relation,
          dob: activeFamily.dateOfBirth,
          medicalNotes: activeFamily.medicalNotes,
          parentName: activeEmployee.full_name,
          parentEmployeeId: activeEmployee.employee_id,
          department: activeEmployee.department || undefined,
          location: activeEmployee.location,
          emergencyPhone: activeFamily.emergencyContact || activeEmployee.emergency_phone || activeEmployee.phone,
          emergencyUrl: activeQrUrl,
        }
      : {
          isEmployee: true,
          fullName: activeEmployee.full_name,
          idCode: activeEmployee.employee_id,
          bloodGroup: activeEmployee.blood_group || "O+",
          photoUrl: activeEmployee.photo_url || null,
          tokenPreview: (activeToken || activeEmployee.employee_id).slice(0, 14),
          isActive: activeEmployee.is_active !== false,
          parentName: activeEmployee.full_name,
          parentEmployeeId: activeEmployee.employee_id,
          department: activeEmployee.department || undefined,
          location: activeEmployee.location,
          emergencyPhone: activeEmployee.emergency_phone || activeEmployee.phone,
          emergencyUrl: activeQrUrl,
        }
    : null;

  const isPortrait = orientation === "portrait";

  return (
    <div
      id="cr80-studio-shell"
      className="w-full min-h-[calc(100vh-4rem)] lg:h-[calc(100vh-4rem)] flex flex-col bg-[var(--app-bg)] text-[var(--app-text)] lg:overflow-hidden"
    >
      {/* 1. SLIM TOP BAR (56px) */}
      <header className="h-14 shrink-0 bg-[var(--app-surface)] border-b border-[var(--app-border)] flex items-center justify-between px-3 sm:px-5 gap-3 z-40 no-print">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-teal-400 via-teal-500 to-emerald-600 flex items-center justify-center shadow-lg shadow-teal-500/20 shrink-0">
            <ShieldPlus className="w-4 h-4 text-zinc-950 stroke-[2.5]" />
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-bold text-[13px] sm:text-sm tracking-tight text-[var(--app-text)] truncate">
              CR80 Health ID Studio
            </span>
            <span className="hidden md:inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-mono font-medium bg-[var(--app-surface-2)]/70 text-[var(--app-text-muted)] border border-[var(--app-border)]">
              ISO/IEC 7810
            </span>
          </div>
        </div>

        {/* Center Workspace Mode Switcher */}
        <div className="flex items-center p-0.5 rounded-lg bg-[var(--app-bg)] border border-[var(--app-border)]">
          <button
            type="button"
            onClick={() => setWorkspaceMode("studio")}
            className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer ${
              workspaceMode === "studio"
                ? "bg-[var(--app-surface-2)] text-[var(--app-text)] shadow-sm"
                : "text-[var(--app-text-muted)] hover:text-[var(--app-text)]"
            }`}
          >
            <Layers className="w-3.5 h-3.5 text-teal-400" />
            <span>Card Studio</span>
          </button>
          <button
            type="button"
            onClick={() => setWorkspaceMode("print")}
            className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer ${
              workspaceMode === "print"
                ? "bg-[var(--app-surface-2)] text-[var(--app-text)] shadow-sm"
                : "text-[var(--app-text-muted)] hover:text-[var(--app-text)]"
            }`}
          >
            <Grid2x2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">10-Up A4 Print Sheet</span>
            <span className="sm:hidden">A4 Print</span>
          </button>
        </div>

        {/* Right Controls: DPI Toggle + Primary Export CTA */}
        <div className="flex items-center gap-2">
          <div className="hidden sm:flex items-center p-0.5 rounded-lg bg-[var(--app-bg)] border border-[var(--app-border)] font-mono text-[11px]">
            {([300, 600] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => {
                  setDpi(d);
                  showToast(`Output resolution set to ${d} DPI`, "info");
                }}
                className={`px-2 py-1 rounded-md transition-all cursor-pointer ${
                  dpi === d
                    ? "font-semibold bg-[var(--app-surface-2)] text-teal-300"
                    : "font-medium text-[var(--app-text-muted)] hover:text-[var(--app-text)]"
                }`}
              >
                {d}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={zipBusy || allSelectedCount === 0}
            onClick={handlePrimaryExport}
            className="px-3.5 py-1.5 rounded-lg bg-[var(--app-accent)] hover:opacity-90 disabled:opacity-50 text-white font-semibold text-xs shadow-lg shadow-teal-500/20 flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <PackageCheck className="w-3.5 h-3.5 stroke-[2.3]" />
            <span>Export Selected ({allSelectedCount})</span>
          </button>
        </div>
      </header>

      {/* MAIN 3-ZONE WORKSPACE */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        {/* ZONE 1: LEFT DOCK (Directory & Family Tree) */}
        <aside className="w-full lg:w-[292px] shrink-0 bg-[var(--app-surface)] border-b lg:border-b-0 lg:border-r border-[var(--app-border)] flex flex-col min-h-0 max-h-[420px] lg:max-h-none no-print">
          <div className="p-3.5 border-b border-[var(--app-border)] space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)]">
                Directory &amp; Family Tree
              </span>
              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-teal-500/15 text-teal-300 border border-teal-500/25">
                {allSelectedCount} selected
              </span>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--app-text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, ID, family..."
                className="w-full bg-[var(--app-bg)] border border-[var(--app-border)] rounded-[10px] pl-8 pr-2.5 py-1.5 text-xs text-[var(--app-text)] focus:outline-none focus:border-teal-500/70"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <select
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                className="flex-1 bg-[var(--app-bg)] border border-[var(--app-border)] rounded-[10px] px-2.5 py-1.5 text-[11px] text-[var(--app-text)] focus:outline-none focus:border-teal-500/70"
              >
                <option value="ALL">All Departments</option>
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-1 shrink-0 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedEmpIds(new Set(employees.map((e) => e.id)));
                    setSelectedFamilyIds(new Set(familyMembers.map((f) => f.id)));
                  }}
                  title="Select all cards"
                  className="px-2 py-1 rounded-md text-[var(--app-text)] hover:text-teal-500 hover:bg-[var(--app-surface-2)]/70 cursor-pointer"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedEmpIds(new Set());
                    setSelectedFamilyIds(new Set());
                  }}
                  title="Unselect all cards"
                  className="px-2 py-1 rounded-md text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-2)]/70 cursor-pointer"
                >
                  Unselect
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-[10.5px] pt-0.5">
              <span className="text-[var(--app-text-muted)] font-mono">
                {visibleEmployees.length} employee{visibleEmployees.length === 1 ? "" : "s"}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCollapsedEmpIds(new Set())}
                  className="text-[var(--app-text-muted)] hover:text-[var(--app-text)] cursor-pointer"
                >
                  Expand All
                </button>
                <span className="text-[var(--app-border)]">|</span>
                <button
                  type="button"
                  onClick={() => setCollapsedEmpIds(new Set(employees.map((e) => e.id)))}
                  className="text-[var(--app-text-muted)] hover:text-[var(--app-text)] cursor-pointer"
                >
                  Collapse All
                </button>
              </div>
            </div>
          </div>

          {/* Nested Employee + Family Tree */}
          <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
            {loading ? (
              <div className="p-6 text-center text-xs text-[var(--app-text-muted)]">Loading directory...</div>
            ) : visibleEmployees.length === 0 ? (
              <div className="p-6 text-center text-xs text-[var(--app-text-muted)]">
                No matching employees or family members.
              </div>
            ) : (
              visibleEmployees.map((emp) => {
                const kids = familyMembers.filter(
                  (f) => f.parentId === emp.id || f.parentEmployeeId === emp.employee_id,
                );
                const isEmpChecked = selectedEmpIds.has(emp.id);
                const isEmpActive = activeTarget.type === "employee" && activeTarget.id === emp.id;
                const isBranchActive =
                  isEmpActive ||
                  (activeTarget.type === "family" && kids.some((k) => k.id === activeTarget.id));

                return (
                  <div
                    key={emp.id}
                    className={`rounded-2xl transition-all ${
                      isBranchActive
                        ? "bg-white/[0.025] border border-[var(--app-border)] pb-2"
                        : "border border-transparent"
                    }`}
                  >
                    <div
                      onClick={() => {
                        setActiveTarget({ type: "employee", id: emp.id });
                        setIsFlipped(false);
                      }}
                      className={`flex items-center gap-2.5 p-2 rounded-xl cursor-pointer transition-all ${
                        isEmpActive
                          ? "bg-teal-500/15 border border-teal-500/35"
                          : "hover:bg-[var(--app-surface-2)]/60 border border-transparent"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isEmpChecked}
                        onClick={(e) => e.stopPropagation()}
                        onChange={() => {
                          setSelectedEmpIds((prev) => {
                            const next = new Set(prev);
                            if (next.has(emp.id)) next.delete(emp.id);
                            else next.add(emp.id);
                            return next;
                          });
                        }}
                        className="w-3.5 h-3.5 rounded accent-teal-400 cursor-pointer shrink-0"
                      />
                      <div
                        className={`relative w-8 h-8 rounded-full overflow-hidden shrink-0 flex items-center justify-center text-[11px] font-bold ${
                          isEmpActive
                            ? "bg-teal-500/25 text-teal-200 ring-1 ring-teal-400/50"
                            : "bg-[var(--app-surface-2)] text-[var(--app-text)]"
                        }`}
                      >
                        {emp.photo_url ? (
                          <img src={emp.photo_url} alt={emp.full_name} className="w-full h-full object-cover" />
                        ) : (
                          getInitials(emp.full_name)
                        )}
                        <span
                          className={`absolute bottom-0 right-0 w-2 h-2 rounded-full ring-2 ring-[var(--app-surface)] ${
                            emp.is_active !== false ? "bg-emerald-400" : "bg-rose-400"
                          }`}
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-semibold text-[var(--app-text)] truncate">{emp.full_name}</div>
                        <div className="font-mono text-[10px] text-[var(--app-text-muted)] truncate">
                          {emp.employee_id} &middot; {emp.department || "Staff"}
                        </div>
                      </div>
                      <span className="font-mono text-[10px] font-bold text-rose-500 bg-rose-500/15 border border-rose-500/25 px-1.5 py-0.5 rounded shrink-0">
                        {emp.blood_group || "O+"}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setCollapsedEmpIds((prev) => {
                            const next = new Set(prev);
                            if (next.has(emp.id)) next.delete(emp.id);
                            else next.add(emp.id);
                            return next;
                          });
                        }}
                        title={collapsedEmpIds.has(emp.id) ? "Expand family" : "Collapse family"}
                        className="p-1 rounded-md text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-2)] cursor-pointer shrink-0"
                      >
                        {collapsedEmpIds.has(emp.id) ? (
                          <ChevronRight className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>

                    {/* Nested Family Dependents */}
                    {!collapsedEmpIds.has(emp.id) && (
                    <div className="ml-5 pl-2.5 mt-1 border-l border-[var(--app-border)] space-y-1 pr-1.5">
                      {kids.map((fam) => {
                        const isFamChecked = selectedFamilyIds.has(fam.id);
                        const isFamActive = activeTarget.type === "family" && activeTarget.id === fam.id;
                        return (
                          <div
                            key={fam.id}
                            onClick={() => {
                              setActiveTarget({ type: "family", id: fam.id });
                              setIsFlipped(false);
                            }}
                            className={`relative flex items-center gap-2 pl-2.5 pr-2 py-1.5 rounded-xl cursor-pointer transition-all ${
                              isFamActive
                                ? "bg-emerald-500/15 border border-emerald-500/35"
                                : "hover:bg-[var(--app-surface-2)]/60 border border-transparent"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isFamChecked}
                              onClick={(e) => e.stopPropagation()}
                              onChange={() => {
                                setSelectedFamilyIds((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(fam.id)) next.delete(fam.id);
                                  else next.add(fam.id);
                                  return next;
                                });
                              }}
                              className="w-3.5 h-3.5 rounded accent-emerald-400 cursor-pointer shrink-0"
                            />
                            <div
                              className={`w-6 h-6 rounded-full overflow-hidden shrink-0 flex items-center justify-center text-[9px] font-bold ${
                                isFamActive
                                  ? "bg-emerald-500/25 text-emerald-200 ring-1 ring-emerald-400/50"
                                  : "bg-[var(--app-surface-2)] text-[var(--app-text)]"
                              }`}
                            >
                              {fam.photoDataUrl ? (
                                <img
                                  src={fam.photoDataUrl}
                                  alt={fam.fullName}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                getInitials(fam.fullName)
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="text-[11.5px] font-medium text-[var(--app-text)] truncate">
                                {fam.fullName}
                              </div>
                              <div className="flex items-center gap-1 mt-0.5">
                                <span className="px-1.5 py-0.5 rounded text-[8.5px] font-mono font-bold uppercase bg-amber-500/15 text-amber-300 border border-amber-500/25">
                                  {fam.relation}
                                </span>
                                <span className="font-mono text-[9px] text-[var(--app-text-muted)] truncate">
                                  {fam.dependentCode}
                                </span>
                              </div>
                            </div>
                            <span className="font-mono text-[9.5px] font-bold text-rose-300 bg-rose-500/15 px-1.5 py-0.5 rounded shrink-0">
                              {fam.bloodGroup}
                            </span>
                          </div>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => {
                          setFamilyModalParent(emp);
                          setEditingFamily(null);
                          setFamilyModalOpen(true);
                        }}
                        className="w-full py-1.5 px-2 rounded-lg text-[11px] font-medium text-[var(--app-text-muted)] hover:text-teal-500 hover:bg-teal-500/10 flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        Add Family Member
                      </button>
                    </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <div className="px-3.5 py-2.5 border-t border-[var(--app-border)] flex items-center justify-between text-[10px] text-[var(--app-text-muted)] font-mono">
            <span className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-teal-400" /> Primary
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 ml-2" /> Dependent
            </span>
            <span>{employees.length + familyMembers.length} cards</span>
          </div>
        </aside>

        {/* ZONE 2: CENTER HERO STAGE */}
        <main
          ref={stageRef}
          className={`studio-stage-vars flex-1 relative flex flex-col min-w-0 min-h-[540px] lg:min-h-0 overflow-y-auto ${
            stageLighting === "daylight" ? "studio-stage-daylight" : stageLighting === "dark" ? "studio-stage-dark" : "studio-stage-auto"
          }`}
        >
          {workspaceMode === "print" ? (
            <A4PrintSheetView
              mode={a4Mode}
              orientation={orientation}
              cropMarks={a4CropMarks}
              selectedCount={allSelectedCount}
              onModeChange={setA4Mode}
              onOrientationChange={setOrientation}
              onToggleCropMarks={() => setA4CropMarks((p) => !p)}
              renderSlots={renderA4Slots}
            />
          ) : (
            <div className="flex-1 flex flex-col items-center justify-between p-4 sm:p-6 gap-5">
              {/* Floating Top Glass Pill */}
              <div className="studio-glass-pill rounded-2xl px-3 py-2 flex flex-wrap items-center justify-center gap-2 sm:gap-3 max-w-full z-20">
                {isFamilyMode ? (
                  <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-[10px] font-mono font-bold tracking-wider text-emerald-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                    FAMILY DEPENDENT
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-teal-500/15 border border-teal-500/30 text-[10px] font-mono font-bold tracking-wider text-teal-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-teal-400" />
                    PRIMARY EMPLOYEE
                  </div>
                )}

                <div className="hidden sm:block w-px h-4 bg-white/10" />

                {/* Material Swatches */}
                <div className="flex items-center gap-1.5">
                  {isFamilyMode
                    ? (["emerald", "burgundy", "pearl"] as FamilyTheme[]).map((key) => {
                        const pal = getFamilyThemePalette(key);
                        const selected = famTheme === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => setFamTheme(key)}
                            title={key.charAt(0).toUpperCase() + key.slice(1)}
                            className={`w-5 h-5 rounded-full transition-all cursor-pointer ${
                              selected
                                ? "ring-2 ring-teal-400 ring-offset-2 ring-offset-[var(--app-surface)] scale-110"
                                : "opacity-75 hover:opacity-100 hover:scale-105"
                            }`}
                            style={{
                              background: `linear-gradient(135deg, ${pal.accent}, ${pal.bgStart})`,
                              border: "1px solid rgba(255,255,255,0.25)",
                            }}
                          />
                        );
                      })
                    : (Object.keys(EMPLOYEE_CARD_THEMES) as EmployeeCardThemeKey[]).map((key) => {
                        const cfg = EMPLOYEE_CARD_THEMES[key];
                        const selected = empTheme === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => setEmpTheme(key)}
                            title={cfg.name}
                            className={`w-5 h-5 rounded-full transition-all cursor-pointer ${
                              selected
                                ? "ring-2 ring-teal-400 ring-offset-2 ring-offset-[var(--app-surface)] scale-110"
                                : "opacity-75 hover:opacity-100 hover:scale-105"
                            }`}
                            style={{
                              background: cfg.swatch,
                              border: "1px solid rgba(255,255,255,0.25)",
                            }}
                          />
                        );
                      })}
                </div>

                <div className="hidden sm:block w-px h-4 bg-white/10" />

                {/* Orientation Segmented Control */}
                <div className="flex items-center p-0.5 rounded-lg bg-[var(--app-bg)] border border-[var(--app-border)] text-[11px]">
                  <button
                    type="button"
                    onClick={() => setOrientation("landscape")}
                    title="Horizontal 85.6 × 54 mm"
                    className={`px-2 py-1 rounded-md font-medium flex items-center gap-1 transition-all cursor-pointer ${
                      !isPortrait ? "bg-[var(--app-surface-2)] text-[var(--app-text)] shadow-sm" : "text-[var(--app-text-muted)] hover:text-[var(--app-text)]"
                    }`}
                  >
                    <span className="w-3.5 h-2.5 rounded-[2px] border border-current inline-block" />
                    <span className="hidden md:inline font-mono text-[10px]">85.6×54</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrientation("portrait")}
                    title="Vertical 54 × 85.6 mm"
                    className={`px-2 py-1 rounded-md font-medium flex items-center gap-1 transition-all cursor-pointer ${
                      isPortrait ? "bg-[var(--app-surface-2)] text-[var(--app-text)] shadow-sm" : "text-[var(--app-text-muted)] hover:text-[var(--app-text)]"
                    }`}
                  >
                    <span className="w-2.5 h-3.5 rounded-[2px] border border-current inline-block" />
                    <span className="hidden md:inline font-mono text-[10px]">54×85.6</span>
                  </button>
                </div>

                {/* 3D vs Side-by-Side Toggle */}
                <div className="flex items-center p-0.5 rounded-lg bg-[var(--app-bg)] border border-[var(--app-border)] text-[11px]">
                  <button
                    type="button"
                    onClick={() => setViewMode("3d")}
                    className={`px-2 py-1 rounded-md font-medium transition-all cursor-pointer ${
                      viewMode === "3d" ? "bg-[var(--app-surface-2)] text-[var(--app-text)] shadow-sm" : "text-[var(--app-text-muted)] hover:text-[var(--app-text)]"
                    }`}
                  >
                    3D
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("sbs")}
                    className={`px-2 py-1 rounded-md font-medium transition-all cursor-pointer ${
                      viewMode === "sbs" ? "bg-[var(--app-surface-2)] text-[var(--app-text)] shadow-sm" : "text-[var(--app-text-muted)] hover:text-[var(--app-text)]"
                    }`}
                  >
                    Side-by-Side
                  </button>
                </div>

                {/* Lighting Toggle */}
                <button
                  type="button"
                  onClick={() =>
                    setStageLighting((prev) => (prev === "auto" ? "dark" : prev === "dark" ? "daylight" : "auto"))
                  }
                  title="Toggle Stage Backdrop (Dark Studio / Daylight Paper)"
                  className="p-1.5 rounded-lg bg-[var(--app-bg)] hover:bg-white/10 border border-[var(--app-border)] text-[var(--app-text)] transition-colors cursor-pointer"
                >
                  {stageLighting === "daylight" ? (
                    <Moon className="w-3.5 h-3.5" />
                  ) : (
                    <Sun className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              {/* CARD CANVAS AREA */}
              <div className="flex-1 w-full flex flex-col items-center justify-center py-2">
                {!activeEmployee ? (
                  <div className="text-xs text-[var(--app-text-muted)]">
                    {loading ? "Loading active employees..." : "No active employees found."}
                  </div>
                ) : viewMode === "3d" ? (
                  <div className="flex flex-col items-center justify-center w-full">
                    <div
                      ref={sceneRef}
                      onMouseMove={handleSceneMouseMove}
                      onMouseLeave={handleSceneMouseLeave}
                      onClick={() => setIsFlipped((p) => !p)}
                      className={`cr80-card-scene cursor-pointer select-none ${
                        isPortrait ? "cr80-dim-portrait" : "cr80-dim-landscape"
                      }`}
                    >
                      <div className="cr80-tilt-wrapper">
                        <div className={`cr80-flipper ${isFlipped ? "is-flipped" : ""}`}>
                          <div className="cr80-face">
                            {isFamilyMode && activeFamily ? (
                              <FamilyCardFrontFace
                                emp={activeEmployee}
                                fam={activeFamily}
                                qrUrl={activeQrUrl}
                                themeKey={famTheme}
                                orientation={orientation}
                                onUploadPhoto={() => photoInputRef.current?.click()}
                              />
                            ) : (
                              <EmployeeCardFrontFace
                                emp={activeEmployee}
                                qrUrl={activeQrUrl}
                                themeKey={empTheme}
                                orientation={orientation}
                                onUploadPhoto={() => photoInputRef.current?.click()}
                              />
                            )}
                          </div>
                          <div className="cr80-face is-back">
                            {isFamilyMode && activeFamily ? (
                              <FamilyCardBackFace
                                emp={activeEmployee}
                                fam={activeFamily}
                                qrUrl={activeQrUrl}
                                themeKey={famTheme}
                                orientation={orientation}
                              />
                            ) : (
                              <EmployeeCardBackFace
                                emp={activeEmployee}
                                qrUrl={activeQrUrl}
                                themeKey={empTheme}
                                orientation={orientation}
                              />
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                    <p
                      className={`mt-5 text-[11px] flex items-center gap-1.5 select-none ${
                        stageLighting === "daylight" ? "text-zinc-600" : "text-[var(--app-text-muted)]"
                      }`}
                    >
                      <Sparkles className="w-3 h-3 text-teal-400" />
                      Hover to inspect holographic specular tilt &middot; Click card to flip 3D
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-center gap-7 w-full max-w-4xl">
                    <div className="flex flex-col items-center gap-2.5">
                      <span className="font-mono text-[10px] uppercase tracking-widest text-[var(--app-text-muted)]">
                        Front Face
                      </span>
                      <div className={isPortrait ? "cr80-dim-sbs-portrait" : "cr80-dim-sbs-landscape"}>
                        <div className="cr80-static-face">
                          {isFamilyMode && activeFamily ? (
                            <FamilyCardFrontFace
                              emp={activeEmployee}
                              fam={activeFamily}
                              qrUrl={activeQrUrl}
                              themeKey={famTheme}
                              orientation={orientation}
                              onUploadPhoto={() => photoInputRef.current?.click()}
                            />
                          ) : (
                            <EmployeeCardFrontFace
                              emp={activeEmployee}
                              qrUrl={activeQrUrl}
                              themeKey={empTheme}
                              orientation={orientation}
                              onUploadPhoto={() => photoInputRef.current?.click()}
                            />
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col items-center gap-2.5">
                      <span className="font-mono text-[10px] uppercase tracking-widest text-[var(--app-text-muted)]">
                        Back Face
                      </span>
                      <div className={isPortrait ? "cr80-dim-sbs-portrait" : "cr80-dim-sbs-landscape"}>
                        <div className="cr80-static-face">
                          {isFamilyMode && activeFamily ? (
                            <FamilyCardBackFace
                              emp={activeEmployee}
                              fam={activeFamily}
                              qrUrl={activeQrUrl}
                              themeKey={famTheme}
                              orientation={orientation}
                            />
                          ) : (
                            <EmployeeCardBackFace
                              emp={activeEmployee}
                              qrUrl={activeQrUrl}
                              themeKey={empTheme}
                              orientation={orientation}
                            />
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Floating Bottom Glass Dock */}
              <div className="studio-glass-pill rounded-2xl p-1.5 flex flex-wrap items-center justify-center gap-1.5 z-20">
                {viewMode === "3d" && (
                  <button
                    type="button"
                    onClick={() => setIsFlipped((p) => !p)}
                    className="px-3 py-1.5 rounded-xl bg-[var(--app-surface-2)] hover:bg-[var(--app-surface-2)] text-xs font-medium text-[var(--app-text)] flex items-center gap-1.5 transition-all cursor-pointer"
                  >
                    <Rotate3d className="w-3.5 h-3.5 text-teal-400" />
                    Flip 3D
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-xl bg-[var(--app-surface-2)]/60 hover:bg-[var(--app-surface-2)] text-xs font-medium text-[var(--app-text)] flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5 text-[var(--app-text-muted)]" />
                  Upload Photo
                </button>

                <div className="hidden sm:block w-px h-4 bg-white/10 mx-0.5" />

                <button
                  type="button"
                  onClick={() => void handleDownloadActivePng("front")}
                  className="px-3 py-1.5 rounded-xl bg-[var(--app-surface-2)]/60 hover:bg-[var(--app-surface-2)] text-xs font-medium text-[var(--app-text)] flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[var(--app-text-muted)]" />
                  Front PNG
                </button>

                <button
                  type="button"
                  onClick={() => void handleDownloadActivePng("back")}
                  className="px-3 py-1.5 rounded-xl bg-[var(--app-surface-2)]/60 hover:bg-[var(--app-surface-2)] text-xs font-medium text-[var(--app-text)] flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <QrCode className="w-3.5 h-3.5 text-[var(--app-text-muted)]" />
                  Back PNG
                </button>

                <button
                  type="button"
                  onClick={() => void handleDownloadActivePng("combined")}
                  className="px-3 py-1.5 rounded-xl bg-teal-500/15 hover:bg-teal-500/25 border border-teal-500/30 text-xs font-semibold text-teal-300 flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5" />
                  Combined PNG
                </button>
              </div>

              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handlePhotoUploadChange}
              />
            </div>
          )}
        </main>

        {/* ZONE 3: RIGHT INSPECTOR PANEL (3-Tab Segmented) */}
        <aside className="w-full lg:w-[334px] shrink-0 bg-[var(--app-surface)] border-t lg:border-t-0 lg:border-l border-[var(--app-border)] flex flex-col min-h-0 no-print">
          <div className="p-3 border-b border-[var(--app-border)]">
            <div className="grid grid-cols-3 gap-1 p-0.5 rounded-xl bg-[var(--app-bg)] border border-[var(--app-border)]">
              {(
                [
                  ["properties", "Properties"],
                  ["security", "Security & QR"],
                  ["bulk", "Bulk Export"],
                ] as const
              ).map(([tab, label]) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setInspectorTab(tab)}
                  className={`py-1.5 px-2 rounded-lg text-[11px] transition-all cursor-pointer ${
                    inspectorTab === tab
                      ? "font-semibold bg-[var(--app-surface-2)] text-[var(--app-text)] shadow-sm"
                      : "font-medium text-[var(--app-text-muted)] hover:text-[var(--app-text)]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4">
            {/* TAB 1: PROPERTIES */}
            {inspectorTab === "properties" && activeEmployee && (
              <div className="space-y-4">
                {isFamilyMode && activeFamily ? (
                  <>
                    <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[9.5px] uppercase tracking-wider text-emerald-400 flex items-center gap-1">
                          <Link2 className="w-3 h-3" /> Inherited Parent Reference
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveTarget({ type: "employee", id: activeEmployee.id })}
                          className="text-[10px] text-emerald-300 hover:underline cursor-pointer"
                        >
                          View Parent
                        </button>
                      </div>
                      <div className="text-xs font-semibold text-[var(--app-text)]">
                        Primary: {activeEmployee.full_name}
                      </div>
                      <div className="font-mono text-[10px] text-[var(--app-text)]">
                        {activeEmployee.employee_id} &middot; {activeEmployee.department || ""}
                        {activeEmployee.location ? ` · ${activeEmployee.location}` : ""}
                      </div>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <label className="block text-[10.5px] font-medium text-[var(--app-text-muted)] mb-1">
                          Dependent Full Name
                        </label>
                        <input
                          type="text"
                          value={activeFamily.fullName}
                          onChange={(e) => updateActiveFamilyField("fullName", e.target.value)}
                          className="w-full bg-[var(--app-bg)] border border-[var(--app-border)] rounded-[10px] px-2.5 py-1.5 text-xs text-[var(--app-text)]"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[10.5px] font-medium text-[var(--app-text-muted)] mb-1">
                            Relationship
                          </label>
                          <select
                            value={activeFamily.relation}
                            onChange={(e) =>
                              updateActiveFamilyField(
                                "relation",
                                e.target.value as FamilyMemberCardItem["relation"],
                              )
                            }
                            className="w-full bg-[var(--app-bg)] border border-[var(--app-border)] rounded-[10px] px-2.5 py-1.5 text-xs text-[var(--app-text)]"
                          >
                            {["Spouse", "Child", "Father", "Mother", "Dependent"].map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10.5px] font-medium text-[var(--app-text-muted)] mb-1">
                            Blood Group
                          </label>
                          <select
                            value={activeFamily.bloodGroup}
                            onChange={(e) => updateActiveFamilyField("bloodGroup", e.target.value)}
                            className="w-full bg-[var(--app-bg)] border border-[var(--app-border)] rounded-[10px] px-2.5 py-1.5 text-xs text-[var(--app-text)] font-mono font-semibold"
                          >
                            {["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"].map((b) => (
                              <option key={b} value={b}>
                                {b}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10.5px] font-medium text-[var(--app-text-muted)] mb-1">
                          Date of Birth
                        </label>
                        <input
                          type="date"
                          value={activeFamily.dateOfBirth}
                          onChange={(e) => updateActiveFamilyField("dateOfBirth", e.target.value)}
                          className="w-full bg-[var(--app-bg)] border border-[var(--app-border)] rounded-[10px] px-2.5 py-1.5 text-xs text-[var(--app-text)] font-mono"
                        />
                      </div>

                      <div>
                        <label className="block text-[10.5px] font-medium text-[var(--app-text-muted)] mb-1">
                          Medical Notes / Allergies
                        </label>
                        <input
                          type="text"
                          value={activeFamily.medicalNotes}
                          onChange={(e) => updateActiveFamilyField("medicalNotes", e.target.value)}
                          className="w-full bg-[var(--app-bg)] border border-[var(--app-border)] rounded-[10px] px-2.5 py-1.5 text-xs text-[var(--app-text)]"
                        />
                      </div>

                      <div className="pt-1 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => photoInputRef.current?.click()}
                          className="flex-1 py-2 px-3 rounded-xl bg-[var(--app-surface-2)]/70 hover:bg-[var(--app-surface-2)] border border-[var(--app-border)] text-xs font-medium text-[var(--app-text)] flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5 text-emerald-400" /> Upload Photo
                        </button>
                        {activeFamily.photoDataUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              const prevUrl = activeFamily.photoDataUrl;
                              updateActiveFamilyField("photoDataUrl", null);
                              void deleteProfilePhotoFromSupabase(prevUrl);
                              void supabase.rpc("upsert_studio_family_dependent", {
                                _employee_id: activeFamily.parentId,
                                _dependent_code: activeFamily.dependentCode,
                                _full_name: activeFamily.fullName,
                                _relation: activeFamily.relation.toLowerCase(),
                                _blood_group: activeFamily.bloodGroup,
                                _date_of_birth: activeFamily.dateOfBirth || null,
                                _medical_notes: activeFamily.medicalNotes || null,
                                _phone: activeFamily.emergencyContact || null,
                                _card_number: activeFamily.cardNumber || null,
                                _valid_until: activeFamily.validUntil || null,
                                _photo_url: "",
                              });
                            }}
                            className="p-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-rose-300 cursor-pointer"
                            title="Remove photo"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="pt-2 border-t border-[var(--app-border)]">
                        <button
                          type="button"
                          onClick={handleDeleteActiveFamily}
                          className="w-full py-2 px-3 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-xs font-medium text-rose-300 flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete Dependent
                        </button>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-xs font-bold text-[var(--app-text)]">Employee Identity</div>
                        <div className="font-mono text-[10px] text-teal-400">
                          {activeEmployee.employee_id} &middot; Primary Holder
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] text-[var(--app-text-muted)]">Active</span>
                        <button
                          type="button"
                          onClick={() =>
                            updateActiveEmployeeField("is_active", activeEmployee.is_active === false)
                          }
                          className={`relative w-9 h-5 rounded-full transition-colors cursor-pointer ${
                            activeEmployee.is_active !== false ? "bg-teal-500" : "bg-white/15"
                          }`}
                        >
                          <span
                            className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                              activeEmployee.is_active !== false ? "translate-x-4" : "translate-x-0"
                            }`}
                          />
                        </button>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <label className="block text-[10.5px] font-medium text-[var(--app-text-muted)] mb-1">
                          Full Name
                        </label>
                        <input
                          type="text"
                          value={activeEmployee.full_name}
                          onChange={(e) => updateActiveEmployeeField("full_name", e.target.value)}
                          className="w-full bg-[var(--app-bg)] border border-[var(--app-border)] rounded-[10px] px-2.5 py-1.5 text-xs text-[var(--app-text)]"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[10.5px] font-medium text-[var(--app-text-muted)] mb-1">
                            Designation
                          </label>
                          <input
                            type="text"
                            value={activeEmployee.designation || ""}
                            onChange={(e) => updateActiveEmployeeField("designation", e.target.value)}
                            className="w-full bg-[var(--app-bg)] border border-[var(--app-border)] rounded-[10px] px-2.5 py-1.5 text-xs text-[var(--app-text)]"
                          />
                        </div>
                        <div>
                          <label className="block text-[10.5px] font-medium text-[var(--app-text-muted)] mb-1">
                            Department
                          </label>
                          <input
                            type="text"
                            value={activeEmployee.department || ""}
                            onChange={(e) => updateActiveEmployeeField("department", e.target.value)}
                            className="w-full bg-[var(--app-bg)] border border-[var(--app-border)] rounded-[10px] px-2.5 py-1.5 text-xs text-[var(--app-text)]"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[10.5px] font-medium text-[var(--app-text-muted)] mb-1">
                            Location
                          </label>
                          <input
                            type="text"
                            value={activeEmployee.location || ""}
                            onChange={(e) => updateActiveEmployeeField("location", e.target.value)}
                            className="w-full bg-[var(--app-bg)] border border-[var(--app-border)] rounded-[10px] px-2.5 py-1.5 text-xs text-[var(--app-text)]"
                          />
                        </div>
                        <div>
                          <label className="block text-[10.5px] font-medium text-[var(--app-text-muted)] mb-1">
                            Blood Group
                          </label>
                          <select
                            value={activeEmployee.blood_group || "O+"}
                            onChange={(e) => updateActiveEmployeeField("blood_group", e.target.value)}
                            className="w-full bg-[var(--app-bg)] border border-[var(--app-border)] rounded-[10px] px-2.5 py-1.5 text-xs text-[var(--app-text)] font-mono font-semibold"
                          >
                            {["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"].map((b) => (
                              <option key={b} value={b}>
                                {b}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10.5px] font-medium text-[var(--app-text-muted)] mb-1">
                          Email Address
                        </label>
                        <input
                          type="email"
                          value={activeEmployee.email || ""}
                          onChange={(e) => updateActiveEmployeeField("email", e.target.value)}
                          className="w-full bg-[var(--app-bg)] border border-[var(--app-border)] rounded-[10px] px-2.5 py-1.5 text-[11px] text-[var(--app-text)] font-mono"
                        />
                      </div>

                      <div>
                        <label className="block text-[10.5px] font-medium text-[var(--app-text-muted)] mb-1">
                          Emergency Phone
                        </label>
                        <input
                          type="text"
                          value={activeEmployee.emergency_phone || activeEmployee.phone || ""}
                          onChange={(e) =>
                            updateActiveEmployeeField("emergency_phone", e.target.value)
                          }
                          className="w-full bg-[var(--app-bg)] border border-[var(--app-border)] rounded-[10px] px-2.5 py-1.5 text-[11px] text-[var(--app-text)] font-mono"
                        />
                      </div>

                      <div className="pt-1 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => photoInputRef.current?.click()}
                          className="flex-1 py-2 px-3 rounded-xl bg-[var(--app-surface-2)]/70 hover:bg-[var(--app-surface-2)] border border-[var(--app-border)] text-xs font-medium text-[var(--app-text)] flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5 text-teal-400" /> Upload Portrait
                        </button>
                        {activeEmployee.photo_url && (
                          <button
                            type="button"
                            onClick={() => {
                              const prevUrl = activeEmployee.photo_url;
                              updateActiveEmployeeField("photo_url", null);
                              void deleteProfilePhotoFromSupabase(prevUrl);
                              void supabase
                                .from("employees")
                                .update({ photo_url: null, updated_at: new Date().toISOString() })
                                .eq("id", activeEmployee.id);
                            }}
                            className="p-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-rose-300 cursor-pointer"
                            title="Remove photo"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* TAB 2: SECURITY & QR */}
            {inspectorTab === "security" && activeEmployee && (
              <div className="space-y-4">
                <div className="rounded-2xl bg-[var(--app-bg)] border border-[var(--app-border)] p-4 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--app-text)]">Emergency QR Endpoint</span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" /> Live &amp; Verified
                    </span>
                  </div>

                  <div className="flex items-center gap-3.5">
                    <div className="w-24 h-24 p-2 rounded-xl bg-white shrink-0 shadow-lg flex items-center justify-center">
                      <QRCodeSVG value={activeQrUrl || "https://example.com"} size={80} level="M" />
                    </div>
                    <div className="min-w-0 space-y-1.5">
                      <div className="text-xs font-semibold text-[var(--app-text)] truncate">
                        {isFamilyMode && activeFamily
                          ? `${activeFamily.fullName} (${activeFamily.dependentCode})`
                          : `${activeEmployee.full_name} (${activeEmployee.employee_id})`}
                      </div>
                      <p className="text-[11px] text-[var(--app-text-muted)] leading-relaxed">
                        Encoded into the back QR code for instant paramedic &amp; hospital scan verification.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      readOnly
                      value={activeQrUrl}
                      className="w-full bg-[var(--app-surface)] border border-[var(--app-border)] rounded-[10px] px-2.5 py-1.5 font-mono text-[10.5px] text-teal-300"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(activeQrUrl);
                        setCopiedUrl(true);
                        setTimeout(() => setCopiedUrl(false), 1800);
                        showToast("Emergency verification URL copied to clipboard", "success");
                      }}
                      title="Copy URL"
                      className="px-2.5 py-2 rounded-lg bg-[var(--app-surface-2)] hover:bg-[var(--app-surface-2)] border border-[var(--app-border)] text-[var(--app-text)] shrink-0 cursor-pointer"
                    >
                      {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setPhoneModalOpen(true)}
                    className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-teal-500/20 to-emerald-500/20 hover:from-teal-500/30 hover:to-emerald-500/30 border border-teal-500/35 text-xs font-semibold text-teal-200 flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    Preview Mobile Emergency Page
                  </button>
                </div>

                {/* Cryptographic Token Rotation */}
                <div className="rounded-2xl bg-[var(--app-bg)] border border-[var(--app-border)] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--app-text)] flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                      Cryptographic Token
                    </span>
                    <span className="font-mono text-[10px] text-[var(--app-text-muted)]">128-bit Entropy</span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)] font-mono text-[10.5px] text-[var(--app-text)] break-all">
                    {activeToken || `emp_${activeEmployee.employee_id} (Direct Code)`}
                  </div>

                  <p className="text-[11px] text-[var(--app-text-muted)] leading-relaxed">
                    Reissuing generates a fresh cryptographic entropy hash and revokes any previously printed physical card for this holder.
                  </p>

                  {!reissueConfirmOpen ? (
                    <button
                      type="button"
                      onClick={() => setReissueConfirmOpen(true)}
                      className="w-full py-2 px-3 rounded-xl bg-[var(--app-surface-2)]/60 hover:bg-amber-500/15 border border-[var(--app-border)] hover:border-amber-500/35 text-xs font-medium text-[var(--app-text)] hover:text-amber-200 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Reissue Token
                    </button>
                  ) : (
                    <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2">
                      <div className="text-[11px] text-amber-200 font-medium">
                        Revoke prior physical card &amp; rotate QR hash?
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setReissueConfirmOpen(false)}
                          className="py-1.5 rounded-lg bg-[var(--app-surface)] text-[11px] text-[var(--app-text-muted)] hover:text-[var(--app-text)] border border-white/10 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={issuingToken}
                          onClick={() => void handleConfirmReissueToken()}
                          className="py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 font-semibold text-[11px] cursor-pointer"
                        >
                          {issuingToken ? "Rotating..." : "Confirm Rotate"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 3: BULK EXPORT */}
            {inspectorTab === "bulk" && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)]">
                    Export Scope
                  </label>
                  <div className="grid grid-cols-3 gap-1 p-0.5 rounded-xl bg-[var(--app-bg)] border border-[var(--app-border)] text-[11px]">
                    {(
                      [
                        ["all", "All"],
                        ["employees", "Employees"],
                        ["family", "Family"],
                      ] as const
                    ).map(([f, label]) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setBulkFilter(f)}
                        className={`py-1.5 rounded-lg transition-all cursor-pointer ${
                          bulkFilter === f
                            ? "font-semibold bg-[var(--app-surface-2)] text-[var(--app-text)]"
                            : "font-medium text-[var(--app-text-muted)] hover:text-[var(--app-text)]"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <div className="text-[11px] text-[var(--app-text-muted)] font-mono">
                    Ready to package {scopedItemsCount} card{scopedItemsCount === 1 ? "" : "s"} at {dpi} DPI
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)]">
                    ZIP Package Layout
                  </label>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {(
                      [
                        ["combined", "Combined PNG", "Front + Back / file"],
                        ["separate", "Separate PNGs", "2 files per holder"],
                        ["fronts", "Fronts Only", "1 PNG per holder"],
                        ["backs", "Backs Only", "QR & specs side"],
                      ] as const
                    ).map(([key, title, sub]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setZipLayout(key)}
                        className={`p-2.5 rounded-xl text-left transition-all cursor-pointer ${
                          zipLayout === key
                            ? "bg-teal-500/15 border border-teal-500/35 text-teal-200"
                            : "bg-[var(--app-bg)] border border-[var(--app-border)] text-[var(--app-text)] hover:border-white/20"
                        }`}
                      >
                        <div className="font-semibold text-[11px]">{title}</div>
                        <div
                          className={`text-[10px] ${
                            zipLayout === key ? "text-teal-300/70" : "text-[var(--app-text-muted)]"
                          }`}
                        >
                          {sub}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={zipBusy || scopedItemsCount === 0}
                  onClick={() => void handleBulkZipExport()}
                  className="w-full py-2.5 px-4 rounded-xl bg-[var(--app-accent)] hover:opacity-90 disabled:opacity-50 text-white font-semibold text-xs shadow-lg shadow-teal-500/20 flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <Archive className="w-4 h-4" />
                  <span>
                    {zipBusy ? "Packaging ZIP..." : `Download ZIP Package (${scopedItemsCount})`}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setWorkspaceMode("print")}
                  className="w-full py-2 px-3 rounded-xl bg-[var(--app-surface-2)]/60 hover:bg-[var(--app-surface-2)] border border-[var(--app-border)] text-xs font-medium text-[var(--app-text)] flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Grid2x2 className="w-3.5 h-3.5 text-teal-400" />
                  Open 10-Up A4 Print Sheet
                </button>

                <details className="rounded-2xl bg-[var(--app-bg)] border border-[var(--app-border)] overflow-hidden group" open>
                  <summary className="px-3.5 py-2.5 cursor-pointer flex items-center justify-between text-xs font-semibold text-[var(--app-text)] select-none">
                    <span className="flex items-center gap-1.5">
                      <Ruler className="w-3.5 h-3.5 text-teal-400" />
                      CR80 Physical Specs
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 text-[var(--app-text-muted)] transition-transform group-open:rotate-180" />
                  </summary>
                  <div className="px-3.5 pb-3 pt-1 space-y-1.5 font-mono text-[10.5px] text-[var(--app-text-muted)] border-t border-[var(--app-border)]">
                    <div className="flex justify-between">
                      <span>Dimensions</span>
                      <span className="text-[var(--app-text)]">85.60 × 53.98 mm</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Corner Radius</span>
                      <span className="text-[var(--app-text)]">3.18 mm (1/8 in)</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Aspect Ratio</span>
                      <span className="text-[var(--app-text)]">1.586 (ID-1)</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Output Pixels</span>
                      <span className="text-teal-300">
                        {dpi === 600 ? "2024 × 1276 px @ 600 DPI" : "1012 × 638 px @ 300 DPI"}
                      </span>
                    </div>
                  </div>
                </details>
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Add / Edit Family Member Modal */}
      {familyModalParent && (
        <FamilyMemberCardModal
          open={familyModalOpen}
          parent={{
            id: familyModalParent.id,
            employeeId: familyModalParent.employee_id,
            fullName: familyModalParent.full_name,
            department: familyModalParent.department || "Operations",
            emergencyPhone:
              familyModalParent.emergency_phone || familyModalParent.phone || "+91 1800-123-456",
          }}
          editingMember={editingFamily}
          nextIndex={
            familyMembers.filter(
              (f) =>
                f.parentId === familyModalParent.id ||
                f.parentEmployeeId === familyModalParent.employee_id,
            ).length + 1
          }
          onClose={() => {
            setFamilyModalOpen(false);
            setEditingFamily(null);
          }}
          onSave={handleSaveFamilyMember}
        />
      )}

      {/* Mobile Emergency Page Simulator Modal */}
      <PhoneEmergencySimulatorModal
        open={phoneModalOpen}
        target={phonePreviewTarget}
        onClose={() => setPhoneModalOpen(false)}
      />

      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 studio-glass-pill px-3.5 py-2.5 rounded-xl border border-white/15 text-xs font-medium text-[var(--app-text)] flex items-center gap-2 no-print">
          <span
            className={`w-2 h-2 rounded-full ${
              toastMsg.kind === "success"
                ? "bg-teal-400"
                : toastMsg.kind === "error"
                  ? "bg-rose-400"
                  : "bg-sky-400"
            }`}
          />
          <span>{toastMsg.text}</span>
        </div>
      )}
    </div>
  );
};
