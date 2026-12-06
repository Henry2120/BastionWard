import React from 'react';
import { Home, Play, RotateCcw, Save } from 'lucide-react';
import { HudSnapshot } from '../game/types';

interface StatusModalsProps {
  hud: HudSnapshot;
  onResume: () => void;
  onSave: () => void;
  onRestart: () => void;
  onMainMenu: () => void;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const StatusModals: React.FC<StatusModalsProps> = ({
  hud,
  onResume,
  onSave,
  onRestart,
  onMainMenu,
}) => {
  if (hud.phase !== 'paused' && hud.phase !== 'gameover') return null;

  const isGameOver = hud.phase === 'gameover';

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0c100e]/78 px-4">
      <div className="w-full max-w-md bg-[#171e1b] border border-[#3a4740] rounded-md p-6 shadow-2xl">
        <h2 className="font-display text-2xl font-bold text-[#f6efe2] mb-1">
          {isGameOver ? 'Keep Breached — Game Over' : 'Settlement Paused'}
        </h2>
        <p className="text-sm text-[#a8b2ab] mb-5">
          {isGameOver
            ? 'Enemy raiders broke through your defenses and destroyed the Main Castle.'
            : 'Command and simulation are suspended. Save locally or resume play.'}
        </p>

        <div className="grid grid-cols-2 gap-3 mb-6 p-3 bg-[#121715] border border-[#29332d] rounded">
          <div>
            <span className="block text-[11px] text-[#909b94]">Time Survived</span>
            <span className="font-mono-num text-base font-semibold text-[#f4efe6]">
              {formatDuration(hud.stats.elapsedSeconds)}
            </span>
          </div>
          <div>
            <span className="block text-[11px] text-[#909b94]">Castle Tier</span>
            <span className="font-mono-num text-base font-semibold text-[#e6c478]">
              Level {hud.castleLevel}
            </span>
          </div>
          <div>
            <span className="block text-[11px] text-[#909b94]">Raiders Defeated</span>
            <span className="font-mono-num text-base font-semibold text-[#f4efe6]">
              {hud.stats.enemiesDefeated}
            </span>
          </div>
          <div>
            <span className="block text-[11px] text-[#909b94]">Structures Built</span>
            <span className="font-mono-num text-base font-semibold text-[#f4efe6]">
              {hud.stats.buildingsConstructed}
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          {!isGameOver && (
            <button
              type="button"
              onClick={onResume}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#c8963e] hover:bg-[#d8a74e] text-[#141715] font-semibold text-sm rounded transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              Resume Game
            </button>
          )}

          {!isGameOver && (
            <button
              type="button"
              onClick={onSave}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#222c27] hover:bg-[#2c3832] text-[#f4efe6] border border-[#3c4a42] font-medium text-sm rounded transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              Save Settlement Locally
            </button>
          )}

          <button
            type="button"
            data-start={isGameOver ? 'true' : undefined}
            onClick={onRestart}
            className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 font-semibold text-sm rounded transition-colors cursor-pointer ${
              isGameOver
                ? 'bg-[#c8963e] hover:bg-[#d8a74e] text-[#141715]'
                : 'bg-[#222c27] hover:bg-[#2c3832] text-[#f4efe6] border border-[#3c4a42] font-medium'
            }`}
          >
            <RotateCcw className="w-4 h-4" />
            Restart Run
          </button>

          <button
            type="button"
            onClick={onMainMenu}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-transparent hover:bg-[#202924] text-[#c7c0b2] border border-[#313c36] font-medium text-sm rounded transition-colors cursor-pointer"
          >
            <Home className="w-4 h-4" />
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
};
