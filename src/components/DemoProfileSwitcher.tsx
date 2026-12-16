"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Sparkles, UserPlus } from "lucide-react";
import { DEMO_PATIENT_PRESETS } from "@/lib/demo-patient";

interface DemoProfileSwitcherProps {
  activePatientId?: string;
  loadingDemo: boolean;
  onSelectDemoPreset: (presetId: string) => void;
  onOpenCustomModal: () => void;
}

export function DemoProfileSwitcher({
  activePatientId,
  loadingDemo,
  onSelectDemoPreset,
  onOpenCustomModal,
}: DemoProfileSwitcherProps) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        disabled={loadingDemo}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex items-center gap-1.5 rounded-lg bg-[#087E83] px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#06686C] disabled:opacity-60"
      >
        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{loadingDemo ? "Loading…" : "Load Demo Patient"}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-40 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-[#DCE6E4] bg-white p-2 shadow-lg"
        >
          <p className="px-2.5 py-1.5 text-[11px] font-bold tracking-wide text-[#6D8185] uppercase">
            Switch Demo Patient Profile
          </p>
          <div className="space-y-1">
            {DEMO_PATIENT_PRESETS.map((preset) => {
              const isActive = activePatientId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    onSelectDemoPreset(preset.id);
                  }}
                  className={`flex w-full items-start justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition ${
                    isActive
                      ? "bg-[#DCEFEB] text-[#123B43]"
                      : "text-[#19343A] hover:bg-[#F5F8F7]"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-bold text-[#19343A]">
                        {preset.name}
                      </span>
                      <span className="rounded-full bg-[#DC2626]/10 px-1.5 py-0.5 text-[10px] font-bold text-[#DC2626]">
                        {preset.bloodGroup}
                      </span>
                      <span className="text-[10px] text-[#6D8185]">
                        Age {preset.age} · PIN {preset.clinicPassPin}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] leading-snug text-[#6D8185]">
                      {preset.summary}
                    </p>
                  </div>
                  {isActive && (
                    <Check
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#087E83]"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-2 border-t border-[#DCE6E4] pt-2">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onOpenCustomModal();
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#087E83] bg-[#F5F8F7] px-3 py-2 text-xs font-bold text-[#123B43] transition hover:bg-[#DCEFEB]"
            >
              <UserPlus className="h-3.5 w-3.5 text-[#087E83]" aria-hidden="true" />
              Create Custom Patient
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
