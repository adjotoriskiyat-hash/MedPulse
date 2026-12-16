"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, HeartPulse, ShieldAlert } from "lucide-react";
import type { StageOneEmergencyStrip } from "@/lib/types";
import { StageTwoRecordPanel } from "./StageTwoRecordPanel";

interface PublicPassViewerProps {
  token: string;
}

export function PublicPassViewer({ token }: PublicPassViewerProps) {
  const [stageOne, setStageOne] = useState<StageOneEmergencyStrip | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadPass = async () => {
      try {
        const res = await fetch(`/api/clinic-pass/${encodeURIComponent(token)}`, {
          cache: "no-store",
        });
        const data = (await res.json()) as StageOneEmergencyStrip & { error?: string };
        if (!res.ok) {
          if (active) setError(data.error ?? "Clinic Pass is invalid or expired.");
        } else if (active) {
          setStageOne(data);
        }
      } catch {
        if (active) setError("Unable to contact server to verify Clinic Pass.");
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadPass();
    return () => {
      active = false;
    };
  }, [token]);

  if (loading) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-12 text-center text-sm text-[#0F292E]">
        Verifying Clinic Pass token…
      </main>
    );
  }

  if (error || !stageOne) {
    return (
      <main className="mx-auto max-w-xl px-4 py-12">
        <div className="rounded-2xl border-2 border-[#DC2626] bg-white p-6 text-center shadow-sm">
          <AlertTriangle className="mx-auto h-10 w-10 text-[#DC2626]" />
          <h1 className="mt-3 text-lg font-bold text-[#0F292E]">Clinic Pass Unavailable</h1>
          <p className="mt-1 text-sm text-[#0F292E]/75">{error}</p>
          <Link
            href="/"
            className="mt-5 inline-block rounded-lg bg-[#0D5C63] px-4 py-2 text-xs font-semibold text-white"
          >
            Return to PulsePass
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-2xl space-y-5 px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold tracking-wider uppercase text-[#0D5C63]">
            PulsePass Clinic View · {stageOne.passCode}
          </p>
          <h1 className="text-xl font-bold text-[#0F292E]">
            Stage 1 — Immediate Emergency Strip
          </h1>
        </div>
        <span className="rounded-full bg-[#0F292E] px-3 py-1 text-xs font-semibold text-[#F6F8F7]">
          Expires {new Date(stageOne.expiresAt).toLocaleTimeString()}
        </span>
      </div>

      <section className="rounded-2xl border-2 border-[#DC2626] bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#0F292E]/10 pb-4">
          <div>
            <p className="text-xs font-bold uppercase text-[#0F292E]/65">Blood Group</p>
            <p className="text-3xl font-extrabold text-[#DC2626]">{stageOne.bloodGroup}</p>
          </div>
          <div>
            <p className="flex items-center gap-1 text-xs font-bold uppercase text-[#DC2626]">
              <ShieldAlert className="h-4 w-4" /> Critical Allergies
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {stageOne.allergies.map((allergy) => (
                <span
                  key={allergy}
                  className="rounded-md bg-[#DC2626] px-2.5 py-1 text-xs font-bold text-white"
                >
                  {allergy}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-4">
          <h2 className="flex items-center gap-1.5 text-sm font-bold text-[#0D5C63]">
            <HeartPulse className="h-4 w-4" />
            Smart Action Plan — {stageOne.smartActionPlan.title}
          </h2>
          <p className="mt-1 text-xs font-semibold text-[#0F292E]">
            Rescue Medication: {stageOne.smartActionPlan.rescueMedication}
          </p>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs text-[#0F292E]/85">
            {stageOne.smartActionPlan.immediateSteps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </div>
      </section>

      <StageTwoRecordPanel token={token} />
    </main>
  );
}
