import React, { useEffect, useState } from 'react';
import {
  ArrowUpCircle,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Hammer,
  Move,
  Pause,
  Pickaxe,
  Save,
  Shield,
  Swords,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  BUILDING_DEFS,
  BuildingKind,
  CASTLE_TIERS,
  CombatBehaviorMode,
  HudSnapshot,
  ResourceType,
  SoldierModelId,
} from '../game/types';
import { canAfford } from '../game/rules';
import {
  CURRENT_RECRUIT_MODEL_ID,
  CURRENT_RECRUIT_STUDENT_ID,
  StudentDefinition,
} from '../game/studentRegistry';
import { StudentRecruitPicker } from './StudentRecruitPicker';

interface GameHudProps {
  hud: HudSnapshot;
  muted: boolean;
  onToggleMute: () => void;
  onSetSpeed: (speed: 1 | 2) => void;
  onPause: () => void;
  onSave: () => void;
  onSelectBuild: (kind: BuildingKind | null) => void;
  onUpgradeCastle: () => void;
  onDismantleBuilding: (buildingId: string) => void;
  onRecruitSoldier: (modelId: SoldierModelId) => void;
  onSelectWorker: (id: string) => void;
  onSelectSoldier: (id: string) => void;
  onSelectCastle: () => void;
  onAssignWorkerResource: (workerId: string, resource: ResourceType) => void;
  onSetSoldierBehavior: (soldierId: string, mode: CombatBehaviorMode) => void;
  onSetCommandMode: (mode: 'none' | 'move' | 'attack' | 'defend' | 'gather') => void;
  onTriggerTestRaid: () => void;
}

