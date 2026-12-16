# ARENA_BRAIN.md - Oscar Arena roadmap and live log

Owner: Osas. Writer: Claude. UPDATE 2026-12-09 ~12:45: Buffy (the other agent) is RETIRED (out of context). Claude now does BOTH tracks, in this order: (1) Oscar Arena (this file), (2) then audit/finish the Rangers + church work logged in the repo-root OSCAR_BRAIN.md (entry 364 + pointer 230). While on Arena work, work ONLY inside quiz-arena/ and this file. Do not touch Rangers/church source, their deploy scripts, or the OSCAR_BRAIN.md live pointer. When Arena hits a milestone, add ONE line to the repo-root OSCAR_BRAIN.md.

NEW CHAT? Read this whole file, then continue from the LIVE POINTER at the bottom. Do not ask the owner questions already answered here.

## WORKING PROTOCOL (owner order 2026-12-09 12:50, applies to EVERY chat)
Act like an AGENT, not a reporter: write an INTENT line in this file, do the task, write the RESULT line, jump straight to the next task. DO NOT stop to write the owner a status report between tasks. Ask the owner something ONLY when blocked, and batch every question for the very END of all work. Owner may run out of free chat limit at any time: keep this file current after EVERY task so a new chat ('read quiz-arena/ARENA_BRAIN.md and continue from the live pointer') loses nothing. Less talking, more working. Report only when everything in the roadmap is fully done (or a real blocker). Owner will ask for an interactive planning session himself when he wants one.
OWNER DECISIONS (2026-12-09): (1) REAL ARENA ADDRESS = https://oscar-arena.onrender.com (site title 'OSCAR ARENA - Royal Rangers', has Install/PWA prompt) -> permanent raffle QR = https://oscar-arena.onrender.com/draw . (2) Splash picture A/B/C is NOT needed now: the owner says the current splash is fine and he will review later. Do not wait on it. (3) The extra 'Former member' test row in the Rangers/church Supabase DB: owner says DELETE it, no real user exists yet (only he logs in as commander to test). (4) Owner and team will phone-test all 3 apps at the end.

## OWNER'S WORDS (standing orders)
- Take your time, deliver professionally, NO haste. Owner worries about Saturday (2026-12-12 launch), not Claude.
- Polish must make Arena look good and up to the standard of the Rangers and church apps. It does NOT need to look like the main app.
- Never deploy to live without the owner's yes. The final public QR URL must never change after printing.
- Owner's free Claude limit may expire any time: keep this file current after every milestone.

## FACTS ABOUT THE EXISTING APP (read 2026-12-09)
- quiz-arena/ = Node + Socket.IO + better-sqlite3 server (server/src: engine.js, db.js, index.js, config.js, settings.js) + React 18 + Vite + Tailwind + Framer Motion client (client/src: screens/Landing, HostLogin, HostDashboard, HostLive, QuizBuilder, PlayerJoin, PlayerGame; components: AnswerTiles, Countdown, Logo, Podium, TimerBar; lib: api, audio, confetti, socket; store: useHost, usePlayer).
- Hosted on RENDER free (render.yaml, Docker, repo github.com/Osas000/oscar-arena, health /healthz, DB at /tmp, ADMIN_PIN from env). Owner already pings it with two cron pingers (every ~2 and ~5 min) so it does not sleep; used at 4 real events with no failure. Quiz load-tested at 400-500 players.
- Render free DB is ephemeral (/tmp). Raffle entries MUST be protected: host CSV/backup download at any time, and see persistence decision below.
- Tests/QA: server/test (engine.test.js, e2e-smoke, browser-e2e, mobile-qa), stress/ (load.js, run.sh), qa/ scripts. Prior QA screenshots at 360 / 390 / 768 widths in server/test/qa-artifacts.

