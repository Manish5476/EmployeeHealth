import React, { useState } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import {
  BookOpen,
  CreditCard,
  Download,
  Droplets,
  FileText,
  HeartPulse,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Stethoscope,
  Sun,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { THEME_OPTIONS, ThemeMode, useTheme } from "@/lib/theme-context";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

const THEME_ICONS: Record<ThemeMode, React.FC<{ className?: string }>> = {
  editorial: BookOpen,
  light: Sun,
  dark: Moon,
  ocean: Droplets,
};

export const AppLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, role, employeeId, signOut } = useAuth();
  const { theme, setTheme, canInstallPWA, isStandalone, installPWA } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("family_sidebar_collapsed") === "true";
    }
    return false;
  });
  const [showIosInstallGuide, setShowIosInstallGuide] = useState(false);

  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem("family_sidebar_collapsed", String(next));
      return next;
    });
  };
  const location = useLocation();

  const isEmergencyRoute =
    location.pathname.startsWith("/e/") || location.pathname.startsWith("/c/");
  const isStudioRoute = location.pathname.startsWith("/cards");

  // Emergency view renders standalone with zero admin header/chrome
  if (isEmergencyRoute) {
    return <main className="min-h-screen bg-slate-950 text-slate-100">{children}</main>;
  }

  const navItems = [
    {
      label: "Dashboard",
      href: "/",
      icon: LayoutDashboard,
      roles: ["super_admin", "admin", "org_admin", "hr", "employee", "hospital_viewer"],
    },
    ...(employeeId
      ? [
          {
            label: "My Health ID & Family",
            href: `/employees/${employeeId}`,
            icon: HeartPulse,
            roles: ["super_admin", "admin", "org_admin", "hr", "employee", "hospital_viewer"],
          },
        ]
      : []),
    {
      label: "Directory",
      href: "/employees",
      icon: Users,
      roles: ["super_admin", "admin", "org_admin", "hr"],
    },
    {
      label: "ID Card Studio",
      href: "/cards",
      icon: CreditCard,
      roles: ["super_admin", "admin", "org_admin", "hr"],
    },
    {
      label: "Permissions Matrix",
      href: "/permissions",
      icon: KeyRound,
      roles: ["super_admin", "admin", "org_admin"],
    },
    {
      label: "Super Admin",
      href: "/admin-access",
      icon: ShieldAlert,
      roles: ["super_admin", "admin", "org_admin"],
    },
    {
      label: "Hospitals",
      href: "/hospital",
      icon: Stethoscope,
      roles: ["super_admin", "admin", "org_admin", "hr", "employee", "hospital_viewer"],
    },
    {
      label: "Audit Logs",
      href: "/audit",
      icon: FileText,
      roles: ["super_admin", "admin", "org_admin", "hr"],
    },
    {
      label: "Privacy & Consent",
      href: "/privacy",
      icon: ShieldCheck,
      roles: ["super_admin", "admin", "org_admin", "hr", "employee", "hospital_viewer"],
    },
    { label: "Claim Profile", href: "/claim", icon: UserCheck, roles: ["employee"] },
    {
      label: "Settings",
      href: "/settings",
      icon: Settings,
      roles: ["super_admin", "admin", "org_admin"],
    },
  ];

  const filteredNav = navItems.filter((item) => !role || item.roles.includes(role));

  const activeNavItem =
    filteredNav.find(
      (item) =>
        location.pathname === item.href ||
        (item.href !== "/" && location.pathname.startsWith(item.href)),
    ) ||
    (location.pathname.startsWith("/employees/")
      ? { label: "Member Profile & Dependents" }
      : { label: "Family Portal" });

  const getRoleBadge = () => {
    switch (role) {
      case "super_admin":
        return (
          <Badge
            variant="outline"
            className="bg-[var(--app-surface-2)] text-[var(--app-text)] border-[var(--app-border)] font-semibold text-[10px] px-2 py-0.5"
          >
            Platform Super Admin
          </Badge>
        );
      case "admin":
      case "org_admin":
        return (
          <Badge
            variant="outline"
            className="bg-[var(--app-accent-soft)] text-[var(--app-accent-text)] border-[var(--app-border)] font-semibold text-[10px] px-2 py-0.5"
          >
            Org Administrator
          </Badge>
        );
      case "hr":
        return (
          <Badge
            variant="outline"
            className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25 font-semibold text-[10px] px-2 py-0.5"
          >
            HR Operations
          </Badge>
        );
      case "hospital_viewer":
        return (
          <Badge
            variant="outline"
            className="bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/25 font-semibold text-[10px] px-2 py-0.5"
          >
            Hospital Staff
          </Badge>
        );
      default:
        return (
          <Badge
            variant="outline"
            className="bg-[var(--app-surface-2)] text-[var(--app-text-muted)] border-[var(--app-border)] font-medium text-[10px] px-2 py-0.5"
          >
            Member
          </Badge>
        );
    }
  };

  const handleInstallClick = () => {
    if (canInstallPWA) {
      installPWA();
    } else {
      setShowIosInstallGuide(true);
    }
  };

  // Mobile Bottom Navigation Tabs (Native iOS / Android Feel)
  const mobileBottomTabs = [
    { label: "Home", href: "/", icon: LayoutDashboard },
    role === "employee"
      ? {
          label: "My Profile",
          href: employeeId ? `/employees/${employeeId}` : "/claim",
          icon: HeartPulse,
        }
      : { label: "Directory", href: "/employees", icon: Users },
    {
      label: "My Card",
      href: employeeId ? `/employees/${employeeId}` : "/cards",
      icon: CreditCard,
    },
    {
      label: role === "super_admin" || role === "admin" || role === "org_admin" ? "Audit" : "Privacy",
      href: role === "super_admin" || role === "admin" || role === "org_admin" ? "/audit" : "/privacy",
      icon:
        role === "super_admin" || role === "admin" || role === "org_admin"
          ? FileText
          : ShieldCheck,
    },
  ];

  const renderThemeSwitcher = (compact = false) => (
    <div
      className={`inline-flex items-center p-1 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] shadow-2xs ${
        compact ? "gap-0.5" : "grid grid-cols-4 gap-1 w-full"
      }`}
      role="group"
      aria-label="Color theme selector"
    >
      {THEME_OPTIONS.map((opt) => {
        const Icon = THEME_ICONS[opt.id];
        const isActive = theme === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => setTheme(opt.id)}
            className={`flex items-center justify-center gap-1 rounded-lg transition-all cursor-pointer ${
              compact ? "px-2.5 py-1 text-[11px]" : "flex-col py-1.5 px-1 text-[10px]"
            } ${
              isActive
                ? "bg-[var(--app-accent)] text-white font-semibold shadow-xs"
                : "text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-2)] font-medium"
            }`}
            title={`Switch to ${opt.label} theme`}
          >
            <Icon className={compact ? "h-3 w-3" : "h-3.5 w-3.5"} />
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden flex bg-[var(--app-bg)] text-[var(--app-text)] font-sans antialiased transition-colors duration-200">
      {/* Desktop Left Sidebar (Toggleable) */}
      {user && !sidebarCollapsed && (
        <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-[var(--app-sidebar)] border-r border-[var(--app-border)] h-full transition-all duration-200">
          {/* Brand Header */}
          <div className="h-16 px-4 flex items-center border-b border-[var(--app-border)] shrink-0">
            <Link
              to="/"
              className="flex items-center gap-3 focus:outline-none focus:ring-2 focus:ring-[var(--app-accent)] rounded-xl p-1 group w-full"
            >
              <div className="h-9 w-9 rounded-xl bg-[var(--app-accent)] flex items-center justify-center text-white shadow-xs group-hover:bg-[var(--app-accent-hover)] transition-colors shrink-0">
                <HeartPulse className="h-5 w-5" />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="font-display font-bold text-lg tracking-tight text-[var(--app-text)] leading-none">
                  Family
                </span>
                <span className="text-[10px] font-medium text-[var(--app-text-muted)] tracking-wide mt-0.5 truncate">
                  Health & Identity
                </span>
              </div>
            </Link>
          </div>

          {/* Vertical Navigation */}
          <nav className="flex-1 overflow-y-auto themed-scrollbar px-3 py-4 space-y-1">
            {filteredNav.map((item) => {
              const Icon = item.icon;
              const active =
                location.pathname === item.href ||
                (item.href !== "/" && location.pathname.startsWith(item.href));
              return (
                <Link
                  key={item.href}
                  to={item.href}
                  className={`flex items-center gap-3 px-3 py-2.5 text-xs rounded-xl transition-all ${
                    active
                      ? "bg-[var(--app-surface)] text-[var(--app-text)] font-semibold border border-[var(--app-border)] shadow-2xs"
                      : "text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-2)] font-medium border border-transparent"
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active ? "text-[var(--app-accent)]" : "text-[var(--app-text-muted)]"
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Sidebar Footer: Install App & Theme Switcher */}
          <div className="p-3 border-t border-[var(--app-border)] space-y-2.5 shrink-0">
            {!isStandalone && (
              <button
                type="button"
                onClick={handleInstallClick}
                className="w-full flex items-center justify-between px-3 py-2 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] hover:bg-[var(--app-surface-2)] text-xs font-medium text-[var(--app-text)] transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Download className="h-3.5 w-3.5 text-[var(--app-accent)]" />
                  <span>Install App</span>
                </span>
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold">
                  PWA
                </span>
              </button>
            )}

            <div className="p-2.5 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)]/70 space-y-2">
              <div className="flex items-center justify-between px-0.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--app-text-muted)]">
                  Theme
                </span>
                <span className="text-[10px] font-semibold capitalize px-2 py-0.5 rounded-full bg-[var(--app-accent-soft)] text-[var(--app-accent-text)]">
                  {theme}
                </span>
              </div>
              {renderThemeSwitcher(false)}
            </div>
          </div>
        </aside>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 lg:h-full lg:overflow-hidden">
        {/* Top Header */}
        <header className="sticky top-0 z-40 h-16 shrink-0 bg-[var(--app-header)] backdrop-blur-md border-b border-[var(--app-border)] px-4 sm:px-6 flex items-center justify-between gap-3">
          {/* Left: Mobile Logo or Desktop Page Title */}
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to="/"
              className={`${
                user ? "lg:hidden" : ""
              } flex items-center gap-2.5 focus:outline-none rounded-lg p-1`}
            >
              <div className="h-8 w-8 rounded-xl bg-[var(--app-accent)] flex items-center justify-center text-white shadow-xs">
                <HeartPulse className="h-4 w-4" />
              </div>
              <span className="font-display font-bold text-lg tracking-tight text-[var(--app-text)]">
                Family
              </span>
            </Link>

            {user && (
              <div className="hidden lg:flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={toggleSidebar}
                  className="p-2 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-2)] transition-colors cursor-pointer"
                  title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                  aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                >
                  {sidebarCollapsed ? (
                    <PanelLeftOpen className="h-4 w-4" />
                  ) : (
                    <PanelLeftClose className="h-4 w-4" />
                  )}
                </button>
                <h1 className="font-display text-xl font-bold tracking-tight text-[var(--app-text)] truncate">
                  {activeNavItem.label}
                </h1>
              </div>
            )}
          </div>

          {/* Right: Top Theme Switcher, User Info & Sign Out */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="hidden md:block">{renderThemeSwitcher(true)}</div>

            {user ? (
              <div className="flex items-center gap-2 sm:gap-3">
                <div className="hidden sm:flex flex-col items-end text-xs">
                  <span className="font-medium text-[var(--app-text)] truncate max-w-[160px]">
                    {user.email}
                  </span>
                  <div className="mt-0.5">{getRoleBadge()}</div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => signOut()}
                  className="bg-[var(--app-surface)] border-[var(--app-border)] text-[var(--app-text)] hover:bg-[var(--app-surface-2)] h-9 flex items-center gap-1.5 text-xs font-medium rounded-xl shadow-2xs"
                  aria-label="Sign out"
                >
                  <LogOut className="h-3.5 w-3.5 text-[var(--app-text-muted)]" />
                  <span className="hidden sm:inline">Sign Out</span>
                </Button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link to="/login">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-2)] h-9 text-xs font-medium rounded-xl"
                  >
                    Sign In
                  </Button>
                </Link>
                <Link to="/signup">
                  <Button
                    size="sm"
                    className="bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white h-9 text-xs font-medium shadow-xs rounded-xl"
                  >
                    Register
                  </Button>
                </Link>
              </div>
            )}

            {/* Mobile Menu Toggle */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden p-2 text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-2)] rounded-xl min-h-[40px] min-w-[40px] flex items-center justify-center transition-colors"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </header>

        {/* Mobile Full Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden fixed inset-x-0 top-16 bottom-14 z-40 overflow-y-auto border-b border-[var(--app-border)] bg-[var(--app-sidebar)] px-4 pt-4 pb-8 space-y-3 shadow-2xl">
            {user && (
              <div className="pb-3 border-b border-[var(--app-border)] flex items-center justify-between">
                <span className="text-xs text-[var(--app-text-muted)] font-mono truncate max-w-[200px]">
                  {user.email}
                </span>
                <div>{getRoleBadge()}</div>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--app-text-muted)] px-1">
                Theme
              </div>
              {renderThemeSwitcher(false)}
            </div>

            {!isStandalone && (
              <button
                onClick={handleInstallClick}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium bg-[var(--app-accent-soft)] text-[var(--app-accent-text)] border border-[var(--app-border)]"
              >
                <Smartphone className="h-4 w-4" />
                <span>Install Family App on Device</span>
              </button>
            )}

            <div className="space-y-1 pt-1">
              {filteredNav.map((item) => {
                const Icon = item.icon;
                const active =
                  location.pathname === item.href ||
                  (item.href !== "/" && location.pathname.startsWith(item.href));
                return (
                  <Link
                    key={item.href}
                    to={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium min-h-[44px] transition-colors ${
                      active
                        ? "bg-[var(--app-surface)] text-[var(--app-text)] font-semibold border border-[var(--app-border)]"
                        : "text-[var(--app-text-muted)] hover:bg-[var(--app-surface-2)] hover:text-[var(--app-text)]"
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 ${
                        active ? "text-[var(--app-accent)]" : "text-[var(--app-text-muted)]"
                      }`}
                    />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        )}

        {/* iOS PWA Installation Guidance Modal */}
        {showIosInstallGuide && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-4">
            <div className="bg-[var(--app-surface)] rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-[var(--app-border)] space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="h-8 w-8 rounded-xl bg-[var(--app-accent)] text-white flex items-center justify-center">
                    <Smartphone className="h-4 w-4" />
                  </div>
                  <h3 className="font-display font-bold text-[var(--app-text)]">Install Family</h3>
                </div>
                <button
                  onClick={() => setShowIosInstallGuide(false)}
                  className="text-[var(--app-text-muted)] hover:text-[var(--app-text)] p-1"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <p className="text-xs text-[var(--app-text-muted)] leading-relaxed">
                Install this app on your phone or desktop for instant offline-ready access:
              </p>
              <ol className="text-xs text-[var(--app-text)] space-y-2 list-decimal list-inside bg-[var(--app-surface-2)] p-3.5 rounded-xl border border-[var(--app-border)]">
                <li>
                  Tap the <strong>Share</strong> button (or browser menu <strong>⋮</strong>).
                </li>
                <li>
                  Scroll down and select <strong>&quot;Add to Home Screen&quot;</strong>.
                </li>
                <li>Tap &quot;Add&quot; to launch Family in full-screen app mode.</li>
              </ol>
              <Button
                onClick={() => setShowIosInstallGuide(false)}
                className="w-full bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white text-xs h-10 rounded-xl shadow-xs"
              >
                Got it
              </Button>
            </div>
          </div>
        )}

        {/* Scrollable Workspace Content */}
        <main
          className="flex-1 overflow-y-auto overflow-x-hidden themed-scrollbar focus:outline-none"
          id="main-content"
        >
          <div
            className={
              isStudioRoute
                ? "w-full min-h-full pb-20 lg:pb-0"
                : "max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-7 pb-24 lg:pb-8"
            }
          >
            {children}
          </div>
        </main>
      </div>

      {/* Native App Mobile Bottom Navigation Bar (< lg) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[var(--app-header)] backdrop-blur-md border-t border-[var(--app-border)] pb-safe shadow-[0_-2px_10px_rgba(0,0,0,0.05)]">
        <div className="grid grid-cols-5 h-14 items-center">
          {mobileBottomTabs.map((tab) => {
            const Icon = tab.icon;
            const active =
              location.pathname === tab.href ||
              (tab.href !== "/" && location.pathname.startsWith(tab.href));
            return (
              <Link
                key={tab.href}
                to={tab.href}
                className={`flex flex-col items-center justify-center h-full py-1 transition-colors ${
                  active
                    ? "text-[var(--app-accent)] font-semibold"
                    : "text-[var(--app-text-muted)] hover:text-[var(--app-text)]"
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? "stroke-[2.5]" : "stroke-2"}`} />
                <span className="text-[10px] tracking-tight mt-0.5">{tab.label}</span>
              </Link>
            );
          })}

          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className={`flex flex-col items-center justify-center h-full py-1 transition-colors ${
              mobileMenuOpen
                ? "text-[var(--app-accent)] font-semibold"
                : "text-[var(--app-text-muted)] hover:text-[var(--app-text)]"
            }`}
            aria-label="More navigation options"
          >
            <Menu className="h-5 w-5 stroke-2" />
            <span className="text-[10px] tracking-tight mt-0.5">More</span>
          </button>
        </div>
      </nav>
    </div>
  );
};
