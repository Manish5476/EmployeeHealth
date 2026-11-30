import React from "react";
import { createRoot } from "react-dom/client";
import { QRCodeCanvas } from "qrcode.react";
import {
  EMPLOYEE_CARD_THEMES,
  type EmployeeCardThemeKey,
} from "@/lib/id-card-themes";
import {
  type FamilyMemberCardItem,
  type FamilyTheme,
  getFamilyThemePalette,
} from "@/lib/id-card-family";
import type {
  CardOrientation,
  StudioEmployeeCardData,
} from "@/components/studio/Cr80CardFaces";

export type StudioCanvasItem =
  | { kind: "employee"; emp: StudioEmployeeCardData; qrUrl: string }
  | { kind: "family"; emp: StudioEmployeeCardData; fam: FamilyMemberCardItem; qrUrl: string };

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function loadImg(src?: string | null): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function renderQrToCanvas(text: string, size: number): Promise<HTMLCanvasElement | null> {
  if (typeof document === "undefined") return null;
  const host = document.createElement("div");
  host.style.position = "fixed";
  host.style.left = "-9999px";
  host.style.top = "-9999px";
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    root.render(React.createElement(QRCodeCanvas, { value: text || "https://example.com", size, level: "M" }));
    await new Promise((r) => setTimeout(r, 25));
    const srcCanvas = host.querySelector("canvas");
    if (!srcCanvas) return null;
    const copy = document.createElement("canvas");
    copy.width = srcCanvas.width;
    copy.height = srcCanvas.height;
    copy.getContext("2d")?.drawImage(srcCanvas, 0, 0);
    return copy;
  } finally {
    root.unmount();
    host.remove();
  }
}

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

function formatMonthYear(isoStr?: string | null, addYears = 0): string {
  const fallback = new Date("2026-11-30T00:00:00Z");
  const d = isoStr ? new Date(isoStr) : fallback;
  const valid = Number.isNaN(d.getTime()) ? fallback : d;
  const months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  return `${months[valid.getUTCMonth()]} ${valid.getUTCFullYear() + addYears}`;
}

