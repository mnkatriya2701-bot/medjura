"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import {
  Activity,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronRight,
  FileText,
  LayoutDashboard,
  LogOut,
  MapPinned,
  ReceiptText,
  ShieldCheck,
  Stethoscope,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { apiFetch } from "@/lib/portal-client";
import {
  formatLongDate,
  todayIST,
  type DoctorRecord,
  type PortalUserSummary,
  type ProductItem,
  type SessionUser,
} from "@/lib/portal-constants";
import { CalendarTab } from "./CalendarTab";
import { CoverageTab } from "./CoverageTab";
import { DoctorsTab } from "./DoctorsTab";
import { ExpenseStatement } from "./ExpenseStatement";
import { NewReportTab } from "./NewReportTab";
import { PortalCard, PortalHeading } from "./PortalUi";
import { ReportsTab } from "./ReportsTab";
import { StockSalesTab } from "./StockSalesTab";
import { UsersTab } from "./UsersTab";

interface BootstrapResponse {
  dbConfigured: boolean;
  initialized: boolean;
  user: SessionUser | null;
  products: ProductItem[];
  stockists: string[];
  employees: PortalUserSummary[];
  doctors: DoctorRecord[];
}

const ADMIN_TABS = ["Calendar", "Reports", "Coverage", "Stock & Sales", "Doctors", "Users", "Expenses"] as const;
const MR_TABS = ["Calendar", "New report", "My reports", "Coverage", "Stock & Sales", "Expenses"] as const;

const TAB_DETAILS: Record<string, { description: string; icon: LucideIcon }> = {
  Calendar: { description: "Daily activity and upcoming milestones.", icon: CalendarDays },
  "New report": { description: "Record field activity for a selected date.", icon: FileText },
  Reports: { description: "Review and export your team's field reports.", icon: ChartNoAxesCombined },
  "My reports": { description: "Review your submitted field reports.", icon: ChartNoAxesCombined },
  Coverage: { description: "Track doctor coverage across your team.", icon: MapPinned },
  "Stock & Sales": { description: "Manage monthly stock and sales activity.", icon: Activity },
  Expenses: { description: "Manage your monthly expense statement and review team statements.", icon: ReceiptText },
  Doctors: { description: "Manage doctor records and assignments.", icon: Stethoscope },
  Users: { description: "Manage team access and account details.", icon: UsersRound },
};

