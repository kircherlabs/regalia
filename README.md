# Regalia

Play online at **https://kircherlabs.github.io/regalia/**. Choose **Play online**, create a room, and share the ten-character code or invite link. The second player can join from another device. No account is required.

The digital edition of Sawyer West’s two-player game of strategy and deduction, published by Smirk & Dagger Games. The supplied rules, board topology, and Quarry assignments are implemented with new heraldic SVG artwork.

## Play the release

Extract the release ZIP. With **Node.js 24 or newer**, double-click **Play Regalia.cmd** on Windows or run the following command in the **Regalia** folder. The prebuilt release works without installing any packages.

```sh
node scripts/play.ts
```

Open **http://127.0.0.1:4173/**. Keep the terminal running while you play. The release bundles the static frontend and a same-origin private room server. Two separate browser profiles are enough to test both seats locally.

Choose **Play computer**, **Local multiplayer**, **Play online**, or **Watch the computer**. The tutorial covers movement, captures, Neutral Tiles, and the Regalia. Games against the computer, local multiplayer games, and simulation games are automatically saved in that browser. The play menu restores a saved match. Private online sessions are stored separately and can be resumed from the play menu. Both players vote for an online rematch. Local rematches and restarts generate a fresh setup and a new deal.

When choosing your Chosen Pawn, preview a card to see the pawn’s position and starting action slot. The three smaller symbols on each card show its Quarry. During play, selecting a pawn with several activation tiles previews every possible destination. Tap a dashed destination to see which pawn or Neutral Tiles allow the move. Choose a highlighted tile, then tap the solid destination to confirm. **Move highlights** defaults to a muted fill with dashed and solid markers, with inset outlines available in Settings. **Monochrome pawns** uses one token fill while keeping the board and action signals in color.

**Show Quarry** adds a solid ring to your chosen pawn and dashed rings to surviving Quarry. Concealing the identity or handing off the device dismisses these rings. **Red–green colorblind mode** switches those signals to cyan and orange and adjusts the movement and capture indicators. **Midnight** is the default appearance and **Ivory** is available in Settings. Turn on **Sound effects** for distinct movement, capture, Quarry, and Regalia cues. A shared-device match uses the standard capture cue to preserve the private Quarry assignments.

## Development

Use Node.js 24 or newer and pnpm 11.25.0. With dependencies installed, start the backend in one terminal and Vite in another.

```sh
pnpm install --frozen-lockfile
pnpm server
pnpm dev
```

Visit **http://127.0.0.1:5173/**. Vite proxies the local room API to port 8787. For the production frontend and bundled backend, use the following commands.

```sh
pnpm build
pnpm start
```

The browser can install the production site as a PWA over HTTPS or localhost. The service worker caches the board, rules, local game modes, and AI Worker. Private multiplayer requests always go to the room server.

## Deploy to GitHub Pages