## APPROVED PLAN: RAFFLE ("Oscar Draw") MODE, plus full polish
### Flow
1. HOST (admin PIN) opens Raffle on the dashboard next to "Host a quiz". Sets event name, prizes, ticket range. Draws: FIRST, SECOND, THIRD (owner: just these three; keep the code able to do more).
2. Registration screen (for the hall screens, 4-5 screens in the church hall): big QR + short link + live counter ("142 registered"). Print poster button = A4 printable page (QR, event title, instructions). Owner has no printer: he will print at a shop and paste at the entrance, so the QR URL is PERMANENT.
3. GUEST scans (no app, no login): types name, taps Join, gets a big random unique ticket number (3-digit, range 100-999), "keep this screen open". Rescan on same phone shows the SAME ticket (one phone = one ticket, via token in localStorage + cookie). Name only (no phone number). Optional table/seat is NOT in v1 unless owner asks.
4. HOST closes registration, then taps SPIN on the draw screen. SERVER picks the winner with crypto randomness first; the screen is theatre (slot-style reel through real registered numbers, slows, pauses, lands, confetti + sound, name + number big). Winner's phone also shows "YOU WON". Winners are excluded from later draws. REDRAW if the winner is absent (logged). Draw history log.
5. HOST CONTROL FROM PHONE is VERY IMPORTANT (owner): the draw runs on a laptop on the hall screens (owner's laptop or church media-room laptop), and the host must be able to control it from a phone as emergency remote (open registration, close, spin, redraw, next prize).
### Decisions (owner approved all)
- One QR for everybody, permanent URL. Also show the QR on screen.
- Server-authoritative random numbers and winner. Rate-limit registration, sanitise names, honeypot against bots.
- Host can download the list (CSV/text) any time as backup.
- Registration opens and closes (host).
- Expected crowd 200+ (not exact). Range 100-999 gives 900 numbers.
- Raffle and quiz will NOT run at the same moment, but one server serves both, so load-test raffle registration at 500 concurrent plus quiz state.
- Hosting: stay on Render free + the two existing pingers (owner confirmed this has worked at 4 events). Free-limit worry is bandwidth/instance only. Mitigations: tiny player page, backup download, persistence of raffle entries (decide in phase 1: SQLite on /tmp is wiped on a Render restart/redeploy; add periodic snapshot export + optional restore-from-file, and tell owner never to redeploy during the event).
### Polish scope
Full pass on Landing, PlayerJoin, PlayerGame, HostLogin, HostDashboard, HostLive, QuizBuilder, plus new raffle screens: consistent tokens/spacing/type, good motion, loading/empty/error states, 360px phone, tablet, 1080p/4K big screen, accessibility, icons. Screenshots at each size for owner approval.
### Proof required before calling done
Unit tests (unique numbers under concurrency, draw random and excludes previous winners, redraw), load test 500 concurrent registrations using stress/, real-browser e2e (scan -> register -> spin -> winner, host phone remote), screenshots of every screen. Do not claim anything without running it. Log what was NOT proven.

## PHASES
0. Read the code (engine, db, index, screens) and write the build plan into this file.  [ ]
1. Backend: raffle tables + engine + socket/HTTP API + tests (git branch feature/raffle).  [ ]
2. Host screens: setup, registration (QR + counter), print poster, draw stage, phone remote.  [ ]
3. Guest screens: join, ticket, winner.  [ ]
4. Polish pass on all existing screens.  [ ]
5. Load test, e2e, screenshots, bug-fix.  [ ]
6. Owner review of screenshots; deploy to Render ONLY with owner yes; give owner the permanent QR URL BEFORE he prints.  [ ]
7. Joint full audit with Buffy's work (owner plans a combined review at the end).  [ ]

## LIVE LOG
(2026-12-09 12:30 WAT) Plan approved by owner. File created. No code changed yet.

## BUILD PLAN (Phase 0 result, 2026-12-09)
quiz-arena is its OWN git repo (origin github.com/Osas000/oscar-arena, branch main = what Render deploys). Work on branch feature/raffle. Uncommitted before I started: server/src/seed-quizzes.json (modified), seed-quizzes.json.bak (untracked): leave alone, not mine. node_modules was missing: npm install done.
ROUTING: client uses hash routes (#/player, #/host...). Add path alias /draw -> guest raffle page (server already falls back to index.html; PWA navigateFallback too). PERMANENT QR URL = https://<render-host>/draw (NO raffle id in it): the server resolves it to the CURRENTLY OPEN raffle, so the printed QR never changes.
DATA (server/src/db.js adds): raffles(id,title,status[open|closed|drawing|finished],range_min,range_max,draw_order,created_at), raffle_prizes(raffle_id,position,label), raffle_entries(id,raffle_id,name,ticket,token,created_at,removed, UNIQUE(raffle_id,ticket), UNIQUE(raffle_id,token)), raffle_draws(id,raffle_id,prize_position,entry_id,status[won|absent],created_at).
SERVER: server/src/raffle.js (pure logic + emitter), routes + socket handlers appended to index.js. Registration: one transaction picks a random free ticket (crypto.randomInt over free numbers). Same token = same ticket. Name 2-30 chars, trimmed, control chars stripped, honeypot field, generous per-IP limit (church wifi = ONE shared IP for 200 people, so do not rate-limit tightly). Draw: server picks with crypto among non-removed, non-winner, non-absent entries; emits draw:spin to stage with final ticket + duration; winner phone gets draw:won AFTER the reveal delay. REDRAW marks the draw 'absent' and draws again for the same prize. Default draw order THIRD -> SECOND -> FIRST (climax last); host may change.
THREE CLIENT SURFACES: (1) Guest /draw (phone). (2) STAGE = public read-only big screen for the 4-5 hall screens: QR + live counter + draw animation (#/draw/stage). (3) REMOTE/CONTROL = admin-PIN host controls, works on a phone or laptop (#/host/raffle): open/close registration, spin, redraw, next prize, remove entry, download backup, restore backup, print poster. Stage and Remote both attach to the same raffle room, so the owner can run stage on the church laptop and drive it from his phone.
PERSISTENCE (Render /tmp wipes on restart): (a) host client autosaves the latest full raffle JSON to localStorage on every update and has Download backup / Restore backup (host-auth POST rebuilds raffle + tickets + winners); (b) a guest's phone keeps {name,ticket,token}; if the server lost the entry, /api/draw/claim re-creates the SAME ticket if still free; (c) owner must not redeploy during the event.
TEST PLAN: server/test/raffle.test.js (own temp DB via DB_PATH before import): unique tickets under 900 registrations, same token idempotent, closed registration refused, draw excludes winners/removed/absent, redraw, restore/claim, name validation. Then stress: 500 concurrent registrations. Then Playwright-style browser e2e + screenshots at 360/390/768/1920.

### PHASE 1 RESULT (2026-12-09): BACKEND DONE AND PROVEN (Claude)
BUILT on branch feature/raffle (committed): server/src/db.js (4 raffle tables), server/src/raffle.js (all logic), server/src/index.js (public + admin routes + socket rooms), server/test/raffle.test.js.
RUN: node --test test/raffle.test.js = 15/15 PASS (name cleaning, 900 unique random tickets fill 100-999 and the 901st is refused, same phone = same ticket, honeypot, closed registration, newest raffle = permanent QR target, draw order 3->2->1 with no repeat winners, double-SPIN lock, winner hidden until reveal then only the winner's phone told, redraw/absent, removed never win, selection spread, backup/restore roundtrip, claim after wipe, csv). Existing engine tests 4/4 still pass.
API (host routes need header x-admin-pin): public GET /api/draw/state, POST /api/draw/register {name,token,hp}, /api/draw/lookup {token}, /api/draw/claim {name,ticket,token}. Host: POST /api/raffle {title,rangeMin,rangeMax,prizes,drawOrder}, GET /api/raffle/active, POST /api/raffle/restore, POST /api/raffle/:id/status {status:open|closed}, GET .../entries, POST .../entries/:eid/remove|restore, POST .../spin, .../redraw, GET .../history, .../backup (json), .../csv, DELETE /api/raffle/:id. Sockets: client emits raffle:guest {token} (guest phone), raffle:stage (big screen + host remote). Server emits raffle:state (public state), raffle:new (a new raffle became active -> re-attach), draw:spin {drawId,position,label,ticket,name,durationMs,reel[]} to stage only, draw:spinning to guests, draw:won to the winner's phone after the reveal.
NOT PROVEN YET: HTTP/socket layer end to end (next: boot server and hit it), 500 concurrent registrations (stress), all client screens.

### PHASE 1b RESULT (2026-12-09): SERVER LAYER + LOAD PROVEN (Claude)
RUN: server/test/raffle-http.test.js = 3/3 PASS over the REAL server (HTTP + Socket.IO): 25 concurrent registrations -> 25 unique tickets, big-screen counter live, same phone reopening gets same ticket, latecomer refused after close, SPIN pushes result to stage only, second press BUSY, exactly one phone told it won, redraw, 2nd + 1st prize, absent never listed, host-only backup/CSV (401 without PIN), delete then RESTORE from backup brings tickets/tokens/winners back, public state never contains tokens. stress/draw-load.mjs: 500 guests over 12 s = 500 registered, 500 unique, 0 failures, counter 500, p95 31 ms, 121 MB RSS; 850 guests over 25 s = all OK, p95 145 ms, 130 MB. Spin with 850 connected = ok.
FOUND + FIXED: (1) per-IP limit was 600/min, but a church hall shares ONE wifi IP and each guest page makes ~3 requests: raised to 6000/min. (2) pushing full state to every phone after EACH registration was O(n^2) (p95 1.5 s at 500): registrations now batch into one push per 400 ms (status/remove/reveal still immediate): p95 1.5 s -> 31 ms.
CAVEATS (be honest with owner): Windows loopback refuses ~230 connections arriving in the SAME millisecond (OS backlog), so the load test spreads arrivals (default 3 s; 12 s for 500). Real guests arrive over minutes from different phones. The CLIENT guest page must still retry on network failure (backoff) because hall wifi can drop requests. Load test runs the server and the 500 fake phones in ONE process, so real latency should be better, not worse. Render free instance is 0.1 CPU/512 MB: re-run the load test AGAINST the deployed preview before the event if the owner agrees.

### PHASE 2+3 RESULT (2026-12-09, chat 3): CLIENT SCREENS WRITTEN, NOT YET BUILT OR RUN (Claude)
THIS CHAT HAD NO SHELL (only file read/write tools on the owner's PC; Bash/Grep there reach a cloud box, NOT the PC). So nothing below was compiled, linted or opened in a browser. FIRST JOB OF THE NEXT CHAT THAT HAS A SHELL (Desktop Commander / device_bash): cd quiz-arena/client, npm install, npm run build, npm run lint, FIX EVERY ERROR, then browser-test.
FILES WRITTEN (all inside quiz-arena/client, branch feature/raffle, UNCOMMITTED):
- src/lib/useRaffleLive.js: socket hook (role guest|stage). Re-attaches on reconnect + on raffle:new, ignores pushes of an old raffle id, polls /api/draw/state every 8 s while the socket is down. Handlers: onSpin (draw:spin), onSpinning, onWon.
- src/lib/draw.js: EDITED: qrcode is now imported on demand inside qrSvg() so guest phones never download it.
- src/components/QrCode.jsx: white-card SVG QR (size it with className).
- src/screens/DrawGuest.jsx (path /draw): states loading(+'server waking up' after 6 s) / no raffle / closed / removed / join form (name + honeypot) / ticket card / spinning banner / YOU WON (derived from state.winners so a missed socket event cannot hide a win) / winners list. Phone token + ticket kept in localStorage; if server lost data and the memory is <12 h old, it asks claim() for the SAME ticket.
- src/screens/DrawStage.jsx (#/draw/stage): big-screen: register view (QR + short link + live counter + 3 steps), closed view (count + 'Next: <prize>'), SLOT SPIN (3 digit boxes, ease-out over ~88% of durationMs, lands, 'And the winner is...', then reveal at durationMs with confetti + name), final winners view, winners chips footer, wake-lock, fullscreen + enable-sound buttons (browser needs one click for sound), reconnect badge. Uses vh/vw clamp sizing for 1080p/4K.
- src/screens/DrawPoster.jsx (#/draw/poster): A4 print poster (white, navy, gold border, big QR, 3 steps, typed-address fallback) + print CSS in index.css.
- src/screens/HostRaffle.jsx (#/host/raffle, needs admin PIN login): setup form (title, 3 prizes, range, draw order 3->2->1), status card (count, open/close registration), big SPIN, host-only winner peek AFTER the screen reveals, REDRAW (confirm), copy/open stage link, poster, draw log, entries list with search + remove/restore, backup JSON + CSV download, restore from file or from the device autosave (saved every 20 s to localStorage).
- src/App.jsx: /draw path alias -> guest page; #/draw/stage, #/draw/poster, #/host/raffle routes; Stage/Poster/HostRaffle are React.lazy.
- src/screens/HostDashboard.jsx: gold 'Oscar Draw - Raffle' entry card above 'create quiz'.
- vite.config.js: PWA navigateFallbackDenylist for /api, /socket.io, /healthz.
KNOWN RISKS TO CHECK (not verified): (1) any JSX/ESLint typo (never compiled); (2) the stage socket is public, so a technical guest could join 'raffle:stage' and receive draw:spin (the winner) a few seconds early: low risk, optional hardening = send draw:spin only to sockets that proved the admin PIN; (3) A4 poster layout and print colours never test-printed; (4) sound needs a click on the stage page; (5) host peek hides the winner until the reveal timer ends.

## LIVE POINTER (newest, 2026-12-09)
LAST DONE (chat 3): Phase 1 + 1b backend committed on feature/raffle (unit 15/15, http 3/3, load 500/850 pass). Phase 2+3 client files WRITTEN (see PHASE 2+3 RESULT above) but NOT built/run and NOT committed. QUIZ SERVER still only re-tested with engine.test.js 4/4: run server/test/e2e-smoke.js before any deploy.
NEXT (needs a shell): (a) cd quiz-arena/client; npm install; npm run build; npm run lint; fix errors. (b) git add + commit the client work on feature/raffle. (c) Browser e2e with Playwright against a local server: guest scan->join->ticket, stage register view, host remote create/open/close/spin/redraw, winner phone shows YOU WON, restore after wipe; screenshots at 360/390/768/1920. (d) Phase 4 polish pass on Landing, PlayerJoin, PlayerGame, HostLogin, HostDashboard, HostLive, QuizBuilder. (e) Phase 5 full load test + existing quiz tests (server/test/e2e-smoke.js). (f) Consider hardening draw:spin (see risk 2). (g) Owner review of screenshots; deploy only on owner yes (never during an event).
Never deploy without owner yes.

### CHAT 4 RESULT (2026-12-09, shell available via Desktop Commander) (Claude)
FOUND: previous chat's browser-test edits to client/src/screens/DrawStage.jsx + HostRaffle.jsx were saved with BROKEN ENCODING (UTF-8 read as cp1252: every emoji, ellipsis, en-dash, middle dot became mojibake like 'ðŸŽŸ'). Repaired by reversing the encoding (script at %TEMP%\fixmoji.py); scan of all client/src finds no mojibake now. LESSON: when editing .jsx with emoji via PowerShell, always use UTF-8 explicitly; prefer edit_block/write_file tools. Real edits kept: final winners view sized to fit 1080p (max-w-6xl, smaller heading), toast wrapper centering fix. Committed 9d71914.
RUN: client npm run build = OK (532 modules, PWA ok). npm run lint = 0 errors. server tests raffle + raffle-http + engine = 22/22 PASS.
Previous chat's browser test (from owner's paste, not re-verified by me): ticket shown on phone, same ticket after reload, redraw works (Grace back to plain ticket, Joy holds 3rd), 2nd + 1st drawn via host SPIN.
BROWSER PROOF (chat 4, my own run, local server on temp DB, PIN 000000, 12 seeded guests): stage register view at 1920x1080 (QR, link oscar-arena.onrender.com/draw, live counter 12) OK; guest join page at 390x844 OK; SPIN via host API -> stage slot reel (3 digit boxes) spun ~7 s and landed on the SERVER's pick #845 Isaac Uwaifo, reveal screen with trophy/name/footer chip OK, emoji render correctly. Screenshots: server/test/qa-artifacts/draw/*.png. Quiz regression: server/test/e2e-smoke.js = E2E-OK (Alpha 2000, Bravo 1000).
NOT RE-VERIFIED BY ME THIS CHAT: host remote screen at 390 (login + create/open/close/redraw/restore buttons), poster page, guest YOU WON screen, 360/768 widths, 4K, final winners view, sound. (Owner's paste says the previous chat saw ticket+reload+redraw+2nd/1st draws work.) Poster never test-printed.

## LIVE POINTER (newest, chat 4, 2026-12-09)
LAST DONE: raffle client built + linted + committed (branch feature/raffle, HEAD 9d71914); 22/22 server tests; quiz smoke OK; stage + guest screenshots captured.
NEXT: (a) screenshots of host remote (390), poster (A4 print preview), guest ticket + YOU WON, final winners view, 360/768/4K. (b) hardening of draw:spin early-leak (risk 2). (c) Phase 4 polish pass: Landing, PlayerJoin, PlayerGame, HostLogin, HostDashboard, HostLive, QuizBuilder (use edit_block/write_file, NEVER PowerShell string replace on files with emoji). (d) Phase 5: load test again + browser e2e on whole flow. (e) Owner review; deploy to Render ONLY on owner yes (merge feature/raffle to main). seed-quizzes.json modification + .bak are NOT mine: leave alone.

### CHAT 4b (2026-12-09, continued)
PROVEN in a real browser by me: guest page at 360x740 via the real form: typed name, JOIN -> ticket card (number, name, 'Keep this screen open', live 'N people have joined') looks good. Removed the other 8 entries, host-API SPIN: guest tab showed 'YOU WON' after the reveal (text wait = pass; only that phone was told). Screenshot of YOU WON not yet captured.
INCIDENT: Playwright + Desktop Commander tools hung ~15 min (4 min timeouts) right after that; they came back later. If it recurs: owner restarts Claude Desktop.
STILL TO DO: host remote 390, poster, YOU WON screenshot, final winners view, 768/4K, Phase 4 polish.


### CHAT 5 INTENT (2026-12-09 evening, shell OK) (Claude)
RECOVERED from the cut-off chat 4c (not logged there): host remote at 390 looked fine; POSTER printed on 2 pages (bug). Uncommitted fix found in working tree: client/src/index.css (print rules: .poster-wrap reset, .poster height 296.5mm, overflow hidden) + DrawPoster.jsx (tighter spacing, QR 104mm). Stray test server still on port 8080 (pid 4004).
TASK NOW: rebuild client, PDF-render /#/draw/poster with Playwright, prove it is exactly 1 A4 page, commit. Then: final winners view, 768/4K, early-leak hardening, Phase 4 polish.

### CHAT 5 RESULT 1 (2026-12-09 evening) (Claude)
POSTER FIXED AND PROVEN: client build OK + lint 0 errors. New script server/test/qa-poster.mjs renders /#/draw/poster with real Chrome in print mode to a PDF: PDF pages = 1 (A4). Screenshot server/test/qa-artifacts/draw/poster-screen.png: QR, 3 steps, typed address oscar-arena.onrender.com/draw all visible. Still NOT test-printed on paper (owner should print one A4 copy and scan it with a real phone before the shop run).
STRAY SERVER: a test server is still listening on port 8080 (pid 4004, temp DB). Harmless; reuse it for browser tests, kill it before any real run.

## LIVE POINTER (newest, chat 5, 2026-12-09)
LAST DONE: poster one-page fix committed on feature/raffle. Host remote at 390 and guest YOU WON seen OK in chat 4c.
NEXT: (a) final winners view + 768 + 4K screenshots; (b) harden draw:spin early-leak (risk 2); (c) Phase 4 polish: Landing, PlayerJoin, PlayerGame, HostLogin, HostDashboard, HostLive, QuizBuilder (edit_block/write_file only, never PowerShell string replace on emoji files); (d) Phase 5: 500-guest load test again + whole-flow browser e2e; (e) owner review, deploy to Render ONLY on owner yes. seed-quizzes.json + .bak are NOT mine: never commit them.


### CHAT 6 INTENT (2026-12-09 evening, shell OK) (Claude)
Path note: repo is at C:\Users\LENOVO\Pictures\RoyalRangersApp\quiz-arena (relative paths resolve to System32; always use the absolute path).
DECISION (risk 2, early leak of draw:spin): NOT hardening now. Reason: stage is a public no-PIN page on the church laptop; a stage key in the URL would make the big screen silently fail to spin if the owner types the plain address on the day, which is a worse failure than a technical guest seeing the winner ~7 s early (the server already picked; nothing can be changed by seeing it). Owner question batched for the end: accept this, or want a stage-key link?
TASK NOW: (a) screenshots: final winners view, 768, 4K; then Phase 4 polish.


### CHAT 7 RESULT (2026-12-09 evening, shell OK) (Claude)
RECOVERED: chat 6 was cut off mid-edit. Its edits to DrawStage.jsx (final winners view: width min(92vw,150vh), names wrap instead of ellipsis) were uncommitted; kept. It had also decided NOT to harden the draw:spin early-leak (see CHAT 6 INTENT; owner question batched for the end).
DONE: 4K/768 fix. Doubled the rem MAX of all 24 other clamp() font sizes in DrawStage.jsx (the vh MIN/preferred values unchanged, so 1080p looks the same; caps just no longer stop growth on a 2160-tall screen). File checked as clean UTF-8 (no mojibake).
RUN: client build OK, lint 0 errors. Fresh server (port 8093, temp DB) + server/test/qa-draw-shots.mjs: 3 draws OK. Looked at screenshots: 1920 last reveal OK (no overlap), 1920/3840 final winners view OK (long names 'David Ogbebor 19' fit on one line at 4K), 768 winners view OK (long names wrap to 2 lines, nothing cut). Header buttons (Enable sound / Full screen) stay small at 4K: host-only, left as is.
NOT CHECKED: 4K REGISTER view (QR + counter) and 4K SPIN reel (shots only cover reveal/final); real hall screen; sound.

## LIVE POINTER (newest, chat 7, 2026-12-09)
LAST DONE: stage sized for 4K/768 and committed on feature/raffle.
NEXT: (c) Phase 4 polish: Landing, PlayerJoin, PlayerGame, HostLogin, HostDashboard, HostLive, QuizBuilder (edit_block/write_file only); (d) Phase 5: 500-guest load test again (stress/draw-load.mjs) + whole-flow browser e2e + quiz e2e-smoke; (e) owner review, deploy only on owner yes. Batched owner questions at the very end: early-leak stage-key yes/no; print one A4 poster and scan it.
### CHAT 7 RESULT 2 (Phase 5 re-proof, after the stage/poster edits) (Claude)
RUN: server tests raffle + raffle-http + engine = 22/22 PASS. stress/draw-load.mjs --guests 500 --spread 12000: registered 500, unique 500, in range, 0 failures, p50 8 / p95 28 / p99 51 ms, counter 500, 500 sockets, rss 121 MB, spin ok. server/test/e2e-smoke.js = E2E-OK (Alpha 2000, Bravo 1000). Same caveats as Phase 1b (arrivals spread, loopback, one process). NOT re-run against Render.

### CHAT 7 RESULT 3 (Phase 4 polish, first part) (Claude)
DONE: HostDashboard.jsx. (1) quiz titles wrap (were truncated: 'Do the Street Media S...'); (2) Edit/Host/Delete now share one row at 390px (Delete was alone on its own row); (3) DELETE NEEDED NO CONFIRMATION (one stray tap on the X deleted a quiz). Now two-tap: 1st tap arms a red 'Delete?', 2nd tap within 3 s deletes, otherwise reverts to the X.
RUN: client build OK, lint 0 errors, 0 page errors at 390 and 768. server/test/qa-delete-confirm.mjs PASS (armed label 'Delete?', quiz still present after 1 tap, reverts after 3.4 s, arm+confirm deletes). server/test/qa-screens.mjs = screenshots of landing, player join, host login, dashboard, quiz builder, host raffle at 390 + 768 into test/qa-artifacts/screens.
LOOKED AT AND LEFT ALONE (looked fine at 390): landing, host raffle setup, quiz builder. NOT YET LOOKED AT: player join, host login, PlayerGame, HostLive, and anything at 768.

## LIVE POINTER (newest, chat 7, 2026-12-10)
LAST DONE: dashboard polish committed. NEXT: look at the remaining screenshots (player join, host login, 768 set; PlayerGame + HostLive need a live game to capture), fix real defects only; then Rangers/church audit in OSCAR_BRAIN.md (entry 364 / pointer 230); then (e) owner review. Owner questions still open: early-leak stage-key yes/no; print + scan one A4 poster.

### CHAT 7 RESULT 4 - DEPLOY (owner said yes 2026-12-10) (Claude)
DONE: pushed feature/raffle to origin/main as a fast-forward (e1e9cd1..8cac53f). Pre-checks: main was a clean ancestor; npm ci --dry-run OK (lockfile in sync); Dockerfile builds the client itself; seed-quizzes.json identical on both sides; uncommitted seed-quizzes.json (+.bak) untouched. Local main branch moved to 8cac53f.
NOT VERIFIED: that Render finished the build. From this PC three checks timed out and one said 'Unable to connect' (internet itself fine). Likely mid-build/cold start, but UNPROVEN. Render free resets its database on every restart, so any quizzes made only on the live site are wiped by this deploy; the committed seed quizzes come back.
NEXT: confirm https://oscar-arena.onrender.com/api/draw/state returns JSON and /draw opens; if not live after ~10 min, owner checks Render dashboard > oscar-arena > Events/Logs. Then one real-phone test of /draw, print poster. If the build FAILED: roll back with git push origin e1e9cd1:main --force-with-lease (owner yes first).

### CHAT 7 RESULT 5 - DEPLOY NOT CONFIRMED (2026-12-10 ~10:40) (Claude)
Owner opened https://oscar-arena.onrender.com/draw in Chrome: it shows the OLD Play/Host landing, not the raffle join page. So the new version is NOT serving to him. Two possible causes, unresolved: (a) Render has not built/started commit 8cac53f (GitHub shows commit status 'pending', no Render check; this PC gets TCP timeouts to 216.24.57.16/18:443 while internet is fine); (b) Chrome is showing the PWA service-worker cached old app. NEXT: owner checks Render dashboard > oscar-arena > latest deploy (status, and Auto-Deploy on/off; if off, Manual Deploy > Deploy latest commit). After it is live: hard refresh (Ctrl+Shift+R) or clear site data for the old cached app, then re-test /draw. Rollback if the build FAILED: git push origin e1e9cd1:main --force-with-lease (owner yes first).

### CHAT 7 RESULT 6 - DEPLOY IS LIVE; OWNER'S NETWORK CANNOT REACH IT (2026-12-10 ~11:00) (Claude)
PROVEN LIVE: via third-party reader, https://oscar-arena.onrender.com/api/draw/state = {"ok":true,"state":null} (new raffle API, no raffle created yet) and /healthz = {"ok":true,...}. check-host.net: HTTP 200 in 0.1-0.5 s from 8 nodes (AZ, IL, IR x3, SE, SG, US). status.render.com: All Systems Operational.
PROBLEM: owner's laptop (Wi-Fi, gateway 192.168.0.1) AND (reported) his phone cannot reach 216.24.57.16/.18 (= oscar-arena.onrender.com AND dashboard.render.com). TCP 443/80 fail. tracert: dies at hop 2 (the ISP's first router), while render.com (216.24.57.1, via Cloudflare) and google/github work. So the ISP route to Render's app IPs is blocked or broken for him. His browser showed the OLD page because the PWA service worker served a cached copy.
RISK FOR SATURDAY: guests on carriers with the same block cannot open /draw; the laptop running the stage must reach it too. DO NOT PRINT THE POSTER until the address decision is made (a changed address after printing = reprint).
OPTIONS: (1) identify which carriers fail (ask owner: laptop ISP, phone carrier); test via free VPN (Cloudflare WARP) or another SIM/hotspot. (2) If widespread, put Cloudflare in front via a custom domain (owner owns agcogbe.com, e.g. arena.agcogbe.com, proxied; Render custom domain) so traffic uses Cloudflare IPs that his network already reaches. Needs owner DNS access + new QR address. (3) Run the draw from a hotspot on a working carrier.

### CHAT 8 RESULT (2026-12-16 night, shell OK, owner testing at 12:00 with NO INTERNET) (Claude)
STATE FOUND: quiz-arena repo main = 8cac53f live on Render (Render dashboard: oscar-arena, 15 deploys, newest live 6 d ago). From the owner's PC https://oscar-arena.onrender.com/healthz and /api/draw/state now answer 200 (the earlier ISP block is gone, at least tonight). Docs-only commits after 8cac53f. seed-quizzes.json (uncommitted, -192 lines = the owner's 20-question trim) + .bak left alone as always.
RUN: server tests = 23/23 PASS; client lint 0 errors; client build OK; e2e-smoke.js against a local server = E2E-OK (Alpha 2000, Bravo 1000).
OFFLINE/LAN RUN PREPARED (tests are not over the internet): server serves client/dist itself, so ONE laptop is the whole Arena. Started locally: NODE_ENV=production PORT=8080 node server/src/index.js (hidden process, logs quiz-arena/arena-local.log/.err); laptop Wi-Fi IP 10.102.178.100 (it changes with the network: re-read it with ipconfig). Phones join http://<laptop-ip>:8080 (quiz) and /draw (raffle).
FOUND + FIXED: the raffle QR, poster and short link were HARDCODED to https://oscar-arena.onrender.com (client/src/lib/draw.js SITE_URL), so offline phones would be sent to an unreachable site. Now, when the page is opened from a private address (localhost, 10.x, 192.168.x, 172.16-31.x, 169.254.x) SITE_URL = that origin; on Render nothing changes. PROVEN by server/test/qa-lan-qr.mjs in real Chrome over http://10.102.178.100:8080: stage QR link text = 10.102.178.100:8080/draw, poster shows the LAN host, no onrender.com anywhere, 0 page errors, screenshot looked at (server/test/qa-artifacts/lan/stage-lan.png). The quiz host screen already used window.location.host.
FIREWALL: Wi-Fi is classed Public and there was NO inbound rule for 8080, so phones would be blocked. Rule 'Oscar Arena 8080' needs an admin approval (UAC): requested twice; NOT CREATED when last checked (owner must click Yes, or run in an admin PowerShell: netsh advfirewall firewall add rule name="Oscar Arena 8080" dir=in action=allow protocol=TCP localport=8080 profile=any). Without it, other devices cannot connect. NOT yet tested from a real phone.
NOT DONE / NOT VERIFIED: a real phone joining over the LAN; Render NOT redeployed (the LAN fix is committed locally, NOT pushed: a push to main redeploys Render and resets its database, owner yes first); PlayerGame/HostLive screens at phone size on this build; sound. Local DB holds: Do the Street Media Summit - LENS (20 q), Royal Rangers Kickoff (4 q); my smoke-test 'Demo Quiz' was deleted.
## LIVE POINTER (newest, chat 8, 2026-12-16)
ARENA IS READY FOR AN OFFLINE TEST once the firewall rule exists. Left for the owner: click the Windows prompt, join from one phone, push the LAN fix only on his yes. Owner's order of work continues: main app (OSCAR_BRAIN 404/405), church app, church test document.
