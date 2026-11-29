import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import type { User, Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export type UserRole =
  "super_admin" | "admin" | "org_admin" | "hr" | "employee" | "hospital_viewer";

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

  const fetchRole = useCallback(async (userId: string) => {
    try {
      // 1. Fetch user role
      const { data, error } = await supabase
        .from("user_roles")
        .select("role, organization_id")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) {
        console.warn("Could not load user role:", error.message);
        setRole("employee");
      } else if (data) {
        setRole(data.role as UserRole);
        setOrganizationId(data.organization_id);
      } else {
        setRole("employee");
      }

      // 2. Fetch linked employee record id
      const { data: emp } = await supabase
        .from("employees")
        .select("id, organization_id")
        .eq("user_id", userId)
        .maybeSingle();

      if (emp) {
        setEmployeeId(emp.id);
        if (!data?.organization_id) {
          setOrganizationId(emp.organization_id);
        }
      }
    } catch (e) {
      console.warn("Role fetch error:", e);
      setRole("employee");
    }
  }, []);

  const refreshRole = useCallback(async () => {
    if (user?.id) {
      await fetchRole(user.id);
    }
  }, [user?.id, fetchRole]);

  useEffect(() => {
    // 1. Check existing session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        fetchRole(session.user.id).finally(() => setLoading(false));
      } else {
        setLoading(false);
      }
    });

    // 2. Listen for auth changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, newSession) => {
      setSession(newSession);
      setUser(newSession?.user ?? null);
      if (newSession?.user) {
        await fetchRole(newSession.user.id);
      } else {
        setRole(null);
        setOrganizationId(null);
        setEmployeeId(null);
      }
      setLoading(false);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [fetchRole]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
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
        signOut,
        refreshRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
