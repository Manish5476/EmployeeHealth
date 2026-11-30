import React from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  EMPLOYEE_CARD_THEMES,
  type EmployeeCardThemeConfig,
  type EmployeeCardThemeKey,
} from "@/lib/id-card-themes";
import {
  type FamilyMemberCardItem,
  type FamilyTheme,
  getFamilyThemePalette,
} from "@/lib/id-card-family";

export type CardOrientation = "landscape" | "portrait";

export interface StudioEmployeeCardData {
  id: string;
  employee_id: string;
  full_name: string;
  department?: string | null;
  designation?: string | null;
  email?: string | null;
  phone?: string | null;
  emergency_phone?: string | null;
  location?: string | null;
  joining_date?: string | null;
  manager?: string | null;
  organization_id?: string | null;
  is_active?: boolean;
  created_at?: string | null;
  blood_group?: string;
  card_number?: string;
  valid_until?: string;
  photo_url?: string | null;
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

const EMVChipSvg: React.FC<{ style?: "gold" | "silver"; compact?: boolean }> = ({
  style = "gold",
  compact = false,
}) => {
  const w = compact ? 28 : 34;
  const h = compact ? 21 : 25;
  const c1 = style === "silver" ? "#F4F4F5" : "#FCE38A";
  const c2 = style === "silver" ? "#CBD5E1" : "#E5B449";
  const c3 = style === "silver" ? "#94A3B8" : "#B57F21";
  const st = style === "silver" ? "#64748B" : "#855A12";
  const gradId = `emv_chip_${style}_${compact ? "sm" : "lg"}`;

  return (
    <div className="inline-flex items-center gap-1.5 shrink-0">
      <svg width={w} height={h} viewBox="0 0 40 30" fill="none">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="40" y2="30" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={c1} />
            <stop offset="50%" stopColor={c2} />
            <stop offset="100%" stopColor={c3} />
          </linearGradient>
        </defs>
        <rect x="0.6" y="0.6" width="38.8" height="28.8" rx="5.5" fill={`url(#${gradId})`} stroke={st} strokeWidth="0.9" />
        <line x1="13" y1="1" x2="13" y2="29" stroke={st} strokeWidth="0.9" strokeOpacity="0.72" />
        <line x1="27" y1="1" x2="27" y2="29" stroke={st} strokeWidth="0.9" strokeOpacity="0.72" />
        <line x1="1" y1="10" x2="13" y2="10" stroke={st} strokeWidth="0.9" strokeOpacity="0.72" />
        <line x1="1" y1="20" x2="13" y2="20" stroke={st} strokeWidth="0.9" strokeOpacity="0.72" />
        <line x1="27" y1="10" x2="39" y2="10" stroke={st} strokeWidth="0.9" strokeOpacity="0.72" />
        <line x1="27" y1="20" x2="39" y2="20" stroke={st} strokeWidth="0.9" strokeOpacity="0.72" />
        <rect x="13" y="8" width="14" height="14" rx="2" fill="none" stroke={st} strokeWidth="0.9" strokeOpacity="0.78" />
      </svg>
      <svg width="11" height="14" viewBox="0 0 16 20" fill="none" className="opacity-55">
        <path d="M3 6.5C5.2 8.2 5.2 11.8 3 13.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M6.8 4.2C10.2 7.2 10.2 12.8 6.8 15.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M10.8 2C15.2 6.2 15.2 13.8 10.8 18" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    </div>
  );
};

const GuillocheSvg: React.FC<{ stroke: string; isFamily?: boolean }> = ({ stroke, isFamily }) => {
  if (isFamily) {
    return (
      <svg
        className="absolute inset-0 w-full h-full pointer-events-none"
        viewBox="0 0 500 320"
        preserveAspectRatio="none"
      >
        <defs>
          <pattern id="famDotWave" width="16" height="16" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="0.9" fill={stroke} />
          </pattern>
        </defs>
        <rect width="500" height="320" fill="url(#famDotWave)" opacity="0.85" />
        <path d="M-20 40 Q 160 150, 320 60 T 540 120" fill="none" stroke={stroke} strokeWidth="1.3" />
        <path d="M-20 60 Q 160 170, 320 80 T 540 140" fill="none" stroke={stroke} strokeWidth="0.9" />
        <circle cx="435" cy="275" r="115" fill="none" stroke={stroke} strokeWidth="1.1" />
        <circle cx="435" cy="275" r="82" fill="none" stroke={stroke} strokeWidth="0.8" />
      </svg>
    );
  }
  return (
    <svg
      className="absolute inset-0 w-full h-full pointer-events-none"
      viewBox="0 0 520 330"
      preserveAspectRatio="none"
    >
      <path d="M-30 250 C 90 175, 220 310, 355 205 C 445 135, 485 165, 560 95" fill="none" stroke={stroke} strokeWidth="1.3" />
      <path d="M-30 272 C 95 198, 225 330, 365 224 C 455 154, 495 184, 560 116" fill="none" stroke={stroke} strokeWidth="1.0" />
      <path d="M-30 228 C 85 155, 210 290, 340 185 C 430 115, 475 145, 560 72" fill="none" stroke={stroke} strokeWidth="0.8" />
      <circle cx="448" cy="58" r="96" fill="none" stroke={stroke} strokeWidth="0.9" strokeDasharray="3 5" />
      <circle cx="448" cy="58" r="62" fill="none" stroke={stroke} strokeWidth="0.7" />
    </svg>
  );
};

const BarcodeSvg: React.FC<{ code: string; color: string }> = ({ code, color }) => {
  const s = code || "CR80-EMP";
  const bars: React.ReactNode[] = [
    <rect key="s1" x="0" y="0" width="2" height="18" fill={color} />,
    <rect key="s2" x="3.5" y="0" width="1" height="18" fill={color} />,
  ];
  let x = 6;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    const w1 = ((ch % 3) + 1) * 1.1;
    const g1 = (((ch >> 2) % 2) + 1) * 1.1;
    const w2 = (((ch >> 4) % 2) + 1) * 1.1;
    const g2 = (((ch >> 1) % 3) + 1) * 1.0;
    bars.push(<rect key={`a${i}`} x={x} y="0" width={w1} height="18" fill={color} />);
    x += w1 + g1;
    bars.push(<rect key={`b${i}`} x={x} y="0" width={w2} height="18" fill={color} />);
    x += w2 + g2;
  }
  bars.push(<rect key="e1" x={x} y="0" width="1.2" height="18" fill={color} />);
  bars.push(<rect key="e2" x={x + 2.4} y="0" width="2.1" height="18" fill={color} />);
  return (
    <svg viewBox={`0 0 ${Math.ceil(x + 5)} 18`} preserveAspectRatio="none" className="w-full h-full block">
      {bars}
    </svg>
  );
};

