# Power Zone Tracker

A phone-first web app for power zone training on an indoor bike (the owner rides a
Peloton without a subscription, in "Just Ride" mode, with the phone mounted on the
handlebars). It replaces what the subscription used to give: structured power zone
rides, multi-week programs with progression, and the watt range for each zone.

## Working agreement

- **Treat this codebase as your own.** The owner has delegated most product and
  technical decisions. Make the call, keep it consistent with what's here, and record
  any decision a future session would need to know in this file. Ask only about
  things that are genuinely the owner's: their accounts and hosting settings, their
  data, or a change in what the app is for.
- **Standing authorization to commit and push directly to `main`.** No branches, no
  pull requests. Commit in sensible chunks with clear messages and push when a piece
  of work is done and `bun run verify` passes.

## Commands

```sh
bun run dev        # Bun dev server on :5173 (also exposed on the LAN for phone testing)
bun run verify     # bun check + bun lint + bun test + bun fmt --check. Run before every commit.
bun run build      # typecheck + production build to dist/
bun run preview    # serve dist/ on :4173 (service worker only runs in this mode)
bun check          # Bun native TypeScript type checker
bun lint           # Bun native linter (bun lint --fix to autofix)
bun test           # Bun native unit test runner (bun test --watch for watch mode)
bun fmt            # Bun native formatter (configured in bunfig.toml)
```

The aggregate gate is named `verify` (rather than `check`) so `bun check` stays unshadowed as
Bun's built-in type checker.

CI (`.github/workflows/ci.yml`) runs `verify` and `build` on every push to `main`,
then deploys `dist/` to GitHub Pages (enabled 2026-11-25, source: GitHub Actions).
Live at https://mike-boyle.github.io/power-zone-tracker/ — every push to `main` ships
to the owner's phone, so keep `main` working. The repo is private; the Pages site is
public, which is fine because the app holds no secrets (user data is on-device only).

## Stack and why

- **Solid 1.9** (`solid-js` v1 line). Solid 2.0 was released 2026-11-17, but
  `babel-preset-solid` only supports it on `next` tags so far. Migrate once it reaches
  `latest`.
- **Bun 1.5** (switched from npm/Vitest/Prettier/Vite on 2026-12-18) for package
  management, type checking (`bun check`), linting (`bun lint`), unit tests (`bun test`),
  formatting (`bun fmt`), bundling (`scripts/build.ts`), and dev/preview servers
  (`scripts/dev.ts`, `scripts/preview.ts`). Configured in `bunfig.toml` (`no-unassigned-vars`
  is disabled for SolidJS `ref={el}` bindings). `typescript` stays in `devDependencies`
  for editor LSP support since `bun check` is CLI-only.
  - **Bundler glue (`scripts/`)**: `scripts/solidPlugin.ts` compiles `.tsx` with
    `@babel/core` + `@babel/preset-typescript` + `babel-preset-solid` (cached by `mtime`
    in dev) and marks `public/` links in `index.html` external so PWA assets stay unhashed.
    `scripts/build.ts` extracts `.woff2` files into `dist/assets/` via `onResolve` because
    Bun's CSS bundler otherwise base64-inlines `url()` assets under 128 kB. `scripts/dev.ts`
    uses cached in-memory `Bun.build()` + `fs.watch` + SSE `/__reload` rather than
    `Bun.serve`'s built-in HMR because Bun 1.5's HMR omits bindings for `.module.css`
    imports (`ReferenceError: import_*_module is not defined`).
