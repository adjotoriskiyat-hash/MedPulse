"use client";

import { useState } from "react";
import { Lock, Phone, Pill, Unlock } from "lucide-react";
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
      <section className="rounded-2xl border border-[#123B43]/15 bg-white p-5 shadow-xs">
        <span className="inline-flex items-center gap-1 rounded-full bg-[#DCEFEB] px-2.5 py-0.5 text-[10px] font-bold tracking-wider uppercase text-[#123B43]">
          <Lock className="h-3 w-3 text-[#087E83]" />
          Stage 2 · PIN-Protected Record
        </span>
        <h2 className="mt-2 text-base font-bold text-[#19343A]">
          Unlock Full Clinical Record
        </h2>
        <p className="mt-1 text-xs text-[#6D8185]">
          Enter the patient&apos;s 4-digit PIN to unlock medications, chronic conditions,
          emergency contacts, and non-simulated clinical vitals (rate-limited after 5 wrong attempts).
        </p>
        <form onSubmit={handleUnlock} className="mt-4 flex flex-wrap gap-2">
          <input
            aria-label="4-digit Clinic Pass PIN"
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
            placeholder="4-digit PIN"
            inputMode="numeric"
            required
            className="w-40 rounded-xl border border-[#123B43]/20 bg-[#F5F8F7] px-3.5 py-2 font-mono text-sm tracking-widest text-[#19343A]"
          />
          <button
            type="submit"
            disabled={unlocking || pin.length !== 4}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#087E83] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#066569] disabled:opacity-60"
          >
            <Unlock className="h-3.5 w-3.5" />
            {unlocking ? "Verifying…" : "Unlock Full Record"}
          </button>
        </form>
        {pinError && (
          <p className="mt-2.5 text-xs font-semibold text-[#DC2626]">{pinError}</p>
        )}
      </section>
    );
  }

  return (
    <section className="space-y-4 rounded-2xl border border-[#087E83]/30 bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[10px] font-bold tracking-wider uppercase text-[#15803D]">
          <Unlock className="h-3 w-3" />
          Stage 2 Unlocked
        </span>
        <span className="text-[11px] text-[#6D8185]">
          Unlocked {new Date(stageTwo.unlockedAt).toLocaleTimeString()}
        </span>
      </div>

      <h2 className="text-lg font-bold text-[#19343A]">
        {stageTwo.patientName} <span className="text-sm font-medium text-[#6D8185]">(Age {stageTwo.age})</span>
      </h2>

      <div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#6D8185]">
          Chronic Conditions
        </h3>
        <p className="mt-1 text-sm font-medium text-[#19343A]">
          {stageTwo.chronicConditions.join(", ") || "None documented"}
        </p>
      </div>

      <div>
        <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#6D8185]">
          <Pill className="h-3.5 w-3.5 text-[#087E83]" /> Medications
        </h3>
        <ul className="mt-2 space-y-1.5 text-xs">
          {stageTwo.medications.map((m) => (
            <li key={m.name} className="rounded-xl border border-[#123B43]/8 bg-[#F5F8F7] p-3 text-[#19343A]">
              <strong>{m.name}</strong> — {m.dosage} <span className="text-[#6D8185]">({m.frequency})</span>
            </li>
          ))}
        </ul>
      </div>

      {stageTwo.emergencyContacts.length > 0 && (
        <div>
          <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#6D8185]">
            <Phone className="h-3.5 w-3.5 text-[#087E83]" /> Emergency Contacts
          </h3>
          <ul className="mt-2 space-y-1.5 text-xs">
            {stageTwo.emergencyContacts.map((c) => (
              <li
                key={`${c.name}-${c.phone}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#123B43]/8 bg-[#F5F8F7] p-3"
              >
                <span className="text-[#19343A]">
                  <strong>{c.name}</strong> <span className="text-[#6D8185]">({c.relation})</span>
                </span>
                <span className="font-mono font-semibold text-[#087E83]">{c.phone}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#6D8185]">
          Clinical Vitals History (Simulated Test Streams Excluded)
        </h3>
        {stageTwo.vitalsHistory.length === 0 ? (
          <p className="mt-1 text-xs text-[#6D8185]">
            No non-simulated clinical vitals recorded yet.
          </p>
        ) : (
          <ul className="mt-2 space-y-1.5 text-xs">
            {stageTwo.vitalsHistory.map((v) => (
              <li key={v.clientEventId} className="rounded-xl bg-[#F5F8F7] p-2.5 text-[#19343A]">
                SpO2 {v.spo2Pct}% · Pulse {v.pulseBpm} BPM · BP {v.systolicBp}/{v.diastolicBp}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
