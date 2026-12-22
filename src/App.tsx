import { useEffect, useState } from "react";
import { ChevronLeft, WifiOff } from "lucide-react";
import { StoreProvider, useAppStore } from "./store/StoreContext";
import type { Transaction, PlannedExpense } from "./types";
import { AddPlannedScreen } from "./components/AddPlannedScreen";
import { AddTransactionScreen } from "./components/AddTransactionScreen";
import { AnalyticsScreen } from "./components/AnalyticsScreen";
import { BottomNavigation, type WalletTab } from "./components/BottomNavigation";
import { DebtsScreen } from "./components/DebtsScreen";
import { PlansScreen } from "./components/PlansScreen";
import { HomeScreen } from "./components/HomeScreen";
import { SettingsScreen } from "./components/SettingsScreen";

type Overlay = null | "add" | "edit" | "planned";

function AppShell() {
  const { settings, plannedExpenses } = useAppStore();
  const [tab, setTab] = useState<WalletTab>("home");
  const [plansView, setPlansView] = useState<"month" | "all">("all");
  const [openAnalyticsHistory, setOpenAnalyticsHistory] = useState(false);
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

  const openTab = (next: WalletTab, showHistory = false) => {
    if (next === tab) return;
    if (next === "plans") setPlansView("all");
    setOpenAnalyticsHistory(showHistory);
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
          {(tab === "plans" || tab === "debts") ? (
            <button type="button" aria-label="Назад на главную" onClick={() => openTab("home")} className="press flex min-h-10 items-center gap-1.5 text-sm font-bold text-accent-ink">
              <ChevronLeft size={21} /> Главная
            </button>
          ) : <div className="flex items-center gap-2.5">
            <span className="glow-accent flex h-9 w-9 items-center justify-center rounded-2xl bg-accent text-on-accent">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 12V7H5a2 2 0 0 1 0-4h14v4" />
                <path d="M3 5v14a2 2 0 0 0 2 2h16v-5" />
                <path d="M18 12a2 2 0 0 0 0 4h4v-4Z" />
              </svg>
            </span>
            <p className="font-display text-[13px] font-semibold tracking-[0.28em] uppercase">
              Кошелёк
            </p>
          </div>}
          {!online && (
            <span className="animate-pop flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent-soft px-2.5 py-1 text-[11px] font-bold text-accent-ink">
              <WifiOff size={12} />
              Офлайн
            </span>
          )}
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
            onAddPlanned={openNewPlan}
            onEditPlanned={openEditPlan}
          />
        )}
        {tab === "plans" && <PlansScreen initialView={plansView} onAddPlanned={openNewPlan} onEditPlanned={openEditPlan} />}
        {tab === "analytics" && (
          <AnalyticsScreen onEdit={openEdit} initialView={openAnalyticsHistory ? "history" : "overview"} />
        )}
        {tab === "debts" && <DebtsScreen embedded onClose={() => openTab("home")} />}
        {tab === "settings" && <SettingsScreen embedded onClose={() => openTab("home")} />}
      </main>

      <BottomNavigation tab={tab === "debts" ? "home" : tab} onTab={openTab} onNewTransaction={openNewTransaction} />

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
