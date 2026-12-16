import { useState, useEffect, ReactNode } from "react";
import { Link, Outlet } from "react-router-dom";
import { Clock } from "lucide-react";
import { ModernSidebar } from "./ModernSidebar";
import { ModernHeader } from "./ModernHeader";
import { useAuth } from "@/hooks/useAuth";
import { useTenantModules } from "@/hooks/useTenantModules";
import { supabase } from "@/integrations/supabase/client";
import { Profile, Branch } from "@/lib/types";

interface ModernLayoutProps {
  children?: ReactNode;
}

export const ModernLayout = ({ children }: ModernLayoutProps) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [branch, setBranch] = useState<Branch | null>(null);
  const { user } = useAuth();
  const { isPlatformOwner, tenantName, subscriptionStatus, trialEndsAt } = useTenantModules();

  const trialDaysLeft = trialEndsAt
    ? Math.max(0, Math.ceil((new Date(trialEndsAt).getTime() - Date.now()) / 86400000))
    : 0;
  const showTrialBanner = !isPlatformOwner && subscriptionStatus === 'trial' && trialDaysLeft > 0;

  useEffect(() => {
    if (user) {
      fetchUserProfile();
    }
  }, [user]);

  const fetchUserProfile = async () => {
    try {
      const { data: profileData, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', user?.id)
        .single();

      if (error) throw error;
      setProfile(profileData as Profile);

      // Fetch branch info if user is branch manager
      if (profileData?.branch_id) {
        const { data: branchData, error: branchError } = await supabase
          .from('branches')
          .select('*')
          .eq('id', profileData.branch_id)
          .single();

        if (!branchError) {
          setBranch(branchData as Branch);
        }
      }
    } catch (error: any) {
      console.error("Error fetching profile:", error);
    }
  };

  const toggleSidebar = () => {
    setSidebarOpen(!sidebarOpen);
  };

  if (!profile) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-primary mx-auto"></div>
          <p className="mt-4 text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bo-shell flex">
      <div className="fixed left-0 top-0 h-full z-50">
        <ModernSidebar 
          userRole={profile.role} 
          isOpen={sidebarOpen} 
          onToggle={toggleSidebar} 
        />
      </div>
      
      <div className={`flex-1 flex flex-col min-w-0 transition-all duration-300 ml-0 ${sidebarOpen ? 'lg:ml-[17rem]' : 'lg:ml-[5.5rem]'}`}>
        <ModernHeader 
          profile={profile}
          branch={branch}
          onMenuClick={toggleSidebar}
        />
        
        <main className="bo-main flex-1 p-3 sm:p-4 lg:p-6 overflow-auto">
          {showTrialBanner && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/20 bg-primary/5 px-4 py-2.5 text-sm">
              <div className="flex items-center gap-2.5 text-foreground">
                <Clock className="h-4 w-4 text-primary flex-shrink-0" />
                <span>
                  {tenantName ? <strong>{tenantName}</strong> : null}
                  {tenantName ? ' · ' : ''}
                  Trial full fitur aktif — <strong>sisa {trialDaysLeft} hari</strong>
                </span>
              </div>
              <Link
                to="/harga"
                className="inline-flex items-center rounded-full bg-primary px-3.5 py-1 text-xs font-semibold text-primary-foreground hover:bg-primary/90 transition"
              >
                Upgrade Paket
              </Link>
            </div>
          )}
          {children || <Outlet />}
        </main>
      </div>
    </div>
  );
};