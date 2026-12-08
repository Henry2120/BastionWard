import { useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { StatusModals } from './components/StatusModals';
import { TitleOverlay } from './components/TitleOverlay';
import { soundSynth } from './game/audio';
import { FortressEngine } from './game/engine';
import { hasLocalSave } from './game/storage';
import { CASTLE_TIERS, HudSnapshot, STARTING_RESOURCES } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  seed: 4201,
  speed: 1,
  resources: { ...STARTING_RESOURCES },
  workerCount: 4,
  soldierCount: 0,
  enemyCount: 0,
  castleHp: CASTLE_TIERS[1].maxHp,
  castleMaxHp: CASTLE_TIERS[1].maxHp,
  castleLevel: 1,
  buildMode: null,
  commandMode: 'none',
  selected: null,
  workers: [],
  soldiers: [],
  stats: {
    elapsedSeconds: 0,
    enemiesDefeated: 0,
    buildingsConstructed: 0,
    resourcesGathered: 0,
    raidsTriggered: 0,
    castleLevel: 1,
  },
  notifications: [],
  glbModels: [],
  hasSavedGame: hasLocalSave(),
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<FortressEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [muted, setMuted] = useState<boolean>(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new FortressEngine(container, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startNewGame(4201);
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const toggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      soundSynth.setMuted(next);
      return next;
    });
  };

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#141917]">
      {/* Isolated WebGL canvas container */}
      <div
        ref={mountRef}
        data-testid="fortress-viewport"
        className="w-full h-full"
      />

      {hud.phase === 'title' && (
        <TitleOverlay
          initialSeed={hud.seed}
          hasSavedGame={hud.hasSavedGame}
          onStartNewGame={(seed) => engineRef.current?.startNewGame(seed)}
          onResumeSaved={() => engineRef.current?.resumeSavedGame()}
        />
      )}

      {hud.phase === 'playing' && (
        <GameHud
          hud={hud}
          muted={muted}
          onToggleMute={toggleMute}
          onSetSpeed={(speed) => engineRef.current?.setSpeed(speed)}
          onPause={() => engineRef.current?.setPhase('paused')}
          onSave={() => engineRef.current?.saveCurrentGame()}
          onSelectBuild={(kind) => engineRef.current?.setBuildMode(kind)}
          onUpgradeCastle={() => engineRef.current?.upgradeCastle()}
          onRecruitSoldier={(modelId) => engineRef.current?.recruitSoldier(modelId)}
          onChangeSoldierVariant={(soldierId, modelId) =>
            engineRef.current?.changeSoldierVariant(soldierId, modelId)
          }
          onSelectWorker={(id) => engineRef.current?.selectWorkerById(id)}
          onSelectSoldier={(id) => engineRef.current?.selectSoldierById(id)}
          onSelectCastle={() => engineRef.current?.selectCastle()}
          onAssignWorkerResource={(workerId, res) =>
            engineRef.current?.assignWorkerResource(workerId, res)
          }
          onSetSoldierBehavior={(soldierId, mode) =>
            engineRef.current?.setSoldierBehavior(soldierId, mode)
          }
          onSetCommandMode={(mode) => engineRef.current?.setCommandMode(mode)}
          onTriggerTestRaid={() => engineRef.current?.triggerTestRaid()}
        />
      )}

      <StatusModals
        hud={hud}
        onResume={() => engineRef.current?.setPhase('playing')}
        onSave={() => engineRef.current?.saveCurrentGame()}
        onRestart={() => engineRef.current?.startNewGame(hud.seed)}
        onMainMenu={() => engineRef.current?.initNewRun(hud.seed, 'title')}
      />
    </main>
  );
}
