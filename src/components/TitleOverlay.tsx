import React, { useState } from 'react';
import { Dices, Play, RotateCcw } from 'lucide-react';

interface TitleOverlayProps {
  initialSeed: number;
  hasSavedGame: boolean;
  onStartNewGame: (seed: number) => void;
  onResumeSaved: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  initialSeed,
  hasSavedGame,
  onStartNewGame,
  onResumeSaved,
}) => {
  const [seedInput, setSeedInput] = useState<string>(String(initialSeed));

  const parsedSeed = () => {
    const n = Number.parseInt(seedInput, 10);
    return Number.isFinite(n) && n > 0 ? n : 4201;
  };

  const randomizeSeed = () => {
    const next = Math.floor(1000 + Math.random() * 90000);
    setSeedInput(String(next));
  };

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none">
      {/* Left gradient scrim for high legibility over live 3D castle flyover */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, rgba(14,19,17,0.92) 0%, rgba(14,19,17,0.72) 38%, rgba(14,19,17,0.12) 72%, rgba(14,19,17,0.0) 100%)',
        }}
      />

      <div className="relative z-10 flex flex-col justify-center flex-1 px-8 md:px-16 max-w-xl pointer-events-auto">
        {/* Custom SVG Heraldic Crest Lockup */}
        <div className="mb-6 flex items-center gap-4">
          <svg
            viewBox="0 0 64 64"
            className="w-14 h-14 shrink-0"
            aria-hidden="true"
          >
            <path
              d="M32 4 L56 14 V32 C56 46 45 55 32 60 C19 55 8 46 8 32 V14 Z"
              fill="#1f2924"
              stroke="#d4a64a"
              strokeWidth="2.5"
            />
            <path
              d="M21 44 V26 H25 V29 H29 V24 H35 V29 H39 V26 H43 V44 Z"
              fill="#d4a64a"
            />
            <rect x="29" y="34" width="6" height="10" fill="#161c19" />
          </svg>
          <div>
            <p className="text-xs tracking-widest uppercase text-[#c7b595]">
              Fortress Strategy Prototype
            </p>
            <h1 className="font-display text-4xl md:text-5xl font-bold tracking-wide text-[#f6efe2]">
              Bastion Ward
            </h1>
          </div>
        </div>

        <p className="text-sm md:text-base text-[#cfc6b6] leading-relaxed mb-8 max-w-md">
          Command your workers to gather timber, iron, and gold. Raise palisade walls,
          upgrade your keep, recruit garrison troops, and hold the settlement against
          multi-directional raids.
        </p>

        {/* Map Seed Control */}
        <div className="mb-6 max-w-xs">
          <label
            htmlFor="map-seed-input"
            className="block text-xs font-medium text-[#b8af9e] mb-1.5"
          >
            Map Seed
          </label>
          <div className="flex items-center gap-2">
            <input
              id="map-seed-input"
              type="number"
              min={1}
              max={999999}
              value={seedInput}
              onChange={(e) => setSeedInput(e.target.value)}
              className="w-full px-3 py-2 bg-[#1a221e] border border-[#3a473f] rounded text-sm text-[#f4efe6] font-mono-num focus:outline-none focus:border-[#d4a64a]"
            />
            <button
              type="button"
              onClick={randomizeSeed}
              aria-label="Randomize map seed"
              className="p-2.5 bg-[#222c27] hover:bg-[#2c3832] border border-[#3a473f] rounded text-[#e4d8c1] transition-colors cursor-pointer"
            >
              <Dices className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Menu Actions (<= 3 actions) */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={() => onStartNewGame(parsedSeed())}
            className="inline-flex items-center gap-2.5 px-6 py-3 bg-[#c8963e] hover:bg-[#d8a74e] text-[#141715] font-semibold text-sm rounded transition-colors cursor-pointer whitespace-nowrap"
          >
            <Play className="w-4 h-4 fill-current" />
            New Game
          </button>

          {hasSavedGame && (
            <button
              type="button"
              onClick={onResumeSaved}
              className="inline-flex items-center gap-2 px-5 py-3 bg-[#222b26] hover:bg-[#2d3832] text-[#f2eadb] border border-[#45534a] font-medium text-sm rounded transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              Resume Saved Run
            </button>
          )}
        </div>
      </div>

      {/* Bottom flat control hint */}
      <div className="relative z-10 px-8 md:px-16 pb-6 text-xs text-[#a39d90]">
        WASD or Arrows Pan · Scroll Zoom · Left-Click Select · Right-Click Command · P Pause
      </div>
    </div>
  );
};
