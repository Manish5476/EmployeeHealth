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
    <div className="space-y-6">
      {/* Welcome & Role Banner */}
      <div className="bg-white rounded-xl p-6 sm:p-7 text-slate-900 shadow-xs border border-slate-200 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="max-w-2xl space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-[11px] uppercase font-bold tracking-wider text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-200/80">
              DPDP Act 2023 Compliant
            </span>
            <span className="text-[11px] font-medium text-slate-500">Enterprise Edition</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Employee Health & Identity Management
          </h1>
          <p className="text-slate-600 text-sm leading-relaxed">
            Centralized clinical directory with cryptographic 128-bit QR emergency cards, granular
            visibility ceiling, and audit-governed health records.
          </p>
        </div>
        <div className="flex sm:flex-col gap-2 shrink-0">
          <Link to="/employees">
            <Button
              size="sm"
              className="bg-blue-600 hover:bg-blue-700 text-white font-medium shadow-xs text-xs min-h-[38px] w-full"
            >
              <Users className="h-4 w-4 mr-1.5" /> Manage Employees
            </Button>
          </Link>
          <Link to="/cards">
            <Button
              size="sm"
              variant="outline"
              className="border-slate-200 text-slate-700 hover:bg-slate-50 font-medium text-xs min-h-[38px] w-full"
            >
              <CreditCard className="h-4 w-4 mr-1.5 text-slate-500" /> Card Studio
            </Button>
          </Link>
        </div>
      </div>

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs hover:border-slate-300 transition-colors space-y-2">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Employees
            </span>
            <div className="h-8 w-8 rounded-lg bg-blue-50 flex items-center justify-center text-blue-600">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900">
            {loading ? "..." : stats.totalEmployees}
          </div>
          <p className="text-xs text-slate-500">Active roster records</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs hover:border-slate-300 transition-colors space-y-2">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Active ID Cards
            </span>
            <div className="h-8 w-8 rounded-lg bg-indigo-50 flex items-center justify-center text-indigo-600">
              <CreditCard className="h-4 w-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900">
            {loading ? "..." : stats.issuedCards}
          </div>
          <p className="text-xs text-slate-500">CR80 tokens generated</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs hover:border-slate-300 transition-colors space-y-2">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Active Consents
            </span>
            <div className="h-8 w-8 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-600">
              <ShieldCheck className="h-4 w-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-emerald-700">
            {loading ? "..." : stats.activeConsents}
          </div>
          <p className="text-xs text-slate-500">DPDP compliant grants</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs hover:border-slate-300 transition-colors space-y-2">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Emergency Scans
            </span>
            <div className="h-8 w-8 rounded-lg bg-rose-50 flex items-center justify-center text-rose-600">
              <Activity className="h-4 w-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900">
            {loading ? "..." : stats.emergencyScans}
          </div>
          <p className="text-xs text-slate-500">Audit-logged resolutions</p>
        </div>
      </div>

      {/* Quick Action Cards */}
      <div className="space-y-3 pt-2">
        <h2 className="text-base font-semibold text-slate-900">Operations & Tools</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Link
            to="/cards"
            className="group bg-white rounded-xl border border-slate-200 p-5 shadow-2xs hover:border-blue-300 hover:shadow-xs transition-all flex flex-col justify-between"
          >
            <div className="space-y-3">
              <div className="h-10 w-10 rounded-lg bg-blue-50 border border-blue-100/80 flex items-center justify-center text-blue-600 group-hover:bg-blue-600 group-hover:text-white transition-colors">
                <CreditCard className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-semibold text-slate-900 text-base">CR80 ID Card Studio</h3>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Issue physical CR80 cards with 128-bit SHA-256 emergency QR codes, 300/600 DPI
                  exports, and 10-up A4 bulk printing.
                </p>
              </div>
            </div>
            <div className="pt-4 flex items-center text-xs font-semibold text-blue-600 group-hover:text-blue-700">
              Open Studio{" "}
              <ArrowRight className="h-3.5 w-3.5 ml-1 group-hover:translate-x-1 transition-transform" />
            </div>
          </Link>

          <Link
            to="/employees"
            className="group bg-white rounded-xl border border-slate-200 p-5 shadow-2xs hover:border-blue-300 hover:shadow-xs transition-all flex flex-col justify-between"
          >
            <div className="space-y-3">
              <div className="h-10 w-10 rounded-lg bg-indigo-50 border border-indigo-100/80 flex items-center justify-center text-indigo-600 group-hover:bg-indigo-600 group-hover:text-white transition-colors">
                <Users className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-semibold text-slate-900 text-base">Employee Directory</h3>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Filter by department, manage employee codes, import via bulk CSV, and view
                  clinical dossiers with logged reason gates.
                </p>
              </div>
            </div>
            <div className="pt-4 flex items-center text-xs font-semibold text-blue-600 group-hover:text-blue-700">
              Browse Staff{" "}
              <ArrowRight className="h-3.5 w-3.5 ml-1 group-hover:translate-x-1 transition-transform" />
            </div>
          </Link>

          <Link
            to="/permissions"
            className="group bg-white rounded-xl border border-slate-200 p-5 shadow-2xs hover:border-blue-300 hover:shadow-xs transition-all flex flex-col justify-between"
          >
            <div className="space-y-3">
              <div className="h-10 w-10 rounded-lg bg-slate-100 border border-slate-200/80 flex items-center justify-center text-slate-700 group-hover:bg-slate-800 group-hover:text-white transition-colors">
                <KeyRound className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-semibold text-slate-900 text-base">Permissions & Ceilings</h3>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Grant granular section edit rights (Personal, Family, Health) and configure the
                  organizational emergency disclosure ceiling.
                </p>
              </div>
            </div>
            <div className="pt-4 flex items-center text-xs font-semibold text-blue-600 group-hover:text-blue-700">
              Configure Matrix{" "}
              <ArrowRight className="h-3.5 w-3.5 ml-1 group-hover:translate-x-1 transition-transform" />
            </div>
          </Link>
        </div>
      </div>
    </div>
  );
};
