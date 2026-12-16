"use client";

import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { Ban, Clock, ExternalLink } from "lucide-react";
import type { ClinicPassSummary } from "@/lib/types";

interface ActivePassCardProps {
  activePass: ClinicPassSummary;
  activeTokenPath: string;
  qrUrl: string;
  busy: boolean;
  onRevoke: (passId: string) => void;
}

export function ActivePassCard({
  activePass,
  activeTokenPath,
  qrUrl,
  busy,
  onRevoke,
}: ActivePassCardProps) {
  return (
    <div className="mt-5 grid gap-5 rounded-xl border border-[#0D5C63]/20 bg-[#F6F8F7] p-4 sm:grid-cols-[auto_1fr]">
      <div className="flex flex-col items-center justify-center rounded-xl bg-white p-4 shadow-xs">
        <QRCodeSVG value={qrUrl} size={164} fgColor="#0F292E" bgColor="#FFFFFF" />
        <span className="mt-2 font-mono text-xs font-bold text-[#0D5C63]">
          {activePass.passCode}
        </span>
      </div>
      <div className="flex flex-col justify-between space-y-3">
        <div className="space-y-1.5">
          <span
            className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
              activePass.status === "active"
                ? "bg-[#0D5C63] text-white"
                : "bg-[#DC2626] text-white"
            }`}
          >
            {activePass.status}
          </span>
          <p className="flex items-center gap-1.5 text-xs text-[#0F292E]">
            <Clock className="h-3.5 w-3.5 text-[#0D5C63]" />
            Expires: {new Date(activePass.expiresAt).toLocaleTimeString()} (15-min TTL)
          </p>
          <p className="break-all font-mono text-[11px] text-[#0F292E]/70">
            Zero-PHI URL: {qrUrl}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={activeTokenPath}
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F292E] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0F292E]/90"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open Clinic View
          </Link>
          {activePass.status === "active" && (
            <button
              type="button"
              onClick={() => onRevoke(activePass.passId)}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#DC2626] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#b91c1c]"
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
