
# Bastion Ward — AI Development Rules

## Project Overview
Bastion Ward is a real-time fortress-building strategy game inspired by Age of Empires and Civilization.

Technology:
- React
- TypeScript
- Vite
- Three.js

## Core Development Rules
1. Inspect existing code before making changes.
2. Preserve the existing architecture.
3. Extend existing implementations instead of replacing them.
4. Only modify files necessary for the requested task.
5. Never regenerate the entire project.
6. Never redesign unrelated UI or gameplay systems.
7. Preserve existing assets, GLB models, textures, and audio.
8. Avoid unnecessary dependencies.
9. Explain important implementation decisions.

## Gameplay Preservation
Do not modify these systems unless explicitly requested:
- Resource economy
- Worker behavior
- Resource gathering
- Building placement
- Construction
- Castle upgrades
- Walls and collision
- Soldier targeting
- Enemy raids
- Combat
- Save/load functionality

## Git Rules
- Never work directly on main.
- Use dedicated feature branches or isolated worktrees.
- Never overwrite another agent's work.
- Never force-push.
- Never merge without human approval.
- Keep commits focused.

## Testing
After implementation, run:

npx tsc --noEmit
npm run build

Do not claim something works unless it has actually been tested.

## Reporting
At the end of each task, report:
1. Files inspected.
2. Files modified.
3. Changes implemented.
4. Tests executed and results.
5. Remaining problems.
6. Manual testing still required.

## Important
The local Mac browser is the source of truth for game functionality.

Google AI Studio preview is not required for development verification.
