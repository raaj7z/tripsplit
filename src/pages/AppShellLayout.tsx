import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutGrid,
  PlusCircle,
  Home,
  LogOut,
  UserCheck,
  UserCircle,
  ArrowLeft,
} from "lucide-react";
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
    { href: "/profile", label: "Profile", icon: UserCircle },
  ];

  async function handleSignOut() {
    await signOut();
    navigate("/");
  }

  function handleBack() {
    if (pathname === "/dashboard") {
      navigate("/");
    } else if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate("/dashboard");
    }
  }

  const displayIdentity =
    (user?.user_metadata?.display_name as string | undefined) ||
    user?.email ||
    (ghostOpAuthed ? "Admin" : "");

  return (
    <div className="flex min-h-screen w-full max-w-full overflow-x-clip bg-surface">
      {/* Desktop Sidebar */}
      <aside className="no-print sticky top-0 hidden h-screen w-20 shrink-0 flex-col items-center justify-between border-r border-border bg-white py-5 md:flex">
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
                  className={`flex w-16 flex-col items-center gap-1 rounded-xl py-2.5 text-xs font-semibold transition ${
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
          className="flex w-16 flex-col items-center gap-1 rounded-xl py-2.5 text-xs font-semibold text-muted hover:bg-slate-50 hover:text-negative"
          title="Sign out"
        >
          <LogOut className="h-4 w-4" />
          <span>Sign Out</span>
        </button>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sticky top navigation bar (always visible while scrolling) */}
        <header className="no-print sticky top-0 z-40 border-b border-border bg-white/95 backdrop-blur">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-3 py-2.5 sm:px-6">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={handleBack}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-border bg-surface px-2 py-1 text-xs font-semibold text-ink hover:bg-slate-100"
                title="Go Back"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back</span>
              </button>
              <Link
                to="/"
                className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-muted hover:text-brand"
              >
                <Home className="h-3.5 w-3.5" />
                <span>Home</span>
              </Link>
              <Link
                to="/dashboard"
                className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-muted hover:text-brand"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span className="hidden xs:inline sm:inline">My Trips</span>
                <span className="xs:hidden sm:hidden">Trips</span>
              </Link>
              <Link
                to="/profile"
                className={`inline-flex shrink-0 items-center gap-1 text-xs font-semibold ${
                  pathname === "/profile" ? "text-brand" : "text-muted hover:text-brand"
                }`}
              >
                <UserCircle className="h-3.5 w-3.5" />
                <span>Profile</span>
              </Link>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {displayIdentity && (
                <Link
                  to="/profile"
                  className="hidden items-center gap-1 rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700 hover:bg-sky-100 sm:inline-flex"
                  title="Open My Profile"
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  {displayIdentity}
                </Link>
              )}
              <button
                onClick={handleSignOut}
                className="inline-flex items-center gap-1 rounded-lg border border-border bg-white px-2 py-1 text-xs font-semibold text-muted hover:text-negative md:hidden"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Exit</span>
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-3 py-5 pb-24 sm:px-6 md:pb-8">
          {children ?? <Outlet />}
        </main>
      </div>
    </div>
  );
}