function formatReadableDate(dateStr?: string | null): string {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${months[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

function shortUuid(u?: string | null): string {
  if (!u) return "ORG-PRIMARY";
  return u.length > 14 ? `${u.slice(0, 8)}…${u.slice(-4)}` : u;
}

function drawCoverImg(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const ir = img.width / img.height;
  const br = w / h;
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;
  if (ir > br) {
    sw = sh * br;
    sx = (img.width - sw) / 2;
  } else {
    sh = sw / br;
    sy = (img.height - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function drawCanvasBarcode(
  ctx: CanvasRenderingContext2D,
  code: string,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
) {
  ctx.fillStyle = color;
  const s = code || "CR80";
  let cx = x;
  const unit = w / (s.length * 7.5 + 10);
  ctx.fillRect(cx, y, unit * 2, h);
  cx += unit * 3.5;
  ctx.fillRect(cx, y, unit, h);
  cx += unit * 2.5;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    const w1 = ((ch % 3) + 1) * unit;
    const g1 = (((ch >> 2) % 2) + 1) * unit;
    const w2 = (((ch >> 4) % 2) + 1) * unit;
    const g2 = (((ch >> 1) % 3) + 1) * unit;
    if (cx + w1 < x + w) ctx.fillRect(cx, y, w1, h);
    cx += w1 + g1;
    if (cx + w2 < x + w) ctx.fillRect(cx, y, w2, h);
    cx += w2 + g2;
  }
}

function drawCanvasChip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  style: "gold" | "silver",
) {
  const grad = ctx.createLinearGradient(x, y, x + w, y + h);
  if (style === "silver") {
    grad.addColorStop(0, "#F4F4F5");
    grad.addColorStop(0.5, "#CBD5E1");
    grad.addColorStop(1, "#94A3B8");
  } else {
    grad.addColorStop(0, "#FCE38A");
    grad.addColorStop(0.5, "#E5B449");
    grad.addColorStop(1, "#B57F21");
  }
  drawRoundedRect(ctx, x, y, w, h, 10);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = style === "silver" ? "#64748B" : "#855A12";
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawCanvasPortrait(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  name: string,
  accent: string,
  photoBg: string,
  photoRing: string,
  isLight: boolean,
  isActive: boolean,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, 26);
  ctx.clip();
  if (img) {
    drawCoverImg(ctx, img, x, y, w, h);
  } else {
    ctx.fillStyle = photoBg;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.25;
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h * 0.38, w * 0.19, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h * 0.92, w * 0.34, Math.PI, 0);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = isLight ? "#09090B" : "#FFFFFF";
    ctx.font = '700 32px "JetBrains Mono", monospace';
    ctx.textAlign = "center";
    ctx.fillText(getInitials(name), x + w / 2, y + h * 0.86);
  }
  ctx.restore();

  drawRoundedRect(ctx, x, y, w, h, 26);
  ctx.strokeStyle = photoRing;
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(x + w - 18, y + h - 18, 12, 0, Math.PI * 2);
  ctx.fillStyle = isActive ? "#10B981" : "#EF4444";
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = isLight ? "#FFFFFF" : "#09090B";
  ctx.stroke();
}

export async function renderCr80CardCanvas(
  item: StudioCanvasItem,
  side: "front" | "back",
  orientation: CardOrientation,
  dpi: 300 | 600,
  empTheme: EmployeeCardThemeKey,
  famTheme: FamilyTheme,
): Promise<HTMLCanvasElement> {
  const isEmp = item.kind === "employee";
  const emp = item.emp;
  const fam = item.kind === "family" ? item.fam : null;
  const isPortrait = orientation === "portrait";
  const scale = dpi === 600 ? 2 : 1;

  const W = isPortrait ? 638 : 1012;
  const H = isPortrait ? 1012 : 638;
  const R = 38;

  const canvas = document.createElement("canvas");
  canvas.width = W * scale;
  canvas.height = H * scale;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);

  const et = EMPLOYEE_CARD_THEMES[empTheme];
  const ft = getFamilyThemePalette(famTheme);
  const isLight = isEmp ? et.isLight : famTheme === "pearl";
  const bgGrad = isEmp ? et.bgGrad : [ft.bgStart, ft.bgMid, ft.bgEnd];
  const textPrimary = isEmp ? et.textPrimary : ft.text;
  const textSecondary = isEmp ? et.textSecondary : ft.subText;
  const accent = isEmp ? et.accent : ft.accent;
  const footerBg = isEmp ? et.footerBg : ft.stripBg;
  const footerBorder = isEmp ? et.footerBorder : ft.border;
  const stripeBg = isEmp ? et.stripeBg : ft.bgEnd;
  const patternStroke = isEmp ? et.patternStroke : ft.wave;
  const photoBg = isEmp ? et.photoBg : ft.bgMid;
  const photoRing = isEmp ? et.photoRing : ft.accent;
  const barcodeColor = isEmp ? et.barcodeColor : ft.text;

  drawRoundedRect(ctx, 0, 0, W, H, R);
  ctx.clip();

  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, bgGrad[0]);
  grad.addColorStop(0.52, bgGrad[1]);
  grad.addColorStop(1, bgGrad[2]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.strokeStyle = patternStroke;
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(-20, H * (0.72 + i * 0.08));
    ctx.bezierCurveTo(
      W * 0.25,
      H * (0.55 + i * 0.08),
      W * 0.55,
      H * (0.94 + i * 0.05),
      W + 20,
      H * (0.34 + i * 0.08),
    );
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(W * 0.86, H * 0.2, Math.min(W, H) * 0.23, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  const issued = formatMonthYear(emp.created_at, 0);
  const validThru = isEmp
    ? emp.valid_until
      ? formatMonthYear(emp.valid_until, 0)
      : formatMonthYear(emp.created_at, 2)
    : fam?.validUntil
      ? formatMonthYear(fam.validUntil, 0)
      : "DEC 2028";

  const qrCanvas = await renderQrToCanvas(item.qrUrl, 260);
  const drawQrBox = (qx: number, qy: number, qSize: number) => {
    drawRoundedRect(ctx, qx, qy, qSize, qSize, 16);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    if (qrCanvas) {
      const pad = Math.round(qSize * 0.08);
      ctx.drawImage(qrCanvas, qx + pad, qy + pad, qSize - pad * 2, qSize - pad * 2);
    }
  };

  const isActive = emp.is_active !== false;

  if (side === "front") {
    if (isEmp && isLight) {
      ctx.fillStyle = "#14B8A6";
      ctx.fillRect(0, 0, W, 10);
    }
    if (!isEmp) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(106, 0);
      ctx.lineTo(0, 106);
      ctx.closePath();
      ctx.fillStyle = ft.ribbon;
      ctx.fill();
    }

    const img = await loadImg(isEmp ? emp.photo_url : fam?.photoDataUrl);
    const personName = isEmp ? emp.full_name : fam?.fullName || "Dependent";
    const blood = isEmp ? emp.blood_group || "O+" : fam?.bloodGroup || "O+";

    ctx.textAlign = "left";
    ctx.fillStyle = textPrimary;
    ctx.font = "800 22px Inter, sans-serif";
    ctx.fillText(isEmp ? "HEALTH ID · PRIMARY" : "FAMILY SHIELD · DEPENDENT", isEmp ? 48 : 88, 66);
    ctx.fillStyle = textSecondary;
    ctx.font = '600 14px "JetBrains Mono", monospace';
    ctx.fillText(isEmp ? "ISO/IEC 7810 ID-1" : "FAMILY COVERAGE", isEmp ? 48 : 88, 88);

    drawRoundedRect(ctx, W - 114, 42, 68, 40, 10);
    ctx.fillStyle = "#E11D48";
    ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    ctx.font = '800 21px "JetBrains Mono", monospace';
    ctx.textAlign = "center";
    ctx.fillText(blood, W - 80, 69);

    if (!isPortrait) {
      const pillText = isEmp
        ? isActive
          ? "● ACTIVE"
          : "● INACTIVE"
        : (fam?.relation || "DEPENDENT").toUpperCase();
      drawRoundedRect(ctx, W - 260, 44, 134, 36, 18);
      ctx.fillStyle = isEmp ? "rgba(16,185,129,0.18)" : ft.stripBg;
      ctx.fill();
      ctx.fillStyle = isEmp ? (isActive ? "#10B981" : "#EF4444") : accent;
      ctx.font = '700 15px "JetBrains Mono", monospace';
      ctx.fillText(pillText, W - 193, 68);

      drawCanvasPortrait(ctx, img, personName, accent, photoBg, photoRing, isLight, isActive, 48, 162, 196, 240);

      const ix = 278;
      let iy = 212;
      if (isEmp) {
        drawCanvasChip(ctx, ix, iy - 46, 70, 50, et.chipStyle);
        iy += 48;
      } else {
        iy += 14;
      }

      ctx.textAlign = "left";
      ctx.fillStyle = textPrimary;
      ctx.font = "800 42px Inter, sans-serif";
      ctx.fillText(personName, ix, iy);

      ctx.fillStyle = accent;
      ctx.font = "600 23px Inter, sans-serif";
      ctx.fillText(
        isEmp ? emp.designation || "Staff" : `DOB: ${formatReadableDate(fam?.dateOfBirth)}`,
        ix,
        iy + 38,
      );

      ctx.fillStyle = textSecondary;
      ctx.font = "500 19px Inter, sans-serif";
      ctx.fillText(
        isEmp
          ? [emp.department, emp.location].filter(Boolean).join(" · ")
          : `${fam?.dependentCode || ""} · ${fam?.medicalNotes || "None"}`,
        ix,
        iy + 74,
      );

      drawQrBox(W - 186, 214, 138);
      ctx.textAlign = "center";
      ctx.fillStyle = textSecondary;
      ctx.font = '600 13px "JetBrains Mono", monospace';
      ctx.fillText(isEmp ? "ID VERIFY" : `EXP ${validThru}`, W - 117, 376);

      ctx.fillStyle = footerBg;
      ctx.fillRect(0, H - 88, W, 88);
      ctx.strokeStyle = footerBorder;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, H - 88);
      ctx.lineTo(W, H - 88);
      ctx.stroke();

      ctx.textAlign = "left";
      ctx.font = '700 19px "JetBrains Mono", monospace';
      if (isEmp) {
        ctx.fillStyle = accent;
        ctx.fillText(emp.employee_id, 48, H - 36);
        ctx.textAlign = "right";
        ctx.fillStyle = textSecondary;
        ctx.fillText(`ISS ${issued}   |   EXP ${validThru}`, W - 48, H - 36);
      } else {
        ctx.fillStyle = textPrimary;
        ctx.fillText(`PRIMARY HOLDER: ${emp.full_name.toUpperCase()} · REF: ${emp.employee_id}`, 48, H - 36);
        ctx.textAlign = "right";
        ctx.fillStyle = accent;
        ctx.fillText(emp.department || "", W - 48, H - 36);
      }
    } else {
      drawRoundedRect(ctx, (W - 96) / 2, 26, 96, 18, 9);
      ctx.fillStyle = isLight ? "rgba(9,9,11,0.16)" : "rgba(0,0,0,0.6)";
      ctx.fill();

      drawCanvasPortrait(ctx, img, personName, accent, photoBg, photoRing, isLight, isActive, (W - 216) / 2, 168, 216, 260);

      ctx.textAlign = "center";
      ctx.fillStyle = textPrimary;
      ctx.font = "800 40px Inter, sans-serif";
      ctx.fillText(personName, W / 2, 488);

      ctx.fillStyle = accent;
      ctx.font = "600 22px Inter, sans-serif";
      ctx.fillText(isEmp ? emp.designation || "Staff" : `${fam?.relation} · ${fam?.dependentCode}`, W / 2, 530);

      ctx.fillStyle = textSecondary;
      ctx.font = "500 19px Inter, sans-serif";
      ctx.fillText(
        isEmp
          ? [emp.department, emp.location].filter(Boolean).join(" · ")
          : `DOB: ${formatReadableDate(fam?.dateOfBirth)}`,
        W / 2,
        572,
      );

      if (isEmp) {
        drawCanvasChip(ctx, W / 2 - 120, 640, 74, 52, et.chipStyle);
        drawQrBox(W / 2 + 12, 614, 118);
      } else {
        drawQrBox((W - 130) / 2, 624, 130);
      }

      ctx.fillStyle = footerBg;
      ctx.fillRect(0, H - 122, W, 122);
      ctx.strokeStyle = footerBorder;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, H - 122);
      ctx.lineTo(W, H - 122);
      ctx.stroke();

      ctx.textAlign = "left";
      if (isEmp) {
        ctx.fillStyle = textPrimary;
        ctx.font = '700 23px "JetBrains Mono", monospace';
        ctx.fillText(emp.employee_id, 44, H - 52);
        ctx.textAlign = "right";
        ctx.fillStyle = accent;
        ctx.fillText(`EXP ${validThru}`, W - 44, H - 52);
      } else {
        ctx.fillStyle = textSecondary;
        ctx.font = '600 14px "JetBrains Mono", monospace';
        ctx.fillText("PRIMARY HOLDER REFERENCE", 44, H - 80);
        ctx.fillStyle = textPrimary;
        ctx.font = '700 21px "JetBrains Mono", monospace';
        ctx.fillText(`${emp.full_name.toUpperCase()} · ${emp.employee_id}`, 44, H - 46);
      }
    }
  } else {
    const serial = isEmp
      ? emp.card_number || `CR80-${emp.employee_id}`
      : fam?.cardNumber || `CR80-${fam?.dependentCode || "FAM"}`;
    ctx.fillStyle = stripeBg;
    ctx.fillRect(0, 0, W, 74);
    ctx.fillStyle = isEmp ? "#5EEAD4" : "#6EE7B7";
    ctx.font = '700 16px "JetBrains Mono", monospace';
    ctx.textAlign = isPortrait ? "center" : "left";
    ctx.fillText(
      isEmp ? "AUTHORIZED PERSONNEL · EMERGENCY VERIFICATION" : "DEPENDENT EMERGENCY & FAMILY COVERAGE",
      isPortrait ? W / 2 : 48,
      44,
    );

    const rows: Array<[string, string]> = isEmp
      ? [
          ...(emp.email ? [["EMAIL", emp.email] as [string, string]] : []),
          ...(emp.emergency_phone || emp.phone
            ? [["PHONE", emp.emergency_phone || emp.phone || ""] as [string, string]]
            : []),
          ...(emp.location ? [["LOCATION", emp.location] as [string, string]] : []),
          ...(emp.joining_date ? [["JOINED", formatReadableDate(emp.joining_date)] as [string, string]] : []),
          ...(emp.manager ? [["MANAGER", emp.manager] as [string, string]] : []),
          ["ORG ID", shortUuid(emp.organization_id)],
          ["ISSUED", issued],
          ["STATUS", isActive ? "ACTIVE" : "INACTIVE"],
        ]
      : [
          ["BLOOD / ALERTS", `${fam?.bloodGroup || "O+"} · ${fam?.medicalNotes || "None"}`],
          ["DEPENDENT", `${fam?.fullName || ""} (${fam?.relation || ""})`],
          ["PRIMARY HOLDER", `${emp.full_name} (${emp.employee_id})`],
          ["EMERGENCY TEL", fam?.emergencyContact || emp.emergency_phone || emp.phone || "On File"],
          ["BASE / DEPT", [emp.department, emp.location].filter(Boolean).join(" · ")],
        ];

    if (!isPortrait) {
      let ry = 148;
      const colR = W - 324;
      rows.forEach(([k, v]) => {
        ctx.textAlign = "left";
        ctx.fillStyle = textSecondary;
        ctx.font = '600 15px "JetBrains Mono", monospace';
        ctx.fillText(k, 48, ry);
        ctx.textAlign = "right";
        ctx.fillStyle = textPrimary;
        ctx.font = '600 18px "JetBrains Mono", monospace';
        ctx.fillText(v, colR, ry);
        ctx.strokeStyle = footerBorder;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(48, ry + 13);
        ctx.lineTo(colR, ry + 13);
        ctx.stroke();
        ry += 46;
      });
      drawQrBox(W - 274, 152, 224);
      ctx.textAlign = "center";
      ctx.fillStyle = accent;
      ctx.font = '700 15px "JetBrains Mono", monospace';
      ctx.fillText("EMERGENCY QR", W - 162, 404);
    } else {
      drawQrBox((W - 236) / 2, 114, 236);
      ctx.textAlign = "center";
      ctx.fillStyle = accent;
      ctx.font = '700 15px "JetBrains Mono", monospace';
      ctx.fillText("SCAN FOR EMERGENCY RECORD", W / 2, 378);
      let ry = 442;
      rows.forEach(([k, v]) => {
        ctx.textAlign = "left";
        ctx.fillStyle = textSecondary;
        ctx.font = '600 14px "JetBrains Mono", monospace';
        ctx.fillText(k, 44, ry);
        ctx.textAlign = "right";
        ctx.fillStyle = textPrimary;
        ctx.font = '600 17px "JetBrains Mono", monospace';
        ctx.fillText(v, W - 44, ry);
        ctx.strokeStyle = footerBorder;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(44, ry + 13);
        ctx.lineTo(W - 44, ry + 13);
        ctx.stroke();
        ry += 48;
      });
    }

    ctx.fillStyle = footerBg;
    ctx.fillRect(0, H - 96, W, 96);
    ctx.strokeStyle = footerBorder;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, H - 96);
    ctx.lineTo(W, H - 96);
    ctx.stroke();

    if (!isPortrait) {
      ctx.textAlign = "left";
      ctx.fillStyle = textSecondary;
      ctx.font = "500 14px Inter, sans-serif";
      ctx.fillText("Property of issuing organization. Scan QR for live emergency verification.", 48, H - 42);
      drawCanvasBarcode(ctx, serial, W - 310, H - 78, 262, 34, barcodeColor);
      ctx.textAlign = "right";
      ctx.fillStyle = textPrimary;
      ctx.font = '700 15px "JetBrains Mono", monospace';
      ctx.fillText(serial, W - 48, H - 20);
    } else {
      drawCanvasBarcode(ctx, serial, 68, H - 78, W - 136, 34, barcodeColor);
      ctx.textAlign = "center";
      ctx.fillStyle = textPrimary;
      ctx.font = '700 16px "JetBrains Mono", monospace';
      ctx.fillText(serial, W / 2, H - 20);
    }
  }

  drawRoundedRect(ctx, 1, 1, W - 2, H - 2, R);
  ctx.strokeStyle = isLight ? "rgba(9,9,11,0.12)" : "rgba(255,255,255,0.18)";
  ctx.lineWidth = 2;
  ctx.stroke();

  return canvas;
}

