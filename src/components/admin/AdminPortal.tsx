"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { apiFetch } from "@/lib/portal-client";
import {
  todayIST,
  type DoctorRecord,
  type PortalUserSummary,
  type ProductItem,
  type SessionUser,
} from "@/lib/portal-constants";
import { CalendarTab } from "./CalendarTab";
import { CoverageTab } from "./CoverageTab";
import { DoctorsTab } from "./DoctorsTab";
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

const ADMIN_TABS = ["Calendar", "Reports", "Coverage", "Stock & Sales", "Doctors", "Users"] as const;
const MR_TABS = ["Calendar", "New report", "My reports", "Coverage", "Stock & Sales"] as const;

export function AdminPortal() {
  const [loading, setLoading] = useState(true);
  const [bootError, setBootError] = useState("");
  const [dbConfigured, setDbConfigured] = useState(true);
  const [initialized, setInitialized] = useState(true);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [stockists, setStockists] = useState<string[]>([]);
  const [employees, setEmployees] = useState<PortalUserSummary[]>([]);
  const [myDoctors, setMyDoctors] = useState<DoctorRecord[]>([]);
  const [tab, setTab] = useState<string>("Calendar");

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
    setLoading(true);
    setBootError("");
    try {
      const data = await apiFetch<BootstrapResponse>("/api/admin/bootstrap");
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

  useEffect(() => {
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
      setTab("Calendar");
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

  return (
    <>
      <header className="bg-[#2f3e7e] text-white px-3.5 py-2.5 flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="inline-flex bg-white rounded-xl px-2 py-0.5 shrink-0">
            <Image
              src="/images/logo.png"
              alt="Medjura Lifecare"
              width={96}
              height={40}
              className="h-10 w-auto object-contain"
              priority
            />
          </span>
          <div className="min-w-0">
            <h1 className="!text-[1.1rem] !leading-tight font-bold m-0 truncate">
              MR Reporting
            </h1>
            <small className="block opacity-85 text-xs truncate">
              {user
                ? `${user.name} · ${user.role === "admin" ? "Admin" : "MR"} · PostgreSQL`
                : "Medjura Lifecare"}
            </small>
          </div>
        </div>
        {user && (
          <button
            type="button"
            onClick={handleLogout}
            className="bg-white/15 border border-white/55 text-white rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap hover:bg-white/25"
          >
            Log out
          </button>
        )}
      </header>
      <div className="h-1 bg-gradient-to-r from-[#8dc63f] via-[#4a9fd4] to-[#f4a6b0]" />

      {user && (
        <nav className="flex gap-1.5 max-w-[900px] mx-auto px-3 pt-3 overflow-x-auto">
          {tabs.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`flex-1 whitespace-nowrap py-2 px-3.5 rounded-full border text-sm font-semibold cursor-pointer ${
                activeTab === t
                  ? "bg-[#2f3e7e] border-[#2f3e7e] text-white"
                  : "bg-white dark:bg-[#171e38] border-[#dde3f0] dark:border-[#2a3358] text-[#66708f] dark:text-[#98a2c4]"
              }`}
            >
              {t}
            </button>
          ))}
        </nav>
      )}

      <main className="max-w-[900px] mx-auto px-3 pt-3.5 pb-12">
        {loading ? (
          <p className="text-sm text-[#66708f] py-4">Loading…</p>
        ) : bootError ? (
          <PortalCard>
            <PortalHeading>Connection Error</PortalHeading>
            <p className="text-sm text-[#c2392f] mb-3">{bootError}</p>
            <button
              type="button"
              onClick={loadBootstrap}
              className="px-4 py-2 rounded-[10px] bg-[#2f3e7e] text-white font-bold text-sm cursor-pointer"
            >
              Retry
            </button>
          </PortalCard>
        ) : !dbConfigured ? (
          <PortalCard>
            <PortalHeading>Connect PostgreSQL Database</PortalHeading>
            <p className="text-sm text-[#66708f] dark:text-[#98a2c4] leading-relaxed">
              Add your PostgreSQL connection string as{" "}
              <code className="px-1.5 py-0.5 rounded bg-[#f3f6fb] dark:bg-[#0f1426] font-mono text-xs">
                DATABASE_URL
              </code>{" "}
              (and a random{" "}
              <code className="px-1.5 py-0.5 rounded bg-[#f3f6fb] dark:bg-[#0f1426] font-mono text-xs">
                AUTH_SECRET
              </code>
              ) in your Vercel Project Settings → Environment Variables, then redeploy.
              Tables and default products/stockists will be created automatically on first
              load.
            </p>
          </PortalCard>
        ) : !initialized ? (
          <>
            <div className="flex justify-center mt-2 mb-4">
              <span className="inline-flex bg-white rounded-xl px-4 py-2 border border-[#dde3f0]">
                <Image
                  src="/images/logo.png"
                  alt="Medjura Lifecare"
                  width={220}
                  height={92}
                  className="h-20 w-auto object-contain"
                />
              </span>
            </div>
            <PortalCard>
              <PortalHeading>Set up admin account</PortalHeading>
              <p className="text-xs text-[#66708f] dark:text-[#98a2c4] mb-3">
                One admin sees all reports, manages doctors, and creates separate user logins.
              </p>
              <form onSubmit={handleSetup}>
                <label className="block font-semibold text-xs text-[#66708f] mb-1">
                  Admin Name
                </label>
                <input
                  value={setupName}
                  onChange={(e) => setSetupName(e.target.value)}
                  className="w-full px-3 py-2.5 border border-[#dde3f0] dark:border-[#2a3358] rounded-[10px] bg-[#f3f6fb] dark:bg-[#0f1426] text-sm"
                />
                <label className="block font-semibold text-xs text-[#66708f] mt-3 mb-1">
                  Admin Login ID
                </label>
                <input
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  autoComplete="username"
                  autoCapitalize="none"
                  className="w-full px-3 py-2.5 border border-[#dde3f0] dark:border-[#2a3358] rounded-[10px] bg-[#f3f6fb] dark:bg-[#0f1426] text-sm"
                />
                <label className="block font-semibold text-xs text-[#66708f] mt-3 mb-1">
                  Password
                </label>
                <input
                  type="password"
                  value={loginPw}
                  onChange={(e) => setLoginPw(e.target.value)}
                  autoComplete="new-password"
                  className="w-full px-3 py-2.5 border border-[#dde3f0] dark:border-[#2a3358] rounded-[10px] bg-[#f3f6fb] dark:bg-[#0f1426] text-sm"
                />
                {authError && <div className="text-sm text-[#c2392f] mt-2">{authError}</div>}
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full mt-3 py-3 px-4 rounded-[10px] bg-[#2f3e7e] text-white font-bold text-sm cursor-pointer disabled:opacity-60"
                >
                  {submitting ? "Creating..." : "Create admin"}
                </button>
              </form>
            </PortalCard>
          </>
        ) : !user ? (
          <>
            <div className="flex justify-center mt-2 mb-4">
              <span className="inline-flex bg-white rounded-xl px-4 py-2 border border-[#dde3f0]">
                <Image
                  src="/images/logo.png"
                  alt="Medjura Lifecare"
                  width={220}
                  height={92}
                  className="h-20 w-auto object-contain"
                />
              </span>
            </div>
            <PortalCard>
              <PortalHeading>Log in</PortalHeading>
              <form onSubmit={handleLogin}>
                <label className="block font-semibold text-xs text-[#66708f] mb-1">
                  User ID
                </label>
                <input
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  autoComplete="username"
                  autoCapitalize="none"
                  className="w-full px-3 py-2.5 border border-[#dde3f0] dark:border-[#2a3358] rounded-[10px] bg-[#f3f6fb] dark:bg-[#0f1426] text-sm"
                />
                <label className="block font-semibold text-xs text-[#66708f] mt-3 mb-1">
                  Password
                </label>
                <input
                  type="password"
                  value={loginPw}
                  onChange={(e) => setLoginPw(e.target.value)}
                  autoComplete="current-password"
                  className="w-full px-3 py-2.5 border border-[#dde3f0] dark:border-[#2a3358] rounded-[10px] bg-[#f3f6fb] dark:bg-[#0f1426] text-sm"
                />
                {authError && <div className="text-sm text-[#c2392f] mt-2">{authError}</div>}
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full mt-3 py-3 px-4 rounded-[10px] bg-[#2f3e7e] text-white font-bold text-sm cursor-pointer disabled:opacity-60"
                >
                  {submitting ? "Signing in..." : "Log in"}
                </button>
              </form>
            </PortalCard>
          </>
        ) : (
          <>
            {activeTab === "Calendar" && (
              <CalendarTab
                user={user}
                employees={employees}
                myDoctors={myDoctors}
                onGoNewReport={() => setTab("New report")}
                onToast={showToast}
              />
            )}
            {activeTab === "New report" && (
              <NewReportTab doctors={myDoctors} onToast={showToast} />
            )}
            {(activeTab === "Reports" || activeTab === "My reports") && (
              <ReportsTab user={user} employees={employees} onToast={showToast} />
            )}
            {activeTab === "Coverage" && (
              <CoverageTab user={user} employees={employees} onToast={showToast} />
            )}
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
            {activeTab === "Doctors" && user.role === "admin" && (
              <DoctorsTab employees={employees} onToast={showToast} />
            )}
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

      <div
        role="status"
        className={`fixed left-1/2 bottom-5 -translate-x-1/2 bg-[#1f2a4d] text-white px-4 py-2 rounded-full text-sm transition-opacity pointer-events-none z-50 ${
          toastMsg ? "opacity-100" : "opacity-0"
        }`}
      >
        {toastMsg}
      </div>
    </>
  );
}