- **TypeScript 7** (strict, `noUncheckedIndexedAccess`).
- **CSS Modules** (handled natively by Bun's CSS bundler): write class names in
  camelCase (`.statusDone`), never hyphenated, so `styles.statusDone` lookups match.
- **Design tokens** in `src/styles/tokens.css`, two layers:
  primitives (`--p-*`, raw palette) and semantic tokens (`--color-*`, `--zone-N`,
  `--zone-N-ink`, `--zone-N-fade`, `--wheel-*`, `--type-*`, spacing, type scale, radii,
  motion). Components use semantic tokens only, never `--p-*` or hard-coded colours.
  Light/dark follow the system via `prefers-color-scheme`; a theme only remaps semantic
  tokens.
- **Archivo** (`@fontsource-variable/archivo`, weight and width axes, OFL) is bundled so
  the app works offline. The owner approved that download on 2026-12-07; ask before
  adding another.
- **No router library**: `src/router.ts` is a small hash router (hash URLs work on any
  static host and sub-path with no rewrites).
- **State** is a Solid store persisted to `localStorage` (`src/state/store.ts`). Every
  mutation goes through `commit()`, which saves. Schema is `version: 1`; if it
  changes, bump it and migrate in `normalize()` in `src/state/storage.ts`.
- **PWA**: hand-written `public/sw.js` (network-first for the page, cache-first for
  hashed assets) and `public/manifest.webmanifest`. Icons are generated PNGs; the SVG
  source is `public/icon.svg` (zones 1–6 round a wheel on ink, orange hub). Bump the
  cache name in `sw.js` when a file with a fixed name, like an icon, changes.

## Design

The owner chose this look on 2026-12-07 from mocked-up directions: "Race Dial", a race
poster crossed with a ride dial. They asked for it because the old one felt generic, and
they particularly like the dials and the personality.

- **Orange is a spark, not a surface.** The first build had orange page headers, tabs and
  switches; on their phone the owner found that too intense, and chose "orange only on
  actions" over a softer orange or none. `--color-accent` is for main buttons (Start,
  Pause), links (`--color-link`; the fill colour lacks contrast as text), the stage tag,
  the next ride's ring or tag, the thin striped band and the banner's edge. Selected
  states (tabs, segments, chips, switches) use `--color-selected`, the inverted text
  colour. Don't add large orange areas. It is also Zone 5's colour; that's accepted
  because zones are always named.
- **Headers** (`ui/Page.tsx`) sit on the page background with the striped band under
  them; the status bar matches that background.
- **Type has three voices**: headings and buttons are wide black italic capitals
  (`--stretch-wide`; `h1`–`h3` get this globally), big numbers are narrow black italic
  (`--stretch-narrow`), everything else is normal width. Buttons wrap long labels,
  because wide capitals easily push a phone screen sideways.
- **Shape**: flat tinted blocks with no borders or shadows, 3px rules (`--stroke`) under
  section titles, pill and round buttons, white slightly-rotated "race tags" for the
  stage number, heart rate, cues and Paused.
- **The ride wheel** is the identity: a ride round a circle, clockwise from 12, sweep =
  duration, reach and colour = zone. Geometry is in `domain/wheel.ts` (shared by the SVG
  `components/RideWheel.tsx` and the floating timer's canvas); variants are `hub` (the
  player: countdown inside, interval progress ring, heart rate wrapped round the band),
  `solid` and `mini`. Its tyre is `--wheel-tire` on colour and `--wheel-tire-page` on
  the page. The linear `RideProfile` stays where reading time left-to-right helps (ride
  detail, summary).
- **Player**: the whole screen is the zone colour (faded toward `--zone-N-fade` when not
  running), and so is the phone's status bar (`lib/themeColor.ts`).
- **Today** is the next ride as a numbered "stage" with its wheel, then the week as
  small wheels. The weekly load chart lives on Plan only.

## Layout

```
src/
  domain/        Pure logic, fully unit tested. No Solid imports.
    zones.ts       Zone % of FTP, watt ranges, FTP-test maths
    ride.ts        Segment/Ride types and the interval notation parser
    tss.ts         NP/IF/TSS estimate from a 1 Hz trace
    library.ts     The ride library (recipes → rides)
    programs.ts    Program definitions (block shape, ride mix per days/week)
    plan.ts        Plan generator
    wheel.ts       Ride wheel geometry
  state/         Store, persistence, ride clock
  lib/           Browser helpers: wake lock, audio/voice cues, status bar colour, cx()
  ui/            Generic primitives (Button, Card, Dialog, Page, controls, badges)
  components/    App-specific pieces (RideWheel, RideProfile, IntervalList, charts…)
  pages/         One file per screen; App.tsx switches on the route
```

## Domain notes

- **Zones** (% FTP): Z1 ≤55, Z2 56–75, Z3 76–90, Z4 91–105, Z5 106–120, Z6 121–150,
  Z7 >150. Watt ranges are contiguous integers (`wattRange`).