export async function renderCombinedCr80Canvas(
  item: StudioCanvasItem,
  orientation: CardOrientation,
  dpi: 300 | 600,
  empTheme: EmployeeCardThemeKey,
  famTheme: FamilyTheme,
): Promise<HTMLCanvasElement> {
  const fCanvas = await renderCr80CardCanvas(item, "front", orientation, dpi, empTheme, famTheme);
  const bCanvas = await renderCr80CardCanvas(item, "back", orientation, dpi, empTheme, famTheme);
  const scale = dpi === 600 ? 2 : 1;
  const pad = 44 * scale;
  const gap = 44 * scale;
  const headH = 44 * scale;
  const isPortrait = orientation === "portrait";

  const out = document.createElement("canvas");
  if (isPortrait) {
    out.width = fCanvas.width * 2 + pad * 2 + gap;
    out.height = fCanvas.height + pad * 2 + headH;
  } else {
    out.width = fCanvas.width + pad * 2;
    out.height = fCanvas.height * 2 + pad * 2 + gap + headH;
  }
  const ctx = out.getContext("2d")!;
  ctx.fillStyle = "#09090B";
  ctx.fillRect(0, 0, out.width, out.height);

  const labelId = item.kind === "employee" ? item.emp.employee_id : item.fam.dependentCode;
  const labelName = item.kind === "employee" ? item.emp.full_name : item.fam.fullName;
  ctx.fillStyle = "#A1A1AA";
  ctx.font = `600 ${17 * scale}px "JetBrains Mono", monospace`;
  ctx.fillText(
    `CR80 HEALTH ID STUDIO · ${dpi} DPI · ${labelId} · ${labelName.toUpperCase()}`,
    pad,
    34 * scale,
  );

  if (isPortrait) {
    ctx.drawImage(fCanvas, pad, pad + headH - 12 * scale);
    ctx.drawImage(bCanvas, pad + fCanvas.width + gap, pad + headH - 12 * scale);
  } else {
    ctx.drawImage(fCanvas, pad, pad + headH - 12 * scale);
    ctx.drawImage(bCanvas, pad, pad + headH - 12 * scale + fCanvas.height + gap);
  }
  return out;
}
