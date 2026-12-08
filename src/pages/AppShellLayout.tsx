import { useEffect, useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutGrid,
  PlusCircle,
  Home,
  LogOut,
  UserCheck,
  UserCircle,
  ArrowLeft,
  Compass,
  Menu,
  X,
} from "lucide-react";
import { useAuth } from "@/components/providers";
import { dismissMobileKeyboard, getInitials } from "@/lib/utils";

export default function AppShellLayout({
  children,
}: {
  children?: React.ReactNode;
}) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, ghostOpAuthed, signOut } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems = [
    { href: "/", label: "Home", icon: Home },
    { href: "/explore", label: "Explore", icon: Compass },
    { href: "/dashboard", label: "My Trips", icon: LayoutGrid },
    { href: "/new-trip", label: "New Trip", icon: PlusCircle },
    { href: "/profile", label: "My Profile", icon: UserCircle },
  ];

  useEffect(() => {
    setMobileMenuOpen(false);
    dismissMobileKeyboard();
  }, [pathname]);

  async function handleSignOut() {
    dismissMobileKeyboard();
    setMobileMenuOpen(false);
    await signOut();
    navigate("/");
  }

  function handleBack() {
    dismissMobileKeyboard();
    setMobileMenuOpen(false);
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

  const shortIdentity = displayIdentity.includes("@")
    ? displayIdentity.split("@")[0]
    : displayIdentity;

  const pageTitle =
    pathname === "/dashboard"
      ? "My Trips"
      : pathname === "/new-trip"
      ? "Plan a Trip"
      : pathname === "/profile"
      ? "My Profile"
      : pathname.startsWith("/trip") || pathname.startsWith("/demo")
      ? "Trip Workspace"
      : "TripSplit";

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
          {/* Mobile app bar (< md) */}
          <div className="flex items-center justify-between gap-2 px-3 py-2.5 md:hidden">
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={handleBack}
                className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl border border-border bg-surface px-2.5 text-xs font-semibold text-ink transition active:scale-[0.98] hover:bg-slate-100"
                aria-label="Go Back"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back</span>
              </button>
              <Link
                to="/"
                onClick={() => dismissMobileKeyboard()}
                className="flex min-w-0 items-center gap-1.5"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand text-[11px] font-black text-white shadow-sm">
                  TS
                </span>
                <span className="truncate text-sm font-extrabold tracking-tight text-ink">
                  TripSplit
                </span>
              </Link>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {displayIdentity && (
                <Link
                  to="/profile"
                  onClick={() => dismissMobileKeyboard()}
                  className={`inline-flex h-9 max-w-[116px] items-center gap-1.5 rounded-xl border px-2 text-xs font-semibold transition ${
                    pathname === "/profile"
                      ? "border-sky-300 bg-sky-50 text-brand"
                      : "border-border bg-surface text-ink hover:bg-slate-100"
                  }`}
                  title="Open My Profile"
                >
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand text-[10px] font-bold text-white">
                    {getInitials(displayIdentity)}
                  </span>
                  <span className="truncate">{shortIdentity}</span>
                </Link>
              )}
              <button
                type="button"
                onClick={() => {
                  dismissMobileKeyboard();
                  setMobileMenuOpen((prev) => !prev);
                }}
                aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
                aria-expanded={mobileMenuOpen}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border bg-white text-ink transition active:scale-[0.98] hover:bg-slate-50"
              >
                {mobileMenuOpen ? (
                  <X className="h-4 w-4" />
                ) : (
                  <Menu className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {/* Desktop header bar (>= md) */}
          <div className="mx-auto hidden max-w-5xl items-center justify-between gap-4 px-6 py-2.5 md:flex">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={handleBack}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-semibold text-ink hover:bg-slate-100"
                title="Go Back"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back</span>
              </button>
              <span className="h-4 w-px bg-border" />
              <span className="truncate text-sm font-bold text-ink">
                {pageTitle}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {displayIdentity && (
                <Link
                  to="/profile"
                  className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700 hover:bg-sky-100"
                  title="Open My Profile"
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  <span className="max-w-[220px] truncate">{displayIdentity}</span>
                </Link>
              )}
            </div>
          </div>

          {/* Mobile dropdown navigation drawer */}
          {mobileMenuOpen && (
            <>
              <div
                className="fixed inset-0 top-[57px] z-30 bg-slate-900/25 backdrop-blur-[1px] md:hidden"
                onClick={() => {
                  dismissMobileKeyboard();
                  setMobileMenuOpen(false);
                }}
                aria-hidden="true"
              />
              <nav
                aria-label="Mobile navigation"
                className="absolute inset-x-3 top-full z-40 mt-2 rounded-2xl border border-border bg-white p-2 shadow-xl md:hidden"
              >
                {displayIdentity && (
                  <div className="mb-1.5 flex items-center gap-2.5 rounded-xl bg-surface px-3 py-2">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-bold text-white">
                      {getInitials(displayIdentity)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-ink">
                        {displayIdentity}
                      </p>
                      <p className="text-[11px] text-muted">Signed in</p>
                    </div>
                  </div>
                )}

                <div className="space-y-1">
                  {navItems.map((item) => {
                    const Icon = item.icon;
                    const active = pathname === item.href;
                    return (
                      <Link
                        key={item.href}
                        to={item.href}
                        onClick={() => {
                          dismissMobileKeyboard();
                          setMobileMenuOpen(false);
                        }}
                        className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                          active
                            ? "bg-sky-50 text-brand"
                            : "text-ink hover:bg-slate-50"
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </div>

                <div className="my-1.5 border-t border-border" />

                <button
                  type="button"
                  onClick={handleSignOut}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-negative transition hover:bg-red-50"
                >
                  <LogOut className="h-4 w-4 shrink-0" />
                  <span>Sign Out</span>
                </button>
              </nav>
            </>
          )}
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-3 py-5 pb-24 sm:px-6 md:pb-8">
          {children ?? <Outlet />}
        </main>
      </div>
    </div>
  );
}
