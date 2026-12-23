import { useEffect, useState } from "react";
import { House, Plus, Settings, WifiOff } from "lucide-react";
import { StoreProvider, useAppStore } from "./store/StoreContext";
import type { Transaction, PlannedExpense } from "./types";
import { AddPlannedScreen } from "./components/AddPlannedScreen";
import { AddTransactionScreen } from "./components/AddTransactionScreen";
import { AnalyticsScreen, type AnalyticsMode } from "./components/AnalyticsScreen";
import { DebtsScreen } from "./components/DebtsScreen";
import { PlansScreen } from "./components/PlansScreen";
import { HomeScreen } from "./components/HomeScreen";
import { SettingsScreen } from "./components/SettingsScreen";

type WalletScreen = "home" | "plans" | "debts" | "analytics" | "settings";
type Overlay = null | "add" | "edit" | "planned";

function AppShell() {
  const { settings, plannedExpenses } = useAppStore();
  const [tab, setTab] = useState<WalletScreen>("home");
  const [plansView, setPlansView] = useState<"month" | "all">("all");
  const [openAnalyticsHistory, setOpenAnalyticsHistory] = useState(false);
  const [analyticsMode, setAnalyticsMode] = useState<AnalyticsMode>("all");
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [editingPlan, setEditingPlan] = useState<{ plan: PlannedExpense; cycle: string } | null>(null);
  const [online, setOnline] = useState<boolean>(navigator.onLine);

  // тема: классы .dark/.light, цвет статус-бара и фон за safe-area
  useEffect(() => {
    const dark = settings.theme === "dark";
    document.documentElement.classList.toggle("dark", dark);
    document.documentElement.classList.toggle("light", !dark);
    const meta = document.getElementById("meta-theme-color");
    meta?.setAttribute("content", dark ? "#0b0c10" : "#eceee8");
    document.body.style.backgroundColor = dark ? "#0b0c10" : "#eceee8";
    document.documentElement.style.backgroundColor = dark ? "#0b0c10" : "#eceee8";
  }, [settings.theme]);

  useEffect(() => {
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  const openTab = (next: WalletScreen, showHistory = false, mode: AnalyticsMode = "all") => {
    if (next === tab) return;
    if (next === "plans") setPlansView("all");
    setOpenAnalyticsHistory(showHistory);
    if (next === "analytics") setAnalyticsMode(mode);
    setTab(next);
    window.scrollTo(0, 0);
  };

  const openPlans = (view: "month" | "all") => { setPlansView(view); setTab("plans"); window.scrollTo(0, 0); };
  const openNewPlan = () => { setEditingPlan(null); setOverlay("planned"); };
  const openEditPlan = (id: string, cycle: string) => {
    const plan = plannedExpenses.find(item => item.id === id);
    if (plan) { setEditingPlan({ plan, cycle }); setOverlay("planned"); }
  };

  const openNewTransaction = () => setOverlay("add");

  const openEdit = (tx: Transaction) => {
    setEditingTx(tx);
    setOverlay("edit");
  };

  return (
    <div className="relative mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-bg">
      {/* Одна подложка на весь экран: свечение начинается у верхнего края. */}
      <div
        className="pointer-events-none fixed inset-0 overflow-hidden"
        data-wallet-ambient
        aria-hidden
        style={{
          backgroundImage:
            "radial-gradient(ellipse 290px 330px at 12% 0%, var(--orb-1) 0%, transparent 100%), radial-gradient(ellipse 270px 300px at 100% 42%, var(--orb-2) 0%, transparent 100%)",
        }}
      />

      {/* У верхней панели плавный нижний край, фон не обрывается полосой. */}
      <header className="sticky top-0 z-30 pt-safe">
        <div aria-hidden data-wallet-header-scrim
          className="pointer-events-none absolute inset-0 bg-bg/35 backdrop-blur-xl"
          style={{
            maskImage: "linear-gradient(to bottom, black 0%, black 45%, transparent 100%)",
            WebkitMaskImage: "linear-gradient(to bottom, black 0%, black 45%, transparent 100%)",
          }}
        />
        <div className="relative flex items-center justify-between px-5 pb-2.5">
          <button type="button" aria-label="Кошелёк: на главную"
            onClick={() => { if (tab === "home") window.scrollTo(0, 0); else openTab("home"); }}
            className="press flex items-center gap-2.5 rounded-2xl text-left focus-visible:outline-2 focus-visible:outline-accent">
            <span className="glow-accent flex h-9 w-9 items-center justify-center rounded-2xl bg-accent text-on-accent">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 12V7H5a2 2 0 0 1 0-4h14v4" />
                <path d="M3 5v14a2 2 0 0 0 2 2h16v-5" />
                <path d="M18 12a2 2 0 0 0 0 4h4v-4Z" />
              </svg>
            </span>
            <span className="font-display text-[13px] font-semibold tracking-[0.28em] uppercase">
              Кошелёк
            </span>
          </button>
          <div className="flex items-center gap-2">
          {!online && (
            <span className="animate-pop flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent-soft px-2.5 py-1 text-[11px] font-bold text-accent-ink">
              <WifiOff size={12} />
              Офлайн
            </span>
          )}
          {tab === "home" && <button type="button" onClick={() => openTab("settings")} aria-label="Настройки"
            className="press flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line bg-surface/75 text-muted">
            <Settings size={22} strokeWidth={2} />
          </button>}
          {tab === "analytics" && <span className="text-sm font-bold text-muted">Аналитика</span>}
          </div>
        </div>
      </header>

      <main
        id="wallet-content"
        className={`relative z-10 flex-1 pt-2 pb-[calc(9rem+env(safe-area-inset-bottom))] ${tab === "settings" ? "" : "px-5"}`}
      >
        {tab === "home" && (
          <HomeScreen
            onEdit={openEdit}
            onOpenPlans={openPlans}
            onOpenDebts={() => openTab("debts")}
            onOpenHistory={() => openTab("analytics", true)}
            onOpenAnalytics={(mode) => openTab("analytics", false, mode)}
            onAddPlanned={openNewPlan}
            onEditPlanned={openEditPlan}
          />
        )}
        {tab === "plans" && <PlansScreen initialView={plansView} onAddPlanned={openNewPlan} onEditPlanned={openEditPlan} />}
        {tab === "analytics" && (
          <AnalyticsScreen onEdit={openEdit} initialView={openAnalyticsHistory ? "history" : "overview"} initialMode={analyticsMode} />
        )}
        {tab === "debts" && <DebtsScreen embedded onClose={() => openTab("home")} />}
        {tab === "settings" && <SettingsScreen embedded onClose={() => openTab("home")} />}
      </main>

      {!overlay && <button type="button" onClick={tab === "home" ? openNewTransaction : () => openTab("home")}
        aria-label={tab === "home" ? "Добавить операцию" : "Назад на главную"}
        aria-haspopup={tab === "home" ? "dialog" : undefined}
        className="press fixed z-40 flex h-[58px] w-[58px] items-center justify-center rounded-full border border-line/80 bg-surface/75 text-accent-ink backdrop-blur-xl backdrop-saturate-150 focus-visible:outline-2 focus-visible:outline-accent"
        style={{
          right: "calc(max(0px, (100vw - 430px) / 2) + max(4.25rem, calc(env(safe-area-inset-bottom) + 1.25rem), calc(env(safe-area-inset-right) + 1.25rem)))",
          bottom: "max(4.25rem, calc(env(safe-area-inset-bottom) + 1.25rem), calc(env(safe-area-inset-right) + 1.25rem))",
          boxShadow: "0 8px 25px -3px color-mix(in srgb, var(--accent) 56%, transparent), 0 0 16px 1px color-mix(in srgb, var(--accent) 30%, transparent), 0 4px 12px rgba(0,0,0,0.09)" + (settings.theme === "dark" ? "" : ", inset 0 1px 0 rgba(255,255,255,0.35)"),
        }}>
        {tab === "home" ? <Plus size={29} strokeWidth={2.8} aria-hidden="true" /> : <House size={27} strokeWidth={2.4} aria-hidden="true" />}
      </button>}

      {/* overlays */}
      {overlay === "add" && <AddTransactionScreen onClose={() => setOverlay(null)} />}
      {overlay === "edit" && editingTx && (
        <AddTransactionScreen
          initial={editingTx}
          onClose={() => {
            setOverlay(null);
            setEditingTx(null);
          }}
        />
      )}
      {overlay === "planned" && (
        <AddPlannedScreen initial={editingPlan ?? undefined} onClose={() => {
          setOverlay(null);
          setEditingPlan(null);
        }} />
      )}
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <AppShell />
    </StoreProvider>
  );
}