1. Put the project contents at the root of the GitHub repository. Keep the lockfile and **.github/workflows/pages.yml** under version control. The build generates **dist/**, which stays out of Git.
2. Open **Settings → Pages** and select **GitHub Actions** as the source.
3. If you’re providing public online play, set the repository Actions variable **VITE_MULTIPLAYER_URL** to your separately hosted HTTPS room server origin, for example `https://rooms.example.com`.
4. Push to **main** or run **Build and deploy Regalia** from Actions. It runs rule and room tests, builds the site, deploys the Pages artifact, then requests the public page and PWA manifest.
5. Verify private multiplayer separately by creating a room at the live Pages URL, joining in a second browser profile, and playing a turn.

Vite builds with relative asset URLs by default. The same archive serves at a repository subpath, a custom domain root, or localhost. Chat or email invitations use a query parameter on the same page, so Pages needs no routing fallback. [GitHub Pages workflow documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site#creating-a-custom-github-actions-workflow-to-publish-your-site)

## Host private multiplayer

The official Pages workflow points to the deployed Sites Worker. The Worker shares the rule engine and room command validation with the local service. It writes each room to private R2 storage using conditional writes so concurrent actions cannot overwrite each other. The deployment keeps room tokens out of links and returns only the authenticated seat’s private view.

The backend is a standalone Node.js 24 service with SQLite. It can run on a small server, a container host with persistent disk storage, or locally through the development proxy. It uses anonymous 256-bit session tokens and independently generated room codes. Rooms allow two players. The API stores token hashes, checks each command against the same engine, applies changes transactionally, and returns only the authenticated seat’s projection. Set up HTTPS at the host or reverse proxy before pointing Pages to the service.

| Server setting | Production configuration |
| --- | --- |
| `HOST` | Use `0.0.0.0` in a container. The standalone default is `127.0.0.1`. |
| `PORT` | Platform-provided port or `8787`. |
| `DATABASE_PATH` | Path on persistent storage. The container default is `/data/rooms.sqlite`. |
| `CORS_ORIGINS` | Comma-separated exact HTTPS origins. For project Pages, use the origin such as `https://example.github.io` without the repository path. |
| `VITE_MULTIPLAYER_URL` | Public HTTPS API origin at frontend build time. It contains no credential. |

```sh
docker build -t regalia-rooms .
docker run --rm -p 8787:8787 -v regalia-data:/data -e CORS_ORIGINS=https://example.github.io regalia-rooms
```

Configure health checks at `/api/health`. Use one running server instance with a persistent volume. Room activity refreshes a seven-day expiration window. Clients poll their authenticated snapshot and submit moves against a versioned board. Refreshing keeps the anonymous session in the same browser. Sharing the room code grants the remaining open seat. Session tokens stay separate from invitation links. An unrelated browser or cleared storage cannot recover a previously claimed seat. Use host-level request limits on a public instance.

If the frontend and server share an origin, leave `VITE_MULTIPLAYER_URL` empty. For a Pages-only build without a room server, the offline modes remain playable and the online dialog reports a connection error.

## Architecture

| Area | Responsibility |
| --- | --- |
| `src/game` | Explicit undirected adjacency graph, setup, private seats, pure legal-action generation, move application, and end states. |
| `src/ui`, `src/App.tsx` | Responsive SVG, input and feedback, private handoffs, action queue animation, tutorial, and match controls. |
| `src/ai` | Web Worker, probabilistic deduction, difficulty policies, and information-set search using sampled opponent identities. |
| `src/net`, `server` | Typed client protocol, anonymous room sessions, server-authoritative validation, polling, and SQLite persistence. |
| `scripts`, `public` | Installable PWA, production preview, simulation, and browser automation. |

Easy recognizes certain immediate wins and otherwise varies its legal play. Medium scores board positions against the inferred distribution of rival identities. Hard adds sampled opposing replies and defensive selection. Expert shares root statistics across sampled identity worlds and evaluates each world through bounded Monte Carlo rollouts. The Worker receives the public board, its own seat, and its own hand and choice. It infers the opponent from public actions and exclusions in its own hand.

On a shared device the handoff screen keeps both cards out of the interface until the next player confirms. A local save contains the full match because both seats run on that device. Against a computer running offline, the local browser also owns the full game for save/resume. In online games the opponent’s credentials, hand, choice, and undealt cards remain server-side. Only a rule-required identity reveal is shared in the result.

## Quality checks

```sh
pnpm test
pnpm simulate 10000 20261213 240
pnpm build
pnpm exec playwright-core install chromium
pnpm test:browser
```

The Playwright script can also use an installed Chrome executable via **CHROME_EXECUTABLE**. It starts an isolated preview under **/regalia/** by default, with an in-memory room store. Set **REGALIA_TEST_URL** to test a running server or **REGALIA_SCREENSHOTS** to write representative screenshots. The browser checks cover desktop, tablet, and portrait widths of 320, 375, 390, and 430 pixels. Tests include all graph pairs, all 256 Neutral Tile masks, official win conditions, room data isolation, reconnection, and stale actions.

**QA-results.json** records the seeded 10,000-game run. The median match ended after 17 turns and the 95th percentile was 49 turns. There were zero illegal states or crashes. Of 10,000 games, 124 reached the harness cap of 240 turns and 173 revisited a public position. Of the completed games, the starting player won 50.58%. The harness uses a mix of Easy and Medium policies to cover many game states. Hard and Expert have separate engine checks, and Expert runs through the Worker in browser testing. A simulation cap is a diagnostic boundary and does not end real matches.

## Rules and credits

See **RULES.md** for the exact board inventory and the interpretations used for unresolved cases. The supplied rulebook and product photographs were used as references and are excluded from the release. New vectors depict the approved board connectivity and identities. Distribution of the game and branding remains subject to the publisher’s rights.


