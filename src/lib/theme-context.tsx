import React, { createContext, useContext, useEffect, useState, useCallback } from "react";

export type ThemeMode = "editorial" | "light" | "dark" | "ocean";

export const THEME_OPTIONS: Array<{ id: ThemeMode; label: string }> = [
  { id: "editorial", label: "Editorial" },
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
  { id: "ocean", label: "Ocean" },
];

interface ThemeContextValue {
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  canInstallPWA: boolean;
  isStandalone: boolean;
  installPWA: () => Promise<void>;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const VALID_THEMES: ThemeMode[] = ["editorial", "light", "dark", "ocean"];

const ThemeContext = createContext<ThemeContextValue>({
  theme: "editorial",
  setTheme: () => {},
  toggleTheme: () => {},
  canInstallPWA: false,
  isStandalone: false,
  installPWA: async () => {},
});

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("family_theme") as ThemeMode | null;
      if (saved && VALID_THEMES.includes(saved)) return saved;
    }
    return "editorial";
  });

  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [canInstallPWA, setCanInstallPWA] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-theme", theme);
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    localStorage.setItem("family_theme", theme);
  }, [theme]);

  useEffect(() => {
    const checkStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsStandalone(checkStandalone);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
      setCanInstallPWA(true);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    };
  }, []);

  const setTheme = useCallback((next: ThemeMode) => {
    setThemeState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const idx = VALID_THEMES.indexOf(prev);
      return VALID_THEMES[(idx + 1) % VALID_THEMES.length];
    });
  }, []);

  const installPWA = useCallback(async () => {
    if (!installPrompt) return;
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setCanInstallPWA(false);
      }
      setInstallPrompt(null);
    } catch (e) {
      console.warn("PWA install error:", e);
    }
  }, [installPrompt]);

  return (
    <ThemeContext.Provider
      value={{ theme, setTheme, toggleTheme, canInstallPWA, isStandalone, installPWA }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => useContext(ThemeContext);