const CardPortrait: React.FC<{
  photo?: string | null;
  name: string;
  accent: string;
  photoBg: string;
  photoRing: string;
  isLight?: boolean;
  isActive: boolean;
  sizeClass: string;
  onUploadClick?: () => void;
}> = ({ photo, name, accent, photoBg, photoRing, isLight, isActive, sizeClass, onUploadClick }) => {
  const initials = getInitials(name);
  const dotColor = isActive ? "#10B981" : "#EF4444";

  return (
    <div
      onClick={(e) => {
        if (!onUploadClick) return;
        e.stopPropagation();
        onUploadClick();
      }}
      title={onUploadClick ? "Click to upload photo" : undefined}
      className={`group/ph relative ${sizeClass} rounded-2xl overflow-hidden shrink-0 ${onUploadClick ? "cursor-pointer" : ""}`}
      style={{ border: `2px solid ${photoRing}`, boxShadow: "0 10px 24px rgba(0,0,0,0.3)" }}
    >
      {photo ? (
        <img src={photo} alt={name} className="w-full h-full object-cover" />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center relative" style={{ background: photoBg }}>
          <svg viewBox="0 0 80 80" className="w-full h-full opacity-90">
            <circle cx="40" cy="30" r="14" fill={accent} fillOpacity="0.25" stroke={accent} strokeWidth="1.8" />
            <path d="M16 70 C 16 52, 64 52, 64 70" fill={accent} fillOpacity="0.20" stroke={accent} strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          <span
            className="absolute bottom-1.5 font-mono text-[8.5px] font-bold px-1.5 py-0.5 rounded"
            style={{ background: "rgba(0,0,0,0.4)", color: isLight ? "#FFFFFF" : accent }}
          >
            {initials}
          </span>
        </div>
      )}
      {onUploadClick && (
        <div className="absolute inset-0 bg-black/55 opacity-0 group-hover/ph:opacity-100 transition-opacity flex items-center justify-center text-[9px] font-semibold tracking-wider text-white">
          UPLOAD
        </div>
      )}
      <span
        className="absolute bottom-1.5 right-1.5 w-3.5 h-3.5 rounded-full flex items-center justify-center shadow"
        style={{ background: dotColor, border: `2px solid ${isLight ? "#FFFFFF" : "#09090B"}` }}
      >
        <svg width="7" height="7" viewBox="0 0 12 12" fill="none">
          <path d="M2.5 6.2L5 8.7L9.5 3.5" stroke="#FFFFFF" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    </div>
  );
};

