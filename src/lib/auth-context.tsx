import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from "react";
import type { User, Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export type UserRole =
  | "super_admin"
  | "admin"
  | "org_admin"
  | "hr"
  | "employee"
  | "hospital_viewer";

export interface UserRoleRecord {
  role: UserRole;
  organization_id: string | null;
}

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  role: UserRole | null;
  organizationId: string | null;
  employeeId: string | null;
  loading: boolean;
  authBlockedReason: string | null;
  clearAuthBlockedReason: () => void;
  signOut: () => Promise<void>;
  refreshRole: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  session: null,
  role: null,
  organizationId: null,
  employeeId: null,
  loading: true,
  authBlockedReason: null,
  clearAuthBlockedReason: () => {},
  signOut: async () => {},
  refreshRole: async () => {},
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<UserRole | null>(null);
  const [organizationId, setOrganizationId] = useState<string | null>(null);
  const [employeeId, setEmployeeId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [authBlockedReason, setAuthBlockedReason] = useState<string | null>(null);

  const clearAuthBlockedReason = useCallback(() => setAuthBlockedReason(null), []);

  const inFlightRef = useRef<{ userId: string; promise: Promise<void> } | null>(null);
  const loadedUserIdRef = useRef<string | null>(null);

  const fetchRole = useCallback(async (userId: string, force = false) => {
    if (!force && loadedUserIdRef.current === userId) {
      return;
    }
    if (inFlightRef.current && inFlightRef.current.userId === userId) {
      return inFlightRef.current.promise;
    }

    const promise = (async () => {
      try {
        const [roleRes, empRes] = await Promise.all([
          supabase
            .from("user_roles")
            .select("role, organization_id")
            .eq("user_id", userId)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
          supabase
            .from("employees")
            .select("id, organization_id, is_active")
            .eq("user_id", userId)
            .maybeSingle(),
        ]);

        const resolvedRole = (roleRes.data?.role as UserRole) || "employee";

        // Enforce admin login access toggle: if employee record is disabled, sign out immediately
        if (empRes.data && empRes.data.is_active === false && resolvedRole !== "super_admin") {
          await supabase.auth.signOut();
          loadedUserIdRef.current = null;
          setSession(null);
          setUser(null);
          setRole(null);
          setOrganizationId(null);
          setEmployeeId(null);
          setAuthBlockedReason(
            "Your login access is currently disabled. Please ask your Org Administrator to enable access.",
          );
          return;
        }

        setAuthBlockedReason(null);

        if (roleRes.error) {
          console.warn("Could not load user role:", roleRes.error.message);
          setRole("employee");
        } else if (roleRes.data) {
          setRole(resolvedRole);
          setOrganizationId(roleRes.data.organization_id);
        } else {
          setRole("employee");
        }

        if (empRes.data) {
          setEmployeeId(empRes.data.id);
          if (!roleRes.data?.organization_id) {
            setOrganizationId(empRes.data.organization_id);
          }
        }
        loadedUserIdRef.current = userId;
      } catch (e) {
        console.warn("Role fetch error:", e);
        setRole("employee");
      } finally {
        inFlightRef.current = null;
      }
    })();

    inFlightRef.current = { userId, promise };
    return promise;
  }, []);

  const refreshRole = useCallback(async () => {
    if (user?.id) {
      await fetchRole(user.id, true);
    }
  }, [user?.id, fetchRole]);

  useEffect(() => {
    let mounted = true;

    // Supabase v2 emits INITIAL_SESSION immediately on subscribe, avoiding double getSession() calls
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, newSession) => {
      if (!mounted) return;
      setSession(newSession);
      setUser(newSession?.user ?? null);

      if (newSession?.user) {
        await fetchRole(newSession.user.id);
      } else {
        loadedUserIdRef.current = null;
        setRole(null);
        setOrganizationId(null);
        setEmployeeId(null);
      }

      if (mounted) {
        setLoading(false);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [fetchRole]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    loadedUserIdRef.current = null;
    setUser(null);
    setSession(null);
    setRole(null);
    setOrganizationId(null);
    setEmployeeId(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        role,
        organizationId,
        employeeId,
        loading,
        authBlockedReason,
        clearAuthBlockedReason,
        signOut,
        refreshRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
