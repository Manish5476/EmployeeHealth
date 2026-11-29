import React, { useState, useEffect } from "react";
import { Link } from "@tanstack/react-router";
import {
  Users,
  CreditCard,
  ShieldCheck,
  Stethoscope,
  Activity,
  ArrowRight,
  FileText,
  KeyRound,
  Download,
  AlertTriangle,
  Building,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export const DashboardPage: React.FC = () => {
  const { user, role, organizationId } = useAuth();
  const [stats, setStats] = useState({
    totalEmployees: 0,
    issuedCards: 0,
    activeConsents: 0,
    emergencyScans: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadDashboardStats = async () => {
      setLoading(true);
      try {
        // 1. Employees count
        const { count: empCount } = await supabase
          .from("employees")
          .select("*", { count: "exact", head: true })
          .is("deleted_at", null);

        // 2. ID Cards count
        const { count: cardCount } = await supabase
          .from("id_cards")
          .select("*", { count: "exact", head: true })
          .eq("status", "active");

        // 3. Consents count
        const { count: consentCount } = await supabase
          .from("consents")
          .select("*", { count: "exact", head: true })
          .eq("health_data_consent", true)
          .is("withdrawn_at", null);

        // 4. Scans count
        const { count: scanCount } = await supabase
          .from("qr_access_logs")
          .select("*", { count: "exact", head: true });

        setStats({
          totalEmployees: empCount || 0,
          issuedCards: cardCount || 0,
          activeConsents: consentCount || 0,
          emergencyScans: scanCount || 0,
        });
      } catch (e) {
        console.warn("Stats load error:", e);
      } finally {
        setLoading(false);
      }
    };

    loadDashboardStats();
  }, [organizationId]);

  return (
    <div className="space-y-8">
      {/* Welcome & Role Banner */}
      <div className="bg-gradient-to-r from-teal-900 via-teal-950 to-slate-900 rounded-3xl p-6 sm:p-8 text-white shadow-xl border border-teal-800">
        <div className="max-w-3xl space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-xs uppercase font-extrabold tracking-widest text-teal-300 bg-teal-900/80 px-2.5 py-0.5 rounded-full border border-teal-700">
              DPDP Act 2023 Enterprise System
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Employee Health & Identity Command Center
          </h1>
          <p className="text-teal-200 text-sm leading-relaxed">
            Direct Supabase multi-tenant platform with cryptographic 128-bit QR cards, row-level
            security isolation, and auditable emergency medical resolution.
          </p>
        </div>
      </div>

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold uppercase tracking-wider">Total Staff</span>
            <Users className="h-5 w-5 text-teal-600" />
          </div>
          <div className="text-3xl font-black text-slate-900">
            {loading ? "..." : stats.totalEmployees}
          </div>
          <p className="text-xs text-slate-500">Active employee records</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold uppercase tracking-wider">Active ID Cards</span>
            <CreditCard className="h-5 w-5 text-teal-600" />
          </div>
          <div className="text-3xl font-black text-slate-900">
            {loading ? "..." : stats.issuedCards}
          </div>
          <p className="text-xs text-slate-500">CR80 tokens generated</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold uppercase tracking-wider">Active Consents</span>
            <ShieldCheck className="h-5 w-5 text-emerald-600" />
          </div>
          <div className="text-3xl font-black text-emerald-700">
            {loading ? "..." : stats.activeConsents}
          </div>
          <p className="text-xs text-slate-500">DPDP compliant permissions</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold uppercase tracking-wider">Emergency Scans</span>
            <Activity className="h-5 w-5 text-rose-600" />
          </div>
          <div className="text-3xl font-black text-slate-900">
            {loading ? "..." : stats.emergencyScans}
          </div>
          <p className="text-xs text-slate-500">Public QR scans logged</p>
        </div>
      </div>

      {/* Quick Action Cards */}
      <div className="space-y-4">
        <h2 className="text-lg font-bold text-slate-900">Operational Quick Actions</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <Link
            to="/cards"
            className="group bg-white rounded-2xl border border-slate-200 p-6 shadow-sm hover:border-teal-500 hover:shadow-md transition-all flex flex-col justify-between"
          >
            <div className="space-y-2">
              <CreditCard className="h-8 w-8 text-teal-600 group-hover:scale-110 transition-transform" />
              <h3 className="font-bold text-slate-900 text-lg">CR80 ID Card Studio</h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                Issue pixel-perfect 85.6 × 54 mm physical cards with 128-bit SHA-256 emergency QR
                codes, 300/600 DPI exports, and 10-up A4 bulk printing.
              </p>
            </div>
            <div className="pt-4 flex items-center text-xs font-bold text-teal-700">
              Open Studio{" "}
              <ArrowRight className="h-4 w-4 ml-1 group-hover:translate-x-1 transition-transform" />
            </div>
          </Link>

          <Link
            to="/employees"
            className="group bg-white rounded-2xl border border-slate-200 p-6 shadow-sm hover:border-teal-500 hover:shadow-md transition-all flex flex-col justify-between"
          >
            <div className="space-y-2">
              <Users className="h-8 w-8 text-teal-600 group-hover:scale-110 transition-transform" />
              <h3 className="font-bold text-slate-900 text-lg">Employee Directory</h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                Filter by department, manage employee codes, import via bulk CSV, and view
                comprehensive clinical dossiers with logged reason gates.
              </p>
            </div>
            <div className="pt-4 flex items-center text-xs font-bold text-teal-700">
              Browse Staff{" "}
              <ArrowRight className="h-4 w-4 ml-1 group-hover:translate-x-1 transition-transform" />
            </div>
          </Link>

          <Link
            to="/permissions"
            className="group bg-white rounded-2xl border border-slate-200 p-6 shadow-sm hover:border-teal-500 hover:shadow-md transition-all flex flex-col justify-between"
          >
            <div className="space-y-2">
              <KeyRound className="h-8 w-8 text-teal-600 group-hover:scale-110 transition-transform" />
              <h3 className="font-bold text-slate-900 text-lg">Permissions & Ceiling Matrix</h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                Grant granular section edit rights (Personal, Family, Health) and configure the
                organizational emergency disclosure ceiling.
              </p>
            </div>
            <div className="pt-4 flex items-center text-xs font-bold text-teal-700">
              Configure Matrix{" "}
              <ArrowRight className="h-4 w-4 ml-1 group-hover:translate-x-1 transition-transform" />
            </div>
          </Link>
        </div>
      </div>
    </div>
  );
};
