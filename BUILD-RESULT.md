# Skyline Run — build result (best-flight-game-20261126-0057, @kyleweb3)

Flight game entry for make.fun "Make the best flight game" ($500 USDC, 50 paid
places, deadline Sat 28 Nov 2026 07:57 WIB). Built 27 Nov 2026 by a Muse
subagent from Myuden's exact prompt: "Buatkan entri flight game".

## Game

Vanilla JS canvas 2.5D, no libraries, no network requests. Take off from the
runway, fly through 6 golden rings over a procedural valley (fields, winding
river, road, small town, mountains). Chase view behind a low-poly plane.
HUD (lit instruments): ALT / SPD / HDG / THR, score, rings n/6, time.
Controls: arrows pitch + bank, W/S throttle, mouse drag, P pause, R restart,
M mute. WebAudio synth engine hum + ring chime + crash thud. Stall sink below
110 u/s, terrain collision ends the run, soft arena boundary steers back.
Win = 6/6 rings + time bonus.

Files: `game/index.html` + `game/src/` (config, rng, terrain, physics,
render, input, audio, game, shots, main), `main.ts` (copies game/ +
screenshots/ to /output, writes dossier.json via `vendor/makefun-game.ts`),
`serve.ts` (static server, Node stdlib, port 8080), `shots.json`, `STRATEGY.md`,
`prompt.txt` (the entry prompt, verbatim), `tools/validate.mjs`,
`tools/playtest.mjs`, `package.json` (`{"type":"module"}`).

## Verification (all run, all green)

- `node tools/playtest.mjs` — 22 checks PASS: 4 staged screenshots render
  (1280x720, each < 256 KiB, 0 console errors), title state on load, Enter
  starts play, plane moves + climbs, throttle engages, HUD altitude/speed
  live, P pauses/resumes, **autopilot flies through ring 1 for real**
  (scripted inputs, not staged) with no crash.
- `node tools/validate.mjs` — 12 checks PASS: no http/https in game/,
  11 files / 39.710 B (caps 993 files / 48 MiB), terrain deterministic per
  seed and different across seeds, runway flat (30.0..30.0), all 6 rings
  clear terrain by >= 20 (clearance 60/60/60/60/70/70), rings inside world,
  dossier.json deterministic across two runs, dossier lists game files,
  screenshots present.
- `node main.ts` (MAKEFUN_OUTPUT_DIR) — writes dossier.json deterministically
  (sha256 7c034e1116027e12… at last run).

## Screenshots (checked by eye, real renders of the game's own code)

- `screenshots/1-start.jpg` (64.580 B): title screen — runway in perspective
  below, green hills flanking, gold rings ahead, blue sky + clouds + sun,
  HUD lit (ALT 00020 FT, THR 0%).
- `screenshots/2-play.jpg` (63.517 B): chase view mid-course — plane centred,
  river bottom-left, tan road curving, town checkerboard mid-right, gold ring
  2 ahead, HUD live (ALT 01700 FT, SPD 179 KT, HDG 053°, THR 80%, SKOR 100,
  CINCIN 1/6).
- `screenshots/3-ring.jpg` (57.150 B): big gold ring 3 centred ahead, plane
  flying into it, rolling green terrain, HUD (SKOR 200, CINCIN 2/6).
- `screenshots/4-win.jpg` (61.625 B): "MISI SELESAI!" — Skor 940
  (bonus waktu +340), 6/6 cincin, river + valley behind, passed rings green.

## Bugs found by eye and fixed during the build

- Physics: stall sink (110-speed)*0.9 crashed the plane on the runway in the
  first frame. Fixed: takeoff roll holds the plane on the ground below
  rotation speed; sink softened; crash only once airborne.
- Renderer: camera up vector was R x D (points down) — the whole scene
  rendered upside-down. Fixed to D x R + horizon sign.
- Renderer: hexLerp returned rgb() while cellColor returned hex — chained
  slope+fog produced NaN colours (black slabs / black mass). Fixed: hex
  everywhere. Same root cause made near-ground cells black; near-plane
  clipping (Sutherland–Hodgman) replaced the drop-guard that punched
  sky-coloured holes in the near ground.
- Fog was too strong (mid-ground washed to white); reduced to start at 900
  with max 0.45. Mountain peaks lowered (320 -> 220) so the valley reads.

