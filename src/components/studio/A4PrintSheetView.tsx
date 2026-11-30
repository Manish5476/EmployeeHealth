import React, { useEffect, useState } from "react";
import { Printer } from "lucide-react";
import type { CardOrientation } from "@/components/studio/Cr80CardFaces";

export type A4SheetMode = "both" | "fronts" | "backs";

interface A4PrintSheetViewProps {
  mode: A4SheetMode;
  orientation: CardOrientation;
  cropMarks: boolean;
  selectedCount: number;
  onModeChange: (mode: A4SheetMode) => void;
  onOrientationChange: (orientation: CardOrientation) => void;
  onToggleCropMarks: () => void;
  renderSlots: (mode: A4SheetMode) => Promise<string[]>;
}

export const A4PrintSheetView: React.FC<A4PrintSheetViewProps> = ({
  mode,
  orientation,
  cropMarks,
  selectedCount,
  onModeChange,
  onOrientationChange,
  onToggleCropMarks,
  renderSlots,
}) => {
  const [slots, setSlots] = useState<string[]>([]);
  const [rendering, setRendering] = useState(false);
  const isPortrait = orientation === "portrait";
  const perPage = isPortrait ? 9 : 10;

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (selectedCount === 0) {
        setSlots([]);
        return;
      }
      setRendering(true);
      try {
        const urls = await renderSlots(mode);
        if (!cancelled) setSlots(urls);
      } finally {
        if (!cancelled) setRendering(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [mode, orientation, selectedCount, renderSlots]);

  const pages: string[][] = [];
  for (let i = 0; i < slots.length; i += perPage) {
    pages.push(slots.slice(i, i + perPage));
  }

  const handlePrint = () => {
    const mount = document.getElementById("cr80-print-mount");
    const gridCls = isPortrait ? "cr80-print-a4-grid-portrait" : "cr80-print-a4-grid";
    const slotCls = isPortrait ? "cr80-print-slot-portrait" : "cr80-print-slot";
    if (mount && pages.length > 0) {
      mount.innerHTML = pages
        .map(
          (pageSlots) => `
          <div class="cr80-print-page">
            <div class="${gridCls}">
              ${pageSlots
                .map((src) => `<div class="${slotCls}"><img src="${src}" alt="CR80"/></div>`)
                .join("")}
            </div>
          </div>
        `,
        )
        .join("");
    }
    setTimeout(() => window.print(), 120);
  };

  return (
    <>
      <div id="cr80-print-mount" />
      <div className="flex-1 flex flex-col items-center p-4 sm:p-6 gap-5 w-full">
        {/* Print Sheet Controls Pill */}
        <div className="studio-glass-pill rounded-2xl px-3.5 py-2 flex flex-wrap items-center justify-center gap-3 z-20">
          <div className="flex items-center p-0.5 rounded-lg bg-[var(--app-bg)] border border-[var(--app-border)] text-xs">
            {(
              [
                ["both", "Front + Back Row"],
                ["fronts", "Fronts Sheet"],
                ["backs", "Backs Duplex"],
              ] as const
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={() => onModeChange(m)}
                className={`px-2.5 py-1 rounded-md font-medium transition-all cursor-pointer ${
                  mode === m
                    ? "bg-[var(--app-surface-2)] text-[var(--app-text)] shadow-sm"
                    : "text-[var(--app-text-muted)] hover:text-[var(--app-text)]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="w-px h-4 bg-[var(--app-border)] hidden sm:block" />

          {/* Orientation Toggle */}
          <div className="flex items-center p-0.5 rounded-lg bg-[var(--app-bg)] border border-[var(--app-border)] text-[11px]">
            <button
              type="button"
              onClick={() => onOrientationChange("landscape")}
              title="Horizontal 85.6 × 54 mm (10-Up)"
              className={`px-2 py-1 rounded-md font-medium flex items-center gap-1 transition-all cursor-pointer ${
                !isPortrait
                  ? "bg-[var(--app-surface-2)] text-[var(--app-text)] shadow-sm"
                  : "text-[var(--app-text-muted)] hover:text-[var(--app-text)]"
              }`}
            >
              <span className="w-3.5 h-2.5 rounded-[2px] border border-current inline-block" />
              <span className="font-mono text-[10px]">85.6×54</span>
            </button>
            <button
              type="button"
              onClick={() => onOrientationChange("portrait")}
              title="Vertical 54 × 85.6 mm (9-Up)"
              className={`px-2 py-1 rounded-md font-medium flex items-center gap-1 transition-all cursor-pointer ${
                isPortrait
                  ? "bg-[var(--app-surface-2)] text-[var(--app-text)] shadow-sm"
                  : "text-[var(--app-text-muted)] hover:text-[var(--app-text)]"
              }`}
            >
              <span className="w-2.5 h-3.5 rounded-[2px] border border-current inline-block" />
              <span className="font-mono text-[10px]">54×85.6</span>
            </button>
          </div>

          <div className="w-px h-4 bg-[var(--app-border)] hidden sm:block" />

          <label className="flex items-center gap-2 text-xs text-[var(--app-text)] cursor-pointer select-none">
            <span>Crop Marks</span>
            <button
              type="button"
              onClick={onToggleCropMarks}
              className={`relative w-9 h-5 rounded-full transition-colors cursor-pointer ${
                cropMarks ? "bg-[var(--app-accent)]" : "bg-[var(--app-border)]"
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                  cropMarks ? "translate-x-4" : "translate-x-0"
                }`}
              />
            </button>
          </label>

          <button
            type="button"
            disabled={slots.length === 0 || rendering}
            onClick={handlePrint}
            className="px-3.5 py-1.5 rounded-lg bg-[var(--app-accent)] hover:opacity-90 disabled:opacity-50 text-white font-semibold text-xs flex items-center gap-1.5 shadow-md transition-all cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Print A4 Sheet
          </button>
        </div>

        {/* A4 Paper Preview */}
        <div className="w-full flex flex-col items-center gap-6 pb-8">
          {selectedCount === 0 ? (
            <div className="studio-glass-pill rounded-2xl p-8 text-center max-w-md space-y-2">
              <div className="text-sm font-semibold text-white">
                No cards selected for A4 sheet
              </div>
              <p className="text-xs text-zinc-400">
                Check one or more Primary Employees or Family Dependents in the Left Directory Tree
                to populate the 10-Up A4 print sheet.
              </p>
            </div>
          ) : rendering ? (
            <div className="text-xs font-mono text-zinc-400 py-10">
              Rendering high-resolution 300 DPI CR80 sheet preview...
            </div>
          ) : (
            pages.map((pageSlots, pIdx) => {
              const padded: Array<string | null> = [...pageSlots];
              while (padded.length < perPage) padded.push(null);

              return (
                <div key={pIdx} className="a4-paper-sheet">
                  <div className="flex items-center justify-between text-[9px] font-mono text-zinc-400 pb-2 border-b border-zinc-200 mb-3">
                    <span>
                      CR80 HEALTH ID STUDIO · {perPage}-UP A4 (210 × 297 mm) ·{" "}
                      {isPortrait ? "PORTRAIT" : "LANDSCAPE"} · {mode.toUpperCase()}
                    </span>
                    <span>
                      PAGE {pIdx + 1} OF {pages.length}
                    </span>
                  </div>

                  <div className={isPortrait ? "a4-grid-3x3" : "a4-grid-2x5"}>
                    {padded.map((imgSrc, idx) =>
                      imgSrc ? (
                        <div
                          key={idx}
                          className={`${
                            isPortrait ? "a4-crop-cell-portrait" : "a4-crop-cell"
                          } ${cropMarks ? "a4-crop-marks-on" : ""}`}
                        >
                          <span className="a4-crop-mark a4-crop-tl" />
                          <span className="a4-crop-mark a4-crop-tr" />
                          <span className="a4-crop-mark a4-crop-bl" />
                          <span className="a4-crop-mark a4-crop-br" />
                          <img
                            src={imgSrc}
                            alt={`CR80 Slot ${idx + 1}`}
                            className="w-full h-full object-contain rounded-[4px] shadow-sm"
                          />
                        </div>
                      ) : (
                        <div
                          key={idx}
                          className={`${
                            isPortrait ? "a4-crop-cell-portrait" : "a4-crop-cell"
                          } rounded-lg border border-dashed border-zinc-200 flex items-center justify-center text-[9px] font-mono text-zinc-300`}
                        >
                          EMPTY
                        </div>
                      ),
                    )}
                  </div>

                  <div className="flex items-center justify-between text-[8px] font-mono text-zinc-400 pt-2 border-t border-zinc-200 mt-3">
                    <span>
                      ISO/IEC 7810 ID-1 ({isPortrait ? "53.98 × 85.60 mm" : "85.60 × 53.98 mm"})
                    </span>
                    <span>PRINT AT 100% ACTUAL SCALE</span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </>
  );
};
