import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import POSBackOfficeReports from "@/pages/reports/POSBackOfficeReports";
import POSProfitLoss from "@/pages/reports/POSProfitLoss";
import { defaultModulesForRole } from "@/lib/role-presets";

// Read-only shell for branch partners (sb_report). Tabs follow Hak Akses Modul; role defaults apply when nothing is set.
const TABS = [
  { id: "reports", label: "Laporan POS", el: <POSBackOfficeReports /> },
  { id: "profit_loss", label: "Laba Rugi", el: <POSProfitLoss /> },
];

export default function BranchReportLayout() {
  const { userProfile } = useAuth();
  const navigate = useNavigate();
  const [mods, setMods] = useState<string[] | null>(null);
  const [tab, setTab] = useState("");
  const logout = async () => { await supabase.auth.signOut(); navigate("/auth"); };

  useEffect(() => {
    if (!userProfile?.id) return;
    (supabase as any).from("user_module_permissions").select("module_name").eq("user_id", userProfile.id).eq("is_granted", true)
      .then(({ data }: any) => {
        const set = (data || []).map((r: any) => r.module_name);
        // Mitra report roles always see their default reports (POS + Laba Rugi); extra modules come from Hak Akses Modul.
        setMods([...new Set([...defaultModulesForRole(userProfile.role), ...set])]);
      });
  }, [userProfile?.id, userProfile?.role]);

  const visible = TABS.filter((t) => mods?.includes(t.id));
  const active = visible.find((t) => t.id === tab) || visible[0];

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b bg-card/90 px-4 py-3 backdrop-blur">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Laporan Cabang · Mitra</p>
          <h1 className="text-lg font-bold text-foreground">{userProfile?.full_name || "Mitra"}</h1>
        </div>
        <Button variant="outline" size="sm" onClick={logout}><LogOut className="mr-2 h-4 w-4" />Keluar</Button>
      </header>
      {visible.length > 1 && (
        <nav className="flex gap-2 border-b bg-card px-4 py-2">
          {visible.map((t) => (
            <Button key={t.id} size="sm" variant={active?.id === t.id ? "default" : "ghost"} onClick={() => setTab(t.id)}>{t.label}</Button>
          ))}
        </nav>
      )}
      <main className="mx-auto max-w-7xl p-3 md:p-6">
        {mods === null ? <p className="text-sm text-muted-foreground">Memuat...</p>
          : active ? active.el : <p className="text-sm text-muted-foreground">Belum ada laporan yang diizinkan. Hubungi admin untuk mengatur Hak Akses Modul.</p>}
      </main>
    </div>
  );
}
