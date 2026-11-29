import React, { useState } from "react";
import { Link } from "@tanstack/react-router";
import { UserCheck, ShieldCheck, AlertCircle, ArrowRight, Building } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";

export const ClaimProfilePage: React.FC = () => {
  const { user, refreshRole } = useAuth();
  const [claiming, setClaiming] = useState(false);
  const [result, setResult] = useState<{ full_name?: string; claimed?: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleClaim = async () => {
    setClaiming(true);
    setError(null);
    setResult(null);

    try {
      const { data, error: rpcErr } = await supabase.rpc("claim_employee_profile");
      if (rpcErr) throw rpcErr;

      setResult(data);
      await refreshRole();
    } catch (err: unknown) {
      setError((err as Error).message);
    } finally {
      setClaiming(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto py-8 space-y-6">
      <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-sm space-y-6 text-center">
        <div className="inline-flex p-4 rounded-2xl bg-teal-50 text-teal-600">
          <UserCheck className="h-10 w-10" />
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Claim Your Employee Profile
          </h1>
          <p className="text-xs text-slate-500 leading-relaxed max-w-md mx-auto">
            If your organization has already provisioned an employee record for you, claiming links
            your authenticated credentials to that pre-created record using your verified email
            address.
          </p>
        </div>

        <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 text-left text-xs space-y-1">
          <span className="font-bold text-slate-700 block">Authenticated Account:</span>
          <span className="font-mono text-slate-900 font-semibold">
            {user?.email || "Not signed in"}
          </span>
        </div>

        {error && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs flex items-center gap-2 text-left">
            <AlertCircle className="h-4 w-4 flex-shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        {result && (
          <div className="p-6 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-900 space-y-3">
            <ShieldCheck className="h-10 w-10 text-emerald-600 mx-auto" />
            <h3 className="font-bold text-base">Profile Successfully Linked!</h3>
            <p className="text-xs text-emerald-700">
              Welcome, <span className="font-bold">{result.full_name}</span>. Your user credentials
              are now bound to your corporate health dossier.
            </p>
            <div className="pt-2">
              <Link to="/">
                <Button className="bg-emerald-700 hover:bg-emerald-800 text-white min-h-[44px]">
                  Go to Dashboard <ArrowRight className="h-4 w-4 ml-1" />
                </Button>
              </Link>
            </div>
          </div>
        )}

        {!result && (
          <Button
            onClick={handleClaim}
            disabled={claiming || !user}
            className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium min-h-[40px] shadow-xs flex items-center justify-center gap-2 rounded-lg text-sm"
          >
            <UserCheck className="h-5 w-5" />
            <span>{claiming ? "Verifying & Linking Profile..." : "Claim Employee Profile"}</span>
          </Button>
        )}
      </div>
    </div>
  );
};
