"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowLeftRight, Stethoscope, UserRound } from "lucide-react";

export interface ShellNavItem {
  id: string;
  label: string;
  mobileLabel: string;
  icon: React.ReactNode;
  badge?: string;
  badgeTone?: "mint" | "violet" | "red";
}

interface AppShellProps {
  workspace: "patient" | "doctor";
  navItems: ShellNavItem[];
  activeNavId: string;
  onSelectNav?: (id: string) => void;
  header: React.ReactNode;
  children: React.ReactNode;
}

export function AppShell({
  workspace,
  navItems,
  activeNavId,
  onSelectNav,
  header,
  children,
}: AppShellProps) {
  return (
    <div className="flex min-h-screen bg-[#F5F8F7] text-[#19343A]">
      {/* Fixed Desktop Deep Atlantic Sidebar */}
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-[#0E2F36] lg:bg-[#123B43] lg:text-white">
        <div className="flex items-center gap-3 border-b border-white/10 px-5 py-5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/15 bg-[#123B43] shadow-xs">
            <Image
              src="/brand/mark-dark.png"
              alt="PulsePass logo"
              width={36}
              height={36}
              unoptimized
              priority
              className="h-full w-full object-cover"
            />
          </div>
          <div className="min-w-0">
            <p className="text-base font-bold tracking-tight text-white">PulsePass</p>
            <p className="truncate text-[11px] text-[#DCEFEB]">
              MedPass &amp; PulseGuard
            </p>
          </div>
        </div>

        <nav aria-label="Primary navigation" className="mt-4 flex-1 space-y-1 px-3">
          {navItems.map((item) => {
            const active = item.id === activeNavId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectNav?.(item.id)}
                aria-current={active ? "page" : undefined}
                className={`flex w-full items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition ${
                  active
                    ? "bg-[#DCEFEB] font-semibold text-[#123B43]"
                    : "text-white/90 hover:bg-white/10 hover:text-white"
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge && (
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      item.badgeTone === "violet"
                        ? "bg-[#6D28D9] text-white"
                        : item.badgeTone === "red"
                          ? "bg-[#DC2626] text-white"
                          : "bg-[#087E83] text-white"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="space-y-3 border-t border-white/10 px-4 py-4">
          <Link
            href={workspace === "patient" ? "/doctor" : "/"}
            className="flex w-full items-center justify-between gap-2 rounded-xl bg-[#087E83] px-3.5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#06686C]"
          >
            <span className="flex items-center gap-2">
              {workspace === "patient" ? (
                <Stethoscope className="h-4 w-4" aria-hidden="true" />
              ) : (
                <UserRound className="h-4 w-4" aria-hidden="true" />
              )}
              {workspace === "patient"
                ? "Switch to Doctor View"
                : "Switch to Patient View"}
            </span>
            <ArrowLeftRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </Link>

          <div className="rounded-xl border border-white/10 bg-white/10 px-3 py-2 text-[11px] text-[#DCEFEB]">
            <p className="font-bold tracking-wide uppercase text-white">
              DEMO WORKSPACE
            </p>
            <p className="mt-0.5 text-[#DCEFEB]/90">Fictional patient data</p>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {header}
        <main className="mx-auto w-full max-w-6xl flex-1 space-y-5 px-4 py-5 pb-24 lg:px-8 lg:py-6 lg:pb-8">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      {navItems.length > 0 && (
        <nav
          aria-label="Mobile navigation"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-[#DCE6E4] bg-white/95 backdrop-blur lg:hidden"
        >
          <div
            className="mx-auto grid max-w-lg"
            style={{
              gridTemplateColumns: `repeat(${navItems.length}, minmax(0, 1fr))`,
            }}
          >
            {navItems.map((item) => {
              const active = item.id === activeNavId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectNav?.(item.id)}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-[58px] flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-semibold transition ${
                    active ? "bg-[#DCEFEB] text-[#087E83]" : "text-[#6D8185]"
                  }`}
                >
                  {item.icon}
                  <span className="truncate">{item.mobileLabel}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
