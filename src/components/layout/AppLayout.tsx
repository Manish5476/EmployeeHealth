import React, { useState } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import {
  Activity,
  CreditCard,
  FileText,
  HeartPulse,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Users,
  X,
  Settings,
  UserCheck,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export const AppLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, role, employeeId, signOut } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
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
          <Badge className="bg-purple-600 text-white hover:bg-purple-700">
            Platform Super Admin
          </Badge>
        );
      case "admin":
      case "org_admin":
        return (
          <Badge className="bg-teal-600 text-white hover:bg-teal-700">Org Administrator</Badge>
        );
      case "hr":
        return (
          <Badge className="bg-emerald-600 text-white hover:bg-emerald-700">HR Operations</Badge>
        );
      case "hospital_viewer":
        return <Badge className="bg-amber-600 text-white hover:bg-amber-700">Hospital Staff</Badge>;
      default:
        return <Badge className="bg-slate-700 text-white hover:bg-slate-800">Employee</Badge>;
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 font-sans">
      {/* Top Clinical Navigation Bar */}
      <header className="sticky top-0 z-40 bg-teal-950 text-white border-b border-teal-800 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="flex items-center gap-2 font-bold text-xl tracking-tight text-white focus:outline-none focus:ring-2 focus:ring-teal-400 rounded-md p-1"
            >
              <Activity className="h-6 w-6 text-teal-400" />
              <span>MediCard</span>
            </Link>
            <span className="hidden md:inline-block text-xs font-medium px-2 py-0.5 rounded bg-teal-900/80 text-teal-300 border border-teal-700">
              Health & ID Management
            </span>
          </div>

          {/* User profile & actions */}
          <div className="flex items-center gap-3">
            {user ? (
              <div className="flex items-center gap-2 sm:gap-4">
                <div className="hidden sm:flex flex-col items-end text-xs">
                  <span className="font-semibold text-slate-200">{user.email}</span>
                  <div className="mt-0.5">{getRoleBadge()}</div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => signOut()}
                  className="bg-transparent border-teal-700 text-teal-100 hover:bg-teal-900 hover:text-white min-h-[44px] min-w-[44px] flex items-center gap-1.5 focus:ring-2 focus:ring-teal-400"
                  aria-label="Sign out"
                >
                  <LogOut className="h-4 w-4" />
                  <span className="hidden sm:inline">Sign Out</span>
                </Button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link to="/login">
                  <Button
                    variant="outline"
                    size="sm"
                    className="bg-transparent border-teal-600 text-teal-100 hover:bg-teal-900 min-h-[44px]"
                  >
                    Sign In
                  </Button>
                </Link>
                <Link to="/signup">
                  <Button
                    size="sm"
                    className="bg-teal-500 hover:bg-teal-400 text-teal-950 font-semibold min-h-[44px]"
                  >
                    Register
                  </Button>
                </Link>
              </div>
            )}

            {/* Mobile menu toggle */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-2 text-teal-200 hover:text-white focus:outline-none focus:ring-2 focus:ring-teal-400 rounded-md min-h-[44px] min-w-[44px] flex items-center justify-center"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </button>
          </div>
        </div>

        {/* Sub-header Navigation on Desktop */}
        {user && (
          <nav className="hidden md:flex border-t border-teal-900/60 bg-teal-900/40 px-4 sm:px-6 lg:px-8">
            <div className="max-w-7xl mx-auto flex gap-1 py-1.5 overflow-x-auto w-full">
              {filteredNav.map((item) => {
                const Icon = item.icon;
                const active =
                  location.pathname === item.href ||
                  (item.href !== "/" && location.pathname.startsWith(item.href));
                return (
                  <Link
                    key={item.href}
                    to={item.href}
                    className={`flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-md transition-colors min-h-[44px] focus:outline-none focus:ring-2 focus:ring-teal-400 ${
                      active
                        ? "bg-teal-800 text-white shadow-sm font-semibold"
                        : "text-teal-200 hover:bg-teal-900 hover:text-white"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </nav>
        )}

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && user && (
          <div className="md:hidden border-t border-teal-800 bg-teal-950 px-4 pt-2 pb-4 space-y-1">
            <div className="py-2 mb-2 border-b border-teal-900 flex items-center justify-between">
              <span className="text-xs text-teal-300 font-mono truncate max-w-[200px]">
                {user.email}
              </span>
              <div>{getRoleBadge()}</div>
            </div>
            {filteredNav.map((item) => {
              const Icon = item.icon;
              const active = location.pathname === item.href;
              return (
                <Link
                  key={item.href}
                  to={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-3 px-3 py-3 rounded-md text-base font-medium min-h-[44px] ${
                    active
                      ? "bg-teal-800 text-white"
                      : "text-teal-200 hover:bg-teal-900 hover:text-white"
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        )}
      </header>

      {/* Main Content Area */}
      <main
        className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8 focus:outline-none"
        id="main-content"
      >
        {children}
      </main>

      {/* Footer */}
      <footer className="bg-slate-900 text-slate-400 text-xs py-6 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-teal-400" />
            <span>DPDP Act 2023 Compliant Health & Emergency Identity System</span>
          </div>
          <div className="text-center sm:text-right text-slate-500">
            Tokens stored in URL fragment · Zero third-party scripts · Strict
            Content-Security-Policy
          </div>
        </div>
      </footer>
    </div>
  );
};
