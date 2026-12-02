import React, { useEffect, useState } from "react";
import { Navigate, Link } from "react-router-dom";
import { AuthUser, ADMIN_EMAILS } from "../../lib/auth";
import { supabase, isSupabaseConfigured } from "../../lib/supabase";
import { ShieldAlert, Loader2, ArrowLeft } from "lucide-react";

interface AdminGuardProps {
  currentUser: AuthUser | null;
  children: React.ReactNode;
}

export const AdminGuard: React.FC<AdminGuardProps> = ({ currentUser, children }) => {
  const [authStatus, setAuthStatus] = useState<"checking" | "unauthenticated" | "denied" | "authorized">("checking");

  useEffect(() => {
    let active = true;

    const verifyAdminSession = async () => {
      if (!isSupabaseConfigured || !supabase) {
        if (active) setAuthStatus("unauthenticated");
        return;
      }

      try {
        // Always verify against Supabase Auth server (never trust URL params or localStorage)
        const { data: userData, error: userError } = await supabase.auth.getUser();
        const verifiedUser = userData?.user;

        if (userError || !verifiedUser) {
          if (active) setAuthStatus("unauthenticated");
          return;
        }

        const verifiedEmail = (verifiedUser.email || "").toLowerCase().trim();

        // Check database profile role for the server-verified auth.uid()
        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", verifiedUser.id)
          .maybeSingle();

        if (!active) return;

        if (!profileError && profile) {
          if (profile.role === "admin") {
            setAuthStatus("authorized");
          } else {
            setAuthStatus("denied");
          }
          return;
        }

        // Only if the profile row does not exist yet, fall back to server-verified email allowlist
        if (!profile && verifiedEmail && ADMIN_EMAILS.includes(verifiedEmail)) {
          setAuthStatus("authorized");
        } else {
          setAuthStatus("denied");
        }
      } catch {
        if (active) setAuthStatus("denied");
      }
    };

    verifyAdminSession();

    return () => {
      active = false;
    };
  }, [currentUser?.id, currentUser?.email]);

  if (authStatus === "checking") {
    return (
      <div className="min-h-screen bg-[#070708] flex flex-col items-center justify-center text-white space-y-3">
        <Loader2 className="w-8 h-8 animate-spin text-[#D4F636]" />
        <p className="text-xs text-zinc-400 font-mono">Verifying administrative session...</p>
      </div>
    );
  }

  if (authStatus === "unauthenticated") {
    return <Navigate to="/login" replace />;
  }

  if (authStatus === "denied") {
    return (
      <div className="min-h-screen bg-[#070708] flex flex-col items-center justify-center text-center p-6 space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-center justify-center text-red-400">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h2 className="text-xl font-bold text-white">Access Denied</h2>
        <p className="text-xs text-zinc-400 max-w-sm leading-relaxed">
          You do not have administrative privileges to view this portal. Only verified administrator accounts can access platform analytics.
        </p>
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-zinc-700 text-xs font-bold text-white transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-[#D4F636]" />
          <span>Return to Student Dashboard</span>
        </Link>
      </div>
    );
  }

  return <>{children}</>;
};
