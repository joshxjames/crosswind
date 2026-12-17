# Phase 10 | Missions and progression

Nine data-driven missions run on the existing areas: a parkour circuit, a range clearance, resource gathering, a construction challenge, a stealth takedown with extraction, a timed elimination, a city survey, a retrieval with extraction and a timed side courier run. Objectives unlock in stages, optional side objectives pay bonus experience, and missions fail on a time limit, on detection or on harm to the civilian. Main missions unlock in sequence.

Experience raises the player through ten levels. Levels two to six each unlock an ability, and every level grants a point for a weapon or construction upgrade. Discovering a city landmark for the first time pays a small bonus. Checkpoints store the mission, player, inventory, defeated targets and built structures. Death and failure return to the last checkpoint.

The career, settings and current checkpoint are kept in IndexedDB under a versioned schema. A damaged record is set aside and replaced by a new career. Data from a newer version is left untouched, and the game runs unsaved if storage is unavailable. The schema is at version 1, so the migration chain is in place but has no steps yet.

When mouse capture is refused, as in an embedded preview, the camera now follows the free cursor and turns at the window edges.

TypeScript, lint and 140 automated tests passed. Chrome ran the local production suite and the standalone file, including a completed mission, a level, an unlock, an upgrade, a mid-mission reload with continue, and recovery from a damaged save. A scripted simulation completes the stealth mission undetected. Failure and retry from a checkpoint were exercised by hand in a browser. The remaining six missions were verified through their objective logic and waypoint checks, not played to completion by automation. Rewards are experience only. Enemy positions restart at their routes after a checkpoint. GitHub Pages has not been deployed.

Phase 11 covers character rigging and animation.
