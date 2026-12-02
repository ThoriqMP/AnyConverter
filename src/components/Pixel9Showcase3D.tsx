"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import {
  ArrowRight,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Sparkles,
  Wifi,
  BatteryCharging,
  Maximize2,
  X,
} from "lucide-react";
import {
  ExcelDummyCanvas,
  PdfDummyCanvas,
} from "@/components/PhoneCanvasPreviews";

type FocusMode = "both" | "pdf" | "excel";

interface Pixel9FrameProps {
  variant: "obsidian" | "porcelain";
  roleClass: string;
  badgeText: string;
  badgeColor: "blue" | "emerald";
  appTitle: string;
  appSubtitle: string;
  footerPill: string;
  canvasType: "pdf" | "excel";
  onZoom: () => void;
}

function GooglePixel9Frame({
  variant,
  roleClass,
  badgeText,
  badgeColor,
  appTitle,
  appSubtitle,
  footerPill,
  canvasType,
  onZoom,
}: Pixel9FrameProps) {
  const isObsidian = variant === "obsidian";

  const frameShadow = isObsidian
    ? "shadow-[-10px_14px_0_0_#1e293b,-11px_15px_0_1px_#475569,-24px_34px_50px_-10px_rgba(15,23,42,0.45)]"
    : "shadow-[10px_14px_0_0_#cbd5e1,11px_15px_0_1px_#94a3b8,24px_34px_50px_-10px_rgba(15,23,42,0.32)]";

  const railColor = isObsidian
    ? "bg-gradient-to-b from-slate-700 via-slate-900 to-slate-800 border-slate-600/80"
    : "bg-gradient-to-b from-slate-200 via-slate-100 to-slate-300 border-white";

  const buttonColor = isObsidian ? "bg-slate-600" : "bg-slate-400";

  return (
    <div className={`relative flex flex-col items-center ${roleClass}`}>
      {/* Floating Top Label */}
      <div
        className={`mb-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border shadow-xs ${
          badgeColor === "blue"
            ? "bg-blue-50 text-blue-900 border-blue-200"
            : "bg-emerald-50 text-emerald-800 border-emerald-200"
        }`}
      >
        {badgeColor === "blue" ? (
          <FileText className="w-3.5 h-3.5" />
        ) : (
          <FileSpreadsheet className="w-3.5 h-3.5" />
        )}
        {badgeText}
      </div>

      {/* 3D Perspective Stage */}
      <div className="[perspective:1400px]">
        <div
          className={`gsap-phone-body relative w-[275px] sm:w-[295px] rounded-[44px] p-[5px] border will-change-transform [transform-style:preserve-3d] ${railColor} ${frameShadow}`}
        >
          {/* Google Pixel 9 Hardware Side Buttons (Power above Volume on right rail) */}
          <div
            className={`absolute -right-[4px] top-[104px] w-[3px] h-10 rounded-r-sm ${buttonColor}`}
            aria-hidden
          />
          <div
            className={`absolute -right-[4px] top-[160px] w-[3px] h-16 rounded-r-sm ${buttonColor}`}
            aria-hidden
          />

          {/* Inner Black Symmetrical Bezel */}
          <div className="relative bg-slate-950 rounded-[39px] p-[9px] overflow-hidden">
            {/* Subtle glass reflection sweep */}
            <div
              className="pointer-events-none absolute inset-0 z-20 bg-gradient-to-tr from-transparent via-white/[0.06] to-white/[0.14]"
              aria-hidden
            />

            {/* Pixel 9 Screen */}
            <div className="relative bg-white rounded-[31px] overflow-hidden flex flex-col h-[505px] sm:h-[530px]">
              {/* Android 15 Status Bar + Centered Pixel 9 Punch-Hole Camera */}
              <div className="relative px-5 pt-2.5 pb-2 flex items-center justify-between text-[10px] font-semibold text-slate-800 bg-slate-50/90 border-b border-slate-100">
                <span>09:30</span>
                <div className="w-3.5 h-3.5 rounded-full bg-slate-950 ring-2 ring-slate-800/40 flex items-center justify-center">
                  <div className="w-1.5 h-1.5 rounded-full bg-indigo-950" />
                </div>
                <div className="flex items-center gap-1.5 text-slate-700">
                  <Wifi className="w-3 h-3" />
                  <BatteryCharging className="w-3.5 h-3.5 text-emerald-600" />
                </div>
              </div>

              {/* Mini App Header inside Phone */}
              <div className="px-4 py-2.5 bg-white border-b border-slate-100 flex items-center justify-between">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 truncate">
                    {appTitle}
                  </p>
                  <p className="text-[10px] text-slate-500 truncate">
                    {appSubtitle}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onZoom}
                  className="p-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-600 hover:text-blue-900 transition-colors cursor-pointer shrink-0"
                  title="Perbesar preview"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Interactive Live HTML5 Canvas inside Phone Screen */}
              <div
                onClick={onZoom}
                className="flex-1 bg-slate-100/80 p-2.5 flex flex-col justify-between cursor-zoom-in group relative overflow-hidden"
              >
                <div className="rounded-xl overflow-hidden border border-slate-200 bg-white shadow-xs">
                  {canvasType === "pdf" ? (
                    <PdfDummyCanvas width={248} height={290} />
                  ) : (
                    <ExcelDummyCanvas width={248} height={290} />
                  )}
                </div>

                {/* Contextual Data Highlights inside Phone Screen */}
                {canvasType === "pdf" ? (
                  <div className="mt-2.5 space-y-1.5 px-0.5 text-[10px] text-slate-600">
                    <div className="flex items-center justify-between bg-white px-2.5 py-1.5 rounded-lg border border-slate-200/80">
                      <span className="font-medium text-slate-500">
                        Input Dokumen
                      </span>
                      <span className="font-semibold text-slate-900">
                        PDF Multi-Halaman
                      </span>
                    </div>
                    <div className="flex items-center justify-between bg-white px-2.5 py-1.5 rounded-lg border border-slate-200/80">
                      <span className="font-medium text-slate-500">
                        Live Parser
                      </span>
                      <span className="font-semibold text-blue-900">
                        Auto-Merge &amp; Debit/Kredit
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="mt-2.5 space-y-1.5 px-0.5 text-[10px] text-slate-600">
                    <div className="flex items-center justify-between bg-emerald-50/80 px-2.5 py-1.5 rounded-lg border border-emerald-200">
                      <span className="font-medium text-emerald-900">
                        Rekonsiliasi Saldo
                      </span>
                      <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                        <CheckCircle2 className="w-3 h-3" />
                        BALANCED
                      </span>
                    </div>
                    <div className="flex items-center justify-between bg-white px-2.5 py-1.5 rounded-lg border border-slate-200/80">
                      <span className="font-medium text-slate-500">
                        Output Siap Pakai
                      </span>
                      <span className="font-semibold text-blue-900">
                        Formula &amp; Dropdown Akun
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Bottom Pill + Android Gesture Bar */}
              <div className="px-4 pt-2 pb-2.5 bg-white border-t border-slate-100 flex flex-col items-center gap-2">
                <span className="text-[10px] font-medium text-slate-500">
                  {footerPill}
                </span>
                <div className="w-24 h-1 rounded-full bg-slate-300" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function Pixel9Showcase3D() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [focus, setFocus] = useState<FocusMode>("both");
  const [lightbox, setLightbox] = useState<"pdf" | "excel" | null>(null);

  useEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl) return;

    const ctx = gsap.context(() => {
      const leftPhone = stageEl.querySelector(
        ".gsap-phone-left .gsap-phone-body"
      );
      const rightPhone = stageEl.querySelector(
        ".gsap-phone-right .gsap-phone-body"
      );
      const connector = stageEl.querySelector(".gsap-connector");
      const connectorArrow = stageEl.querySelector(".gsap-connector-arrow");

      const baseLeftRotY = focus === "both" ? 15 : 0;
      const baseRightRotY = focus === "both" ? -15 : 0;

      // 1. 3D Entrance animation
      if (leftPhone) {
        gsap.fromTo(
          leftPhone,
          {
            opacity: 0,
            y: 55,
            scale: 0.9,
            rotateY: baseLeftRotY + 14,
            rotateX: 10,
            rotateZ: focus === "both" ? -3 : 0,
          },
          {
            opacity: 1,
            y: 0,
            scale: 1,
            rotateY: baseLeftRotY,
            rotateX: 4,
            rotateZ: focus === "both" ? -1.5 : 0,
            duration: 1.0,
            ease: "power3.out",
          }
        );

        // Continuous subtle levitation
        gsap.to(leftPhone, {
          y: -10,
          duration: 2.8,
          repeat: -1,
          yoyo: true,
          ease: "sine.inOut",
          delay: 0.9,
        });
      }

      if (rightPhone) {
        gsap.fromTo(
          rightPhone,
          {
            opacity: 0,
            y: 55,
            scale: 0.9,
            rotateY: baseRightRotY - 14,
            rotateX: 10,
            rotateZ: focus === "both" ? 3 : 0,
          },
          {
            opacity: 1,
            y: 0,
            scale: 1,
            rotateY: baseRightRotY,
            rotateX: 4,
            rotateZ: focus === "both" ? 1.5 : 0,
            duration: 1.0,
            delay: 0.14,
            ease: "power3.out",
          }
        );

        gsap.to(rightPhone, {
          y: -10,
          duration: 3.1,
          repeat: -1,
          yoyo: true,
          ease: "sine.inOut",
          delay: 1.4,
        });
      }

      // 2. Center connector badge pop & arrow motion
      if (connector) {
        gsap.fromTo(
          connector,
          { opacity: 0, scale: 0.6 },
          {
            opacity: 1,
            scale: 1,
            duration: 0.7,
            delay: 0.35,
            ease: "back.out(1.7)",
          }
        );
      }

      if (connectorArrow) {
        gsap.to(connectorArrow, {
          x: 4,
          duration: 0.9,
          repeat: -1,
          yoyo: true,
          ease: "sine.inOut",
        });
      }

      // 3. Interactive 3D Mouse-Tilt tracking via gsap.quickTo
      const leftRotY = leftPhone
        ? gsap.quickTo(leftPhone, "rotateY", {
            duration: 0.5,
            ease: "power2.out",
          })
        : null;
      const leftRotX = leftPhone
        ? gsap.quickTo(leftPhone, "rotateX", {
            duration: 0.5,
            ease: "power2.out",
          })
        : null;
      const rightRotY = rightPhone
        ? gsap.quickTo(rightPhone, "rotateY", {
            duration: 0.5,
            ease: "power2.out",
          })
        : null;
      const rightRotX = rightPhone
        ? gsap.quickTo(rightPhone, "rotateX", {
            duration: 0.5,
            ease: "power2.out",
          })
        : null;

      const handleMouseMove = (e: MouseEvent) => {
        const rect = stageEl.getBoundingClientRect();
        const nx = (e.clientX - rect.left) / rect.width - 0.5;
        const ny = (e.clientY - rect.top) / rect.height - 0.5;

        leftRotY?.(baseLeftRotY + nx * 16);
        leftRotX?.(4 - ny * 12);
        rightRotY?.(baseRightRotY + nx * 16);
        rightRotX?.(4 - ny * 12);
      };

      const handleMouseLeave = () => {
        leftRotY?.(baseLeftRotY);
        leftRotX?.(4);
        rightRotY?.(baseRightRotY);
        rightRotX?.(4);
      };

      stageEl.addEventListener("mousemove", handleMouseMove);
      stageEl.addEventListener("mouseleave", handleMouseLeave);

      return () => {
        stageEl.removeEventListener("mousemove", handleMouseMove);
        stageEl.removeEventListener("mouseleave", handleMouseLeave);
      };
    }, stageRef);

    return () => ctx.revert();
  }, [focus]);

  return (
    <div className="space-y-8">
      {/* Mode Switcher */}
      <div className="gsap-hero flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => setFocus("both")}
          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
            focus === "both"
              ? "bg-blue-900 text-white shadow-xs"
              : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
          }`}
        >
          Perbandingan 3D (PDF → Excel)
        </button>
        <button
          type="button"
          onClick={() => setFocus("pdf")}
          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
            focus === "pdf"
              ? "bg-blue-900 text-white shadow-xs"
              : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
          }`}
        >
          Fokus Input PDF
        </button>
        <button
          type="button"
          onClick={() => setFocus("excel")}
          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
            focus === "excel"
              ? "bg-emerald-700 text-white shadow-xs"
              : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
          }`}
        >
          Fokus Output Excel (.xlsx)
        </button>
      </div>

      {/* Dual 3D Google Pixel 9 Stage */}
      <div
        ref={stageRef}
        className="relative flex flex-col lg:flex-row items-center justify-center gap-10 lg:gap-6 py-4"
      >
        {/* Background Glow */}
        <div
          className="pointer-events-none absolute inset-x-10 top-1/2 -translate-y-1/2 h-72 rounded-full bg-gradient-to-r from-blue-200/40 via-indigo-100/30 to-emerald-200/40 blur-3xl"
          aria-hidden
        />

        {(focus === "both" || focus === "pdf") && (
          <GooglePixel9Frame
            variant="obsidian"
            roleClass="gsap-phone-left"
            badgeText="Input · Dokumen PDF"
            badgeColor="blue"
            appTitle="Mutasi_Rekening_Nov26.pdf"
            appSubtitle="PT Nusantara Maju Jaya · Dummy"
            canvasType="pdf"
            footerPill="Google Pixel 9 · Live Canvas · Klik zoom"
            onZoom={() => setLightbox("pdf")}
          />
        )}

        {focus === "both" && (
          <div className="gsap-connector relative z-10 flex flex-col items-center gap-2 my-2 lg:mx-2">
            <div className="w-12 h-12 rounded-2xl bg-blue-900 text-white shadow-lg flex items-center justify-center ring-4 ring-white">
              <ArrowRight className="gsap-connector-arrow w-5 h-5 rotate-90 lg:rotate-0" />
            </div>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-slate-200 text-[11px] font-semibold text-slate-700 shadow-xs whitespace-nowrap">
              <Sparkles className="w-3 h-3 text-blue-900" />
              Convert PDF ke Excel
            </span>
          </div>
        )}

        {(focus === "both" || focus === "excel") && (
          <GooglePixel9Frame
            variant="porcelain"
            roleClass="gsap-phone-right"
            badgeText="Output · Excel (.xlsx)"
            badgeColor="emerald"
            appTitle="AnyConverter_Output.xlsx"
            appSubtitle="Rumus Saldo · Dropdown · AutoFilter"
            canvasType="excel"
            footerPill="Google Pixel 9 · Live Canvas · Klik zoom"
            onZoom={() => setLightbox("excel")}
          />
        )}
      </div>

      {/* Lightbox Modal showing larger HiDPI Live Canvas */}
      {lightbox && (
        <div
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl border border-slate-200"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <p className="text-sm font-semibold text-slate-900">
                {lightbox === "pdf"
                  ? "Simulasi Input — Dokumen PDF (Data Dummy)"
                  : "Simulasi Output — File Excel (.xlsx) Siap Pakai (Data Dummy)"}
              </p>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 bg-slate-50 flex justify-center">
              <div className="w-full max-w-[520px] rounded-xl overflow-hidden border border-slate-200 bg-white shadow-sm">
                {lightbox === "pdf" ? (
                  <PdfDummyCanvas width={360} height={310} />
                ) : (
                  <ExcelDummyCanvas width={480} height={290} />
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
