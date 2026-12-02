"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import {
  ArrowUpRight,
  Check,
  FileSpreadsheet,
  FileText,
  Maximize2,
  Wifi,
  BatteryCharging,
  X,
} from "lucide-react";
import {
  ExcelDummyCanvas,
  PdfDummyCanvas,
} from "@/components/PhoneCanvasPreviews";

export function FinyonHero3D() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [activeView, setActiveView] = useState<"excel" | "pdf">("excel");
  const [lightbox, setLightbox] = useState<"pdf" | "excel" | null>(null);

  useEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl) return;

    const ctx = gsap.context(() => {
      const phone = stageEl.querySelector(".gsap-main-phone");
      const orbs = stageEl.querySelectorAll(".gsap-orb");

      // Phone 3D entrance
      if (phone) {
        gsap.fromTo(
          phone,
          {
            opacity: 0,
            y: 60,
            scale: 0.9,
            rotateY: 24,
            rotateX: 10,
            rotateZ: -7,
          },
          {
            opacity: 1,
            y: 0,
            scale: 1,
            rotateY: 16,
            rotateX: 5,
            rotateZ: -4,
            duration: 1.05,
            ease: "power3.out",
          }
        );

        // Gentle floating levitation
        gsap.to(phone, {
          y: -10,
          duration: 3.0,
          repeat: -1,
          yoyo: true,
          ease: "sine.inOut",
          delay: 0.9,
        });
      }

      // Floating 3D coins/medals staggered pop + async levitation
      orbs.forEach((orb, idx) => {
        gsap.fromTo(
          orb,
          { opacity: 0, scale: 0.5, y: 30 },
          {
            opacity: 1,
            scale: 1,
            y: 0,
            duration: 0.85,
            delay: 0.25 + idx * 0.1,
            ease: "back.out(1.6)",
          }
        );

        gsap.to(orb, {
          y: idx % 2 === 0 ? -12 : 10,
          rotation: idx % 2 === 0 ? 4 : -4,
          duration: 2.6 + idx * 0.35,
          repeat: -1,
          yoyo: true,
          ease: "sine.inOut",
          delay: 0.8 + idx * 0.2,
        });
      });

      // Interactive 3D mouse-tilt parallax
      const phoneRotY = phone
        ? gsap.quickTo(phone, "rotateY", { duration: 0.5, ease: "power2.out" })
        : null;
      const phoneRotX = phone
        ? gsap.quickTo(phone, "rotateX", { duration: 0.5, ease: "power2.out" })
        : null;

      const handleMouseMove = (e: MouseEvent) => {
        const rect = stageEl.getBoundingClientRect();
        const nx = (e.clientX - rect.left) / rect.width - 0.5;
        const ny = (e.clientY - rect.top) / rect.height - 0.5;

        phoneRotY?.(16 + nx * 16);
        phoneRotX?.(5 - ny * 12);
      };

      const handleMouseLeave = () => {
        phoneRotY?.(16);
        phoneRotX?.(5);
      };

      stageEl.addEventListener("mousemove", handleMouseMove);
      stageEl.addEventListener("mouseleave", handleMouseLeave);

      return () => {
        stageEl.removeEventListener("mousemove", handleMouseMove);
        stageEl.removeEventListener("mouseleave", handleMouseLeave);
      };
    }, stageRef);

    return () => ctx.revert();
  }, []);

  return (
    <div
      ref={stageRef}
      className="relative w-full h-full flex items-center justify-center py-12 sm:py-16 lg:py-20 px-6 select-none"
    >
      {/* Decorative dark navy organic blob behind phone (matching reference) */}
      <div
        className="pointer-events-none absolute left-4 sm:left-8 top-1/2 -translate-y-1/2 w-56 h-72 rounded-[48%_52%_60%_40%/50%_42%_58%_50%] bg-blue-950/75 blur-[1px] -rotate-12"
        aria-hidden
      />

      {/* Floor elliptical shadow under 3D phone */}
      <div
        className="pointer-events-none absolute bottom-10 sm:bottom-12 left-1/2 -translate-x-[58%] w-56 sm:w-64 h-10 rounded-full bg-blue-950/60 blur-md -rotate-6"
        aria-hidden
      />

      {/* 3D Google Pixel 9 Satin Silver Device (seamless 1px-stepped solid aluminum extrusion) */}
      <div className="relative z-10 [perspective:1400px] -translate-x-2 sm:-translate-x-8">
        <div
          style={{
            boxShadow: [
              "inset 1.5px 1.5px 0px rgba(255,255,255,0.95)",
              "inset -1px -1px 0px rgba(71,85,105,0.45)",
              "-1px 1px 0px #f1f5f9",
              "-2px 2px 0px #e2e8f0",
              "-3px 3px 0px #e2e8f0",
              "-4px 4px 0px #cbd5e1",
              "-5px 5px 0px #cbd5e1",
              "-6px 6px 0px #cbd5e1",
              "-7px 7px 0px #94a3b8",
              "-8px 8px 0px #94a3b8",
              "-9px 9px 0px #64748b",
              "-10px 10px 0px #64748b",
              "-11px 11px 0px #475569",
              "-12px 12px 0px #475569",
              "-26px 36px 52px -8px rgba(15,23,42,0.5)",
            ].join(", "),
          }}
          className="gsap-main-phone relative w-[245px] sm:w-[270px] rounded-[42px] p-[5px] bg-gradient-to-br from-white via-slate-200 to-slate-400 will-change-transform [transform-style:preserve-3d]"
        >
          {/* Pixel 9 right-side silver aluminum hardware buttons */}
          <div
            className="absolute -right-[3px] top-[92px] w-[3px] h-9 rounded-r-sm bg-gradient-to-b from-white via-slate-200 to-slate-400 shadow-xs"
            aria-hidden
          />
          <div
            className="absolute -right-[3px] top-[142px] w-[3px] h-14 rounded-r-sm bg-gradient-to-b from-white via-slate-200 to-slate-400 shadow-xs"
            aria-hidden
          />

          {/* Inner Black Bezel */}
          <div className="relative bg-slate-950 rounded-[37px] p-[8px] overflow-hidden ring-1 ring-black/60">
            {/* Subtle diagonal glass reflection across screen */}
            <div
              className="pointer-events-none absolute inset-0 z-20 bg-gradient-to-tr from-transparent via-white/[0.04] to-white/[0.12]"
              aria-hidden
            />
            {/* Screen */}
            <div className="relative bg-slate-950 rounded-[30px] overflow-hidden flex flex-col h-[450px] sm:h-[485px]">
              {/* Status Bar + Centered Pixel 9 Punch Hole */}
              <div className="px-5 pt-2.5 pb-2 flex items-center justify-between text-[10px] font-semibold text-white/90">
                <span>09:41</span>
                <div className="w-3 h-3 rounded-full bg-black ring-2 ring-slate-800" />
                <div className="flex items-center gap-1.5 text-white/80">
                  <Wifi className="w-3 h-3" />
                  <BatteryCharging className="w-3.5 h-3.5 text-emerald-400" />
                </div>
              </div>

              {/* Phone Screen Title + PDF/Excel Pill Switcher */}
              <div className="px-4 pt-2 pb-3 text-center space-y-2.5">
                <p className="text-base font-bold text-white leading-tight tracking-tight">
                  Converter
                  <br />
                  PDF ke Excel
                </p>

                <div className="inline-flex items-center p-0.5 rounded-full bg-white/10 border border-white/15">
                  <button
                    type="button"
                    onClick={() => setActiveView("pdf")}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold transition-colors cursor-pointer ${
                      activeView === "pdf"
                        ? "bg-blue-500 text-white shadow-xs"
                        : "text-slate-300 hover:text-white"
                    }`}
                  >
                    <FileText className="w-3 h-3" />
                    PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveView("excel")}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold transition-colors cursor-pointer ${
                      activeView === "excel"
                        ? "bg-emerald-500 text-white shadow-xs"
                        : "text-slate-300 hover:text-white"
                    }`}
                  >
                    <FileSpreadsheet className="w-3 h-3" />
                    Excel
                  </button>
                </div>
              </div>

              {/* Stacked Card Effect + Live HTML5 Canvas */}
              <div className="flex-1 px-2.5 pb-2.5 flex flex-col">
                {/* Decorative stacked card lips above canvas (inspired by Finyon card stack) */}
                <div className="mx-3 h-2.5 rounded-t-xl bg-blue-400/90" />
                <div className="mx-1.5 h-2.5 rounded-t-xl bg-emerald-400/90 -mt-0.5" />

                <div
                  onClick={() => setLightbox(activeView)}
                  className="relative flex-1 -mt-0.5 rounded-2xl bg-white overflow-hidden border border-white/20 shadow-lg cursor-zoom-in group"
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setLightbox(activeView);
                    }}
                    className="absolute top-2 right-2 z-10 p-1.5 rounded-full bg-slate-900/75 text-white hover:bg-blue-900 transition-colors cursor-pointer"
                    title="Perbesar preview"
                  >
                    <Maximize2 className="w-3 h-3" />
                  </button>

                  {activeView === "pdf" ? (
                    <PdfDummyCanvas width={235} height={285} />
                  ) : (
                    <ExcelDummyCanvas width={235} height={285} />
                  )}
                </div>
              </div>

              {/* Home Gesture Pill */}
              <div className="pb-2 flex justify-center">
                <div className="w-20 h-1 rounded-full bg-white/30" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* FLOATING 3D ORBS & MEDALLIONS (overlapping blue/white split border) */}
      {/* =================================================================== */}

      {/* 1. Top-center glossy green-blue 3D Arrow Coin (overlapping top-right corner of phone) */}
      <div
        className="gsap-orb pointer-events-none absolute top-6 sm:top-12 right-3 sm:right-[18%] lg:right-2 z-20 w-14 h-14 sm:w-22 sm:h-22 rounded-full bg-gradient-to-br from-lime-300 via-emerald-500 to-teal-700 p-[4px] sm:p-[5px] shadow-[6px_12px_24px_rgba(16,185,129,0.45),inset_0_2px_6px_rgba(255,255,255,0.65)] flex items-center justify-center"
        aria-hidden
      >
        <div className="w-full h-full rounded-full bg-gradient-to-br from-emerald-500 to-blue-800 flex items-center justify-center shadow-inner">
          <ArrowUpRight className="w-6 h-6 sm:w-9 sm:h-9 text-white stroke-[2.75]" />
        </div>
      </div>

      {/* 2. Center-right large 3D Checkmark Medallion (BALANCED, tightly clustered next to phone) */}
      <div
        className="gsap-orb pointer-events-none absolute top-[38%] right-2 sm:right-[4%] lg:-right-8 z-20 w-20 h-20 sm:w-32 sm:h-32 rounded-full bg-gradient-to-br from-white via-slate-100 to-blue-200 p-1.5 sm:p-2.5 shadow-[10px_18px_36px_rgba(30,58,138,0.32),inset_0_2px_8px_rgba(255,255,255,0.9)] flex items-center justify-center border border-white"
        aria-hidden
      >
        <div className="w-full h-full rounded-full bg-gradient-to-br from-lime-400 via-emerald-500 to-green-600 p-1.5 sm:p-2.5 shadow-inner flex items-center justify-center">
          <div className="w-full h-full rounded-full bg-gradient-to-br from-blue-600 to-blue-900 flex items-center justify-center shadow-md">
            <Check className="w-6 h-6 sm:w-9 sm:h-9 text-lime-300 stroke-[3.2]" />
          </div>
        </div>
      </div>

      {/* 3. Metallic Silver Ring Coin (.XLSX, tucked right next to Checkmark Medallion) */}
      <div
        className="gsap-orb pointer-events-none hidden sm:flex absolute top-[28%] -right-10 lg:-right-22 z-10 w-22 h-22 rounded-full bg-gradient-to-br from-slate-200 via-slate-400 to-slate-600 p-2 shadow-[8px_14px_28px_rgba(15,23,42,0.28)] items-center justify-center border border-white/70"
        aria-hidden
      >
        <div className="w-full h-full rounded-full bg-gradient-to-br from-slate-500 to-slate-800 flex items-center justify-center text-white font-bold text-xs tracking-tight shadow-inner">
          .XLSX
        </div>
      </div>

      {/* 4. Bottom-right Blue 3D Currency Coin ("Rp", overlapping bottom-right of phone) */}
      <div
        className="gsap-orb pointer-events-none absolute bottom-6 sm:bottom-12 right-3 sm:right-[14%] lg:-right-2 z-20 w-14 h-14 sm:w-22 sm:h-22 rounded-full bg-gradient-to-br from-indigo-300 via-blue-600 to-indigo-900 p-1.5 sm:p-2 shadow-[8px_14px_28px_rgba(30,58,138,0.4)] flex items-center justify-center border border-indigo-200/70"
        aria-hidden
      >
        <div className="w-full h-full rounded-full border-2 border-white/30 flex items-center justify-center text-white font-extrabold text-base sm:text-xl">
          Rp
        </div>
      </div>

      {/* 5. Small Yellow-Gold Orbital Ring + Dots */}
      <div
        className="gsap-orb pointer-events-none hidden sm:block absolute top-14 -right-8 lg:-right-18 w-8 h-8 rounded-full border-[5px] border-amber-400 shadow-sm"
        aria-hidden
      />
      <div
        className="pointer-events-none hidden sm:block absolute top-12 right-10 w-2 h-2 rounded-full bg-blue-600"
        aria-hidden
      />
      <div
        className="pointer-events-none hidden sm:block absolute top-24 -right-20 w-1.5 h-1.5 rounded-full bg-blue-500"
        aria-hidden
      />

      {/* Lightbox Modal for full-size HiDPI Live Canvas inspection */}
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
