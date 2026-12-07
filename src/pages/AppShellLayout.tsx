import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { LayoutGrid, PlusCircle, Home, LogOut, UserCheck } from "lucide-react";
import { useAuth } from "@/components/providers";

export default function AppShellLayout({
  children,
}: {
  children?: React.ReactNode;
}) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, ghostOpAuthed, signOut } = useAuth();

  const navItems = [
    { href: "/", label: "Home", icon: Home },
    { href: "/dashboard", label: "My Trips", icon: LayoutGrid },
    { href: "/new-trip", label: "New Trip", icon: PlusCircle },
  ];

  async function handleSignOut() {
    await signOut();
    navigate("/");
  }

  const displayIdentity =
    (user?.user_metadata?.display_name as string | undefined) ||
    user?.email ||
    (ghostOpAuthed ? "Admin" : "");

  return (
    <div className="flex min-h-screen bg-surface">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden w-20 shrink-0 flex-col items-center justify-between border-r border-border bg-white py-5 md:flex">
        <div className="flex flex-col items-center gap-6">
          <Link
            to="/"
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand text-sm font-black text-white shadow-sm"
            title="Back to Home"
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
                  className={`flex w-16 flex-col items-center gap-1 rounded-xl py-2.5 text-[11px] font-semibold transition ${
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
        <button
          onClick={handleSignOut}
          className="flex w-16 flex-col items-center gap-1 rounded-xl py-2.5 text-[11px] font-semibold text-muted hover:bg-slate-50 hover:text-negative"
          title="Sign out"
        >
          <LogOut className="h-4 w-4" />
          <span>Sign Out</span>
        </button>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar for quick Home / Dashboard / Sign Out across mobile & desktop */}
        <header className="no-print border-b border-border bg-white/95 backdrop-blur">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
            <div className="flex items-center gap-3">
              <Link
                to="/"
                className="inline-flex items-center gap-2 text-sm font-extrabold text-ink hover:text-brand"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand text-xs font-black text-white md:hidden">
                  TS
                </span>
                <span>TripSplit</span>
              </Link>
              <span className="text-border">|</span>
              <Link
                to="/"
                className="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-ink"
              >
                <Home className="h-3.5 w-3.5" />
                Home
              </Link>
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-ink"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                My Trips
              </Link>
            </div>

            <div className="flex items-center gap-2.5">
              {displayIdentity && (
                <span className="hidden items-center gap-1 rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700 sm:inline-flex">
                  <UserCheck className="h-3.5 w-3.5" />
                  {displayIdentity}
                </span>
              )}
              <button
                onClick={handleSignOut}
                className="inline-flex items-center gap-1 rounded-lg border border-border bg-white px-2.5 py-1 text-xs font-semibold text-muted hover:text-negative md:hidden"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 pb-24 sm:px-6 md:pb-8">
          {children ?? <Outlet />}
        </main>
      </div>
    </div>
  );
}
