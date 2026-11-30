export type EmployeeCardThemeKey = "carbon" | "navy" | "slate" | "ceramic";

export interface EmployeeCardThemeConfig {
  key: EmployeeCardThemeKey;
  name: string;
  swatch: string;
  stageGlow: string;
  isLight: boolean;
  chipStyle: "gold" | "silver";
  bgGrad: [string, string, string];
  cssBg: string;
  textPrimary: string;
  textSecondary: string;
  accent: string;
  accentBg: string;
  accentBorder: string;
  footerBg: string;
  footerBorder: string;
  stripeBg: string;
  patternStroke: string;
  photoBg: string;
  photoRing: string;
  barcodeColor: string;
}

export const EMPLOYEE_CARD_THEMES: Record<EmployeeCardThemeKey, EmployeeCardThemeConfig> = {
  carbon: {
    key: "carbon",
    name: "Obsidian Carbon",
    swatch: "linear-gradient(135deg, #18181B, #09090B)",
    stageGlow: "rgba(20, 184, 166, 0.16)",
    isLight: false,
    chipStyle: "gold",
    bgGrad: ["#141418", "#0D0E12", "#070709"],
    cssBg: "linear-gradient(135deg, #16171D 0%, #0D0E12 52%, #070709 100%)",
    textPrimary: "#FAFAFA",
    textSecondary: "#A1A1AA",
    accent: "#2DD4BF",
    accentBg: "rgba(20, 184, 166, 0.15)",
    accentBorder: "rgba(45, 212, 191, 0.32)",
    footerBg: "rgba(0, 0, 0, 0.48)",
    footerBorder: "rgba(255, 255, 255, 0.09)",
    stripeBg: "#050507",
    patternStroke: "rgba(45, 212, 191, 0.12)",
    photoBg: "#18181F",
    photoRing: "rgba(45, 212, 191, 0.45)",
    barcodeColor: "#E4E4E7",
  },
  navy: {
    key: "navy",
    name: "Midnight Navy",
    swatch: "linear-gradient(135deg, #1E3A8A, #081229)",
    stageGlow: "rgba(56, 189, 248, 0.18)",
    isLight: false,
    chipStyle: "gold",
    bgGrad: ["#0A1936", "#112B5C", "#050C1D"],
    cssBg: "linear-gradient(135deg, #0A1936 0%, #112B5C 52%, #050C1D 100%)",
    textPrimary: "#FFFFFF",
    textSecondary: "#94A3B8",
    accent: "#38BDF8",
    accentBg: "rgba(56, 189, 248, 0.16)",
    accentBorder: "rgba(56, 189, 248, 0.34)",
    footerBg: "rgba(3, 9, 22, 0.56)",
    footerBorder: "rgba(255, 255, 255, 0.11)",
    stripeBg: "#040A17",
    patternStroke: "rgba(56, 189, 248, 0.14)",
    photoBg: "#122A52",
    photoRing: "rgba(56, 189, 248, 0.50)",
    barcodeColor: "#E2E8F0",
  },
  slate: {
    key: "slate",
    name: "Titanium Slate",
    swatch: "linear-gradient(135deg, #52525B, #1F242D)",
    stageGlow: "rgba(228, 228, 231, 0.13)",
    isLight: false,
    chipStyle: "silver",
    bgGrad: ["#232730", "#313744", "#161920"],
    cssBg: "linear-gradient(135deg, #242933 0%, #323846 48%, #161920 100%)",
    textPrimary: "#F8FAFC",
    textSecondary: "#CBD5E1",
    accent: "#E2E8F0",
    accentBg: "rgba(226, 232, 240, 0.13)",
    accentBorder: "rgba(226, 232, 240, 0.30)",
    footerBg: "rgba(12, 14, 18, 0.54)",
    footerBorder: "rgba(255, 255, 255, 0.12)",
    stripeBg: "#101217",
    patternStroke: "rgba(255, 255, 255, 0.09)",
    photoBg: "#2C323E",
    photoRing: "rgba(226, 232, 240, 0.45)",
    barcodeColor: "#F1F5F9",
  },
  ceramic: {
    key: "ceramic",
    name: "Ceramic White",
    swatch: "linear-gradient(135deg, #FFFFFF, #E4E4E7)",
    stageGlow: "rgba(20, 184, 166, 0.12)",
    isLight: true,
    chipStyle: "silver",
    bgGrad: ["#FFFFFF", "#F7F8FA", "#ECEFF3"],
    cssBg: "linear-gradient(135deg, #FFFFFF 0%, #F7F8FA 56%, #EBEEF3 100%)",
    textPrimary: "#09090B",
    textSecondary: "#52525B",
    accent: "#0D9488",
    accentBg: "rgba(13, 148, 136, 0.10)",
    accentBorder: "rgba(13, 148, 136, 0.28)",
    footerBg: "rgba(9, 9, 11, 0.045)",
    footerBorder: "rgba(9, 9, 11, 0.09)",
    stripeBg: "#18181B",
    patternStroke: "rgba(13, 148, 136, 0.10)",
    photoBg: "#E4E4E7",
    photoRing: "rgba(13, 148, 136, 0.45)",
    barcodeColor: "#18181B",
  },
};
