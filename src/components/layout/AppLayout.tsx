import React, { useState } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import {
  CreditCard,
  Download,
  FileText,
  HeartPulse,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Stethoscope,
  Sun,
  Users,
  X,
  Settings,
  UserCheck,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { useTheme } from "@/lib/theme-context";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export const AppLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, role, employeeId, signOut } = useAuth();
  const { theme, toggleTheme, canInstallPWA, isStandalone, installPWA } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showIosInstallGuide, setShowIosInstallGuide] = useState(false);
  const location = useLocation();

  const isEmergencyRoute = location.pathname.startsWith("/e/");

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
      roles: ["super_admin", "admin", "org_admin", "hr", "employee"],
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
      label: "Hospital Queue",
      href: "/hospital",
      icon: Stethoscope,
      roles: ["super_admin", "admin", "org_admin"],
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

  const getRoleBadge = () => {
    switch (role) {
      case "super_admin":
        return (
          <Badge
            variant="outline"
            className="bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700 font-semibold text-[11px] px-2 py-0.5"
          >
            Platform Super Admin
          </Badge>
        );
      case "admin":
      case "org_admin":
        return (
          <Badge
            variant="outline"
            className="bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800 font-semibold text-[11px] px-2 py-0.5"
          >
            Org Administrator
          </Badge>
        );
      case "hr":
        return (
          <Badge
            variant="outline"
            className="bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 font-semibold text-[11px] px-2 py-0.5"
          >
            HR Operations
          </Badge>
        );
      case "hospital_viewer":
        return (
          <Badge
            variant="outline"
            className="bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800 font-semibold text-[11px] px-2 py-0.5"
          >
            Hospital Staff
          </Badge>
        );
      default:
        return (
          <Badge
            variant="outline"
            className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 font-medium text-[11px] px-2 py-0.5"
          >
            Employee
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
    { label: "Directory", href: "/employees", icon: Users },
    {
      label: "My Card",
      href: employeeId ? `/employees/${employeeId}` : "/cards",
      icon: CreditCard,
    },
    {
      label: role === "super_admin" || role === "admin" ? "Audit" : "Privacy",
      href: role === "super_admin" || role === "admin" ? "/audit" : "/privacy",
      icon: role === "super_admin" || role === "admin" ? FileText : ShieldCheck,
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans antialiased transition-colors duration-200">
      {/* Top Clinical Navigation Bar */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md text-slate-900 dark:text-slate-100 border-b border-slate-200 dark:border-slate-800 shadow-[0_1px_2px_0_rgba(0,0,0,0.03)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="flex items-center gap-2.5 focus:outline-none focus:ring-2 focus:ring-blue-500 rounded-lg p-1 group"
            >
              <div className="h-9 w-9 rounded-lg bg-blue-600 flex items-center justify-center text-white shadow-xs group-hover:bg-blue-700 transition-colors">
                <HeartPulse className="h-5 w-5" />
              </div>
              <div className="flex flex-col">
                <span className="font-bold text-lg tracking-tight text-slate-900 dark:text-white leading-none">
                  MediCard
                </span>
                <span className="text-[10px] uppercase font-semibold tracking-wider text-slate-500 dark:text-slate-400 leading-tight">
                  Clinical & ID System
                </span>
              </div>
            </Link>
            <span className="hidden md:inline-block text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700">
              Enterprise Portal
            </span>
          </div>

          {/* User profile, theme toggle, PWA install & actions */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Theme Toggle (Light / Dark) */}
            <button
              onClick={toggleTheme}
              className="p-2 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors min-h-[38px] min-w-[38px] flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-blue-500"
              aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
              title={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
            >
              {theme === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>

            {/* PWA Download App Button */}
            {!isStandalone && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleInstallClick}
                className="hidden sm:flex items-center gap-1.5 text-xs font-medium border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 shadow-2xs h-9 rounded-lg"
                title="Install MediCard as an app on your device"
              >
                <Download className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                <span>Install App</span>
              </Button>
            )}

            {user ? (
              <div className="flex items-center gap-2 sm:gap-3">
                <div className="hidden sm:flex flex-col items-end text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-200 truncate max-w-[180px]">
                    {user.email}
                  </span>
                  <div className="mt-0.5">{getRoleBadge()}</div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => signOut()}
                  className="bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 min-h-[38px] flex items-center gap-1.5 focus:ring-2 focus:ring-blue-500 shadow-2xs text-xs font-medium rounded-lg"
                  aria-label="Sign out"
                >
                  <LogOut className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                  <span className="hidden sm:inline">Sign Out</span>
                </Button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link to="/login">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[38px] text-xs font-medium rounded-lg"
                  >
                    Sign In
                  </Button>
                </Link>
                <Link to="/signup">
                  <Button
                    size="sm"
                    className="bg-blue-600 hover:bg-blue-700 text-white min-h-[38px] text-xs font-medium shadow-xs rounded-lg"
                  >
                    Register
                  </Button>
                </Link>
              </div>
            )}

            {/* Mobile menu toggle */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-2 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 rounded-lg min-h-[44px] min-w-[44px] flex items-center justify-center transition-colors"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Sub-header Navigation on Desktop / Laptop */}
        {user && (
          <nav className="hidden md:flex border-t border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 px-4 sm:px-6 lg:px-8">
            <div className="max-w-7xl mx-auto flex gap-1 py-1.5 overflow-x-auto w-full scrollbar-none">
              {filteredNav.map((item) => {
                const Icon = item.icon;
                const active =
                  location.pathname === item.href ||
                  (item.href !== "/" && location.pathname.startsWith(item.href));
                return (
                  <Link
                    key={item.href}
                    to={item.href}
                    className={`flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg transition-all min-h-[36px] focus:outline-none focus:ring-2 focus:ring-blue-500 shrink-0 ${
                      active
                        ? "bg-white dark:bg-slate-800 text-blue-700 dark:text-blue-400 shadow-2xs font-semibold border border-slate-200 dark:border-slate-700"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800/60"
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 ${active ? "text-blue-600 dark:text-blue-400" : "text-slate-400 dark:text-slate-500"}`}
                    />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </nav>
        )}

        {/* Mobile Full Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 pt-3 pb-6 space-y-2 shadow-2xl animate-in slide-in-from-top-2 duration-150">
            {user ? (
              <div className="py-2.5 mb-2 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <span className="text-xs text-slate-600 dark:text-slate-300 font-mono truncate max-w-[200px]">
                  {user.email}
                </span>
                <div>{getRoleBadge()}</div>
              </div>
            ) : null}

            {/* Mobile PWA Install Pill */}
            {!isStandalone && (
              <button
                onClick={handleInstallClick}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900"
              >
                <Smartphone className="h-4 w-4" />
                <span>Install MediCard App on Device</span>
              </button>
            )}

            <div className="space-y-1">
              {filteredNav.map((item) => {
                const Icon = item.icon;
                const active = location.pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    to={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium min-h-[44px] transition-colors ${
                      active
                        ? "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-semibold"
                        : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 ${active ? "text-blue-600 dark:text-blue-400" : "text-slate-400 dark:text-slate-500"}`}
                    />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        )}
      </header>

      {/* iOS PWA Installation Guidance Modal */}
      {showIosInstallGuide && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-lg bg-blue-600 text-white flex items-center justify-center">
                  <Smartphone className="h-5 w-5" />
                </div>
                <h3 className="font-bold text-slate-900 dark:text-white">Install MediCard</h3>
              </div>
              <button
                onClick={() => setShowIosInstallGuide(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              To install this app on your phone (iOS / Android / Desktop):
            </p>
            <ol className="text-xs text-slate-700 dark:text-slate-300 space-y-2 list-decimal list-inside bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl border border-slate-200 dark:border-slate-700">
              <li>
                Tap the <strong>Share</strong> button (or browser menu <strong>⋮</strong>).
              </li>
              <li>
                Scroll down and select <strong>&quot;Add to Home Screen&quot;</strong>.
              </li>
              <li>Tap &quot;Add&quot; to launch MediCard in full-screen native app mode!</li>
            </ol>
            <Button
              onClick={() => setShowIosInstallGuide(false)}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white text-xs h-10 rounded-lg shadow-xs"
            >
              Got it
            </Button>
          </div>
        </div>
      )}

      {/* Main Content Area: Spacious on Laptop, Safe Padding on Mobile */}
      <main
        className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8 pb-24 md:pb-8 focus:outline-none"
        id="main-content"
      >
        {children}
      </main>

      {/* Native App Mobile Bottom Navigation Bar (< md) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe shadow-[0_-2px_10px_rgba(0,0,0,0.05)]">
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
                    ? "text-blue-600 dark:text-blue-400 font-semibold"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? "stroke-[2.5]" : "stroke-2"}`} />
                <span className="text-[10px] tracking-tight mt-0.5">{tab.label}</span>
              </Link>
            );
          })}

          {/* More / Menu Drawer Trigger */}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className={`flex flex-col items-center justify-center h-full py-1 transition-colors ${
              mobileMenuOpen
                ? "text-blue-600 dark:text-blue-400 font-semibold"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
            aria-label="More navigation options"
          >
            <Menu className="h-5 w-5 stroke-2" />
            <span className="text-[10px] tracking-tight mt-0.5">More</span>
          </button>
        </div>
      </nav>

      {/* Footer on Desktop */}
      <footer className="hidden md:block bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 text-xs py-6 border-t border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <span>DPDP Act 2023 Compliant Health & Emergency Identity System</span>
          </div>
          <div className="text-center sm:text-right text-slate-400 dark:text-slate-500">
            Cryptographic 128-bit QR Tokens · Installable PWA · Strict CSP
          </div>
        </div>
      </footer>
    </div>
  );
};
