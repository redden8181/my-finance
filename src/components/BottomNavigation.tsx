import {
  CalendarDays, ChartNoAxesColumn, House, Plus, Settings,
} from "lucide-react";

export type WalletTab = "home" | "plans" | "debts" | "analytics" | "settings";

const tabs = [
  { id: "home", label: "Главная", Icon: House },
  { id: "plans", label: "Планы", Icon: CalendarDays },
  { id: "analytics", label: "Аналитика", Icon: ChartNoAxesColumn },
  { id: "settings", label: "Настройки", Icon: Settings },
] as const;

export function BottomNavigation({
  tab, onTab, onNewTransaction,
}: {
  tab: WalletTab;
  onTab: (tab: WalletTab) => void;
  onNewTransaction: () => void;
}) {
  const renderTab = ({ id, label, Icon }: (typeof tabs)[number]) => (
    <button
      key={id}
      type="button"
      onClick={() => onTab(id)}
      aria-current={tab === id ? "page" : undefined}
      className={`flex touch-manipulation min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-[19px] px-0.5 text-center text-[10px] leading-none font-bold focus-visible:outline-2 focus-visible:outline-accent min-[360px]:text-[11px] ${
        tab === id ? "bg-accent-soft text-accent-ink" : "text-muted hover:bg-surface2/50"
      }`}
    >
      <Icon aria-hidden="true" size={21} strokeWidth={tab === id ? 2.4 : 1.9} />
      <span>{label}</span>
    </button>
  );

  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-[39] mx-auto h-[calc(7.25rem+env(safe-area-inset-bottom))] w-full max-w-[430px]"
        style={{ background: "linear-gradient(to bottom, transparent, var(--bg) 4rem)" }}
      />
      <nav
        aria-label="Основная навигация"
        className="fixed inset-x-0 z-40 mx-auto w-[calc(100%-1rem)] max-w-[410px]"
        style={{ bottom: "max(0.5rem, calc(env(safe-area-inset-bottom) + 0.125rem))" }}
      >
        <div className="grid grid-cols-[repeat(5,minmax(0,1fr))] items-center gap-0.5 rounded-[27px] border border-line bg-surface p-1.5 shadow-[0_8px_34px_-14px_rgba(20,22,28,0.35)]">
          {tabs.slice(0, 2).map(renderTab)}
          <button
            type="button"
            onClick={onNewTransaction}
            aria-label="Добавить операцию"
            aria-haspopup="dialog"
            className="press glow-accent relative -mt-2 mx-auto flex h-[53px] w-[53px] items-center justify-center rounded-full bg-accent text-on-accent ring-[3px] ring-surface focus-visible:outline-2 focus-visible:outline-accent min-[360px]:h-[58px] min-[360px]:w-[58px]"
          >
            <Plus aria-hidden="true" size={27} strokeWidth={2.8} />
          </button>
          {tabs.slice(2).map(renderTab)}
        </div>
      </nav>
    </>
  );
}
