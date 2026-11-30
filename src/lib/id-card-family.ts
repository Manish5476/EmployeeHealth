export type FamilyRelation = "Spouse" | "Child" | "Father" | "Mother" | "Dependent";
export type FamilyTheme = "emerald" | "burgundy" | "pearl";

export interface FamilyMemberCardItem {
  id: string;
  parentId: string;
  parentEmployeeId: string;
  parentName: string;
  parentDepartment: string;
  dependentCode: string;
  cardNumber: string;
  validUntil: string;
  fullName: string;
  relation: FamilyRelation;
  bloodGroup: string;
  dateOfBirth: string;
  medicalNotes: string;
  emergencyContact: string;
  photoDataUrl: string | null;
  activeToken?: string;
}

const STORAGE_KEY = "eh_studio_family_members_v1";

export function buildDefaultBobFamily(
  parentId: string,
  parentEmployeeId = "EMP-102",
  parentName = "Bob Kumar",
  parentDepartment = "Operations",
  emergencyContact = "+91 9876543211",
): FamilyMemberCardItem[] {
  return [
    {
      id: `fam-seed-${parentEmployeeId}-1`,
      parentId,
      parentEmployeeId,
      parentName,
      parentDepartment,
      dependentCode: `${parentEmployeeId}-F1`,
      cardNumber: `CR80-${parentEmployeeId}-F1`,
      validUntil: "2028-12-31",
      fullName: "Priya Kumar",
      relation: "Spouse",
      bloodGroup: "B+",
      dateOfBirth: "1992-08-14",
      medicalNotes: "Penicillin allergy · Mild asthma",
      emergencyContact,
      photoDataUrl: null,
    },
    {
      id: `fam-seed-${parentEmployeeId}-2`,
      parentId,
      parentEmployeeId,
      parentName,
      parentDepartment,
      dependentCode: `${parentEmployeeId}-F2`,
      cardNumber: `CR80-${parentEmployeeId}-F2`,
      validUntil: "2028-12-31",
      fullName: "Aarav Kumar",
      relation: "Child",
      bloodGroup: "O+",
      dateOfBirth: "2016-05-22",
      medicalNotes: "Peanut sensitivity · Pediatric triage",
      emergencyContact,
      photoDataUrl: null,
    },
  ];
}

export function loadStoredFamilyMembers(): FamilyMemberCardItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as FamilyMemberCardItem[]) : [];
  } catch {
    return [];
  }
}

