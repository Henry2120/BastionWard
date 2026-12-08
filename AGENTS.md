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
10. Do not perform unrelated optimizations or refactoring.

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
1. Never work directly on main.
2. Use dedicated feature branches or isolated worktrees.
3. Never overwrite another agent's work.
4. Never force-push.
5. Never merge without human approval.
6. Keep commits focused.
7. Do not commit or push unless explicitly instructed.

## AI Agent Resource Conservation

The developer uses free-tier AI tools and wants to conserve agent quotas.

### Antigravity Responsibilities
Antigravity should focus on:
- Inspecting relevant source code.
- Planning the requested implementation.
- Writing and modifying code.
- Fixing relevant implementation issues.
- Explaining important changes.
- Reporting completion and remaining problems.

### Prohibited Without Explicit Permission
Antigravity MUST NOT:
1. Run `npm run build`.
2. Start production builds or long-running build processes.
3. Repeatedly execute tests or diagnostics.
4. Start background build or test processes.
5. Monitor long-running terminal processes.
6. Perform unnecessary repository-wide scans.
7. Download or clone large external repositories unless explicitly required and approved.
8. Spend agent quota performing routine validation that the developer can execute locally.

### Important
- Do not use Antigravity to monitor or wait for terminal commands.
- Do not attempt to fix build issues by repeatedly rebuilding.
- After implementation, provide the exact commands the developer should run manually.
- If a validation command is genuinely necessary for implementation, explain why and request permission first.

## Developer-Managed Testing

The developer is responsible for running:

TypeScript check:
`npx tsc --noEmit`

Production build:
`npm run build`

Local development:
`npm run dev`

Browser-based gameplay testing must be performed locally.

Antigravity must not execute these commands unless explicitly authorized.

Do not claim that a feature works unless the developer has verified it or the relevant test has actually been executed.

## Reporting

At the end of each task, report:

1. Files inspected.
2. Files modified.
3. Changes implemented.
4. Important implementation decisions.
5. Potential issues and limitations.
6. Exact manual testing commands.
7. Manual browser testing still required.

Keep reports concise and specific.

## Important

- The local Mac browser is the source of truth for game functionality.
- Google AI Studio preview is not required for development verification.
- Preserve the existing project structure and working functionality.
- Prioritize implementation quality while minimizing unnecessary AI usage.