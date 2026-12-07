import { Link, useLocation, useNavigate } from "react-router-dom";
import { LayoutGrid, PlusCircle, Compass, LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function AppShellLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const supabase = createClient();

  const navItems = [
    { href: "/dashboard", label: "Trips", icon: LayoutGrid },
    { href: "/new-trip", label: "New", icon: PlusCircle },
    { href: "/demo", label: "Demo", icon: Compass },
  ];

  async function handleSignOut() {
    if (supabase) {
      await supabase.auth.signOut();
    }
    navigate("/login");
  }

  return (
    <div className="flex min-h-screen bg-surface">
      <aside className="no-print hidden w-20 shrink-0 flex-col items-center justify-between border-r border-border bg-white py-5 md:flex">
        <div className="flex flex-col items-center gap-6">
          <Link
            to="/"
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand text-sm font-black text-white shadow-sm"
            title="TripSplit Home"
          >
            TS
          </Link>
          <nav className="flex flex-col items-center gap-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  to={item.href}
                  className={`flex w-14 flex-col items-center gap-1 rounded-xl py-2.5 text-[11px] font-semibold transition ${
                    active
                      ? "bg-sky-50 text-brand"
                      : "text-muted hover:bg-slate-50 hover:text-ink"
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>
        {supabase && (
          <button
            onClick={handleSignOut}
            className="flex w-14 flex-col items-center gap-1 rounded-xl py-2.5 text-[11px] font-semibold text-muted hover:bg-slate-50 hover:text-negative"
            title="Sign out"
          >
            <LogOut className="h-4 w-4" />
            <span>Exit</span>
          </button>
        )}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 pb-24 sm:px-6 md:pb-8">
          {children}
        </main>
      </div>
    </div>
  );
}