export function saveStoredFamilyMembers(items: FamilyMemberCardItem[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}

export function getFamilyQrUrl(member: FamilyMemberCardItem): string {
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
  const suffix = member.dependentCode.split("-").pop() || "F1";
  const target = member.activeToken || member.parentEmployeeId;
  return `${baseUrl}#/e/${encodeURIComponent(target)}/f/${encodeURIComponent(suffix)}`;
}

async function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export function getFamilyThemePalette(theme: FamilyTheme) {
  if (theme === "burgundy") {
    return {
      bgStart: "#2A0A18",
      bgMid: "#4C1029",
      bgEnd: "#1F0812",
      accent: "#FB7185",
      ribbon: "#F43F5E",
      text: "#FFFFFF",
      subText: "#FDA4AF",
      muted: "#E2C2CC",
      stripBg: "rgba(255, 255, 255, 0.10)",
      border: "rgba(251, 113, 133, 0.35)",
      wave: "rgba(255, 255, 255, 0.045)",
    };
  }
  if (theme === "pearl") {
    return {
      bgStart: "#F8FAFC",
      bgMid: "#EFF6F5",
      bgEnd: "#E2EFEA",
      accent: "#0D9488",
      ribbon: "#14B8A6",
      text: "#0F172A",
      subText: "#0F766E",
      muted: "#475569",
      stripBg: "rgba(15, 23, 42, 0.06)",
      border: "rgba(20, 184, 166, 0.35)",
      wave: "rgba(13, 148, 136, 0.06)",
    };
  }
  return {
    bgStart: "#05221B",
    bgMid: "#093B30",
    bgEnd: "#041A15",
    accent: "#14B8A6",
    ribbon: "#10B981",
    text: "#FFFFFF",
    subText: "#5EEAD4",
    muted: "#A7F3D0",
    stripBg: "rgba(255, 255, 255, 0.09)",
    border: "rgba(20, 184, 166, 0.38)",
    wave: "rgba(94, 234, 212, 0.05)",
  };
}

export async function drawFamilyCardToCanvas(
  side: "front" | "back",
  member: FamilyMemberCardItem,
  dpi: 300 | 600,
  theme: FamilyTheme,
  orgName = "Family Health ID",
  orgLogoDataUrl: string | null = null,
): Promise<HTMLCanvasElement> {
  const scale = dpi === 600 ? 2 : 1;
  const width = 1012 * scale;
  const height = 638 * scale;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not acquire 2D canvas context");

  const pal = getFamilyThemePalette(theme);

  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, pal.bgStart);
  grad.addColorStop(0.55, pal.bgMid);
  grad.addColorStop(1, pal.bgEnd);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Diagonal geometric wave pattern (distinct from employee grid)
  ctx.strokeStyle = pal.wave;
  ctx.lineWidth = 2 * scale;
  for (let i = -height; i < width + height; i += 44 * scale) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + height * 0.65, height);
    ctx.stroke();
  }

  // Top-left colored accent ribbon
  ctx.fillStyle = pal.ribbon;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(240 * scale, 0);
  ctx.lineTo(195 * scale, 14 * scale);
  ctx.lineTo(0, 14 * scale);
  ctx.closePath();
  ctx.fill();

  const qrCanvasElem = document.getElementById(
    `qr-canvas-fam-${member.id}`,
  ) as HTMLCanvasElement | null;

  if (side === "front") {
    // Header
    let titleX = 44 * scale;
    if (orgLogoDataUrl) {
      const logoImg = await loadImage(orgLogoDataUrl);
      if (logoImg) {
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.roundRect(44 * scale, 30 * scale, 48 * scale, 48 * scale, 10 * scale);
        ctx.fill();
        ctx.drawImage(logoImg, 48 * scale, 34 * scale, 40 * scale, 40 * scale);
        titleX = 104 * scale;
      }
    }

    ctx.fillStyle = pal.text;
    ctx.font = `800 ${24 * scale}px sans-serif`;
    ctx.fillText("DEPENDENT HEALTH ID", titleX, 56 * scale);
    ctx.fillStyle = pal.subText;
    ctx.font = `bold ${13 * scale}px monospace`;
    ctx.fillText(`${orgName.toUpperCase()} · ISO/IEC 7810 ID-1`, titleX, 80 * scale);

    // Top-right Relationship Pill + Blood Group Badge
    ctx.fillStyle = "#E11D48";
    ctx.beginPath();
    ctx.roundRect(width - 135 * scale, 32 * scale, 95 * scale, 46 * scale, 12 * scale);
    ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `bold ${22 * scale}px sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText(member.bloodGroup || "O+", width - 87 * scale, 63 * scale);

    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.roundRect(width - 285 * scale, 32 * scale, 138 * scale, 46 * scale, 12 * scale);
    ctx.fill();
    ctx.fillStyle = "#0F172A";
    ctx.font = `900 ${16 * scale}px sans-serif`;
    ctx.fillText(member.relation.toUpperCase(), width - 216 * scale, 61 * scale);
    ctx.textAlign = "left";

    // Prominent Photo Frame (Left)
    const photoX = 44 * scale;
    const photoY = 128 * scale;
    const photoW = 190 * scale;
    const photoH = 240 * scale;

    ctx.fillStyle = theme === "pearl" ? "#E2E8F0" : "rgba(255,255,255,0.12)";
    ctx.beginPath();
    ctx.roundRect(photoX, photoY, photoW, photoH, 20 * scale);
    ctx.fill();
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 4 * scale;
    ctx.stroke();

    if (member.photoDataUrl) {
      const photoImg = await loadImage(member.photoDataUrl);
      if (photoImg) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(photoX + 3 * scale, photoY + 3 * scale, photoW - 6 * scale, photoH - 6 * scale, 18 * scale);
        ctx.clip();
        ctx.drawImage(photoImg, photoX, photoY, photoW, photoH);
        ctx.restore();
      }
    } else {
      ctx.fillStyle = pal.text;
      ctx.font = `bold ${56 * scale}px sans-serif`;
      ctx.textAlign = "center";
      const initials = member.fullName
        .split(" ")
        .map((n) => n[0])
        .slice(0, 2)
        .join("")
        .toUpperCase();
      ctx.fillText(initials, photoX + photoW / 2, photoY + photoH / 2 + 18 * scale);
      ctx.textAlign = "left";
    }

    // Verified Dot
    ctx.fillStyle = "#10B981";
    ctx.beginPath();
    ctx.arc(photoX + photoW - 14 * scale, photoY + photoH - 14 * scale, 12 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 3 * scale;
    ctx.stroke();

    // Center Text Info
    const infoX = 266 * scale;
    ctx.fillStyle = pal.text;
    ctx.font = `900 ${40 * scale}px sans-serif`;
    ctx.fillText(member.fullName, infoX, 188 * scale, 450 * scale);

    ctx.fillStyle = pal.subText;
    ctx.font = `bold ${22 * scale}px sans-serif`;
    ctx.fillText(`${member.relation} · DOB: ${member.dateOfBirth || "N/A"}`, infoX, 236 * scale, 450 * scale);

    ctx.fillStyle = pal.muted;
    ctx.font = `bold ${20 * scale}px monospace`;
    ctx.fillText(`ID: ${member.dependentCode}`, infoX, 278 * scale);

    ctx.fillStyle = theme === "pearl" ? "#E11D48" : "#FDA4AF";
    ctx.font = `bold ${18 * scale}px monospace`;
    ctx.fillText(`SOS: ${member.emergencyContact || "1800-123-456"}`, infoX, 314 * scale, 450 * scale);

    ctx.fillStyle = pal.muted;
    ctx.font = `${16 * scale}px sans-serif`;
    ctx.fillText(member.medicalNotes || "No acute alerts logged", infoX, 350 * scale, 450 * scale);

    // Compact Scannable QR Code on Right
    const qrBox = 188 * scale;
    const qrX = width - qrBox - 44 * scale;
    const qrY = 154 * scale;
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.roundRect(qrX, qrY, qrBox, qrBox, 18 * scale);
    ctx.fill();
    if (qrCanvasElem) {
      ctx.drawImage(qrCanvasElem, qrX + 12 * scale, qrY + 12 * scale, qrBox - 24 * scale, qrBox - 24 * scale);
    }

    // Primary Employee Reference Strip (Footer Bar)
    const stripY = height - 118 * scale;
    ctx.fillStyle = pal.stripBg;
    ctx.fillRect(0, stripY, width, 118 * scale);
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 2 * scale;
    ctx.beginPath();
    ctx.moveTo(0, stripY);
    ctx.lineTo(width, stripY);
    ctx.stroke();

    ctx.fillStyle = pal.subText;
    ctx.font = `bold ${14 * scale}px monospace`;
    ctx.fillText("PRIMARY HOLDER", 44 * scale, stripY + 38 * scale);
    ctx.fillText("REF ID & DEPT", 420 * scale, stripY + 38 * scale);
    ctx.fillText("EXPIRY", width - 210 * scale, stripY + 38 * scale);

    ctx.fillStyle = pal.text;
    ctx.font = `bold ${21 * scale}px sans-serif`;
    ctx.fillText(member.parentName.toUpperCase(), 44 * scale, stripY + 78 * scale, 350 * scale);
    ctx.fillText(
      `${member.parentEmployeeId} · ${member.parentDepartment.toUpperCase()}`,
      420 * scale,
      stripY + 78 * scale,
      340 * scale,
    );
    ctx.fillText(member.validUntil, width - 210 * scale, stripY + 78 * scale);
  } else {
    // BACK SIDE
    ctx.fillStyle = pal.subText;
    ctx.font = `bold ${20 * scale}px sans-serif`;
    ctx.fillText("DEPENDENT EMERGENCY MEDICAL DOSSIER", 44 * scale, 64 * scale);

    // Larger QR Code
    const qrBox = 246 * scale;
    const qrX = 44 * scale;
    const qrY = 128 * scale;
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.roundRect(qrX, qrY, qrBox, qrBox, 20 * scale);
    ctx.fill();
    if (qrCanvasElem) {
      ctx.drawImage(qrCanvasElem, qrX + 14 * scale, qrY + 14 * scale, qrBox - 28 * scale, qrBox - 28 * scale);
    }

    const rx = 326 * scale;
    ctx.fillStyle = pal.text;
    ctx.font = `bold ${28 * scale}px sans-serif`;
    ctx.fillText(member.fullName, rx, 165 * scale, 630 * scale);

    ctx.fillStyle = "#FB7185";
    ctx.font = `bold ${20 * scale}px sans-serif`;
    ctx.fillText(`Blood Group: ${member.bloodGroup || "O+"} · ${member.relation}`, rx, 208 * scale);

    ctx.fillStyle = pal.muted;
    ctx.font = `${18 * scale}px sans-serif`;
    ctx.fillText(`Medical Notes: ${member.medicalNotes || "None"}`, rx, 252 * scale, 630 * scale);
    ctx.fillText(
      `Primary Holder: ${member.parentName} (Ref: ${member.parentEmployeeId})`,
      rx,
      294 * scale,
      630 * scale,
    );
    ctx.fillStyle = pal.subText;
    ctx.font = `bold ${18 * scale}px monospace`;
    ctx.fillText(`Emergency Contact: ${member.emergencyContact || "1800-123-456"}`, rx, 338 * scale);

    // Footer
    ctx.fillStyle = pal.stripBg;
    ctx.fillRect(0, height - 92 * scale, width, 92 * scale);
    ctx.fillStyle = pal.muted;
    ctx.font = `bold ${16 * scale}px monospace`;
    ctx.fillText(`SERIAL: ${member.cardNumber}`, 44 * scale, height - 38 * scale);
    ctx.fillText(`ISSUED BY ${orgName.toUpperCase()} · DPDP ACT 2023`, width - 480 * scale, height - 38 * scale);
  }

  return canvas;
}

export async function drawFamilyCombinedCardToCanvas(
  member: FamilyMemberCardItem,
  dpi: 300 | 600,
  theme: FamilyTheme,
  orgName = "Family Health ID",
  orgLogoDataUrl: string | null = null,
): Promise<HTMLCanvasElement> {
  const scale = dpi === 600 ? 2 : 1;
  const margin = 40 * scale;
  const headerH = 90 * scale;
  const footerH = 60 * scale;
  const frontCanvas = await drawFamilyCardToCanvas("front", member, dpi, theme, orgName, orgLogoDataUrl);
  const backCanvas = await drawFamilyCardToCanvas("back", member, dpi, theme, orgName, orgLogoDataUrl);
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
  ctx.fillText(
    `DEPENDENT CR80 CARD · ${member.fullName.toUpperCase()} (${member.dependentCode})`,
    margin,
    46 * scale,
  );
  ctx.fillStyle = "#14B8A6";
  ctx.font = `bold ${15 * scale}px monospace`;
  ctx.fillText(
    `PRIMARY HOLDER: ${member.parentName} (${member.parentEmployeeId}) · BLOOD: ${member.bloodGroup}`,
    margin,
    74 * scale,
  );

  const cardY = headerH + margin;
  ctx.drawImage(frontCanvas, margin, cardY, cardW, cardH);
  ctx.drawImage(backCanvas, margin * 2 + cardW, cardY, cardW, cardH);

  return master;
}