- **TSS** is estimated assuming each interval is ridden mid-zone (`ZONE_INFO.intensity`),
  using normalized power over a 30 s rolling window. Library values land a little
  under typical class estimates elsewhere; that's fine, it's internally consistent.
- **Interval notation** (`parseIntervals`): `3@4` = Z3 for 4 min, `5@1:30`,
  `6@0:20'Spin-up'` (with a cue), `4x[5@1 1@2]` (repeats, nestable).
- **Ride ids** are `<recipe>-<minutes>` and are stored inside saved plans. Never rename
  or remove a shipped recipe id or length; add new ones instead. Tests assert every
  ride fills its exact length and lands in a sane TSS band for its type and length.
- **The ride library is original.** It's modelled on common power zone class shapes,
  calibrated against typical TSS for each class type/length. Don't copy class data
  from third-party sites (e.g. homefitnessbuddy's community-sourced database) into
  the repo.
- **Programs** use 3:1 blocks (3 build weeks, 1 lighter week). FTP tests are optional per plan
  (`TestOptions`: start, between blocks, final); `program.testWeeks` says which lighter
  weeks _can_ end in a test, and `weekHasTest` applies the choice.
  Weekly target TSS = `baseWeeklyTss × load[week] × daysFactor(days)`. The generator
  splits it across the week's slots by weight and picks the closest ride, with a
  repeat penalty for variety. Plans store the generated ride ids, so library changes
  never reshuffle a plan in progress.
- **Ride clock** is wall-clock based (`accumulatedMs` + `runningSince`), so rides
  survive sleep, backgrounding and reloads. Skipping intervals moves the position;
  the saved ride time is the position reached, not wall time ridden.

- **Heart rate** comes from a Bluetooth strap via Web Bluetooth (`src/lib/heartRate.ts`,
  standard Heart Rate Service 0x180D). The owner's strap is a Garmin HRM-Pro (ANT+ and
  Bluetooth, two Bluetooth connections). Their phone is Android (they use it with Chrome;
  seen in a screenshot, 2026-12-07). Chrome on Android supports Web Bluetooth; Safari on iOS doesn't,
  so the heart rate UI hides itself there. Readings
  are stored every 5 s of ride position on the active ride, then summarised (avg/max)
  with the samples on the saved record. Pairing must start from a tap; reconnecting
  to a remembered strap uses `navigator.bluetooth.getDevices()` where the browser has it.
- **Swapping** replaces a planned ride's `rideId` and keeps the plan's choice in
  `originalRideId` (`swapPlannedRide`); swapping back clears it. Options come from
  `domain/swap.ts`: same type and similar TSS, shorter, or any type. Tests aren't swappable.
- **Ride feel** (`domain/feel.ts`): rated after a ride. `suggestFtpChange` proposes +3%
  after 3 easy rides in a row (including a PZ or Max ride), or −4% when 2 of the last 3
  felt too hard, counting only rides at the current FTP and ignoring recovery and tests.
  A dismissal is stored by suggestion key, so a new streak can suggest again.
