import { useEffect, useLayoutEffect, useState } from "react";
import { Settings, WifiOff } from "lucide-react";
import { StoreProvider, useAppStore } from "./store/StoreContext";
import type { Transaction, PlannedExpense } from "./types";
import { AddPlannedScreen } from "./components/AddPlannedScreen";
import { AddTransactionScreen } from "./components/AddTransactionScreen";
import { AnalyticsScreen, type AnalyticsMode } from "./components/AnalyticsScreen";
import { DebtsScreen } from "./components/DebtsScreen";
import { SavingsScreen } from "./components/SavingsScreen";
import { LoansScreen } from "./components/LoansScreen";
import { PlansScreen } from "./components/PlansScreen";
import { HomeScreen } from "./components/HomeScreen";
import { SettingsScreen } from "./components/SettingsScreen";
import { silkAccentTokens, readAccent, saveAccent } from "./utils/accent";
import { EdgeActionButton, EdgeActionPositionProvider } from "./components/EdgeActionButton";

type WalletScreen = "home" | "plans" | "savings" | "credits" | "debts" | "analytics" | "settings";
type Overlay = null | "add" | "edit" | "planned";

function AppShell() {
  const { settings, plannedExpenses } = useAppStore();
  const [accent, setAccent] = useState(readAccent);
  const [tab, setTab] = useState<WalletScreen>("home");
  const [newPlanKind,setNewPlanKind]=useState<"once"|"goal">("once");
  const [openAnalyticsHistory, setOpenAnalyticsHistory] = useState(false);
  const [analyticsMode, setAnalyticsMode] = useState<AnalyticsMode>("all");
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [editingPlan, setEditingPlan] = useState<{ plan: PlannedExpense; cycle: string } | null>(null);
  const [online, setOnline] = useState<boolean>(navigator.onLine);

  // тема: классы .dark/.light, цвет статус-бара и фон за safe-area
  useLayoutEffect(() => {
    const dark = settings.theme === "dark";
    document.documentElement.classList.toggle("dark", dark);
    document.documentElement.classList.toggle("light", !dark);
    const tokens = silkAccentTokens(accent,dark);
    for (const [name,value] of Object.entries(tokens)) document.documentElement.style.setProperty(name,value);
    const homeBg = dark ? "#14121b" : "#f5f4f7";
    const pageBg = tab === "home" ? homeBg : tokens["--bg"];
    document.getElementById("meta-theme-color")?.setAttribute("content",tab === "home" ? "#312859" : pageBg);
    document.body.style.backgroundColor = pageBg;
    document.documentElement.style.backgroundColor = pageBg;
  }, [settings.theme,accent,tab]);
  const changeAccent=(color:string|null)=>{setAccent(color);saveAccent(color);};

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
    setOpenAnalyticsHistory(showHistory);
    if (next === "analytics") setAnalyticsMode(mode);
    setTab(next);
    window.scrollTo(0, 0);
  };

  const openPlans = () => openTab("plans");
  const openNewPlan = () => { setNewPlanKind("once");setEditingPlan(null); setOverlay("planned"); };
  const openNewGoal = () => { setNewPlanKind("goal");setEditingPlan(null);setOverlay("planned"); };
  const openEditPlan = (id: string, cycle: string) => {
    const plan = plannedExpenses.find(item => item.id === id);
    if (plan) { setEditingPlan({ plan, cycle }); setOverlay("planned"); }
  };

  const openNewTransaction = () => setOverlay("add");
  const returnHome = () => {
    setOverlay(null);
    setEditingTx(null);
    setEditingPlan(null);
    openTab("home");
    window.scrollTo(0, 0);
  };

  const openEdit = (tx: Transaction) => {
    setEditingTx(tx);
    setOverlay("edit");
  };

  const header = (
    <header className={tab === "home" ? "wallet-silk-home-header relative z-10 pt-safe" : "sticky top-0 z-30 pt-safe"}>
        {tab !== "home" && <div aria-hidden data-wallet-header-scrim
          className="pointer-events-none absolute inset-0 bg-bg/35 backdrop-blur-xl"
          style={{
            maskImage: "linear-gradient(to bottom, black 0%, black 45%, transparent 100%)",
            WebkitMaskImage: "linear-gradient(to bottom, black 0%, black 45%, transparent 100%)",
          }}
        />}
        <div className="relative flex items-center justify-between px-5 pb-2.5">
          <button type="button" aria-label="Кошелёк: на главную"
            onClick={() => { if (tab === "home") window.scrollTo(0, 0); else openTab("home"); }}
            className="press flex items-center gap-2.5 rounded-2xl text-left focus-visible:outline-2 focus-visible:outline-accent">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-accent-ink">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 12V7H5a2 2 0 0 1 0-4h14v4" />
                <path d="M3 5v14a2 2 0 0 0 2 2h16v-5" />
                <path d="M18 12a2 2 0 0 0 0 4h4v-4Z" />
              </svg>
            </span>
            <span className="text-[22px] font-bold tracking-tight">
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
  );

  return (
    <div className={`relative mx-auto flex min-h-dvh w-full max-w-[430px] flex-col ${tab === "home" ? "wallet-silk-home-shell" : "bg-bg"}`}>
      {/* Одна подложка на весь экран: свечение начинается у верхнего края. */}
      {tab !== "home" && <div
        className="pointer-events-none fixed inset-0 overflow-hidden"
        data-wallet-ambient
        aria-hidden
        style={{
          backgroundImage:
            "radial-gradient(ellipse 290px 330px at 12% 0%, var(--orb-1) 0%, transparent 100%), radial-gradient(ellipse 270px 300px at 100% 42%, var(--orb-2) 0%, transparent 100%)",
        }}
      />}

      {tab !== "home" && header}

      <main
        id="wallet-content" data-wallet-screen={tab}
        className={`relative z-10 flex-1 pb-[calc(9rem+env(safe-area-inset-bottom))] ${tab === "home" ? "" : tab === "settings" ? "pt-2" : "pt-2 px-5"}`}
      >
        {tab === "home" && (
          <HomeScreen
            header={header}
            onEdit={openEdit}
            onOpenPlans={openPlans}
            onOpenDebts={() => openTab("debts")}
            onOpenSavings={() => openTab("savings")}
            onOpenCredits={() => openTab("credits")}
            onOpenHistory={() => openTab("analytics", true)}
            onOpenAnalytics={(mode) => openTab("analytics", false, mode)}
            onAddPlanned={openNewPlan}
            onEditPlanned={openEditPlan}
          />
        )}
        {tab === "plans" && <PlansScreen onAddPlanned={openNewPlan} onEditPlanned={openEditPlan} />}
        {tab === "savings" && <SavingsScreen onAddGoal={openNewGoal} onEditPlanned={openEditPlan} />}
        {tab === "credits" && <div className="space-y-4"><h1 className="wallet-silk-section-title font-display text-[25px] font-bold tracking-tight">Кредиты</h1><LoansScreen /></div>}
        {tab === "analytics" && (
          <AnalyticsScreen onEdit={openEdit} initialView={openAnalyticsHistory ? "history" : "overview"} initialMode={analyticsMode} />
        )}
        {tab === "debts" && <DebtsScreen embedded onClose={() => openTab("home")} />}
        {tab === "settings" && <SettingsScreen accent={accent} onAccentChange={changeAccent} embedded onClose={() => openTab("home")} />}
      </main>

      <EdgeActionButton home={tab === "home"} hidden={overlay !== null}
        onActivate={tab === "home" ? openNewTransaction : returnHome} />

      {/* overlays */}
      {overlay === "add" && <AddTransactionScreen onHome={returnHome} onClose={() => setOverlay(null)} />}
      {overlay === "edit" && editingTx && (
        <AddTransactionScreen
          initial={editingTx}
          onHome={returnHome}
          onClose={() => {
            setOverlay(null);
            setEditingTx(null);
          }}
        />
      )}
      {overlay === "planned" && (
        <AddPlannedScreen defaultKind={newPlanKind} onHome={returnHome} initial={editingPlan ?? undefined} onClose={() => {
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
      <EdgeActionPositionProvider><AppShell /></EdgeActionPositionProvider>
    </StoreProvider>
  );
}
