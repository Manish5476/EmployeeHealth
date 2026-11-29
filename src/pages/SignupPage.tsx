import React, { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Activity, Lock, Mail, ShieldCheck, ArrowRight, AlertCircle, Building } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const SignupPage: React.FC = () => {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [dpdpConsent, setDpdpConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) return;
    if (!dpdpConsent) {
      setError("You must acknowledge the DPDP Act health data notice before registering.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const { data, error: authErr } = await supabase.auth.signUp({
        email: email.trim(),
        password: password,
      });

      if (authErr) throw authErr;

      setSuccess(true);
    } catch (err: unknown) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 p-8 shadow-xl space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex p-3 rounded-2xl bg-teal-50 text-teal-600 mb-2">
            <Activity className="h-8 w-8" />
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Create MediCard Account
          </h1>
          <p className="text-xs text-slate-500">
            Enterprise health ID profile registration with DPDP compliance
          </p>
        </div>

        {error && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs flex items-center gap-2">
            <AlertCircle className="h-4 w-4 flex-shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        {success ? (
          <div className="p-6 bg-teal-50 border border-teal-200 rounded-2xl text-teal-900 text-center space-y-3">
            <ShieldCheck className="h-10 w-10 text-teal-600 mx-auto" />
            <h3 className="font-bold text-base">Verification Email Sent</h3>
            <p className="text-xs text-teal-700 leading-relaxed">
              We have sent a confirmation link to{" "}
              <span className="font-mono font-bold">{email}</span>. Please verify your email to
              complete registration and claim your employee profile.
            </p>
            <div className="pt-2">
              <Link to="/login">
                <Button className="w-full bg-teal-700 hover:bg-teal-800 text-white min-h-[44px]">
                  Proceed to Sign In
                </Button>
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSignup} className="space-y-4">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Official Email Address *
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 absolute left-3 top-3.5 text-slate-400" />
                <Input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@organization.org"
                  className="pl-9 min-h-[44px]"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Create Secure Password *
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 absolute left-3 top-3.5 text-slate-400" />
                <Input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  className="pl-9 min-h-[44px]"
                />
              </div>
            </div>

            {/* DPDP Act 2023 Consent Notice Checkbox */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  required
                  checked={dpdpConsent}
                  onChange={(e) => setDpdpConsent(e.target.checked)}
                  className="mt-0.5 h-4 w-4 text-teal-600 rounded cursor-pointer flex-shrink-0"
                />
                <span className="text-slate-700 leading-relaxed">
                  I consent to the collection and processing of my emergency medical indicators
                  (blood group, allergies, emergency contacts) strictly for workplace safety and
                  acute medical response under DPDP Act 2023.
                </span>
              </label>
            </div>

            <Button
              type="submit"
              disabled={loading || !dpdpConsent}
              className="w-full bg-teal-700 hover:bg-teal-800 text-white font-bold min-h-[48px] shadow-sm flex items-center justify-center gap-2"
            >
              <span>{loading ? "Registering..." : "Create Account & Consent"}</span>
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>
        )}

        <div className="text-center text-xs text-slate-500 pt-2 border-t border-slate-100">
          Already registered?{" "}
          <Link to="/login" className="font-bold text-teal-700 hover:text-teal-900 underline">
            Sign In here
          </Link>
        </div>
      </div>
    </div>
  );
};