const BUILD_LIST: BuildingKind[] = ['wall', 'tower', 'barracks', 'storage', 'outpost'];

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  muted,
  onToggleMute,
  onSetSpeed,
  onPause,
  onSave,
  onSelectBuild,
  onUpgradeCastle,
  onDismantleBuilding,
  onRecruitSoldier,
  onSelectWorker,
  onSelectSoldier,
  onSelectCastle,
  onAssignWorkerResource,
  onSetSoldierBehavior,
  onSetCommandMode,
  onTriggerTestRaid,
}) => {
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [recruitStudentId, setRecruitStudentId] = useState<string>(CURRENT_RECRUIT_STUDENT_ID);
  const [recruitVariantId, setRecruitVariantId] = useState<SoldierModelId>(CURRENT_RECRUIT_MODEL_ID);
  const [pendingDismantle, setPendingDismantle] = useState<{
    id: string;
    kind: BuildingKind;
    title: string;
  } | null>(null);

  useEffect(() => {
    setPendingDismantle(null);
  }, [hud.selected?.id, hud.selected?.kind]);

  useEffect(() => {
    if (!pendingDismantle) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setPendingDismantle(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [pendingDismantle]);

  const handleSelectRecruitStudent = (student: StudentDefinition) => {
    setRecruitStudentId(student.id);
    setRecruitVariantId(student.defaultVariantId);
  };

  const canDismantleSelected = Boolean(
    hud.selected?.kind === 'building' &&
      hud.selected.buildingKind &&
      hud.selected.buildingKind !== 'castle',
  );
  const pendingRefundCost = pendingDismantle ? BUILDING_DEFS[pendingDismantle.kind].cost : null;
  const pendingIsDropoff = pendingDismantle ? Boolean(BUILDING_DEFS[pendingDismantle.kind].isDropoff) : false;

  const castleTier = CASTLE_TIERS[hud.castleLevel];
  const castleRatio = Math.max(0, Math.min(100, Math.round((hud.castleHp / Math.max(1, hud.castleMaxHp)) * 100)));

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between">
      {/* Top Perimeter Resource & Control Bar */}
      <header className="pointer-events-auto flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-[#151b18]/92 border-b border-[#333f38] text-sm">
        {/* Resources & Population */}
        <div className="flex items-center gap-5">
          <div className="flex items-center gap-2" title="Wood">
            <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
              <path d="M12 3 L19 14 H14 V21 H10 V14 H5 Z" fill="#529e4c" stroke="#182217" strokeWidth="1.5" />
            </svg>
            <span className="text-xs text-[#a5b0a8]">Wood</span>
            <span className="font-mono-num font-semibold text-[#f5efe4]">
              {Math.round(hud.resources.wood)}
            </span>
          </div>

          <div className="flex items-center gap-2" title="Iron">
            <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
              <polygon points="12,3 20,9 17,20 7,20 4,9" fill="#9ca8b8" stroke="#1b2026" strokeWidth="1.5" />
            </svg>
            <span className="text-xs text-[#a5b0a8]">Iron</span>
            <span className="font-mono-num font-semibold text-[#f5efe4]">
              {Math.round(hud.resources.iron)}
            </span>
          </div>

          <div className="flex items-center gap-2" title="Gold">
            <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
              <polygon points="12,2 19,12 12,22 5,12" fill="#e8b931" stroke="#2b2108" strokeWidth="1.5" />
            </svg>
            <span className="text-xs text-[#a5b0a8]">Gold</span>
            <span className="font-mono-num font-semibold text-[#f7d86b]">
              {Math.round(hud.resources.gold)}
            </span>
          </div>

          <span className="text-[#3e4c44]" aria-hidden="true">|</span>

          <div className="flex items-center gap-3 text-xs text-[#c2ccc5]">
            <span>
              Workers <strong className="font-mono-num text-[#f5efe4]">{hud.workerCount}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Soldiers <strong className="font-mono-num text-[#f5efe4]">{hud.soldierCount}</strong>
            </span>
            {hud.enemyCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#fca5a5]">
                  Raiders <strong className="font-mono-num">{hud.enemyCount}</strong>
                </span>
              </>
            )}
          </div>
        </div>

        {/* Center Main Castle Health & Tier */}
        <button
          type="button"
          onClick={onSelectCastle}
          className="flex items-center gap-3 px-3 py-1 rounded bg-[#1d2621] hover:bg-[#25302a] border border-[#38463e] transition-colors cursor-pointer"
          title="Select Main Castle"
        >
          <span className="font-display text-xs font-semibold text-[#e6c478] whitespace-nowrap">
            Lv.{hud.castleLevel} {castleTier.name}
          </span>
          <div className="w-28 h-2.5 bg-[#0f1311] rounded-sm overflow-hidden border border-[#323d36]">
            <div
              className="h-full transition-all duration-150"
              style={{
                width: `${castleRatio}%`,
                backgroundColor: castleRatio > 50 ? '#4ade80' : castleRatio > 25 ? '#f59e0b' : '#ef4444',
              }}
            />
          </div>
          <span className="font-mono-num text-xs text-[#dcd5c7]">
            {hud.castleHp}/{hud.castleMaxHp}
          </span>
        </button>

        {/* Right Speed, Save, Audio, Pause, and Dev Test Raid */}
        <div className="flex items-center gap-2">
          <div className="flex items-center bg-[#1c2420] border border-[#344039] rounded p-0.5">
            <button
              type="button"
              onClick={() => onSetSpeed(1)}
              className={`px-2 py-1 text-xs font-mono-num rounded cursor-pointer transition-colors ${
                hud.speed === 1 ? 'bg-[#c8963e] text-[#141715] font-semibold' : 'text-[#b7c0ba] hover:text-white'
              }`}
            >
              1x
            </button>
            <button
              type="button"
              onClick={() => onSetSpeed(2)}
              className={`px-2 py-1 text-xs font-mono-num rounded cursor-pointer transition-colors ${
                hud.speed === 2 ? 'bg-[#c8963e] text-[#141715] font-semibold' : 'text-[#b7c0ba] hover:text-white'
              }`}
            >
              2x
            </button>
          </div>

          <button
            type="button"
            onClick={onTriggerTestRaid}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#882020] hover:bg-[#a32727] text-[#fee2e2] border border-[#b93838] rounded transition-colors cursor-pointer whitespace-nowrap"
            title="Developer-only trigger for multi-directional raid encounter"
          >
            <Swords className="w-3.5 h-3.5" />
            Dev: Test Raid
          </button>

          <button
            type="button"
            onClick={onSave}
            aria-label="Save settlement locally"
            title="Save Locally"
            className="p-2 bg-[#1e2722] hover:bg-[#2a362f] border border-[#38463e] rounded text-[#ddd6c8] transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            title={muted ? 'Unmute' : 'Mute'}
            className="p-2 bg-[#1e2722] hover:bg-[#2a362f] border border-[#38463e] rounded text-[#ddd6c8] transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onPause}
            aria-label="Pause game"
            title="Pause (P)"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#1e2722] hover:bg-[#2a362f] border border-[#38463e] rounded text-xs font-medium text-[#ede6d8] transition-colors cursor-pointer"
          >
            <Pause className="w-3.5 h-3.5" />
            Pause
          </button>
        </div>
      </header>

      {/* Center-top Notification Stream + Active Mode Banner */}
      <div className="flex flex-col items-center gap-1.5 px-4 pt-2 pointer-events-none">
        {hud.buildMode && (
          <div className="px-3.5 py-1.5 bg-[#161c19]/92 border border-[#c8963e] rounded text-xs text-[#f6efe2]">
            Placing <strong>{BUILDING_DEFS[hud.buildMode].name}</strong> — Left-click grid to build · Right-click or Esc to cancel
          </div>
        )}
        {hud.commandMode !== 'none' && (
          <div className="px-3.5 py-1.5 bg-[#161c19]/92 border border-[#60a5fa] rounded text-xs text-[#e0f2fe]">
            Command: <strong>{hud.commandMode.toUpperCase()}</strong> — Click destination or target on map · Right-click to cancel
          </div>
        )}
        {hud.notifications.slice(0, 3).map((n) => (
          <div
            key={n.id}
            className={`px-3 py-1 rounded text-xs border ${
              n.tone === 'danger'
                ? 'bg-[#3f1616]/92 border-[#8c3030] text-[#fecaca]'
                : n.tone === 'warning'
                  ? 'bg-[#3b2c12]/92 border-[#8c6422] text-[#fde68a]'
                  : n.tone === 'success'
                    ? 'bg-[#173324]/92 border-[#2f6f4b] text-[#bbf7d0]'
                    : 'bg-[#171e1b]/90 border-[#334039] text-[#e6dfd1]'
            }`}
          >
            {n.text}
          </div>
        ))}
      </div>

      {/* Bottom Unified Collapsible Command Dock */}
      <div className="flex flex-col items-center pb-3 px-4 pointer-events-none">
        <button
          type="button"
          onClick={() => setDockCollapsed((c) => !c)}
          className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1 bg-[#171d1a]/95 hover:bg-[#212a25] border border-b-0 border-[#37443d] rounded-t text-xs text-[#cfc6b6] cursor-pointer"
        >
          {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          {dockCollapsed ? 'Show Command Dock' : 'Hide Command Dock'}
        </button>

        {!dockCollapsed && (
          <div className="pointer-events-auto w-full max-w-6xl bg-[#151b18]/95 border border-[#37443d] rounded-md p-3 grid grid-cols-1 lg:grid-cols-12 gap-3 shadow-2xl">
            {/* Construction & Castle Progression (7 cols) */}
            <div className="lg:col-span-7 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#c9b99a] flex items-center gap-1.5">
                  <Hammer className="w-3.5 h-3.5 text-[#d4a64a]" />
                  Construction & Castle
                </span>

                {castleTier.upgradeCost ? (
                  <button
                    type="button"
                    onClick={onUpgradeCastle}
                    className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#9b7128] hover:bg-[#b58432] text-[#fff8eb] text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <ArrowUpCircle className="w-3.5 h-3.5" />
                    Upgrade Castle Lv.{hud.castleLevel + 1} ({castleTier.upgradeCost.wood}W · {castleTier.upgradeCost.iron}I · {castleTier.upgradeCost.gold}G)
                  </button>
                ) : (
                  <span className="text-xs text-[#d4a64a]">Citadel Max Tier (Lv.3)</span>
                )}
              </div>

              <div className="grid grid-cols-5 gap-2">
                {BUILD_LIST.map((kind) => {
                  const def = BUILDING_DEFS[kind];
                  const active = hud.buildMode === kind;
                  const affordable = canAfford(hud.resources, def.cost);
                  return (
                    <button
                      key={kind}
                      type="button"
                      onClick={() => onSelectBuild(active ? null : kind)}
                      title={def.description}
                      className={`flex flex-col items-start p-2 rounded border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#2c3b32] border-[#d4a64a] text-[#fff8eb]'
                          : 'bg-[#1b231f] hover:bg-[#232d28] border-[#323e37] text-[#e2dbce]'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full mb-1">
                        <span className="text-xs font-semibold truncate">{def.name.split(' ').slice(-1)[0]}</span>
                        <span className="text-[10px] font-mono-num text-[#9ca8a0]">[{def.hotkey}]</span>
                      </div>
                      <span
                        className={`text-[11px] font-mono-num leading-tight ${
                          affordable ? 'text-[#b7c4bb]' : 'text-[#f87171]'
                        }`}
                      >
                        {def.cost.wood}W {def.cost.iron > 0 ? `${def.cost.iron}I ` : ''}
                        {def.cost.gold > 0 ? `${def.cost.gold}G` : ''}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Quick Unit Roster Selector */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#28322c]">
                <span className="text-[11px] text-[#98a39b] mr-1">Roster:</span>
                {hud.workers.map((w) => {
                  const isSel = hud.selected?.kind === 'worker' && hud.selected.id === w.id;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => onSelectWorker(w.id)}
                      className={`px-2 py-0.5 text-[11px] rounded border transition-colors cursor-pointer ${
                        isSel
                          ? 'bg-[#284457] border-[#60a5fa] text-white'
                          : 'bg-[#1a211d] hover:bg-[#242e28] border-[#2f3b34] text-[#cfd7d1]'
                      }`}
                    >
                      {w.name}
                      {w.targetResourceType ? ` (${w.targetResourceType[0].toUpperCase()})` : ''}
                    </button>
                  );
                })}
                {hud.soldiers.map((s) => {
                  const isSel = hud.selected?.kind === 'soldier' && hud.selected.id === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => onSelectSoldier(s.id)}
                      className={`px-2 py-0.5 text-[11px] rounded border transition-colors cursor-pointer ${
                        isSel
                          ? 'bg-[#3b2e4d] border-[#c084fc] text-white'
                          : 'bg-[#1e1d26] hover:bg-[#2a2835] border-[#373547] text-[#dcd7e8]'
                      }`}
                    >
                      {s.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right: Selected Inspector & Commands (5 cols) */}
            <div className="lg:col-span-5 bg-[#1b221e] border border-[#2f3a34] rounded p-2.5 flex flex-col justify-between">
              {!hud.selected ? (
                <div className="flex flex-col justify-between h-full gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#e6dfd1]">No Unit or Building Selected</p>
                    <p className="text-xs text-[#9da7a0] mt-0.5">
                      Click any worker, soldier, building, or resource deposit in the world or use the roster.
                    </p>
                  </div>
                  <div className="pt-2 border-t border-[#2a342e]">
                    <StudentRecruitPicker
                      selectedStudentId={recruitStudentId}
                      selectedVariantId={recruitVariantId}
                      glbModels={hud.glbModels}
                      onSelectStudent={handleSelectRecruitStudent}
                      onSelectVariant={setRecruitVariantId}
                      onRecruit={onRecruitSoldier}
                    />
                  </div>
                </div>
              ) : (
                <div className="flex flex-col justify-between h-full gap-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-[#f5efe4] leading-tight">
                        {hud.selected.title}
                      </h3>
                      <p className="text-xs text-[#a5b0a8]">{hud.selected.subtitle}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {typeof hud.selected.hp === 'number' && typeof hud.selected.maxHp === 'number' && (
                        <span className="font-mono-num text-xs text-[#a7f3d0] whitespace-nowrap">
                          {Math.round(hud.selected.hp)}/{hud.selected.maxHp} HP
                        </span>
                      )}
                      {typeof hud.selected.nodeRemaining === 'number' && (
                        <span className="font-mono-num text-xs text-[#fde68a] whitespace-nowrap">
                          {hud.selected.nodeRemaining} left
                        </span>
                      )}
                      {canDismantleSelected && hud.selected.buildingKind && (
                        <button
                          type="button"
                          aria-label="Dismantle building"
                          title="Dismantle building for 100% refund"
                          onClick={() =>
                            setPendingDismantle({
                              id: hud.selected!.id,
                              kind: hud.selected!.buildingKind!,
                              title: hud.selected!.title,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium bg-[#4a1c1c] hover:bg-[#642525] border border-[#8f3838] text-[#fee2e2] rounded transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Trash2 className="w-3 h-3" />
                          Dismantle
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Worker Controls */}
                  {hud.selected.kind === 'worker' && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onAssignWorkerResource(hud.selected!.id, 'wood')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded border cursor-pointer ${
                          hud.selected.targetResourceType === 'wood'
                            ? 'bg-[#264227] border-[#4ade80] text-white'
                            : 'bg-[#212b25] hover:bg-[#2b3830] border-[#38463e] text-[#d7e2da]'
                        }`}
                      >
                        <Pickaxe className="w-3 h-3" /> Gather Wood
                      </button>
                      <button
                        type="button"
                        onClick={() => onAssignWorkerResource(hud.selected!.id, 'iron')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded border cursor-pointer ${
                          hud.selected.targetResourceType === 'iron'
                            ? 'bg-[#2e3a47] border-[#93c5fd] text-white'
                            : 'bg-[#212b25] hover:bg-[#2b3830] border-[#38463e] text-[#d7e2da]'
                        }`}
                      >
                        <Pickaxe className="w-3 h-3" /> Gather Iron
                      </button>
                      <button
                        type="button"
                        onClick={() => onAssignWorkerResource(hud.selected!.id, 'gold')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded border cursor-pointer ${
                          hud.selected.targetResourceType === 'gold'
                            ? 'bg-[#473a19] border-[#facc15] text-white'
                            : 'bg-[#212b25] hover:bg-[#2b3830] border-[#38463e] text-[#d7e2da]'
                        }`}
                      >
                        <Pickaxe className="w-3 h-3" /> Gather Gold
                      </button>
                    </div>
                  )}

                  {/* Soldier Controls */}
                  {hud.selected.kind === 'soldier' && (
                    <div className="flex flex-col gap-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center bg-[#141917] border border-[#323d36] rounded p-0.5">
                          <button
                            type="button"
                            onClick={() => onSetSoldierBehavior(hud.selected!.id, 'assisted')}
                            className={`px-2.5 py-0.5 text-xs rounded cursor-pointer ${
                              hud.selected.soldierMode === 'assisted'
                                ? 'bg-[#3b82f6] text-white font-medium'
                                : 'text-[#9ca8a0] hover:text-white'
                            }`}
                          >
                            Assisted AI
                          </button>
                          <button
                            type="button"
                            onClick={() => onSetSoldierBehavior(hud.selected!.id, 'manual')}
                            className={`px-2.5 py-0.5 text-xs rounded cursor-pointer ${
                              hud.selected.soldierMode === 'manual'
                                ? 'bg-[#d97706] text-white font-medium'
                                : 'text-[#9ca8a0] hover:text-white'
                            }`}
                          >
                            Manual
                          </button>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onSetCommandMode('move')}
                            className={`inline-flex items-center gap-1 px-2 py-1 text-xs rounded border cursor-pointer ${
                              hud.commandMode === 'move'
                                ? 'bg-[#2a4259] border-[#60a5fa] text-white'
                                : 'bg-[#212b25] hover:bg-[#2b3830] border-[#38463e] text-[#d7e2da]'
                            }`}
                          >
                            <Move className="w-3 h-3" /> Move
                          </button>
                          <button
                            type="button"
                            onClick={() => onSetCommandMode('attack')}
                            className={`inline-flex items-center gap-1 px-2 py-1 text-xs rounded border cursor-pointer ${
                              hud.commandMode === 'attack'
                                ? 'bg-[#5c2323] border-[#f87171] text-white'
                                : 'bg-[#212b25] hover:bg-[#2b3830] border-[#38463e] text-[#d7e2da]'
                            }`}
                          >
                            <Crosshair className="w-3 h-3" /> Attack
                          </button>
                          <button
                            type="button"
                            onClick={() => onSetCommandMode('defend')}
                            className={`inline-flex items-center gap-1 px-2 py-1 text-xs rounded border cursor-pointer ${
                              hud.commandMode === 'defend'
                                ? 'bg-[#264227] border-[#4ade80] text-white'
                                : 'bg-[#212b25] hover:bg-[#2b3830] border-[#38463e] text-[#d7e2da]'
                            }`}
                          >
                            <Shield className="w-3 h-3" /> Defend
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Building Controls */}
                  {hud.selected.kind === 'building' && hud.selected.buildingKind === 'barracks' && (
                    <StudentRecruitPicker
                      selectedStudentId={recruitStudentId}
                      selectedVariantId={recruitVariantId}
                      glbModels={hud.glbModels}
                      onSelectStudent={handleSelectRecruitStudent}
                      onSelectVariant={setRecruitVariantId}
                      onRecruit={onRecruitSoldier}
                    />
                  )}

                  {hud.selected.kind === 'building' && hud.selected.buildingKind === 'castle' && castleTier.upgradeCost && (
                    <div>
                      <button
                        type="button"
                        onClick={onUpgradeCastle}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#9b7128] hover:bg-[#b58432] text-[#fff8eb] text-xs font-semibold rounded cursor-pointer"
                      >
                        <ArrowUpCircle className="w-3.5 h-3.5" />
                        Upgrade to {CASTLE_TIERS[(hud.castleLevel + 1) as 2 | 3].name}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* In-game Building Dismantle Confirmation Dialog */}
      {pendingDismantle && pendingRefundCost && (
        <div
          className="fixed inset-0 z-40 pointer-events-auto flex items-center justify-center bg-[#0c100e]/78 px-4"
          onClick={() => setPendingDismantle(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="dismantle-dialog-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[#171e1b] border border-[#3a4740] rounded-md p-5 shadow-2xl"
          >
            <h2 id="dismantle-dialog-title" className="font-display text-lg font-bold text-[#f6efe2]">
              Dismantle {pendingDismantle.title}?
            </h2>
            <p className="text-xs text-[#a8b2ab] mt-1.5 leading-relaxed">
              This removes the structure permanently and refunds 100% of its original construction cost.
            </p>

            <div className="mt-4 p-3 bg-[#121715] border border-[#29332d] rounded">
              <span className="block text-[11px] text-[#909b94] mb-1.5">Full Refund</span>
              <div className="flex flex-wrap items-center gap-3 text-xs font-mono-num">
                {pendingRefundCost.wood > 0 && (
                  <span className="text-[#86efac]">+{pendingRefundCost.wood} Wood</span>
                )}
                {pendingRefundCost.iron > 0 && (
                  <span className="text-[#cbd5e1]">+{pendingRefundCost.iron} Iron</span>
                )}
                {pendingRefundCost.gold > 0 && (
                  <span className="text-[#fde68a]">+{pendingRefundCost.gold} Gold</span>
                )}
                {pendingRefundCost.wood === 0 &&
                  pendingRefundCost.iron === 0 &&
                  pendingRefundCost.gold === 0 && (
                    <span className="text-[#a5b0a8]">No resource cost</span>
                  )}
              </div>
            </div>

            {pendingIsDropoff && (
              <p className="mt-3 text-[11px] text-[#fde68a] bg-[#2f2510]/80 border border-[#6b501e] rounded px-3 py-2">
                Returning workers delivering here will reroute to another valid drop-off, or enter idle if none remain.
              </p>
            )}
            {pendingDismantle.kind === 'barracks' && (
              <p className="mt-3 text-[11px] text-[#fde68a] bg-[#2f2510]/80 border border-[#6b501e] rounded px-3 py-2">
                Students cannot be recruited while no Barracks stands.
              </p>
            )}

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDismantle(null)}
                className="px-3.5 py-1.5 text-xs font-medium bg-[#222c27] hover:bg-[#2c3832] text-[#e6dfd1] border border-[#3c4a42] rounded transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetId = pendingDismantle.id;
                  setPendingDismantle(null);
                  onDismantleBuilding(targetId);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-[#882020] hover:bg-[#a32727] text-[#fee2e2] border border-[#b93838] rounded transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Confirm Dismantle
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
