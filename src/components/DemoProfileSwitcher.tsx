"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Sparkles, Trash2, UserPlus } from "lucide-react";
import { DEMO_PATIENT_PRESETS } from "@/lib/demo-patient";
import type { PatientProfile } from "@/lib/types";

interface DemoProfileSwitcherProps {
  activePatientId?: string;
  loadingDemo: boolean;
  customProfiles?: PatientProfile[];
  onSelectDemoPreset: (presetId: string) => void;
  onSelectCustomProfile?: (profile: PatientProfile) => void;
  onRemoveCustomProfile?: (patientId: string) => void;
  onOpenCustomModal: () => void;
}

function summariseProfile(profile: PatientProfile): string {
  const conds = profile.chronicConditions.length
    ? profile.chronicConditions.join(", ")
    : "No conditions";
  const allergies = profile.allergies.length
    ? `${profile.allergies.join(", ")} allergies`
    : "No known allergy";
  return `${conds} · ${allergies}`;
}

export function DemoProfileSwitcher({
  activePatientId,
  loadingDemo,
  customProfiles = [],
  onSelectDemoPreset,
  onSelectCustomProfile,
  onRemoveCustomProfile,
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
          className="fixed inset-x-4 top-20 z-40 max-h-[75vh] overflow-y-auto rounded-xl border border-[#DCE6E4] bg-white p-2 shadow-lg sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-80"
        >
          <p className="px-2.5 py-1.5 text-[11px] font-bold tracking-wide text-[#6D8185] uppercase">
            Built-in Demo Profiles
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
                      <span className="text-xs font-bold text-[#19343A]">{preset.name}</span>
                      <span className="rounded-full bg-[#DC2626]/10 px-1.5 py-0.5 text-[10px] font-bold text-[#DC2626]">
                        {preset.bloodGroup}
                      </span>
                      <span className="text-[10px] text-[#6D8185]">
                        Age {preset.age} · PIN {preset.clinicPassPin}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] leading-snug text-[#6D8185]">{preset.summary}</p>
                  </div>
                  {isActive && <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#087E83]" aria-hidden="true" />}
                </button>
              );
            })}
          </div>

          {customProfiles.length > 0 && onSelectCustomProfile && (
            <div className="mt-2 border-t border-[#DCE6E4] pt-2">
              <p className="px-2.5 py-1 text-[11px] font-bold tracking-wide text-[#6D8185] uppercase">
                Your Saved Custom Profiles
              </p>
              <div className="space-y-1">
                {customProfiles.map((profile) => {
                  const isActive = activePatientId === profile.patientId;
                  return (
                    <div
                      key={profile.patientId}
                      className={`flex items-start gap-1 rounded-lg transition ${
                        isActive ? "bg-[#DCEFEB]" : "hover:bg-[#F5F8F7]"
                      }`}
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setOpen(false);
                          onSelectCustomProfile(profile);
                        }}
                        className="flex min-w-0 flex-1 items-start justify-between gap-2 px-2.5 py-2 text-left"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-xs font-bold text-[#19343A]">
                              {profile.name}
                            </span>
                            <span className="rounded-full bg-[#DC2626]/10 px-1.5 py-0.5 text-[10px] font-bold text-[#DC2626]">
                              {profile.bloodGroup}
                            </span>
                            <span className="text-[10px] text-[#6D8185]">Age {profile.age}</span>
                          </div>
                          <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug break-words text-[#6D8185]">
                            {summariseProfile(profile)}
                          </p>
                        </div>
                        {isActive && <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#087E83]" aria-hidden="true" />}
                      </button>
                      {onRemoveCustomProfile && (
                        <button
                          type="button"
                          aria-label={`Remove ${profile.name}`}
                          title="Remove local test profile"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemoveCustomProfile(profile.patientId);
                          }}
                          className="mt-1.5 mr-1.5 rounded-md p-1 text-[#6D8185] transition hover:bg-[#DC2626]/10 hover:text-[#DC2626]"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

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
