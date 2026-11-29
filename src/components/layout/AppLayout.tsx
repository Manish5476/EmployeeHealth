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
          <Badge
            variant="outline"
            className="bg-slate-100 text-slate-800 border-slate-300 font-semibold text-[11px] px-2 py-0.5"
          >
            Platform Super Admin
          </Badge>
        );
      case "admin":
      case "org_admin":
        return (
          <Badge
            variant="outline"
            className="bg-blue-50 text-blue-700 border-blue-200 font-semibold text-[11px] px-2 py-0.5"
          >
            Org Administrator
          </Badge>
        );
      case "hr":
        return (
          <Badge
            variant="outline"
            className="bg-emerald-50 text-emerald-700 border-emerald-200 font-semibold text-[11px] px-2 py-0.5"
          >
            HR Operations
          </Badge>
        );
      case "hospital_viewer":
        return (
          <Badge
            variant="outline"
            className="bg-amber-50 text-amber-800 border-amber-200 font-semibold text-[11px] px-2 py-0.5"
          >
            Hospital Staff
          </Badge>
        );
      default:
        return (
          <Badge
            variant="outline"
            className="bg-slate-50 text-slate-600 border-slate-200 font-medium text-[11px] px-2 py-0.5"
          >
            Employee
          </Badge>
        );
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900 font-sans antialiased">
      {/* Top Clinical Navigation Bar */}
      <header className="sticky top-0 z-40 bg-white text-slate-900 border-b border-slate-200 shadow-[0_1px_2px_0_rgba(0,0,0,0.03)]">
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
                <span className="font-bold text-lg tracking-tight text-slate-900 leading-none">
                  MediCard
                </span>
                <span className="text-[10px] uppercase font-semibold tracking-wider text-slate-600 leading-tight">
                  Clinical & ID System
                </span>
              </div>
            </Link>
            <span className="hidden md:inline-block text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200/80">
              Enterprise Portal
            </span>
          </div>

          {/* User profile & actions */}
          <div className="flex items-center gap-3">
            {user ? (
              <div className="flex items-center gap-2 sm:gap-4">
                <div className="hidden sm:flex flex-col items-end text-xs">
                  <span className="font-medium text-slate-700">{user.email}</span>
                  <div className="mt-0.5">{getRoleBadge()}</div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => signOut()}
                  className="bg-white border-slate-200 text-slate-700 hover:bg-slate-100 hover:text-slate-900 min-h-[38px] flex items-center gap-1.5 focus:ring-2 focus:ring-blue-500 shadow-2xs text-xs font-medium"
                  aria-label="Sign out"
                >
                  <LogOut className="h-3.5 w-3.5 text-slate-500" />
                  <span className="hidden sm:inline">Sign Out</span>
                </Button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link to="/login">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-slate-600 hover:text-slate-900 hover:bg-slate-100 min-h-[38px] text-xs font-medium"
                  >
                    Sign In
                  </Button>
                </Link>
                <Link to="/signup">
                  <Button
                    size="sm"
                    className="bg-blue-600 hover:bg-blue-700 text-white min-h-[38px] text-xs font-medium shadow-xs"
                  >
                    Register
                  </Button>
                </Link>
              </div>
            )}

            {/* Mobile menu toggle */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 rounded-lg min-h-[44px] min-w-[44px] flex items-center justify-center transition-colors"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Sub-header Navigation on Desktop */}
        {user && (
          <nav className="hidden md:flex border-t border-slate-100 bg-slate-50/80 px-4 sm:px-6 lg:px-8">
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
                    className={`flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg transition-all min-h-[36px] focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                      active
                        ? "bg-white text-blue-700 shadow-2xs font-semibold border border-slate-200"
                        : "text-slate-600 hover:text-slate-900 hover:bg-slate-200/60"
                    }`}
                  >
                    <Icon className={`h-4 w-4 ${active ? "text-blue-600" : "text-slate-400"}`} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </nav>
        )}

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && user && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 pt-3 pb-5 space-y-1 shadow-lg">
            <div className="py-2 mb-2 border-b border-slate-100 flex items-center justify-between">
              <span className="text-xs text-slate-600 font-mono truncate max-w-[200px]">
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
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium min-h-[44px] transition-colors ${
                    active
                      ? "bg-blue-50 text-blue-700 font-semibold"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <Icon className={`h-4 w-4 ${active ? "text-blue-600" : "text-slate-400"}`} />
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