export function AdminPortal({ initialTab = "Calendar" }: { initialTab?: string }) {
  const [loading, setLoading] = useState(true);
  const [bootError, setBootError] = useState("");
  const [dbConfigured, setDbConfigured] = useState(true);
  const [initialized, setInitialized] = useState(true);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [stockists, setStockists] = useState<string[]>([]);
  const [employees, setEmployees] = useState<PortalUserSummary[]>([]);
  const [myDoctors, setMyDoctors] = useState<DoctorRecord[]>([]);
  const [newReportDate, setNewReportDate] = useState(todayIST());
  const [tab, setTab] = useState<string>(initialTab);

  const [loginId, setLoginId] = useState("");
  const [loginPw, setLoginPw] = useState("");
  const [setupName, setSetupName] = useState("Admin");
  const [authError, setAuthError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [toastMsg, setToastMsg] = useState("");
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastDayRef = useRef(todayIST());

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(""), 2200);
  }, []);

  const loadBootstrap = useCallback(async () => {
    try {
      const data = await apiFetch<BootstrapResponse>("/api/admin/bootstrap");
      setBootError("");
      setDbConfigured(data.dbConfigured);
      setInitialized(data.initialized);
      setUser(data.user);
      setProducts(data.products || []);
      setStockists(data.stockists || []);
      setEmployees(data.employees || []);
      setMyDoctors(data.doctors || []);
    } catch (err) {
      setBootError(err instanceof Error ? err.message : "Could not load portal.");
    } finally {
      setLoading(false);
    }
  }, []);

  const retryBootstrap = useCallback(async () => {
    setLoading(true);
    setBootError("");
    await loadBootstrap();
  }, [loadBootstrap]);

  useEffect(() => {
    // Bootstrap updates component state only after the network request settles.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadBootstrap();
  }, [loadBootstrap]);

  useEffect(() => {
    const id = setInterval(() => {
      const nowDay = todayIST();
      if (user && nowDay !== lastDayRef.current) {
        lastDayRef.current = nowDay;
        loadBootstrap();
      }
    }, 30000);
    return () => clearInterval(id);
  }, [user, loadBootstrap]);

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    setSubmitting(true);
    try {
      await apiFetch("/api/admin/setup", {
        method: "POST",
        body: JSON.stringify({
          id: loginId.trim(),
          name: setupName.trim() || loginId.trim(),
          password: loginPw,
        }),
      });
      setLoginPw("");
      await loadBootstrap();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Could not create admin.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    setSubmitting(true);
    try {
      await apiFetch("/api/admin/login", {
        method: "POST",
        body: JSON.stringify({ id: loginId.trim(), password: loginPw }),
      });
      setLoginPw("");
      setTab(initialTab);
      await loadBootstrap();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Wrong ID or password.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = async () => {
    await apiFetch("/api/admin/logout", { method: "POST" }).catch(() => null);
    setUser(null);
    setEmployees([]);
    setMyDoctors([]);
    setTab("Calendar");
  };

  const tabs: string[] = user?.role === "admin" ? [...ADMIN_TABS] : [...MR_TABS];
  const activeTab = tabs.includes(tab) ? tab : tabs[0];
  const activeDetails = TAB_DETAILS[activeTab];
  const initials = user?.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  const selectTab = (nextTab: string) => {
    setTab(nextTab);
  };

  return (
    <div className="min-h-screen bg-[#f4f6fa] text-[#202b46] dark:bg-[#0f1426] dark:text-[#e8ecf8]">
      {!user ? (
        <div className="min-h-screen lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(420px,0.9fr)]">
          <section className="relative hidden min-h-screen overflow-hidden bg-[#172755] p-12 text-white lg:flex lg:flex-col lg:justify-between xl:p-16">
            <div className="absolute -right-32 -top-32 h-[440px] w-[440px] rounded-full border border-white/10" />
            <div className="absolute -right-12 -top-12 h-[280px] w-[280px] rounded-full border border-white/10" />
            <div className="relative z-10 inline-flex w-fit rounded-2xl bg-white px-4 py-2">
              <Image src="/images/logo.png" alt="Medjura Lifecare" width={166} height={68} className="h-14 w-auto object-contain" priority />
            </div>
            <div className="relative z-10 max-w-xl">
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white/85">
                <ShieldCheck size={15} /> Secure team workspace
              </div>
              <h1 className="!mb-4 !text-4xl !leading-tight !tracking-tight text-white xl:!text-5xl">
                Field work, clearly in view.
              </h1>
              <p className="max-w-lg text-base leading-7 text-white/70">
                One workspace for daily reporting, territory coverage, stock movement, and team administration.
              </p>
              <div className="mt-9 grid max-w-lg grid-cols-3 gap-3">
                {[
                  ["01", "Report"],
                  ["02", "Review"],
                  ["03", "Manage"],
                ].map(([number, label]) => (
                  <div key={number} className="rounded-xl border border-white/15 bg-white/[0.06] p-3">
                    <span className="block text-xs font-bold text-[#9bd764]">{number}</span>
                    <span className="mt-1 block text-sm font-medium text-white/85">{label}</span>
                  </div>
                ))}
              </div>
            </div>
            <p className="relative z-10 text-xs text-white/45">Medjura Lifecare · MR Reporting Portal</p>
          </section>

          <main className="flex min-h-screen flex-col items-center justify-center px-4 py-10 sm:px-8">
            <div className="mb-6 inline-flex rounded-xl border border-[#e4e9f2] bg-white px-3 py-1.5 shadow-sm lg:hidden">
              <Image src="/images/logo.png" alt="Medjura Lifecare" width={140} height={58} className="h-12 w-auto object-contain" priority />
            </div>
            <div className="w-full max-w-[460px]">
              <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-[#71809a]">
                Medjura Lifecare <span className="px-1 text-[#c4cbd7]">/</span> Secure portal
              </p>
              {loading ? (
                <PortalCard>
                  <div className="flex items-center gap-3 py-3 text-sm text-[#66708f]">
                    <span className="h-5 w-5 animate-spin rounded-full border-2 border-[#d7dfec] border-t-[#1d2c68]" />
                    Connecting to your workspace…
                  </div>
                </PortalCard>
              ) : bootError ? (
                <PortalCard>
                  <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-[#fff0ee] text-[#c2392f]">
                    <Activity size={20} />
                  </div>
                  <PortalHeading>Connection issue</PortalHeading>
                  <p className="mb-4 text-sm leading-6 text-[#66708f] dark:text-[#98a2c4]">{bootError}</p>
                  <button type="button" onClick={retryBootstrap} className="rounded-xl bg-[#1d2c68] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#263a80]">
                    Retry connection
                  </button>
                </PortalCard>
              ) : !dbConfigured ? (
                <PortalCard>
                  <PortalHeading>Connect your database</PortalHeading>
                  <p className="text-sm leading-6 text-[#66708f] dark:text-[#98a2c4]">
                    Configure <code className="rounded bg-[#f1f4f9] px-1.5 py-0.5 font-mono text-xs dark:bg-[#0f1426]">DATABASE_URL</code> and <code className="rounded bg-[#f1f4f9] px-1.5 py-0.5 font-mono text-xs dark:bg-[#0f1426]">AUTH_SECRET</code> in your environment, then restart the app. Tables and default catalog data are created on first connection.
                  </p>
                </PortalCard>
              ) : !initialized ? (
                <PortalCard>
                  <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-[#edf6e6] text-[#4c8b27]">
                    <ShieldCheck size={20} />
                  </div>
                  <PortalHeading>Set up your admin account</PortalHeading>
                  <p className="mb-5 text-sm leading-6 text-[#66708f] dark:text-[#98a2c4]">
                    Create the first admin login to manage reports, doctors, and team access.
                  </p>
                  <form onSubmit={handleSetup} className="space-y-4">
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#56627a]">Admin name</label>
                      <input value={setupName} onChange={(e) => setSetupName(e.target.value)} className="w-full rounded-xl border border-[#dfe5ef] bg-[#f8f9fc] px-3.5 py-3 text-sm outline-none transition focus:border-[#536db0] focus:ring-4 focus:ring-[#1d2c68]/10" />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#56627a]">Login ID</label>
                      <input value={loginId} onChange={(e) => setLoginId(e.target.value)} autoComplete="username" autoCapitalize="none" className="w-full rounded-xl border border-[#dfe5ef] bg-[#f8f9fc] px-3.5 py-3 text-sm outline-none transition focus:border-[#536db0] focus:ring-4 focus:ring-[#1d2c68]/10" />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#56627a]">Password</label>
                      <input type="password" value={loginPw} onChange={(e) => setLoginPw(e.target.value)} autoComplete="new-password" className="w-full rounded-xl border border-[#dfe5ef] bg-[#f8f9fc] px-3.5 py-3 text-sm outline-none transition focus:border-[#536db0] focus:ring-4 focus:ring-[#1d2c68]/10" />
                    </div>
                    {authError && <p className="text-sm text-[#c2392f]">{authError}</p>}
                    <button type="submit" disabled={submitting} className="w-full rounded-xl bg-[#1d2c68] px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#263a80] disabled:opacity-60">
                      {submitting ? "Creating account…" : "Create admin account"}
                    </button>
                  </form>
                </PortalCard>
              ) : (
                <PortalCard>
                  <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-[#edf1fb] text-[#1d2c68]">
                    <ShieldCheck size={20} />
                  </div>
                  <PortalHeading>Welcome back</PortalHeading>
                  <p className="mb-5 text-sm text-[#66708f] dark:text-[#98a2c4]">Sign in to continue to the reporting workspace.</p>
                  <form onSubmit={handleLogin} className="space-y-4">
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#56627a]">User ID</label>
                      <input value={loginId} onChange={(e) => setLoginId(e.target.value)} autoComplete="username" autoCapitalize="none" className="w-full rounded-xl border border-[#dfe5ef] bg-[#f8f9fc] px-3.5 py-3 text-sm outline-none transition focus:border-[#536db0] focus:ring-4 focus:ring-[#1d2c68]/10" />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#56627a]">Password</label>
                      <input type="password" value={loginPw} onChange={(e) => setLoginPw(e.target.value)} autoComplete="current-password" className="w-full rounded-xl border border-[#dfe5ef] bg-[#f8f9fc] px-3.5 py-3 text-sm outline-none transition focus:border-[#536db0] focus:ring-4 focus:ring-[#1d2c68]/10" />
                    </div>
                    {authError && <p className="text-sm text-[#c2392f]">{authError}</p>}
                    <button type="submit" disabled={submitting} className="w-full rounded-xl bg-[#1d2c68] px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#263a80] disabled:opacity-60">
                      {submitting ? "Signing in…" : "Sign in"}
                    </button>
                  </form>
                </PortalCard>
              )}
              <p className="mt-5 text-center text-xs text-[#8993a5]">Authorized personnel only · Medjura Lifecare</p>
            </div>
          </main>
        </div>
      ) : (
        <div className="min-h-screen">
          <aside className="fixed inset-y-0 left-0 z-30 hidden w-[258px] flex-col bg-[#172755] text-white lg:flex print:hidden">
            <div className="px-5 pb-5 pt-6">
              <div className="inline-flex rounded-xl bg-white px-2.5 py-1.5">
                <Image src="/images/logo.png" alt="Medjura Lifecare" width={132} height={54} className="h-11 w-auto object-contain" priority />
              </div>
              <div className="mt-5 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-white/55">
                <span className="h-1.5 w-1.5 rounded-full bg-[#9bd764]" /> Reporting workspace
              </div>
            </div>

            <div className="px-5 pb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-white/40">Workspace</div>
            <nav aria-label="Admin navigation" className="flex-1 space-y-1 px-3">
              {tabs.map((item) => {
                const Icon = TAB_DETAILS[item].icon;
                const isActive = activeTab === item;
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => selectTab(item)}
                    aria-current={isActive ? "page" : undefined}
                    className={`group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition ${
                      isActive
                        ? "border-l-4 border-[#e0587a] bg-white text-[#1d2c68] shadow-sm"
                        : "border-l-4 border-transparent text-white/70 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <Icon size={18} strokeWidth={1.8} />
                    <span className="flex-1">{item}</span>
                    {isActive && <ChevronRight size={15} />}
                  </button>
                );
              })}
            </nav>

            <div className="border-t border-white/10 p-4">
              <div className="mb-3 flex items-center gap-3 rounded-xl bg-white/[0.07] p-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e890a8] text-xs font-bold text-[#172755]">{initials}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{user.name}</span>
                  <span className="block text-xs capitalize text-white/55">{user.role === "admin" ? "Administrator" : "Field representative"}</span>
                </span>
              </div>
              <button type="button" onClick={handleLogout} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-white/65 transition hover:bg-white/10 hover:text-white">
                <LogOut size={17} /> Sign out
              </button>
            </div>
          </aside>

          <div className="lg:pl-[258px]">
            <header className="sticky top-0 z-20 border-b border-[#e5eaf2] bg-white/95 backdrop-blur dark:border-[#2a3358] dark:bg-[#111a31]/95 print:hidden">
              <div className="flex min-h-[72px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-9">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="inline-flex rounded-lg bg-white p-1 lg:hidden">
                    <Image src="/images/logo.png" alt="Medjura Lifecare" width={82} height={34} className="h-8 w-auto object-contain" />
                  </div>
                  <div className="min-w-0">
                    <p className="hidden text-[11px] font-semibold uppercase tracking-[0.15em] text-[#8792a6] sm:block">
                      Medjura Lifecare <span className="px-1 text-[#c7ced9]">/</span> {user.role === "admin" ? "Admin workspace" : "Field workspace"}
                    </p>
                    <h1 className="!m-0 !truncate !text-lg !font-bold !leading-tight text-[#1d2c68] dark:text-white sm:!mt-1 sm:!text-xl">{activeTab}</h1>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2 sm:gap-4">
                  <span className="hidden text-right sm:block">
                    <span className="block text-xs font-semibold text-[#34415a] dark:text-white">{formatLongDate(todayIST())}</span>
                    <span className="mt-0.5 block text-[11px] text-[#8792a6]">Local workspace</span>
                  </span>
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#fce7ee] text-sm font-bold text-[#9b3655] dark:bg-[#47283a] dark:text-[#f3a9bf]">{initials}</span>
                  <button type="button" onClick={handleLogout} aria-label="Sign out" className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#e4e9f2] text-[#66708f] transition hover:border-[#d3dbea] hover:bg-[#f5f7fb] dark:border-[#2a3358] dark:text-[#aab4cf] lg:hidden">
                    <LogOut size={17} />
                  </button>
                </div>
              </div>
              <nav aria-label="Mobile navigation" className="flex gap-2 overflow-x-auto overscroll-x-contain px-4 pb-3 [scrollbar-width:thin] lg:hidden">
                {tabs.map((item) => {
                  const Icon = TAB_DETAILS[item].icon;
                  return (
                    <button key={item} type="button" onClick={() => selectTab(item)} aria-current={activeTab === item ? "page" : undefined} className={`flex shrink-0 items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                      activeTab === item
                        ? "border-[#e0587a] bg-[#e0587a] text-white"
                        : "border-[#e4e9f2] bg-white text-[#68758c] dark:border-[#2a3358] dark:bg-[#171e38] dark:text-[#aab4cf]"
                    }`}>
                      <Icon size={15} /> {item}
                    </button>
                  );
                })}
              </nav>
            </header>

            <main className="mx-auto max-w-[1440px] px-3 pb-8 pt-4 sm:px-6 sm:pb-12 sm:pt-6 lg:px-9 lg:pt-8 print:!mx-0 print:!max-w-none print:!px-0 print:!py-0">
              <div className="mb-4 flex flex-wrap items-end justify-between gap-3 sm:mb-6 print:hidden">
                <div>
                  <p className="mb-1 flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em] text-[#8390a5]"><LayoutDashboard size={13} /> Workspace overview</p>
                  <h2 className="!m-0 !text-[1.65rem] !font-bold !leading-tight !tracking-tight text-[#1d2c68] dark:text-white">{activeTab}</h2>
                  <p className="mt-2 text-sm text-[#78849a] dark:text-[#aab4cf]">{activeDetails.description}</p>
                </div>
                <div className="hidden items-center gap-2 rounded-full border border-[#e3e8f0] bg-white px-3 py-1.5 text-xs font-medium text-[#71809a] shadow-sm sm:flex dark:border-[#2a3358] dark:bg-[#171e38] dark:text-[#aab4cf]">
                  <span className="h-2 w-2 rounded-full bg-[#72bd43]" />
                  {user.role === "admin" ? "Admin access" : "Team member"}
                </div>
              </div>

              {loading ? (
                <PortalCard>
                  <div className="flex items-center gap-3 py-2 text-sm text-[#66708f]">
                    <span className="h-5 w-5 animate-spin rounded-full border-2 border-[#d7dfec] border-t-[#1d2c68]" />
                    Loading workspace…
                  </div>
                </PortalCard>
              ) : bootError ? (
                <PortalCard>
                  <PortalHeading>Connection issue</PortalHeading>
                  <p className="mb-4 text-sm text-[#c2392f]">{bootError}</p>
                  <button type="button" onClick={retryBootstrap} className="rounded-xl bg-[#1d2c68] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#263a80]">Retry connection</button>
                </PortalCard>
              ) : (
                <>
                  {activeTab === "Calendar" && (
                    <CalendarTab
                      user={user}
                      employees={employees}
                      myDoctors={myDoctors}
                      onGoNewReport={(date) => {
                        setNewReportDate(date);
                        setTab("New report");
                      }}
                      onToast={showToast}
                    />
                  )}
                  {activeTab === "New report" && (
                    <NewReportTab
                      doctors={myDoctors}
                      initialDate={newReportDate}
                      onToast={showToast}
                    />
                  )}
                  {(activeTab === "Reports" || activeTab === "My reports") && <ReportsTab user={user} employees={employees} onToast={showToast} />}
                  {activeTab === "Coverage" && <CoverageTab user={user} employees={employees} onToast={showToast} />}
                  {activeTab === "Stock & Sales" && (
                    <StockSalesTab
                      user={user}
                      products={products}
                      stockists={stockists}
                      onCatalogUpdated={(nextProds, nextParties) => {
                        setProducts(nextProds);
                        setStockists(nextParties);
                      }}
                      onToast={showToast}
                    />
                  )}
                  {activeTab === "Expenses" && (
                    <ExpenseStatement user={user} employees={employees} onToast={showToast} />
                  )}
                  {activeTab === "Doctors" && user.role === "admin" && <DoctorsTab employees={employees} onToast={showToast} />}
                  {activeTab === "Users" && user.role === "admin" && (
                    <UsersTab
                      currentUser={user}
                      users={employees}
                      onUsersUpdated={(nextUsers) => setEmployees(nextUsers)}
                      onCurrentUserUpdated={(nextMe) => setUser(nextMe)}
                      onToast={showToast}
                    />
                  )}
                </>
              )}
            </main>
          </div>
        </div>
      )}

      <div
        role="status"
        className={`fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full bg-[#1d2c68] px-4 py-2.5 text-sm font-medium text-white shadow-lg transition-opacity pointer-events-none ${
          toastMsg ? "opacity-100" : "opacity-0"
        }`}
      >
        {toastMsg}
      </div>
    </div>
  );
}
