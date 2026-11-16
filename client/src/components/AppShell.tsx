import type { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { Activity, BookOpenText, Braces, ChartNoAxesCombined, Database, Dices, FlaskConical, Menu } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

const navigation = [
  { href: "/", label: "Overview", icon: Activity },
  { href: "/predictions", label: "Predictions", icon: Dices },
  { href: "/draws", label: "Draw data", icon: Database },
  { href: "/mutation-lab", label: "Mutation lab", icon: Braces },
  { href: "/evaluation", label: "Evaluation", icon: ChartNoAxesCombined },
  { href: "/methodology", label: "Methodology", icon: BookOpenText },
];

export function AppShell({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <div className="min-h-[100dvh] bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border/80 bg-background/95 backdrop-blur-md">
        <div className="mx-auto flex min-h-[68px] max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex min-w-0 items-center gap-3 rounded-md focus-visible:outline-none">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-primary/30 bg-primary/10 text-primary"><FlaskConical size={18} /></span>
            <span className="min-w-0">
              <span className="block truncate font-display text-sm font-bold tracking-tight">Community Research Lab</span>
              <span className="block font-mono text-[10px] uppercase tracking-[.16em] text-muted-foreground">NY Lotto · 6/59</span>
            </span>
          </Link>
          <button type="button" aria-label={menuOpen ? "Close navigation" : "Open navigation"} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)} className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-border text-muted-foreground hover:bg-secondary md:hidden">
            <Menu size={19} />
          </button>
          <nav aria-label="Main navigation" className={cn("absolute left-0 right-0 top-full border-b border-border bg-background p-3 md:static md:flex md:items-center md:gap-1 md:border-0 md:bg-transparent md:p-0", menuOpen ? "flex flex-col" : "hidden md:flex")}>
            {navigation.map(({ href, label, icon: Icon }) => {
              const active = location === href;
              return <Link key={href} href={href} onClick={() => setMenuOpen(false)} aria-current={active ? "page" : undefined} className={cn("flex min-h-11 items-center gap-2 rounded-md px-3 text-sm transition-colors", active ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-secondary/70 hover:text-foreground")}>
                <Icon size={16} aria-hidden="true" /><span>{label}</span>
              </Link>;
            })}
          </nav>
        </div>
      </header>
      <main className="scientific-grid min-h-[calc(100dvh-68px)]">
        <div className="mx-auto w-full max-w-[1440px] px-4 py-7 sm:px-6 sm:py-9 lg:px-8">{children}</div>
      </main>
      <footer className="border-t border-border/70 bg-background">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-1 px-4 py-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <span>Research system · source data and experiments</span>
          <span>Historical analysis only. No outcome is guaranteed.</span>
        </div>
      </footer>
    </div>
  );
}
