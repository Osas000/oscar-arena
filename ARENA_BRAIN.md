# ARENA_BRAIN.md - Oscar Arena roadmap and live log

Owner: Osas. Writer: Claude (not Buffy). Buffy (the other agent) works ONLY on the Rangers + church apps and OSCAR_BRAIN.md at the repo root. Claude works ONLY inside quiz-arena/ and this file. Do not touch Rangers/church source, their deploy scripts, or the OSCAR_BRAIN.md live pointer. When Arena hits a milestone, add ONE line to the repo-root OSCAR_BRAIN.md.

NEW CHAT? Read this whole file, then continue from the LIVE POINTER at the bottom. Do not ask the owner questions already answered here.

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

## LIVE POINTER (newest, 2026-12-09)
LAST DONE: Phase 0 (code read, build plan above), branch feature/raffle created, npm install done. NEXT: Phase 1 backend: db.js tables, server/src/raffle.js, index.js wiring, server/test/raffle.test.js. Never deploy without owner yes.
