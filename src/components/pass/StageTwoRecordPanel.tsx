"use client";

import { useState } from "react";
import { Lock, Pill, Unlock } from "lucide-react";
import type { StageTwoClinicalRecord } from "@/lib/types";

interface StageTwoRecordPanelProps {
  token: string;
}

export function StageTwoRecordPanel({ token }: StageTwoRecordPanelProps) {
  const [stageTwo, setStageTwo] = useState<StageTwoClinicalRecord | null>(null);
  const [pin, setPin] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState(false);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);
    setUnlocking(true);
    try {
      const res = await fetch(
        `/api/clinic-pass/${encodeURIComponent(token)}/unlock`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pin }),
        }
      );
      const data = (await res.json()) as StageTwoClinicalRecord & {
        error?: string;
        remainingAttempts?: number;
      };
      if (!res.ok) {
        const suffix =
          typeof data.remainingAttempts === "number"
            ? ` (${data.remainingAttempts} attempts remaining)`
            : "";
        setPinError(`${data.error ?? "PIN verification failed."}${suffix}`);
      } else {
        setStageTwo(data);
        setPin("");
      }
    } catch {
      setPinError("Network error verifying PIN.");
    } finally {
      setUnlocking(false);
    }
  };

  if (!stageTwo) {
    return (
      <section className="rounded-2xl border border-[#0F292E]/15 bg-white p-5 shadow-xs">
        <h2 className="flex items-center gap-2 text-sm font-bold text-[#0F292E]">
          <Lock className="h-4 w-4 text-[#0D5C63]" />
          Stage 2 — PIN-Gated Full Clinical Record
        </h2>
        <p className="mt-1 text-xs text-[#0F292E]/70">
          Enter the patient&apos;s 4-digit PIN to unlock full medications, conditions,
          and clinical vitals history (server-side rate-limited).
        </p>
        <form onSubmit={handleUnlock} className="mt-4 flex flex-wrap gap-2">
          <input
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
            placeholder="4-digit PIN"
            inputMode="numeric"
            required
            className="w-40 rounded-lg border border-[#0F292E]/20 bg-[#F6F8F7] px-3 py-2 font-mono text-sm tracking-widest"
          />
          <button
            type="submit"
            disabled={unlocking || pin.length !== 4}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D5C63] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0a4b51] disabled:opacity-60"
          >
            <Unlock className="h-3.5 w-3.5" />
            {unlocking ? "Verifying…" : "Unlock Full Record"}
          </button>
        </form>
        {pinError && (
          <p className="mt-2 text-xs font-semibold text-[#DC2626]">{pinError}</p>
        )}
      </section>
    );
  }

  return (
    <section className="space-y-4 rounded-2xl border border-[#0D5C63]/30 bg-white p-5 shadow-xs">
      <h2 className="flex items-center gap-2 text-base font-bold text-[#0D5C63]">
        <Unlock className="h-4 w-4" />
        Stage 2 Unlocked — {stageTwo.patientName} (Age {stageTwo.age})
      </h2>
      <div>
        <h3 className="text-xs font-bold uppercase text-[#0F292E]/70">
          Chronic Conditions
        </h3>
        <p className="mt-1 text-xs font-medium text-[#0F292E]">
          {stageTwo.chronicConditions.join(", ") || "None documented"}
        </p>
      </div>
      <div>
        <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase text-[#0F292E]/70">
          <Pill className="h-3.5 w-3.5 text-[#0D5C63]" /> Medications
        </h3>
        <ul className="mt-2 space-y-1.5 text-xs">
          {stageTwo.medications.map((m) => (
            <li key={m.name} className="rounded-lg bg-[#F6F8F7] p-2.5">
              <strong>{m.name}</strong> — {m.dosage} ({m.frequency})
            </li>
          ))}
        </ul>
      </div>
      {stageTwo.emergencyContacts.length > 0 && (
        <div>
          <h3 className="text-xs font-bold uppercase text-[#0F292E]/70">
            Emergency Contacts
          </h3>
          <ul className="mt-2 space-y-1.5 text-xs">
            {stageTwo.emergencyContacts.map((c) => (
              <li
                key={`${c.name}-${c.phone}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#F6F8F7] p-2.5"
              >
                <span>
                  <strong>{c.name}</strong> ({c.relation})
                </span>
                <span className="font-mono font-semibold text-[#0D5C63]">{c.phone}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div>
        <h3 className="text-xs font-bold uppercase text-[#0F292E]/70">
          Clinical Vitals History (Simulated Test Streams Excluded)
        </h3>
        {stageTwo.vitalsHistory.length === 0 ? (
          <p className="mt-1 text-xs text-[#0F292E]/65">
            No non-simulated clinical vitals recorded yet.
          </p>
        ) : (
          <ul className="mt-2 space-y-1.5 text-xs">
            {stageTwo.vitalsHistory.map((v) => (
              <li key={v.clientEventId} className="rounded-lg bg-[#F6F8F7] p-2">
                SpO2 {v.spo2Pct}% · Pulse {v.pulseBpm} BPM · BP {v.systolicBp}/{v.diastolicBp}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
