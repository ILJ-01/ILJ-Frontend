import { useEffect, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/context/AuthContext";
import DigitalJinshasanHub from "@/pages/dashboard/DigitalJinshasanHub";
import { ArrowLeft, Film, LogOut, ShieldCheck, User } from "lucide-react";

export default function DigitalJinshasanPodPage() {
  const { user, loading: authLoading, logout } = useAuth();
  const navigate = useNavigate();
  const [checkingSession, setCheckingSession] = useState(true);
  const [isAdminSession, setIsAdminSession] = useState(false);

  useEffect(() => {
    const verifyAccess = async () => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (session?.user?.email === "admin@ilovejinshasan.org") {
          setIsAdminSession(true);
        } else if (!authLoading && !user && !session) {
          navigate("/");
          return;
        }
      } catch (err) {
        console.error("Auth check error:", err?.message || err);
      } finally {
        setCheckingSession(false);
      }
    };

    if (!authLoading) {
      verifyAccess();
    }
  }, [authLoading, user, navigate]);

  const handleLogout = async () => {
    if (isAdminSession) {
      await supabase.auth.signOut();
      navigate("/admin");
    } else {
      logout();
      navigate("/");
    }
  };

  if (authLoading || checkingSession) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center text-gray-500 text-sm">
        Loading Digital Jinshasan Pod...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 font-sans">
      <header className="sticky top-0 z-30 bg-white border-b border-gray-200 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              to={
                isAdminSession
                  ? "/admin/dashboard"
                  : "/dashboard/assigned-projects"
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 text-xs font-semibold transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{isAdminSession ? "Admin Dashboard" : "Dashboard"}</span>
            </Link>

            <div className="h-5 w-px bg-gray-200 hidden sm:block" />

            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-[#ae2b2b]/10 flex items-center justify-center">
                <Film className="h-4 w-4 text-[#ae2b2b]" />
              </div>
              <div>
                <span className="text-sm font-bold text-gray-900 block leading-tight">
                  ILJ Digital Jinshasan Pod
                </span>
                <span className="text-[11px] text-gray-500 block leading-tight">
                  Dedicated Production &amp; Ticket Workspace
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-gray-100 text-xs font-medium text-gray-700">
              {isAdminSession ? (
                <>
                  <ShieldCheck className="h-3.5 w-3.5 text-[#ae2b2b]" />
                  <span>Admin</span>
                </>
              ) : (
                <>
                  <User className="h-3.5 w-3.5 text-[#ae2b2b]" />
                  <span>
                    {user?.first_name} {user?.last_name} ({user?.ilj_id})
                  </span>
                </>
              )}
            </div>

            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-red-600 hover:bg-red-50 transition cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <DigitalJinshasanHub adminMode={isAdminSession} />
      </main>
    </div>
  );
}