- **Fitness / fatigue / form** (`domain/load.ts`): the standard CTL/ATL/TSB model
  (42- and 7-day time constants, form = yesterday's fitness − fatigue). The Progress
  page can project the rest of the plan by spreading remaining rides from tomorrow.
- **Floating timer** (the player's picture-in-picture button): lets the rider watch
  YouTube full screen with the ride countdown floating over it. A page can only float
  over other apps through _video_ picture-in-picture (Document PiP is desktop-only), so
  `lib/canvasPip.ts` draws on a canvas, captures it as a muted video and puts that in
  PiP; Media Session actions (play/pause, next/previous track) become the window's
  buttons and drive the same store functions as the player. `state/floatingTimer.ts`
  reads the store, so it keeps going on any screen; `components/floatingTimerCard.ts`
  is the card (view model tested, drawing reads the design tokens). While it's open,
  `startKeepAlive()` in `lib/cues.ts` plays a 20 Hz tone at −40 dBFS: inaudible, but
  Chrome counts the page as playing audio, which stops Chrome on Android freezing the
  backgrounded page after ~5 minutes (that would stop the timer, cues and HR logging).
  Web Audio doesn't take audio focus, so YouTube keeps playing. The button hides where
  `document.pictureInPictureEnabled` is false (the browser pane, for one). The owner
  confirmed on their phone (2026-12-06) that the window keeps running with YouTube
  playing; if it ever freezes after a few minutes in the background, the keep-alive
  is the thing to look at.
  It can't open by itself when Chrome is minimized (checked 2026-11-29): Chrome only
  allows picture-in-picture from a tap, except for a fullscreen video when Home is
  pressed, and Media Session `enterpictureinpicture` auto-PiP, which needs audible
  media with audio focus and fires on tab switches (desktop since Chrome 134; Android
  only behind a flag in late 2025, inside Chrome). An audible media element would
  fight YouTube for audio focus, so neither fits.
- **Floating timer layout** is the rider's choice (`TimerLayout` in
  `domain/timerLayout.ts`, saved as `settings.floatingTimer`, filled in for older saves
  by `normalizeTimerLayout` in `normalize()`). The zone, its watts and the interval
  countdown are always shown; the layout picks which of the two numbers is the big one
  and switches the rest on or off: interval bar, what's next and cues, heart rate, ride
  time (left or elapsed) and the ride wheel (saved as `rideBar`, its name from when it
  was a bar). Switches with one live example were chosen over fixed presets.
  `timerCard()` turns the layout into what's on the card (`hero`, `aside`, and null or
  empty for anything switched off); `drawTimerCard()` places the rows from the bottom
  edge up and gives the hero whatever height is left, so fewer rows means a bigger
  number. With the wheel on, the numbers take a column beside it and the ride time goes
  inside it (the owner preferred a big number beside the wheel over a countdown inside
  it); with it off they get the full width. Canvas takes the font's width only as
  keywords (`ctx.fontStretch`). **The window's shape isn't ours**: Chrome on Android
  stretches the video to fill it, and the owner's phone (2026-12-07) opened it about
  3:2, squashing the 16:9 card. So `canvasPip` gives the hidden video element the
  canvas's shape, follows the window's reported size by changing the canvas height, and
  `drawTimerCard` lays out to whatever height it gets (don't assume 360). Statuses the rider needs (paused, press play, the FTP
  test's kJ reminder, ride complete) show even with "what's next" off. The settings
  screen is `#/you/floating-timer` (`FloatingTimerPage`, linked from You → During
  rides); `FloatingTimerPreview` draws its example with the same code as the real
  window, and the open window re-reads the layout every frame. To add a field:
  `TimerLayout` and its default, `normalizeTimerLayout`, `timerCard`, `drawTimerCard`,
  and a control on the page.
- **Charts** follow the dataviz skill: one y-axis per panel (form gets its own panel),
  2px lines, hairline grid, crosshair readout plus keyboard and a table view. Series
  colours are `--chart-1..3` in `tokens.css`, validated with the skill's palette
  validator against this app's light and dark card surfaces (`--color-surface`). Re-run
  it if either changes.
- **Google Fit sync isn't possible from a web app**: the Fit APIs are shut down at the
  end of 2026, and Health Connect is Android-app only. The cloud Google Health API can
  write workouts but needs an owner-created Google Cloud project and OAuth client.

## Verifying UI changes

In dev, `pzt.simulateHeartRate()` in the console fakes a connected strap, since the
browser pane has no real Bluetooth device to pair with. The pane has no
picture-in-picture either: `pzt.previewFloatingTimer()` draws the floating timer card in
the corner of the page instead (call what it returns to remove it), and the example on
the floating timer settings screen (`#/you/floating-timer`) draws the same card for a
fixed moment in a ride. The pane also never hides background tabs, so it can't show what happens to a backgrounded page.

The player (`src/pages/PlayerPage.tsx`) is the screen that matters most: it has to be
readable at arm's length on a handlebar mount. Check changes at 375×812 portrait and
812×375 landscape, in both light and dark. `.claude/launch.json` has `dev` and
`preview` configs for the browser pane.

## Ideas not built yet

- Bluetooth power / FTMS from the bike to show live watts (same approach as heart rate).
- Heart rate zones (needs max or threshold HR) and HR drift analysis.
- Export rides (TCX/FIT with heart rate) or write workouts to the Google Health API.
- Adjust a plan in place (change days/week mid-program) instead of restarting.
- Track wall time actually ridden separately from position, for skip-heavy rides.
- Ramp test as an alternative to the 20-minute FTP test.
