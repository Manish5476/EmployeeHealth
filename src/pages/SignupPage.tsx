import React, { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { HeartPulse, Lock, Mail, ShieldCheck, ArrowRight, AlertCircle } from "lucide-react";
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
      <div className="max-w-md w-full bg-[var(--app-surface)] rounded-2xl border border-[var(--app-border)] p-8 shadow-xs space-y-6">
        <div className="text-center space-y-1.5">
          <div className="inline-flex p-3 rounded-xl bg-[var(--app-accent-soft)] text-[var(--app-accent-text)] mb-2 shadow-2xs">
            <HeartPulse className="h-7 w-7" />
          </div>
          <h1 className="font-display text-2xl font-bold text-[var(--app-text)] tracking-tight">
            Create Family Account
          </h1>
          <p className="text-xs text-[var(--app-text-muted)]">
            Family health ID profile registration with DPDP compliance
          </p>
        </div>

        {error && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 text-xs flex items-center gap-2">
            <AlertCircle className="h-4 w-4 flex-shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        {success ? (
          <div className="p-6 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 text-center space-y-3">
            <ShieldCheck className="h-10 w-10 text-emerald-600 mx-auto" />
            <h3 className="font-bold text-base">Verification Email Sent</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              We have sent a confirmation link to{" "}
              <span className="font-mono font-bold text-slate-900">{email}</span>. Please verify
              your email to complete registration and claim your employee profile.
            </p>
            <div className="pt-2">
              <Link to="/login">
                <Button className="w-full bg-blue-600 hover:bg-blue-700 text-white h-10 rounded-lg text-xs font-medium shadow-xs">
                  Proceed to Sign In
                </Button>
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSignup} className="space-y-4">
            <div>
              <label className="text-xs font-medium text-slate-700 block mb-1">
                Official Email Address *
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 absolute left-3 top-3 text-slate-400" />
                <Input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@organization.org"
                  className="pl-9 h-10 border-slate-200 rounded-lg text-sm"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-slate-700 block mb-1">
                Create Secure Password *
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 absolute left-3 top-3 text-slate-400" />
                <Input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  className="pl-9 h-10 border-slate-200 rounded-lg text-sm"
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
                  className="mt-0.5 h-4 w-4 text-blue-600 rounded cursor-pointer flex-shrink-0"
                />
                <span className="text-slate-600 leading-relaxed text-[11px]">
                  I consent to the collection and processing of my emergency medical indicators
                  (blood group, allergies, emergency contacts) strictly for workplace safety and
                  acute medical response under DPDP Act 2023.
                </span>
              </label>
            </div>

            <Button
              type="submit"
              disabled={loading || !dpdpConsent}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium h-10 rounded-lg shadow-xs flex items-center justify-center gap-2 text-sm transition-colors"
            >
              <span>{loading ? "Registering..." : "Create Account & Consent"}</span>
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>
        )}

        <div className="text-center text-xs text-slate-500 pt-2 border-t border-slate-100">
          Already registered?{" "}
          <Link to="/login" className="font-semibold text-blue-600 hover:text-blue-800">
            Sign In here
          </Link>
        </div>
      </div>
    </div>
  );
};
