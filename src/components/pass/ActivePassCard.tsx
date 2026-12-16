"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { Ban, Check, Clock, Copy, ExternalLink, ShieldCheck } from "lucide-react";
import type { ClinicPassSummary } from "@/lib/types";

interface ActivePassCardProps {
  activePass: ClinicPassSummary;
  activeTokenPath: string;
  qrUrl: string;
  busy: boolean;
  onRevoke: (passId: string) => void;
}

function formatRemaining(ms: number): string {
  if (ms <= 0) return "00:00";
  const totalSec = Math.floor(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function ActivePassCard({
  activePass,
  activeTokenPath,
  qrUrl,
  busy,
  onRevoke,
}: ActivePassCardProps) {
  const [remainingMs, setRemainingMs] = useState(() =>
    Math.max(0, new Date(activePass.expiresAt).getTime() - Date.now())
  );
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    const update = () => {
      setRemainingMs(
        Math.max(0, new Date(activePass.expiresAt).getTime() - Date.now())
      );
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [activePass.expiresAt]);

  const effectiveStatus =
    activePass.status === "revoked"
      ? "revoked"
      : remainingMs <= 0
        ? "expired"
        : "active";

  const statusClasses =
    effectiveStatus === "active"
      ? "bg-[#DCFCE7] text-[#15803D]"
      : effectiveStatus === "expired"
        ? "bg-[#FEF3C7] text-[#92400E]"
        : "bg-[#DC2626] text-white";

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(qrUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Clipboard unavailable.
    }
  };

  return (
    <div className="mt-5 grid gap-5 rounded-xl border border-[#123B43]/15 bg-[#F5F8F7] p-4 sm:grid-cols-[auto_1fr]">
      <div className="flex flex-col items-center justify-center rounded-xl border border-[#123B43]/10 bg-white p-4 shadow-xs">
        <QRCodeSVG value={qrUrl} size={152} fgColor="#123B43" bgColor="#FFFFFF" />
        <span className="mt-2.5 rounded-md bg-[#DCEFEB] px-2.5 py-0.5 font-mono text-xs font-bold text-[#123B43]">
          {activePass.passCode}
        </span>
      </div>

      <div className="flex flex-col justify-between space-y-3">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${statusClasses}`}>
              {effectiveStatus}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-[#19343A] ring-1 ring-[#123B43]/10">
              <Clock className="h-3.5 w-3.5 text-[#087E83]" />
              {effectiveStatus === "active"
                ? `${formatRemaining(remainingMs)} remaining`
                : `Ended ${new Date(activePass.expiresAt).toLocaleTimeString()}`}
            </span>
          </div>

          <p className="text-sm font-bold text-[#19343A]">
            Reference Code: <span className="font-mono text-[#087E83]">{activePass.passCode}</span>
          </p>
          <p className="flex items-center gap-1.5 text-xs text-[#6D8185]">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#087E83]" />
            Zero-PHI opaque token · Expires at {new Date(activePass.expiresAt).toLocaleTimeString()}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href={activeTokenPath}
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#123B43] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#19343A]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open Clinic View
          </Link>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#123B43]/20 bg-white px-3 py-2 text-xs font-semibold text-[#19343A] hover:bg-[#DCEFEB]/40"
          >
            {copiedLink ? <Check className="h-3.5 w-3.5 text-[#15803D]" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedLink ? "Link Copied" : "Copy Link"}
          </button>
          {effectiveStatus === "active" && (
            <button
              type="button"
              onClick={() => onRevoke(activePass.passId)}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#DC2626] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#b91c1c] disabled:opacity-60"
            >
              <Ban className="h-3.5 w-3.5" />
              Revoke Pass
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
