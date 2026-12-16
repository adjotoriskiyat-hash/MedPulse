"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { Ban, Clock, ExternalLink, MessageSquare, QrCode } from "lucide-react";
import { DEMO_PATIENT_ID, DEMO_PATIENT_PIN } from "@/lib/demo-patient";
import type { ClinicPassSummary } from "@/lib/types";

interface ActivePassCardProps {
  patientId: string;
  activePass: ClinicPassSummary | null;
  activeTokenPath: string | null;
  qrUrl: string | null;
  busy: boolean;
  onGenerate: () => void;
  onRevoke: (passId: string) => void;
  onOpenSms: () => void;
}

function formatRemaining(ms: number): string {
  if (ms <= 0) return "00:00";
  const totalSec = Math.floor(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function ActivePassCard({
  patientId,
  activePass,
  activeTokenPath,
  qrUrl,
  busy,
  onGenerate,
  onRevoke,
  onOpenSms,
}: ActivePassCardProps) {
  const [remainingMs, setRemainingMs] = useState(0);

  useEffect(() => {
    if (!activePass) {
      setRemainingMs(0);
      return;
    }
    const update = () => {
      setRemainingMs(
        Math.max(0, new Date(activePass.expiresAt).getTime() - Date.now())
      );
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [activePass]);

  const effectiveStatus = !activePass
    ? "READY"
    : activePass.status === "revoked"
      ? "REVOKED"
      : remainingMs <= 0
        ? "EXPIRED"
        : "ACTIVE";

  const statusClasses =
    effectiveStatus === "ACTIVE"
      ? "bg-[#DCFCE7] text-[#15803D]"
      : effectiveStatus === "EXPIRED"
        ? "bg-[#FEF3C7] text-[#92400E]"
        : effectiveStatus === "REVOKED"
          ? "bg-[#DC2626] text-white"
          : "bg-[#DCEFEB] text-[#123B43]";

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {/* Left Card: Temporary Medical Pass QR */}
      <div className="flex flex-col items-center justify-center rounded-xl border border-[#DCE6E4] bg-white p-6 text-center shadow-xs">
        <p className="text-xs font-bold tracking-wider uppercase text-[#6D8185]">
          Temporary Medical Pass
        </p>
        {activePass && qrUrl ? (
          <>
            <div className="mt-4 rounded-xl border border-[#DCE6E4] bg-white p-4 shadow-xs">
              <QRCodeSVG value={qrUrl} size={156} fgColor="#123B43" bgColor="#FFFFFF" />
            </div>
            <p className="mt-3 rounded-lg bg-[#DCEFEB] px-3 py-1 font-mono text-sm font-bold text-[#123B43]">
              {activePass.passCode}
            </p>
            <p className="mt-1.5 text-xs text-[#6D8185]">
              Zero-PHI opaque token · Verified server-side
            </p>
          </>
        ) : (
          <div className="mt-4 flex flex-col items-center rounded-xl border border-dashed border-[#DCE6E4] bg-[#F5F8F7] px-6 py-8">
            <QrCode className="h-10 w-10 text-[#087E83]" aria-hidden="true" />
            <p className="mt-3 text-sm font-semibold text-[#19343A]">
              No active pass minted yet
            </p>
            <p className="mt-1 text-xs text-[#6D8185]">
              Generate a 15-minute zero-PHI QR pass to share with a clinic.
            </p>
          </div>
        )}
      </div>

      {/* Right Card: Pass Details & Actions */}
      <div className="flex flex-col justify-between rounded-xl border border-[#DCE6E4] bg-white p-6 shadow-xs">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#19343A]">Pass Details</h2>
            <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${statusClasses}`}>
              {effectiveStatus}
            </span>
          </div>

          <dl className="mt-4 divide-y divide-[#DCE6E4] text-xs">
            <div className="flex justify-between gap-2 py-2.5">
              <dt className="text-[#6D8185]">Access type</dt>
              <dd className="font-semibold text-[#19343A]">Two-Stage Zero-PHI QR</dd>
            </div>
            <div className="flex justify-between gap-2 py-2.5">
              <dt className="text-[#6D8185]">Expires in</dt>
              <dd className="inline-flex items-center gap-1 font-mono font-bold text-[#087E83]">
                <Clock className="h-3.5 w-3.5" />
                {effectiveStatus === "ACTIVE"
                  ? formatRemaining(remainingMs)
                  : activePass
                    ? "00:00"
                    : "15:00 TTL"}
              </dd>
            </div>
            <div className="flex justify-between gap-2 py-2.5">
              <dt className="text-[#6D8185]">Status</dt>
              <dd className="font-semibold text-[#19343A]">{effectiveStatus}</dd>
            </div>
            <div className="flex justify-between gap-2 py-2.5">
              <dt className="text-[#6D8185]">Permissions</dt>
              <dd className="text-right font-semibold text-[#19343A]">
                Stage 1 Strip · Stage 2 PIN
                {patientId === DEMO_PATIENT_ID ? ` (${DEMO_PATIENT_PIN})` : ""}
              </dd>
            </div>
          </dl>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onGenerate}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#087E83] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#06686C] disabled:opacity-60"
          >
            <QrCode className="h-3.5 w-3.5" />
            {busy ? "Generating…" : "Generate new pass"}
          </button>

          {activePass && effectiveStatus === "ACTIVE" && (
            <button
              type="button"
              onClick={() => onRevoke(activePass.passId)}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DC2626] bg-white px-3.5 py-2 text-xs font-semibold text-[#DC2626] transition hover:bg-[#DC2626]/5 disabled:opacity-60"
            >
              <Ban className="h-3.5 w-3.5" />
              Revoke access
            </button>
          )}

          {activeTokenPath && (
            <Link
              href={activeTokenPath}
              target="_blank"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#123B43] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#19343A]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open Clinic View
            </Link>
          )}

          <button
            type="button"
            onClick={onOpenSms}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#087E83] bg-[#DCEFEB] px-3.5 py-2 text-xs font-semibold text-[#123B43] transition hover:bg-[#C6E5DE]"
          >
            <MessageSquare className="h-3.5 w-3.5 text-[#087E83]" />
            Open Pre-Filled SMS to Send (Manual)
          </button>
        </div>
      </div>
    </div>
  );
}
