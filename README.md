# Crosswind | Phase 16

Open Crosswind.html directly in desktop Chrome with WebGL 2 enabled. This single file embeds Babylon.js, Havok WASM and the game. The game opens on a main menu with Play, Settings and Controls tabs. Every key can be changed on the Controls tab. New game starts the first mission and Continue returns to a saved career. The game has sound: footsteps that follow the surface, movement, weapons, impacts, building, enemies, rain, water and quiet generated music, with four volume sliders under Settings. A minimap sits in the top-right corner. Choose Missions for twelve objectives with experience, levels, abilities and upgrades. Progress and the current checkpoint are saved in the browser, so Continue appears on the menu after a mission is interrupted. The practice areas below remain open for free play. A gadget course stands east of the yard with a ladder, lift, zip line, grapple ring and ferry. Press Space again in mid-air to blink a few metres forward. There are no guns: the weapons are fists, a sword, a dagger and a bow. Bombs, old black iron balls with a sparking fuse, are never found and must be crafted in the field pack from black powder, metal and a fuse; gather saltpetre and sulfur from the piles at the end of the yard's harvest row, burn wood into charcoal, mix the powder and pack the shell. K lights and throws a bomb, which rolls to a stop and goes off three seconds later. A vault north-west of the yard opens by pushing a crate onto a pressure plate or by breaking its window. A water tank west of the yard has a rope to swing on and a power cell to dive for and carry out. The world has a sun, shadows, a ten-minute day and night, lit windows after dark, textured surfaces, particles and a Graphics setting on the menu. Add ?hour=22 to the address to start at that time of day. Rain passes through the patrol district and the city and makes you harder to detect. The player and every patrol character are rigged, animated figures. F3 shows the current animation. Choose Stealth training for a rear takedown opportunity. Hold C in shrubs, use J for a prompted takedown and N for a distraction. Choose Explore city for the 256 x 256 metre district. Press M outside build mode for the map. Visit the three gold markers to earn 30 timber. Use ?seed=123 on the hosted URL to vary the outer neighbourhoods. Choose Patrol district for a live encounter with four hostiles and a civilian. The other starts retain their practice behaviour. Choose Supply depot to try looting and harvesting, Construction yard for building, Combat range for the bow, blades and a few practice bombs or Training yard for parkour. Press Z to build anywhere. See docs/CONTROLS.md for the two-storey route. B switches starting areas and resets the session.

## Development

Use Node 24 and npm. Run npm ci, then npm run dev. Run npm run assets after changing a model source. It rebuilds the GLB files in assets, the manifest and the licence register. For verification run npm run typecheck, npm run assets:check, npm run lint, npm test, npm run build, npx playwright install chromium and npm run e2e. For locally installed Chrome in PowerShell set $env:CHANNEL='chrome' before the browser test. npm run bench measures frame times on each graphics preset. See docs/PERFORMANCE.md. The test serves dist under /yard/ on loopback. When it fails it saves a screenshot and the page state to test-results. Run npm run preview to play the hosted build locally. With npm run dev running, open /tools/assets.html to view every model, /tools/sounds.html to hear and measure every sound and /tools/poses.html for a gallery of every animation clip. Add ?page=N to page through it and ?turn=DEGREES to rotate the figures. The gallery is not part of the production build.

To rebuild the portable edition in PowerShell:

```powershell
$env:PORTABLE='1'
npm run build
node tools/standalone.cjs
Remove-Item Env:PORTABLE
npm run build
```

The alternate OFFLINE=1 switch selects the earlier lightweight WebGL renderer for movement diagnostics only. It does not draw combat entities. Leave it unset for both Babylon builds.

## GitHub Pages

Push the extracted repository contents, including .github, to a repository with main as its default branch. Under Settings > Pages select GitHub Actions. Enable Actions and allow the github-pages environment to deploy from main. Run Verify and publish on main. Only dist is deployed. Verify the resulting repository URL in a fresh tab, checking the WASM response, pointer lock and controls. No remote deployment was performed.
