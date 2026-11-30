import React from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  CheckCircle2,
  CreditCard,
  FileSpreadsheet,
  HeartPulse,
  Lock,
  Printer,
  QrCode,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";

export const LandingPage: React.FC = () => {
  const features = [
    {
      icon: CreditCard,
      title: "CR80 ID Card Studio",
      description:
        "Design and export print-ready 300/600 DPI CR80 cards, package entire teams into a single ZIP, or print 10-Up & side-by-side A4 sheets.",
    },
    {
      icon: QrCode,
      title: "1-Scan Emergency QR Dossier",
      description:
        "Every card carries a cryptographic 128-bit QR code. First responders scan with any phone camera to see blood group, allergies, and contacts.",
    },
    {
      icon: Users,
      title: "Family Dependents & Medicals",
      description:
        "Maintain complete profiles for members and their dependents — spouses, children, and parents — with conditions, medications, and allergies.",
    },
    {
      icon: FileSpreadsheet,
      title: "Direct Excel (.xlsx) Import",
      description:
        "Upload standard Excel workbooks or download our pre-formatted .xlsx template to onboard dozens of staff and family records in seconds.",
    },
    {
      icon: Lock,
      title: "Admin Login & Edit Approvals",
      description:
        "Grant or block member login access, assign roles, and review employee-submitted profile edits in a dedicated approval queue.",
    },
    {
      icon: ShieldCheck,
      title: "DPDP Consent & Audit Ledger",
      description:
        "Strict PostgreSQL Row Level Security, member consent controls, visibility ceilings, and tamper-proof access audit logs.",
    },
  ];

  return (
    <div className="space-y-12 py-2 sm:py-6">
      {/* Hero Section */}
      <section className="relative overflow-hidden rounded-3xl border border-[var(--app-border)] bg-[var(--app-surface)] p-6 sm:p-10 lg:p-12 shadow-2xs">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Left Copy & CTAs */}
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--app-accent-soft)] border border-[var(--app-border)] text-[var(--app-accent-text)] text-xs font-semibold">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Family Health &amp; Emergency Identity Platform</span>
            </div>

            <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-[var(--app-text)] leading-[1.15]">
              Every Member’s Emergency Health Identity, Ready in One Scan.
            </h1>

            <p className="text-sm sm:text-base text-[var(--app-text-muted)] leading-relaxed max-w-2xl">
              Manage staff and family health dossiers, issue cryptographic CR80 smart ID cards, and
              deliver instant emergency medical visibility — governed by DPDP Act 2023 consent and
              role-based approvals.
            </p>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
              <Link to="/login">
                <Button className="w-full sm:w-auto bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white h-11 px-6 rounded-xl text-sm font-semibold shadow-xs flex items-center justify-center gap-2">
                  <span>Sign In to Portal</span>
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link to="/signup">
                <Button
                  variant="outline"
                  className="w-full sm:w-auto border-[var(--app-border)] bg-[var(--app-surface)] hover:bg-[var(--app-surface-2)] text-[var(--app-text)] h-11 px-6 rounded-xl text-sm font-medium"
                >
                  Create Account
                </Button>
              </Link>
            </div>

            <div className="grid grid-cols-3 gap-4 pt-4 border-t border-[var(--app-border)] max-w-lg">
              <div>
                <div className="font-display text-xl font-bold text-[var(--app-text)]">128-bit</div>
                <div className="text-[11px] text-[var(--app-text-muted)]">Cryptographic QR</div>
              </div>
              <div>
                <div className="font-display text-xl font-bold text-[var(--app-text)]">
                  600 DPI
                </div>
                <div className="text-[11px] text-[var(--app-text-muted)]">CR80 Print Studio</div>
              </div>
              <div>
                <div className="font-display text-xl font-bold text-[var(--app-text)]">DPDP</div>
                <div className="text-[11px] text-[var(--app-text-muted)]">Audit &amp; Consent</div>
              </div>
            </div>
          </div>

          {/* Right Live Smart Card Showcase */}
          <div className="lg:col-span-5 flex flex-col items-center gap-4">
            <div className="w-full max-w-[380px] rounded-2xl p-5 shadow-xl border border-blue-500/30 bg-gradient-to-br from-slate-950 via-[#0B1E3F] to-slate-900 text-white space-y-5">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div className="flex items-center gap-2">
                  <div className="h-7 w-7 rounded-lg bg-white/10 flex items-center justify-center">
                    <HeartPulse className="h-4 w-4 text-sky-300" />
                  </div>
                  <div>
                    <div className="text-xs font-extrabold tracking-wider">FAMILY HEALTH ID</div>
                    <div className="text-[9px] text-slate-400 font-mono">ISO/IEC 7810 CR80</div>
                  </div>
                </div>
                <span className="px-2.5 py-0.5 rounded-md bg-rose-600 text-white text-xs font-extrabold">
                  O+
                </span>
              </div>

              <div className="flex items-center gap-4">
                <div className="w-14 h-16 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center font-display font-bold text-lg text-sky-200 shrink-0">
                  NS
                </div>
                <div className="min-w-0 space-y-0.5">
                  <div className="text-base font-bold truncate">Nehal Singh</div>
                  <div className="text-xs text-sky-300 truncate">
                    Operations · Health Division
                  </div>
                  <div className="text-[11px] font-mono text-slate-400">ID: EMP-002</div>
                </div>
              </div>

              <div className="pt-3 border-t border-white/10 flex items-center justify-between text-[10px] font-mono text-slate-300">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  EMERGENCY QR ACTIVE
                </span>
                <span>EXP: 2028-12-31</span>
              </div>
            </div>

            <div className="w-full max-w-[380px] rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface-2)]/70 p-3.5 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)] flex items-center justify-center text-[var(--app-accent)] shrink-0">
                  <Printer className="h-4 w-4" />
                </div>
                <div>
                  <div className="font-semibold text-[var(--app-text)]">
                    Ready for Print &amp; Mobile PWA
                  </div>
                  <div className="text-[11px] text-[var(--app-text-muted)]">
                    Front + Back side-by-side A4 &amp; bulk ZIP export
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities Grid */}
      <section className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--app-accent-text)]">
              Platform Capabilities
            </span>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[var(--app-text)] mt-1">
              Built for Healthcare, HR &amp; Family Safety
            </h2>
          </div>
          <p className="text-xs text-[var(--app-text-muted)] max-w-md">
            Switch between Editorial, Light, Dark, and Ocean themes anytime from the top bar.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {features.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="bg-[var(--app-surface)] rounded-2xl border border-[var(--app-border)] p-5 shadow-2xs space-y-3 hover:border-[var(--app-accent)] transition-colors"
              >
                <div className="h-10 w-10 rounded-xl bg-[var(--app-accent-soft)] text-[var(--app-accent-text)] flex items-center justify-center border border-[var(--app-border)]">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="font-display text-base font-bold text-[var(--app-text)]">
                  {item.title}
                </h3>
                <p className="text-xs text-[var(--app-text-muted)] leading-relaxed">
                  {item.description}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3-Step How It Works */}
      <section className="rounded-3xl border border-[var(--app-border)] bg-[var(--app-surface)] p-6 sm:p-8 space-y-6">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--app-accent-text)]">
            Simple Workflow
          </span>
          <h2 className="font-display text-2xl font-bold text-[var(--app-text)] mt-1">
            From Onboarding to Emergency Readiness in Minutes
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[
            {
              step: "01",
              title: "Onboard via Excel or Form",
              body: "Import your roster from an .xlsx workbook or add members and family dependents directly.",
            },
            {
              step: "02",
              title: "Issue & Print CR80 Cards",
              body: "Generate 128-bit emergency QR tokens, download bulk ZIPs, or print side-by-side A4 sheets.",
            },
            {
              step: "03",
              title: "Control Access & Approvals",
              body: "Enable employee logins, review profile edit requests, and monitor every emergency QR scan.",
            },
          ].map((s) => (
            <div
              key={s.step}
              className="p-4 rounded-2xl bg-[var(--app-surface-2)]/60 border border-[var(--app-border)] space-y-2"
            >
              <span className="font-display text-xl font-bold text-[var(--app-accent)]">
                {s.step}
              </span>
              <h3 className="font-display text-sm font-bold text-[var(--app-text)]">{s.title}</h3>
              <p className="text-xs text-[var(--app-text-muted)] leading-relaxed">{s.body}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
