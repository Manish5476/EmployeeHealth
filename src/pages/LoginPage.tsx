import React, { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { HeartPulse, Lock, Mail, ArrowRight, AlertCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, authBlockedReason, clearAuthBlockedReason } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // If already logged in, redirect to dashboard
  if (user) {
    navigate({ to: "/" });
    return null;
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) return;

    setLoading(true);
    setError(null);
    clearAuthBlockedReason();

    try {
      const { data, error: authErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password: password,
      });

      if (authErr) throw authErr;

      navigate({ to: "/" });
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
            Sign In to Family
          </h1>
          <p className="text-xs text-[var(--app-text-muted)]">
            Family health dossier and emergency identity portal
          </p>
        </div>

        {(error || authBlockedReason) && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 text-xs flex items-center gap-2">
            <AlertCircle className="h-4 w-4 flex-shrink-0 text-rose-600" />
            <span>{error || authBlockedReason}</span>
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="text-xs font-medium text-slate-700 block mb-1">Email Address</label>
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
            <label className="text-xs font-medium text-slate-700 block mb-1">Password</label>
            <div className="relative">
              <Lock className="h-4 w-4 absolute left-3 top-3 text-slate-400" />
              <Input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="pl-9 h-10 border-slate-200 rounded-lg text-sm"
              />
            </div>
          </div>

          <Button
            type="submit"
            disabled={loading}
            className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium h-10 rounded-lg shadow-xs flex items-center justify-center gap-2 transition-colors text-sm"
          >
            <span>{loading ? "Authenticating..." : "Sign In"}</span>
            <ArrowRight className="h-4 w-4" />
          </Button>
        </form>

        <div className="text-center text-xs text-slate-500 pt-2 border-t border-slate-100">
          Need an account?{" "}
          <Link to="/signup" className="font-semibold text-blue-600 hover:text-blue-800">
            Register for access
          </Link>
        </div>
      </div>
    </div>
  );
};