export const EmployeeCardFrontFace: React.FC<{
  emp: StudioEmployeeCardData;
  qrUrl: string;
  themeKey: EmployeeCardThemeKey;
  orientation: CardOrientation;
  onUploadPhoto?: () => void;
}> = ({ emp, qrUrl, themeKey, orientation, onUploadPhoto }) => {
  const t: EmployeeCardThemeConfig = EMPLOYEE_CARD_THEMES[themeKey];
  const isPortrait = orientation === "portrait";
  const isActive = emp.is_active !== false;
  const issued = formatMonthYear(emp.created_at, 0);
  const validThru = emp.valid_until ? formatMonthYear(emp.valid_until, 0) : formatMonthYear(emp.created_at, 2);

  const headerBrand = (
    <div className="flex items-center gap-2 min-w-0">
      <div
        className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
        style={{ background: t.accentBg, border: `1px solid ${t.accentBorder}` }}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={t.accent} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          <path d="M7.5 12h2.2l1.3-2.8 2 5.6 1.3-2.8h2.2" />
        </svg>
      </div>
      <div className="leading-tight min-w-0">
        <div className="font-extrabold tracking-wide text-[10.5px] sm:text-[11.5px] truncate" style={{ color: t.textPrimary }}>
          HEALTH ID &middot; PRIMARY
        </div>
        <div className="font-mono text-[8px] tracking-widest opacity-70" style={{ color: t.textSecondary }}>
          ISO/IEC 7810 ID-1
        </div>
      </div>
    </div>
  );

  const bloodPill = (
    <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-md text-[10px] font-mono font-extrabold text-white bg-gradient-to-br from-rose-500 to-red-600 shadow-sm shrink-0">
      {emp.blood_group || "O+"}
    </span>
  );

  if (isPortrait) {
    return (
      <div className="w-full h-full relative flex flex-col justify-between select-none" style={{ background: t.cssBg, color: t.textPrimary }}>
        {t.isLight && <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-teal-500 via-emerald-400 to-cyan-500" />}
        <GuillocheSvg stroke={t.patternStroke} />
        <div className="cr80-micro-grain" />
        <div className="cr80-holo-glare" />

        {/* Lanyard Punch-Slot */}
        <div className="relative z-10 flex justify-center pt-3">
          <div
            className="w-12 h-2.5 rounded-full"
            style={{
              background: t.isLight ? "rgba(9,9,11,0.16)" : "rgba(0,0,0,0.65)",
              border: `1px solid ${t.isLight ? "rgba(9,9,11,0.12)" : "rgba(255,255,255,0.16)"}`,
              boxShadow: "inset 0 1px 3px rgba(0,0,0,0.55)",
            }}
          />
        </div>

        <div className="relative z-10 px-4 pt-2 flex items-center justify-between gap-2">
          {headerBrand}
          {bloodPill}
        </div>

        <div className="relative z-10 px-4 flex flex-col items-center text-center gap-2 my-auto">
          <CardPortrait
            photo={emp.photo_url}
            name={emp.full_name}
            accent={t.accent}
            photoBg={t.photoBg}
            photoRing={t.photoRing}
            isLight={t.isLight}
            isActive={isActive}
            sizeClass="w-24 h-28"
            onUploadClick={onUploadPhoto}
          />
          <div className="w-full mt-0.5">
            <h2 className="font-extrabold text-[19px] tracking-tight leading-tight truncate" style={{ color: t.textPrimary }}>
              {emp.full_name}
            </h2>
            <p className="text-[11.5px] font-semibold truncate mt-0.5" style={{ color: t.accent }}>
              {emp.designation || "Staff"}
            </p>
            <p className="text-[10px] mt-0.5 truncate" style={{ color: t.textSecondary }}>
              {[emp.department, emp.location].filter(Boolean).join(" · ")}
            </p>
          </div>
          <div className="flex items-center justify-center gap-3 mt-1">
            <div style={{ color: t.textSecondary }}>
              <EMVChipSvg style={t.chipStyle} compact />
            </div>
            <div className="w-12 h-12 p-1 rounded-lg bg-white shadow flex items-center justify-center">
              <QRCodeSVG value={qrUrl || "https://example.com"} size={40} level="M" />
            </div>
          </div>
        </div>

        <div
          className="relative z-10 px-4 py-2.5 flex items-center justify-between font-mono text-[9.5px]"
          style={{ background: t.footerBg, borderTop: `1px solid ${t.footerBorder}` }}
        >
          <span className="font-bold" style={{ color: t.textPrimary }}>{emp.employee_id}</span>
          <span style={{ color: t.accent }}>EXP {validThru}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full relative flex flex-col justify-between select-none" style={{ background: t.cssBg, color: t.textPrimary }}>
      {t.isLight && <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-teal-500 via-emerald-400 to-cyan-500" />}
      <GuillocheSvg stroke={t.patternStroke} />
      <div className="cr80-micro-grain" />
      <div className="cr80-holo-glare" />

      <div className="relative z-10 px-5 pt-4 flex items-center justify-between gap-2">
        {headerBrand}
        <div className="flex items-center gap-1.5">
          <span
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[8.5px] font-mono font-bold tracking-wider"
            style={{
              background: isActive ? "rgba(16,185,129,0.16)" : "rgba(239,68,68,0.16)",
              color: isActive ? (t.isLight ? "#047857" : "#34D399") : "#F87171",
              border: `1px solid ${isActive ? "rgba(16,185,129,0.32)" : "rgba(239,68,68,0.32)"}`,
            }}
          >
            <span className="w-1.5 h-1.5 rounded-full" style={{ background: isActive ? "#10B981" : "#EF4444" }} />
            {isActive ? "ACTIVE" : "INACTIVE"}
          </span>
          {bloodPill}
        </div>
      </div>

      <div className="relative z-10 px-5 flex items-center gap-4 my-auto">
        <CardPortrait
          photo={emp.photo_url}
          name={emp.full_name}
          accent={t.accent}
          photoBg={t.photoBg}
          photoRing={t.photoRing}
          isLight={t.isLight}
          isActive={isActive}
          sizeClass="w-[82px] h-[100px] sm:w-[92px] sm:h-[112px]"
          onUploadClick={onUploadPhoto}
        />

        <div className="flex-1 min-w-0 flex flex-col gap-1">
          <div style={{ color: t.textSecondary }}>
            <EMVChipSvg style={t.chipStyle} />
          </div>
          <h2 className="font-extrabold text-[17px] sm:text-[21px] tracking-tight leading-tight truncate mt-0.5" style={{ color: t.textPrimary }}>
            {emp.full_name}
          </h2>
          <p className="text-[11.5px] sm:text-xs font-semibold truncate" style={{ color: t.accent }}>
            {emp.designation || "Team Member"}
          </p>
          <span className="text-[10px] font-medium truncate mt-0.5" style={{ color: t.textSecondary }}>
            {[emp.department, emp.location].filter(Boolean).join(" · ")}
          </span>
        </div>

        <div className="hidden sm:flex flex-col items-center shrink-0">
          <div className="w-[66px] h-[66px] p-1.5 rounded-xl bg-white shadow-md flex items-center justify-center">
            <QRCodeSVG value={qrUrl || "https://example.com"} size={54} level="M" />
          </div>
          <span className="mt-1 font-mono text-[7px] tracking-widest opacity-70" style={{ color: t.textSecondary }}>
            ID VERIFY
          </span>
        </div>
      </div>

      <div
        className="relative z-10 px-5 py-2.5 flex items-center justify-between font-mono text-[10px]"
        style={{ background: t.footerBg, borderTop: `1px solid ${t.footerBorder}` }}
      >
        <div className="flex items-center gap-2">
          <span className="px-1.5 py-0.5 rounded font-bold tracking-wider" style={{ background: t.accentBg, color: t.accent }}>
            {emp.employee_id}
          </span>
          <span className="opacity-65 hidden sm:inline" style={{ color: t.textSecondary }}>
            {emp.card_number || `CR80-${emp.employee_id}`}
          </span>
        </div>
        <div className="flex items-center gap-3 text-[9.5px]">
          <span style={{ color: t.textSecondary }}>
            ISS <strong style={{ color: t.textPrimary }}>{issued}</strong>
          </span>
          <span style={{ color: t.textSecondary }}>
            EXP <strong style={{ color: t.accent }}>{validThru}</strong>
          </span>
        </div>
      </div>
    </div>
  );
};

export const EmployeeCardBackFace: React.FC<{
  emp: StudioEmployeeCardData;
  qrUrl: string;
  themeKey: EmployeeCardThemeKey;
  orientation: CardOrientation;
}> = ({ emp, qrUrl, themeKey, orientation }) => {
  const t = EMPLOYEE_CARD_THEMES[themeKey];
  const isPortrait = orientation === "portrait";
  const isActive = emp.is_active !== false;
  const serial = emp.card_number || `CR80-${emp.employee_id}`;
  const issued = formatMonthYear(emp.created_at, 0);

  const rows: Array<[string, string]> = [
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
  ];

  const gridRows = rows.map(([k, v]) => (
    <div key={k} className="flex items-baseline justify-between gap-2 py-0.5 border-b" style={{ borderColor: t.footerBorder }}>
      <span className="font-mono text-[8px] tracking-wider opacity-70 shrink-0" style={{ color: t.textSecondary }}>
        {k}
      </span>
      <span
        className="font-mono text-[9.5px] font-medium truncate text-right"
        style={{ color: k === "STATUS" ? (isActive ? "#10B981" : "#EF4444") : t.textPrimary }}
      >
        {v}
      </span>
    </div>
  ));

  if (isPortrait) {
    return (
      <div className="w-full h-full relative flex flex-col justify-between select-none" style={{ background: t.cssBg, color: t.textPrimary }}>
        <GuillocheSvg stroke={t.patternStroke} />
        <div className="cr80-micro-grain" />
        <div className="cr80-holo-glare" />

        <div className="relative z-10 px-4 py-2.5 text-center" style={{ background: t.stripeBg }}>
          <div className="font-mono text-[8px] font-semibold tracking-[0.18em] text-teal-300">
            EMERGENCY MEDICAL VERIFICATION
          </div>
        </div>

        <div className="relative z-10 px-4 pt-2 flex flex-col items-center">
          <div className="w-24 h-24 p-1.5 rounded-xl bg-white shadow-lg flex items-center justify-center">
            <QRCodeSVG value={qrUrl || "https://example.com"} size={84} level="M" />
          </div>
          <span className="mt-1 font-mono text-[8px] font-bold tracking-[0.18em]" style={{ color: t.accent }}>
            SCAN FOR LIVE RECORD
          </span>
        </div>

        <div className="relative z-10 px-4 my-auto">{gridRows}</div>

        <div
          className="relative z-10 px-4 py-2.5 flex flex-col items-center gap-1"
          style={{ background: t.footerBg, borderTop: `1px solid ${t.footerBorder}` }}
        >
          <div className="w-full h-3.5 opacity-85">
            <BarcodeSvg code={serial} color={t.barcodeColor} />
          </div>
          <span className="font-mono text-[8.5px]" style={{ color: t.textSecondary }}>
            {serial}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full relative flex flex-col justify-between select-none" style={{ background: t.cssBg, color: t.textPrimary }}>
      <GuillocheSvg stroke={t.patternStroke} />
      <div className="cr80-micro-grain" />
      <div className="cr80-holo-glare" />

      <div className="relative z-10 px-5 py-2.5 flex items-center justify-between" style={{ background: t.stripeBg }}>
        <span className="font-mono text-[8.5px] font-semibold tracking-[0.18em] text-teal-300">
          AUTHORIZED PERSONNEL &middot; EMERGENCY VERIFICATION
        </span>
        <span className="font-mono text-[8.5px] text-zinc-400">{serial}</span>
      </div>

      <div className="relative z-10 px-5 py-2.5 flex items-center gap-4 my-auto">
        <div className="flex-1 min-w-0">{gridRows}</div>
        <div className="shrink-0 flex flex-col items-center">
          <div className="w-[96px] h-[96px] sm:w-[106px] sm:h-[106px] p-1.5 rounded-xl bg-white shadow-lg flex items-center justify-center">
            <QRCodeSVG value={qrUrl || "https://example.com"} size={92} level="M" />
          </div>
          <span className="mt-1 font-mono text-[7.5px] font-bold tracking-[0.18em]" style={{ color: t.accent }}>
            EMERGENCY QR
          </span>
        </div>
      </div>

      <div
        className="relative z-10 px-5 py-2 flex items-center justify-between gap-3"
        style={{ background: t.footerBg, borderTop: `1px solid ${t.footerBorder}` }}
      >
        <p className="text-[7.5px] leading-snug max-w-[58%] opacity-75" style={{ color: t.textSecondary }}>
          Property of issuing organization. Scan QR for verified emergency medical record. Unauthorized duplication is prohibited.
        </p>
        <div className="w-32 shrink-0 flex flex-col items-end gap-0.5">
          <div className="w-full h-3 opacity-85">
            <BarcodeSvg code={serial} color={t.barcodeColor} />
          </div>
          <span className="font-mono text-[8px] font-semibold" style={{ color: t.textPrimary }}>
            {serial}
          </span>
        </div>
      </div>
    </div>
  );
};

export const FamilyCardFrontFace: React.FC<{
  emp: StudioEmployeeCardData;
  fam: FamilyMemberCardItem;
  qrUrl: string;
  themeKey: FamilyTheme;
  orientation: CardOrientation;
  onUploadPhoto?: () => void;
}> = ({ emp, fam, qrUrl, themeKey, orientation, onUploadPhoto }) => {
  const t = getFamilyThemePalette(themeKey);
  const isLight = themeKey === "pearl";
  const isPortrait = orientation === "portrait";
  const validThru = fam.validUntil ? formatMonthYear(fam.validUntil, 0) : "DEC 2028";
  const dobLabel = formatReadableDate(fam.dateOfBirth);
  const hasAllergy =
    Boolean(fam.medicalNotes) &&
    !["none", "none reported", "no acute alerts logged"].includes(fam.medicalNotes.toLowerCase());

  const diagonalRibbon = (
    <svg className="absolute top-0 left-0 w-24 h-24 pointer-events-none z-10" viewBox="0 0 100 100" preserveAspectRatio="none">
      <polygon points="0,0 52,0 0,52" fill={t.ribbon} opacity="0.92" />
      <polygon points="52,0 64,0 0,64 0,52" fill={t.accent} opacity="0.45" />
    </svg>
  );

  const familyShieldEmblem = (
    <div
      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[8.5px] font-mono font-bold tracking-wider"
      style={{ background: t.stripBg, color: t.accent, border: `1px solid ${t.border}` }}
    >
      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        <path d="M12 9v6M9 12h6" />
      </svg>
      FAMILY SHIELD
    </div>
  );

  const relAndBlood = (
    <div className="flex items-center gap-1.5 shrink-0">
      <span
        className="px-2 py-0.5 rounded-full text-[8.5px] font-mono font-extrabold uppercase tracking-wider"
        style={{ background: t.stripBg, color: t.accent, border: `1px solid ${t.border}` }}
      >
        {fam.relation}
      </span>
      <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-extrabold text-white bg-gradient-to-br from-rose-500 to-red-600 shadow-sm">
        {fam.bloodGroup}
      </span>
    </div>
  );

  const bgCss = `linear-gradient(135deg, ${t.bgStart} 0%, ${t.bgMid} 52%, ${t.bgEnd} 100%)`;

  if (isPortrait) {
    return (
      <div className="w-full h-full relative flex flex-col justify-between select-none" style={{ background: bgCss, color: t.text }}>
        {diagonalRibbon}
        <GuillocheSvg stroke={t.wave} isFamily />
        <div className="cr80-micro-grain" />
        <div className="cr80-holo-glare" />

        <div className="relative z-10 flex justify-center pt-3">
          <div
            className="w-12 h-2.5 rounded-full"
            style={{
              background: isLight ? "rgba(28,25,23,0.16)" : "rgba(0,0,0,0.65)",
              border: "1px solid rgba(255,255,255,0.18)",
            }}
          />
        </div>

        <div className="relative z-10 px-4 pt-2 flex items-center justify-between gap-2">
          <div className="pl-4">{familyShieldEmblem}</div>
          {relAndBlood}
        </div>

        <div className="relative z-10 px-4 flex flex-col items-center text-center gap-2 my-auto">
          <CardPortrait
            photo={fam.photoDataUrl}
            name={fam.fullName}
            accent={t.accent}
            photoBg={t.bgMid}
            photoRing={t.accent}
            isLight={isLight}
            isActive={emp.is_active !== false}
            sizeClass="w-24 h-28"
            onUploadClick={onUploadPhoto}
          />
          <div className="w-full">
            <h2 className="font-extrabold text-[19px] tracking-tight truncate" style={{ color: t.text }}>
              {fam.fullName}
            </h2>
            <div className="font-mono text-[10px] mt-0.5" style={{ color: t.accent }}>
              {fam.dependentCode} &middot; EXP {validThru}
            </div>
            <div className="text-[10px] mt-0.5" style={{ color: t.subText }}>
              DOB: {dobLabel}
            </div>
            <div
              className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9px] font-medium"
              style={{
                background: hasAllergy ? "rgba(245,158,11,0.20)" : "rgba(255,255,255,0.08)",
                color: hasAllergy ? "#FCD34D" : t.muted,
                border: `1px solid ${hasAllergy ? "rgba(245,158,11,0.4)" : "transparent"}`,
              }}
            >
              {fam.medicalNotes || "None reported"}
            </div>
          </div>
        </div>

        <div
          className="relative z-10 px-4 py-2.5 font-mono text-[8.5px] leading-relaxed"
          style={{ background: t.stripBg, borderTop: `1px solid ${t.border}` }}
        >
          <div className="opacity-70 text-[7.5px]" style={{ color: t.muted }}>
            PRIMARY HOLDER REFERENCE
          </div>
          <div className="font-bold truncate" style={{ color: t.text }}>
            {emp.full_name.toUpperCase()} &middot; <span style={{ color: t.accent }}>{emp.employee_id}</span>
          </div>
          <div className="truncate opacity-80" style={{ color: t.subText }}>
            {[emp.department, emp.location].filter(Boolean).join(" · ")}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full relative flex flex-col justify-between select-none" style={{ background: bgCss, color: t.text }}>
      {diagonalRibbon}
      <GuillocheSvg stroke={t.wave} isFamily />
      <div className="cr80-micro-grain" />
      <div className="cr80-holo-glare" />

      <div className="relative z-10 pl-8 pr-5 pt-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {familyShieldEmblem}
          <span className="font-mono text-[8.5px] font-semibold tracking-wider hidden sm:inline opacity-80" style={{ color: t.subText }}>
            DEPENDENT HEALTH ID
          </span>
        </div>
        {relAndBlood}
      </div>

      <div className="relative z-10 px-5 flex items-center gap-4 my-auto">
        <CardPortrait
          photo={fam.photoDataUrl}
          name={fam.fullName}
          accent={t.accent}
          photoBg={t.bgMid}
          photoRing={t.accent}
          isLight={isLight}
          isActive={emp.is_active !== false}
          sizeClass="w-[82px] h-[98px] sm:w-[90px] sm:h-[108px]"
          onUploadClick={onUploadPhoto}
        />

        <div className="flex-1 min-w-0 flex flex-col gap-1">
          <h2 className="font-extrabold text-[17px] sm:text-[20px] tracking-tight leading-tight truncate" style={{ color: t.text }}>
            {fam.fullName}
          </h2>
          <div className="text-[11px] font-medium" style={{ color: t.subText }}>
            DOB: {dobLabel}
          </div>
          <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
            <span className="font-mono text-[9.5px] font-bold px-1.5 py-0.5 rounded" style={{ background: t.stripBg, color: t.accent }}>
              {fam.dependentCode}
            </span>
            <span
              className="text-[9.5px] px-2 py-0.5 rounded font-medium truncate max-w-[140px]"
              style={{
                background: hasAllergy ? "rgba(245,158,11,0.20)" : isLight ? "rgba(28,25,23,0.06)" : "rgba(255,255,255,0.08)",
                color: hasAllergy ? (isLight ? "#B45309" : "#FCD34D") : t.muted,
              }}
            >
              {hasAllergy ? "⚠ " : ""}
              {fam.medicalNotes || "No alerts"}
            </span>
          </div>
        </div>

        <div className="hidden sm:flex flex-col items-center shrink-0">
          <div className="w-[62px] h-[62px] p-1.5 rounded-xl bg-white shadow flex items-center justify-center">
            <QRCodeSVG value={qrUrl || "https://example.com"} size={50} level="M" />
          </div>
          <span className="mt-1 font-mono text-[7px] opacity-75" style={{ color: t.muted }}>
            EXP {validThru}
          </span>
        </div>
      </div>

      <div
        className="relative z-10 px-5 py-2.5 flex items-center justify-between gap-2 font-mono text-[9px] sm:text-[9.5px]"
        style={{ background: t.stripBg, borderTop: `1px solid ${t.border}` }}
      >
        <div className="truncate">
          <span className="opacity-70" style={{ color: t.muted }}>
            PRIMARY HOLDER:
          </span>
          <strong className="ml-1" style={{ color: t.text }}>
            {emp.full_name.toUpperCase()}
          </strong>
          <span className="mx-1 opacity-45">&middot;</span>
          <span style={{ color: t.accent }}>REF: {emp.employee_id}</span>
        </div>
        <div className="shrink-0 hidden sm:block" style={{ color: t.subText }}>
          {emp.department || ""}
        </div>
      </div>
    </div>
  );
};

export const FamilyCardBackFace: React.FC<{
  emp: StudioEmployeeCardData;
  fam: FamilyMemberCardItem;
  qrUrl: string;
  themeKey: FamilyTheme;
  orientation: CardOrientation;
}> = ({ emp, fam, qrUrl, themeKey, orientation }) => {
  const t = getFamilyThemePalette(themeKey);
  const isLight = themeKey === "pearl";
  const isPortrait = orientation === "portrait";
  const serial = fam.cardNumber || `CR80-${fam.dependentCode}`;
  const hasAllergy =
    Boolean(fam.medicalNotes) &&
    !["none", "none reported", "no acute alerts logged"].includes(fam.medicalNotes.toLowerCase());
  const bgCss = `linear-gradient(135deg, ${t.bgStart} 0%, ${t.bgMid} 52%, ${t.bgEnd} 100%)`;

  const medicalAlertBox = (
    <div
      className="p-2 rounded-lg border"
      style={{
        background: hasAllergy ? "rgba(245,158,11,0.16)" : isLight ? "rgba(4,120,87,0.08)" : "rgba(255,255,255,0.06)",
        borderColor: hasAllergy ? "rgba(245,158,11,0.40)" : t.border,
      }}
    >
      <div
        className="font-mono text-[7.5px] font-bold tracking-wider uppercase"
        style={{ color: hasAllergy ? (isLight ? "#B45309" : "#FCD34D") : t.accent }}
      >
        MEDICAL ALERT / ALLERGIES
      </div>
      <div className="text-[10px] font-semibold mt-0.5 truncate" style={{ color: t.text }}>
        Blood: {fam.bloodGroup} &middot; {fam.medicalNotes || "None reported"}
      </div>
    </div>
  );

  const primaryContactBox = (
    <div className="space-y-0.5 mt-2">
      <div className="flex justify-between gap-2 py-0.5 border-b" style={{ borderColor: t.border }}>
        <span className="font-mono text-[7.5px] opacity-75" style={{ color: t.muted }}>
          PRIMARY HOLDER
        </span>
        <span className="font-mono text-[9.5px] font-semibold truncate" style={{ color: t.text }}>
          {emp.full_name} ({emp.employee_id})
        </span>
      </div>
      <div className="flex justify-between gap-2 py-0.5 border-b" style={{ borderColor: t.border }}>
        <span className="font-mono text-[7.5px] opacity-75" style={{ color: t.muted }}>
          EMERGENCY TEL
        </span>
        <span className="font-mono text-[9.5px] font-semibold truncate" style={{ color: t.accent }}>
          {fam.emergencyContact || emp.emergency_phone || emp.phone || "On File"}
        </span>
      </div>
      <div className="flex justify-between gap-2 py-0.5 border-b" style={{ borderColor: t.border }}>
        <span className="font-mono text-[7.5px] opacity-75" style={{ color: t.muted }}>
          BASE / DEPT
        </span>
        <span className="font-mono text-[9.5px] truncate" style={{ color: t.text }}>
          {[emp.department, emp.location].filter(Boolean).join(" · ")}
        </span>
      </div>
    </div>
  );

  if (isPortrait) {
    return (
      <div className="w-full h-full relative flex flex-col justify-between select-none" style={{ background: bgCss, color: t.text }}>
        <GuillocheSvg stroke={t.wave} isFamily />
        <div className="cr80-micro-grain" />
        <div className="cr80-holo-glare" />

        <div className="relative z-10 px-4 py-2.5 text-center" style={{ background: t.bgEnd }}>
          <div className="font-mono text-[8px] font-semibold tracking-[0.16em] text-emerald-300">
            DEPENDENT EMERGENCY VERIFICATION
          </div>
        </div>

        <div className="relative z-10 px-4 pt-2 flex flex-col items-center">
          <div className="w-24 h-24 p-1.5 rounded-xl bg-white shadow-lg flex items-center justify-center">
            <QRCodeSVG value={qrUrl || "https://example.com"} size={84} level="M" />
          </div>
          <span className="mt-1 font-mono text-[7.5px] font-bold tracking-[0.18em]" style={{ color: t.accent }}>
            SCAN FOR MEDICAL PROFILE
          </span>
        </div>

        <div className="relative z-10 px-4 my-auto">
          {medicalAlertBox}
          {primaryContactBox}
        </div>

        <div
          className="relative z-10 px-4 py-2.5 flex flex-col items-center gap-1"
          style={{ background: t.stripBg, borderTop: `1px solid ${t.border}` }}
        >
          <div className="w-full h-3.5 opacity-85">
            <BarcodeSvg code={serial} color={t.text} />
          </div>
          <span className="font-mono text-[8.5px]" style={{ color: t.subText }}>
            {serial}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full relative flex flex-col justify-between select-none" style={{ background: bgCss, color: t.text }}>
      <GuillocheSvg stroke={t.wave} isFamily />
      <div className="cr80-micro-grain" />
      <div className="cr80-holo-glare" />

      <div className="relative z-10 px-5 py-2.5 flex items-center justify-between" style={{ background: t.bgEnd }}>
        <span className="font-mono text-[8.5px] font-semibold tracking-[0.16em] text-emerald-300">
          DEPENDENT EMERGENCY &amp; FAMILY COVERAGE
        </span>
        <span className="font-mono text-[8.5px] text-white/70">{serial}</span>
      </div>

      <div className="relative z-10 px-5 py-2.5 flex items-center gap-4 my-auto">
        <div className="flex-1 min-w-0">
          {medicalAlertBox}
          {primaryContactBox}
        </div>
        <div className="shrink-0 flex flex-col items-center">
          <div className="w-[96px] h-[96px] sm:w-[104px] sm:h-[104px] p-1.5 rounded-xl bg-white shadow-lg flex items-center justify-center">
            <QRCodeSVG value={qrUrl || "https://example.com"} size={90} level="M" />
          </div>
          <span className="mt-1 font-mono text-[7.5px] font-bold tracking-[0.16em]" style={{ color: t.accent }}>
            EMERGENCY QR
          </span>
        </div>
      </div>

      <div
        className="relative z-10 px-5 py-2 flex items-center justify-between gap-3"
        style={{ background: t.stripBg, borderTop: `1px solid ${t.border}` }}
      >
        <p className="text-[7.5px] leading-snug max-w-[56%] opacity-80" style={{ color: t.muted }}>
          Covered dependent under primary employee health plan ({emp.employee_id}). Scan QR for verified emergency access.
        </p>
        <div className="w-32 shrink-0 flex flex-col items-end gap-0.5">
          <div className="w-full h-3 opacity-85">
            <BarcodeSvg code={serial} color={t.text} />
          </div>
          <span className="font-mono text-[8px] font-semibold" style={{ color: t.text }}>
            {serial}
          </span>
        </div>
      </div>
    </div>
  );
};
