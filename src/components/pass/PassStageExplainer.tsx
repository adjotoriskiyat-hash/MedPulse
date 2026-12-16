"use client";

import { Lock, ShieldAlert } from "lucide-react";

export function PassStageExplainer() {
  return (
    <div className="mt-4 grid gap-3 sm:grid-cols-2">
      <div className="rounded-xl border border-[#DC2626]/20 bg-[#DC2626]/[0.03] p-3.5 text-xs">
        <p className="flex items-center gap-1.5 font-bold text-[#DC2626]">
          <ShieldAlert className="h-3.5 w-3.5" />
          Stage 1 — Immediate Emergency Strip
        </p>
        <p className="mt-1 text-[#6D8185]">
          Visible immediately on scan: Blood group, critical allergies, and Smart Action
          Plan only.
        </p>
      </div>
      <div className="rounded-xl border border-[#087E83]/25 bg-[#DCEFEB]/40 p-3.5 text-xs">
        <p className="flex items-center gap-1.5 font-bold text-[#123B43]">
          <Lock className="h-3.5 w-3.5 text-[#087E83]" />
          Stage 2 — PIN-Protected Clinical Record
        </p>
        <p className="mt-1 text-[#6D8185]">
          Requires 4-digit PIN (locked after 5 wrong attempts): Full medications,
          conditions, contacts &amp; real vitals.
        </p>
      </div>
    </div>
  );
}