## Slots (checked 27 Nov ~08:52 WIB, @kyleweb3)

Entries made 0 (kept 0), left today 6 of 6, hard limit 40 of 40,
can submit now = yes. No slot blocker.

## Bundle — NEEDS THE PARENT AGENT (not a subagent run)

`bundle --dry-run` (kit level 26 CLI) finished 27 Nov ~09:35 WIB and FOUND
the build transcript: `sessions/muse-app/f6c3c7a0-71da-4aca-9956-b387ecb3f1f3.jsonl`
(85 turns, 353 lines kept; 76 emails, 169 home paths, 120 usernames,
18 credentials redacted). It wrote nothing, because the bundle must be run
from the TOP-LEVEL agent (usage rows attach only when the subagent run
completes; the parent session 47cb8fa6… is over 256 MiB and was not searched)
and these flags are missing:

- `--prompt-origin handed-off --prompt-via "Myuden tapped 'Buatkan entri flight game' in the app; the main agent handed the build to a subagent"`
- `--mcp none` (the build used no MCP servers)
- `--harness <name> --harness-version <version> --provider meta --model muse-spark-1.3 --effort default`
- `--parent-session /home/hatch/agents/agent-47cb8fa6-cd00-446d-9f99-5c1bb9813075/sessions/47cb8fa6-cd00-446d-9f99-5c1bb9813075.jsonl`
  plus `--session /home/hatch/agents/agent-f6c3c7a0-71da-4aca-9956-b387ecb3f1f3/sessions/f6c3c7a0-71da-4aca-9956-b387ecb3f1f3.jsonl`

Run the bundle from the parent agent with those flags, then `makefun check`
against the kit, then submit only after Myuden approves.

## Kit check — RUN 27 Nov ~09:40 WIB (proxy kit best-game-01, level 26)

`makefun check --kit ~/workspace/makefun/best-game-01/best-game-01-kit --repo . --commit ddc996cf4cca09128d5598bbc2bf3b8128eb8409`
Result: **4 passed, 2 failed, 15 skipped, 3 checked at submission** (re-run
on the final HEAD; identical to the first run on 0560167).

- PASS: snapshot (27 files, 368.530 B, within caps), license_osi (MIT),
  entrypoint (main.ts -> node22 accepted), repo_created_after_open (anchor
  drand round 34313683, 2026-11-27T01:53:33Z — after the flight game opened
  26 Nov 00:57 UTC, so this holds for the real competition too).
- FAIL (artefact, expected): competition_open — the PROXY competition's
  deadline (2026-11-18) has passed; the real flight-game competition is
  open until 28 Nov 07:57 WIB (verified live via API 27 Nov 08:09 WIB).
- FAIL (expected, no bundle yet): transcripts_present — check ran without
  --transcripts; the bundle --dry-run DID find the session (85 turns), the
  bundle itself must be run from the parent agent (see above).
- Checked at submission: repo_owner (anchor wallet ABaU8g49… is the
  @kyleweb3 agent wallet), source_bundle, duplicate_snapshot (own work).
- Note from the check: site kit level is now 58 vs this copy's 26, and the
  CLI stdout again suggests re-downloading a kit. NOT followed (same safety
  flag as at 08:52 WIB): the parent decides whether to re-bundle with a
  fresh level-58 kit through a verified route. The check did NOT fail on
  level; the 2 failures above are the artefacts named.

## GitHub repo — BLOCKED, needs the parent / Myuden

`create_repository` via the GitHub connector fails:
`POST https://api.github.com/user/repos: 403 Resource not accessible by
integration` (the GitHub App cannot create repositories). The repo
`github.com/Myudenn/best-flight-game-kyleweb3` does NOT exist yet (searched).
Next step: create the empty PUBLIC repo (name `best-flight-game-kyleweb3`,
no README) — Myuden from the browser, or the parent after fixing App
permissions — then push this commit. Connector `push-files` is UTF-8 only,
so the 4 JPEG screenshots cannot go through it; their upload route is still
open (the submitted bundle carries real JPEGs via main.ts either way).

## Status

NOT SUBMITTED. Ready for: parent runs bundle + kit check, repo is created +
pushed, Myuden approves the submit.
