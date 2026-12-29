import type { ReactNode } from "react";

/** A shared, original Silk-theme summary surface. Keep controls in the clear
 * foreground and animate only the main balance, not every secondary card. */
export function SilkPanel({ children, label, contentClassName = "p-4", className = "" }: {
  children: ReactNode;
  label?: string;
  contentClassName?: string;
  className?: string;
}) {
  return (
    <section aria-label={label} data-wallet-silk-summary className={`wallet-silk-hero wallet-silk-detail relative isolate overflow-hidden rounded-[24px] border ${className}`}>
      <div className="wallet-silk-backdrop wallet-silk-backdrop-static pointer-events-none absolute" aria-hidden="true"/>
      <div className="wallet-silk-scrim pointer-events-none absolute inset-0" aria-hidden="true"/>
      <div className={`relative min-w-0 ${contentClassName}`}>{children}</div>
    </section>
  );
}
