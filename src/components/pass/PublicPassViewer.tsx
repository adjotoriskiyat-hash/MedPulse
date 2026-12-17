"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { AlertTriangle, Clock, HeartPulse, ShieldAlert } from "lucide-react";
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
      <main className="mx-auto max-w-2xl px-4 py-16 text-center text-sm font-medium text-[#6D8185]">
        Verifying Clinic Pass token…
      </main>
    );
  }

  if (error || !stageOne) {
    return (
      <main className="mx-auto max-w-xl px-4 py-12">
        <div className="rounded-2xl border-2 border-[#DC2626] bg-white p-6 text-center shadow-xs">
          <AlertTriangle className="mx-auto h-10 w-10 text-[#DC2626]" />
          <h1 className="mt-3 text-lg font-bold text-[#19343A]">Clinic Pass Unavailable</h1>
          <p className="mt-1 text-sm text-[#6D8185]">{error}</p>
          <Link
            href="/"
            className="mt-5 inline-block rounded-xl bg-[#087E83] px-4 py-2 text-xs font-semibold text-white hover:bg-[#066569]"
          >
            Return to PulsePass
          </Link>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F8F7]">
      <header className="border-b border-[#123B43] bg-[#123B43] text-white">
        <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-2 px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/15 bg-[#123B43]">
              <Image
                src="/brand/mark-dark.png"
                alt="PulsePass logo"
                width={32}
                height={32}
                unoptimized
                priority
                className="h-full w-full object-cover"
              />
            </div>
            <div>
              <p className="text-sm font-bold leading-tight">PulsePass Clinic View</p>
              <p className="font-mono text-[11px] text-[#DCEFEB]/85">
                Ref {stageOne.passCode}
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white">
            <Clock className="h-3.5 w-3.5" />
            Expires {new Date(stageOne.expiresAt).toLocaleTimeString()}
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-5 px-4 py-6">
        <section className="rounded-2xl border-2 border-[#DC2626] bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="rounded-full bg-[#DC2626] px-2.5 py-0.5 text-[10px] font-bold tracking-wider uppercase text-white">
              Stage 1 · Immediate Emergency Strip
            </span>
            <span className="text-[11px] font-medium text-[#6D8185]">
              Zero-PHI QR Token · View Logged
            </span>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-b border-[#123B43]/10 pb-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#6D8185]">
                Blood Group
              </p>
              <p className="mt-0.5 text-3xl font-extrabold text-[#DC2626]">
                {stageOne.bloodGroup}
              </p>
            </div>
            <div>
              <p className="flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-[#DC2626]">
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
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-[#087E83]">
              <HeartPulse className="h-4 w-4" />
              Smart Action Plan — {stageOne.smartActionPlan.title}
            </h2>
            <p className="mt-1.5 rounded-lg bg-[#DCEFEB]/65 px-3 py-1.5 text-xs font-semibold text-[#123B43]">
              Rescue Medication: {stageOne.smartActionPlan.rescueMedication}
            </p>
            <ol className="mt-2.5 list-decimal space-y-1 pl-5 text-xs leading-relaxed text-[#19343A]">
              {stageOne.smartActionPlan.immediateSteps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </div>
        </section>

        <StageTwoRecordPanel token={token} />
      </main>
    </div>
  );
}
