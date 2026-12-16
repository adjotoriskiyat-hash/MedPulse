"use client";

import { Activity, ArrowRight, FileHeart, QrCode, ShieldAlert } from "lucide-react";

interface OverviewQuickActionsProps {
  onNavigate: (tab: "vault" | "drugs" | "pass" | "simulator") => void;
}

const QUICK_ACTIONS = [
  {
    id: "vault" as const,
    title: "Open Medical Vault",
    desc: "Allergies, medications, action plan & contacts",
    icon: <FileHeart className="h-4 w-4 text-[#087E83]" />,
  },
  {
    id: "drugs" as const,
    title: "Check Drug Safety",
    desc: "Screen medications & log clinician overrides",
    icon: <ShieldAlert className="h-4 w-4 text-[#087E83]" />,
  },
  {
    id: "simulator" as const,
    title: "Open PulseGuard",
    desc: "Wearable vitals simulator & offline queue",
    icon: <Activity className="h-4 w-4 text-[#6D28D9]" />,
  },
  {
    id: "pass" as const,
    title: "Generate Medical Pass",
    desc: "15-min zero-PHI QR pass & manual SMS",
    icon: <QrCode className="h-4 w-4 text-[#087E83]" />,
  },
];

export function OverviewQuickActions({ onNavigate }: OverviewQuickActionsProps) {
  return (
    <div className="space-y-2.5">
      <h3 className="text-sm font-bold text-[#19343A]">Quick actions</h3>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {QUICK_ACTIONS.map((card) => (
          <button
            key={card.id}
            type="button"
            onClick={() => onNavigate(card.id)}
            className="group flex flex-col justify-between rounded-xl border border-[#DCE6E4] bg-white p-4 text-left shadow-xs transition hover:border-[#087E83] hover:bg-[#DCEFEB]/30"
          >
            <div>
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#DCEFEB]">
                {card.icon}
              </div>
              <p className="mt-3 text-sm font-bold text-[#19343A]">{card.title}</p>
              <p className="mt-1 text-xs text-[#6D8185]">{card.desc}</p>
            </div>
            <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#087E83]">
              Open{" "}
              <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
