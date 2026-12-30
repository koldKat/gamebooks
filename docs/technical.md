# Gamebook Tracker - Technical Reference

This reference covers application architecture, data ownership, security boundaries, and maintenance. Player controls belong in the [Guide](/guide.html); operator workflows belong in the [Admin Guide](/admin/guide).

## Project structure

```text
gamebooks/
  server.js                 HTTP entry point and route registration
  package.json              Dependencies and development commands
  database.sqlite           Application database; not tracked by Git
  server/
    routes/                 HTTP handlers grouped by domain
    db/                     Database operations grouped by domain
    db.js                   Schema initialization and database exports
    request-helpers.js      Authentication, request limits and response helpers
    sse.js                  Live-update registries and broadcasts
    static.js               Static assets and sitemap delivery
    public-seo.js           Server-rendered public catalog pages
    reading-image-storage.js Protected reading-image storage
    backup.js               Automatic database snapshots
    export.js               Player export archives
    email.js                Outbound email
  public/
    index.html              Desktop application shell
    startup.js              Startup status and recovery
    js/                     Desktop and shared ES modules
    css/                    Shared and feature styles
    mobile/                 Mobile shell and feature modules
    books/                  Book attachments, served with access checks
    guide.html              Generated player guide
  admin/
    index.html              Localhost-only operator interface
    js/                     Admin feature modules
    admin-guide.html        Generated admin guide
    technical.html          Generated technical reference
  docs/                     Markdown sources for the three guides
  scripts/                  Maintenance and documentation commands
  test/                     Unit, persistence and browser checks
  reading-images/           Protected per-book artwork
  backups/                  Automatic database archives
```

The server uses Node.js and `better-sqlite3`. Browser code uses ES modules without a frontend framework. See `package.json` for the current dependencies rather than maintaining a second dependency list here.

## Server and database boundaries

`server.js` registers routes and supplies shared dependencies. Route modules parse requests, enforce access, call database operations, and send responses. Business transactions belong in `server/db/`; HTML rendering, filesystem access, and email transport remain in their corresponding server modules.

| Area | Main owners |
|------|-------------|
| Accounts and sessions | `server/routes/auth.js`, `server/db/auth.js` |
| Catalog, libraries, series and runs | `server/routes/books.js`, `server/db/books.js` |
| Public activity and profiles | `server/routes/public.js`, `server/db/feed.js`, `public/js/content/book-languages.js` |
| Ratings and aggregate statistics | `server/db/rating-stats.js`, `server/db/gameplay-stats.js` |
| XP and shop purchases | `server/db/xp.js`, `server/db/shop-purchases.js`, `server/routes/shop.js` |
| Currency accounting | `server/db/heartbeat-coins.js`, gem and exchange modules in `server/db/` |
| Reading access and ownership | `server/db/reading-access.js`, `server/db/reading-ownership.js` |
| Simulator rosters | `server/db/enemy-rosters.js` |
| Seasonal participation and payouts | `server/db/season-participation.js`, `server/db/season-payouts.js` |
| Open-world notebooks | `server/db/series-notebooks.js` |
| Parties | `server/db/parties.js` |
| Feedback and forum | Corresponding modules in `server/routes/` and `server/db/` |
| Admin operations | `server/routes/admin.js`, `server/db/admin.js`, `server/db/admin-user-books.js` |

`server/db/connection.js` owns the shared SQLite connection. `server/db.js` initializes schema and migrations and exports the domain operations. Schema definitions and migration guards in those modules are authoritative; this guide does not duplicate every table and column.

Informational source and app-size scans use persisted cached results. Scanning begins after the HTTP listener is ready, through one shared worker at nice 15 or an inherited lower priority, with a small heap, streamed file reads and pauses between batches. Scans run sequentially outside the request thread; requests keep receiving cached values while a refresh runs. App size is checked hourly; the visible admin card reads the shared cache every minute.

Source line totals include an exclusive frontend, backend, and battle-simulator breakdown from the same scan. Simulator modules, translations, and shared simulator styles belong to the simulator count; server source and styles belong to the backend, and remaining counted app source belongs to the frontend. The three counts sum to the total. Older cached totals remain available while their breakdown awaits the next background scan.

### Data ownership

- `books` holds shared bibliographic and reading metadata.
- `user_books` holds library membership and each player's saved `state_data` for a book.
- Series and anthology relationships describe the catalog. Removing one player's library entry must not remove another player's progress or attachments.
- Anthology containers do not have independent playthroughs. Their playable children retain their own state.
- Open-world series use shared series runs and character data while retaining each book's graph and local encounter state.
- `book_enemies` stores simulator opponents, charts, and encounter metadata. There is no duplicate application-side roster catalog.
- Settings, preferences, notifications, rewards, and accounting records have separate storage and access rules.

Transactions protect related writes such as purchases, gifts, rewards, and role changes. Retry identifiers and uniqueness constraints prevent duplicate financial operations and once-only awards. Migration markers must remain intact; deleting one can replay a historical operation.

## HTTP API and access

Routes are registered in `server.js` and implemented in `server/routes/`. Those handlers define the current request and response contracts.

| Route group | Responsibility | Access |
|-------------|----------------|--------|
| Authentication routes | Register, sign in, sign out, password recovery | Public entry points with validation and rate limits |
| `/api/books` and book-specific routes | Library, metadata, saved state, ratings and attachments | Authentication and operation-specific ownership checks |
| Profile and preferences routes | Account details, avatar, UI preferences | Authenticated account |
| Public profile, run and catalog routes | Public metadata and activity | Public data only |
| Shop routes | Purchases, exchanges and reward snapshots | Authenticated account; transactional checks |
| Reading routes | Access status, matter, sections and protected artwork | Reading policy and book-specific permission checks |
| Party routes | Invitations, membership and shared progress | Authenticated party participants |
| Feedback and notification routes | Private messages and notification state | Authenticated recipient or authorized operator |
| Forum routes | Categories, threads, posts and attachments | Public reads; authenticated writes and moderation checks |
| `/api/admin/*` | Operator tools and management | Real localhost connection |
| `/api/app-xp` and its stream | Aggregate admin XP display | Authenticated administrator |

Localhost-only access uses the socket address. Forwarded IP headers do not grant admin access. An authenticated Gamemaster in the main app and a localhost operator are distinct access paths; do not substitute one check for the other.

Request helpers enforce body limits, validate attachments, and apply response security headers. File routes validate paths and permissions before serving data. Public queries must not expose private catalog labels or another account's saved state.

## Authentication and roles

Passwords use Node's `crypto.scrypt` with a random salt and timing-safe verification. Sessions use random tokens stored in the database. The browser retains its token under `gamebook_auth_token`; invalid or expired sessions return through the normal login flow.

Sessions renew during authenticated activity. Renewal must not revive an expired or deleted session. Optional presence bookkeeping can defer when SQLite is busy without turning an otherwise valid request into a logout.

Password-reset links use the configured application URL, not an untrusted request `Host` header. Auth forms must check failed responses before showing success.

### Roles

| Display name | Stored flag | Responsibility |
|--------------|-------------|----------------|
| Gamemaster | `is_admin` | Main-app administrator permissions |
| Lorekeeper | `is_moderator` | Metadata and cover moderation of public catalog entries |
| Pathmaker | `is_contributor` | Contributor identity |
| Fateweaver | `is_author` | Author identity and display name |
| Squire | `is_squire` | Independent badge and reward qualification; no additional permissions |

Creator permissions still apply to owned private entries. Lorekeepers cannot edit another creator's private entries or make that creator's public entries private. Library removal remains scoped to the authenticated account regardless of role. Attachment-upload access is separate from metadata moderation.

### Impersonation

Impersonation sessions carry an explicit flag. `server/impersonation-context.js` supplies request-scoped context, and central award functions suppress XP and coin awards in that context. Presence and activity timestamps also remain unaffected. Do not rely on individual UI buttons to enforce this boundary.

## Browser modules and routing

`public/js/core/state.js` owns live application state, API persistence, authentication state, and shared caches. `core/sort.js` owns search and ordering helpers; `core/util.js` owns common DOM and utility behavior. Feature modules should import these responsibilities directly.

The `boot/` modules coordinate login, the books screen, and the play area. Routing recognizes public book, anthology, series, and profile links. Closing a public dialog restores the normal app URL. Switching books or accounts must invalidate pending work tied to the previous context.

`public/startup.js` displays startup status before the main module graph loads. Bounded retry recovery applies to failed startup, pauses while offline, and offers manual retry after automatic attempts are exhausted. It does not restart an active reading session.

### State and rendering

Saved book state contains the graph, section choices and notes, playthroughs, current run, character sheets, inventory, equipment, notebook, layout, and feature state. Transient DOM references, request handles, animation timers, and active dialogs remain in memory.

`play.js` coordinates rendering through feature modules. A render must not reset a saved fight, grant inventory, start a new campaign sequence, or overwrite unrelated state. Features that retain drafts or delayed confirmations must verify the same account, book, run, and item before saving.

The client persists graph viewport and node positions separately from temporary network layout. Existing layouts should survive routine refreshes and incremental discoveries. Invalid or missing positions are handled by the graph layout modules rather than by rewriting the player's graph.

### Graph

`graph.js` is a compatibility facade. Modules under `graph/` own network lifecycle, viewport, appearance, overlays, layout, interactions, deletion, and outcome analysis.

`graph/camera-motion.js` tracks animated camera moves and releases deferred reward feedback after camera position and zoom settle, including interrupted or overlapping moves. Saved-move library and reward refreshes also wait for the camera to settle; hidden landing covers are not refreshed by those moves. Reward layers measure their anchors on layout changes rather than when each floatie appears. Disabling floaties skips their markup, queues, timers and layout observers while preserving balance and XP updates.

- The effective start section comes from saved state, not a hardcoded node number.
- Outcome analysis and appearance determine death, victory, visited, mapped, and current-node cues.
- Custom node colors must preserve matching hover and selection colors.
- Dragging and incremental layout preserve established positions where possible.
- Node deletion and choice editing update dependent edges and saved history consistently.
- Manual map navigation retains player-selected connections rather than inventing adjacency.

Player-facing graph colors, controls, and shortcuts are documented in the Guide.

## Live updates and caching

`server/sse.js` owns separate registries for party state, public catalog changes, feed changes, aggregate XP, and account-specific updates. Clients use event notifications to refresh the relevant resource; a private account event must not be broadcast to other accounts.

`core/livetab.js` coordinates tab leadership and fallback polling. Streams and timers belong to a lifecycle: close or pause them when their owning view or tab is inactive, and refresh stale data when it resumes. Reconnecting must not duplicate award notifications or discard an active run.

Catalog invalidation refreshes affected metadata and covers. Preference updates synchronize the account's open sessions. Feed updates preserve unchanged day cards, expanded groups, and reading position where possible. Badge updates refresh inbox, forum, and notification counts.

Static JavaScript and CSS use `Cache-Control: no-cache` with ETags, allowing revalidation without URL version suffixes. Protected reading images use private delivery rules. Public server-rendered pages have their own cache policy.

Reader restrictions are stored by book ID with an explicit account allowlist. They are enforced for passages, supplemental matter, artwork, and reader purchases while preserving installed content and existing unlocks. PDF downloads require a separate account permission managed outside the app.

Version-change recovery belongs to the main app lifecycle. It must not refresh the canvas or interrupt an active player. Startup failure recovery and ordinary data refreshes are separate mechanisms.

## Feed, covers, and public pages

The feed combines public activity, announcements, and account-visible events. Privacy filtering belongs in the server queries. Template assignments remain stable across feed reads; rendering must not randomly rewrite past activity.

The covers grid uses small JPEG thumbnails near the viewport. The browser caches thumbnail responses and releases image references when tiles scroll out of range. Previews, book pages, feed and library card artwork, and the play-area sidebar use the same thumbnails. Full-size covers are reserved for wallpaper. The server serves saved JPEG thumbnails from `public/covers/thumbs/`. Uploads prepare the thumbnail before publishing the new cover. A low-priority background job picks up filesystem changes and reconciles missing, stale, and orphaned thumbnails. Run `nice -n 15 node server/cover-thumbnails.js` to populate the thumbnail directory before deploying to an existing catalogue.

`server/public-seo.js` renders crawlable public catalog metadata into the application shell. Client enhancement retains useful content and normal link behavior while loading. Registration, login, and recovery retain their existing forms and handlers.

Public book, anthology, and series pages have canonical URLs, metadata, safe structured data, and links to public related entries. Missing or private records return the appropriate response without leaking private relationships. `/catalogue` supports paginated public browsing, and `/feed` provides a server-rendered activity page.

Sitemap entries include public content and reliable modification dates. Do not fabricate modification timestamps. Robots rules and cover allowances are derived from current public records. Server-side HTML and JSON-in-script escaping use the shared escaping helpers.

## Shared UI and styles

Feature CSS files own their domains; shared styles own reusable buttons, inputs, dialogs, tooltips, and layout primitives. Cross-cutting mobile and reduced-motion rules load after the relevant base styles.

Stylesheets are grouped under `public/css/`: `base/` contains app defaults and preferences, `layouts/` contains screen layouts and desktop responsive rules, `components/` contains reusable UI, `pages/` contains standalone page styles, `seasonal/` contains event visuals, `admin/` contains operator screens, and `mobile/` contains the dedicated mobile frontend. Preserve stylesheet order and update relative imports and asset URLs when moving files.

Static stylesheet blocks belong in CSS files, formatted with two-space indentation and one declaration per line. The CSS-only Prettier configuration is in `.prettierrc.json`. Documentation styles live in `docs/styles/`; the generator embeds them in the generated guides. Maintenance and export styles live in `server/styles/pages/` and `server/styles/exports/`; those pages embed the file contents so maintenance does not depend on blocked asset requests and exported HTML works offline.

Dialogs share modal chrome, focus handling, close controls, and backdrop behavior. `public/css/components/dialog-headers.css` owns title typography, header spacing and close-control sizing across desktop, mobile and admin dialogs; component styles retain their content layouts. Escape dismisses autocomplete before the containing dialog. Saving can temporarily disable dismissal. Closing a top dialog must not also close one underneath it.

Item pickers share `ui-helpers/lazy-icon-grid.js`: searchable metadata loads separately from bounded SVG batches, with offscreen unloading and a limited icon cache. Mobile item dialogs live under `public/mobile/js/items/` and share saved run data with desktop.

Character-sheet edits use a local draft until Save. Inventory and equipment operations belong to the original run and item. Finished runs remain visible but read-only. Failed transfers, including an unequip into a full inventory, must preserve the item.

UI preferences are account-scoped where supported. Feature-specific settings take precedence where a feature intentionally has its own visibility control.

## Live reading

| Module | Responsibility |
|--------|----------------|
| `reading/access.js` | Reading availability and unlock controls |
| `reading/content.js` | Shared safe rendering of matter and section content |
| `reading/liveread.js` | Desktop reader lifecycle and navigation |
| `reading/liveread-shared.js` | Shared reader behavior |
| `reading/map-entry.js` | Explicit map-marker navigation |
| `reading/previous-entry.js` | Previous-entry behavior |
| `reading/source-flipbook.js` | Source-image page presentation |
| `reading/source-sheet.js` | Responsive presentation of source sheets and compatibility rendering for legacy layered artwork |

The mobile reader uses the same access and content rules with its own shell. Opening a readable book resumes the active run or starts one when allowed. A failed progress load must not create an empty replacement run.

Matter and section HTML pass through an inert allowlist. Supported structure includes headings, paragraphs, emphasis, lists, tables, safe section links, bounded layout, and the owning book's protected images. Executable content and arbitrary attributes are rejected before insertion.

Counted sections and navigation labels are separate concepts. Sparse numeric and alphanumeric IDs must retain their labels and valid destinations. Frontmatter, backmatter, and noncounting reference entries must not inflate completion totals.

Marker-entry forms require an active matching book, run, section, and render. Preview controls remain disabled. Selected map connections persist as manual navigation; the reader does not generate routes or automatically solve map decisions.

### Access and artwork

Reading policy is owned by `server/db/reading-access.js`. Access checks apply to matter, sections, and images. Unlocks are durable and must survive retries and normal library changes. Locked previews do not create runs before access is granted.

Artwork is stored in `reading-images/<book-id>/<hash>.jpg`. The current asset contract is one opaque JPEG per complete illustration, targeting 256,000 bytes with a maximum of 512,000 bytes. Preserve aspect ratio, artwork, lettering, borders, and labels; flatten transparent layers onto an appropriate background. Per-book ownership and content hashes are validated before delivery. The image endpoint checks reading permission, unlock status, and that the image is referenced by that book.

Image elements authenticate through a scoped HttpOnly session cookie rather than session tokens embedded in image URLs. Protected responses use `private, no-store`.

The storage API is `storeImage(format, base64, bookId)` and `externalizeImages(html, bookId)`. It retains legacy image-format support during the catalog migration and enforces a separate 32 MiB transport ceiling. That compatibility ceiling does not replace the JPEG asset contract. New artwork is flattened and encoded before storage; illustrations must not be split into strips or tiles.

## Battle simulator architecture

The Dragon Road shares its combat calculations, panel and state format across editions. Each edition loads its own roster and three reference charts. Players enter the printed table results and apply tactical exceptions. Each edition saves fights separately.

Simulators are optional encounter tools. Book navigation, story rewards, travel, recruitment, and campaign progression remain in the reader. Opponents, combat charts, and encounter metadata live in `book_enemies`.

The shared Cretan engine accepts optional encounter metadata from the book’s roster. It can apply starting wounds, group modifiers, strike order, and round limits, and show the printed destination when a fight ends. Localized editions keep their own roster and saved-state key.

```text
public/js/battlesim/
  battlesimNNN.js           Compatibility exports
  books/NNN/definition.js   Book identity and declarative options
  books/NNN/panel.js        Book-specific application wiring
  books/NNN/state.js        Optional book-specific state adapter
  books/NNN/combat.js       Optional book-specific combat adapter
  books/NNN/effects.js      Optional book-specific effects adapter
  engines/<family>/        Shared rules, state, actions and UI
  opponents.js             Shared editable opponent controls
  roster-data.js           Database roster loading
  outcome.js               Shared outcome icons and semantic colors
  loader.js                Desktop lazy loading
```

`definition.js` and `panel.js` are required. Other book modules exist only when they own behavior that the shared family does not already provide. Every entry exports `definition`, `init`, `render`, and `setVisible`, retaining required compatibility exports.

Desktop and mobile load simulator modules and translations lazily. Launcher registration, the database availability flag, and XP-history registration must agree. `scripts/check-battlesim-registration.js` checks installed registration.

The Wrong Turn editions share a combat panel and combat rules. Each translated roster loads independently through `createWrongTurnRoster`, so changing editions keeps the opponent names, labels and saved fights with the right book. The two older Bulgarian editions retain their shared legacy state key. The panel reports combat time only. Players track elapsed story time in the reader.

The Shadows of Darkness editions share the same form-comparison panel and combat rules, with independent translation namespaces, database opponent rosters and saved-state keys. Encounter-specific totals and outcomes remain player-controlled.

The `code-cards` engine shares battle-code resolution and the combat panel across editions. The loader binds the printed encounter cards, localised reference sheets, opponent language and saved state to the active edition. A combat result reports the printed destination and leaves navigation to the player.

The Arena Tournament engine resolves the printed exchanges within one bout. Both editions use the same move formulas and database-backed presets, with separate localized panels and run-state keys. Exact ties without a printed ruling leave the round open for the player.

The Armed Arena engine calculates weapon, tactic and Reserve modifiers for a single bout. Its database supplies the weapons table, fighters and encounter presets to both language editions. Players choose the First Blood rule for their bout and record any trap adjustments they resolve in the reader. A margin without a printed Combat Code leaves the next tactic open.

The Sword Masters books use one dice-duel engine with a signed Skill difference. Each edition keeps its own database roster, translated panel and playthrough history. Tactical choices and tournament scores remain in the reader.

The Viking duel engine shares its panel and combat rules between editions of each volume. It loads the translated opponent names and printed outcomes from the active book’s roster. Each edition has its own saved fights. In the second volume, the player selects the outcome when the printed short duel gives two branches for the same roll.

The Golden Galleon editions share the naval battle panel, movement rules and firing calculations. Each edition reads its own roster and diagrams through its book ID and keeps its own combat history. A saved battle retains its positions and ship ratings when the panel reopens.

The Arena 3 editions share the episode 50 combat engine and panel. Each edition loads its own localized roster and uses a separate run-state key. Older saved fights keep their original first-blood rules, and the story-specific combat branches stay in the reader.

The Taste of Blood editions share their combat panel, state handling and exchange rules. Each edition has its own localized database roster, translation namespace and saved-state key. Initiative, surprise and multi-opponent scheduling remain player-controlled.

The Serpent King editions share the same combat engine, panel factory, and canonical database roster. Each edition retains its own panel identity, translation namespace, and saved-state key.

The Castle of the Goblins editions use a shared Strength-ratio combat engine. Each edition reads its own opponent roster and stores combat history under its own existing or newly assigned run-state key.

The Glowing Moss editions share an opposed-Strength combat engine and draw from the printed chance table carried in their database roster metadata. Each edition has its own localized controls and saved combat history.

The Labyrinth of Time editions share a panel factory, combat rules and saved-state adapter. Each edition supplies its own state key, translation namespace and database-loaded dream encounters, so switching editions cannot reuse another edition's fight state or roster.

The Bloody Snow editions share a combat engine, roster loader and equipment-aware panel factory. Each edition supplies its own localized roster, translation namespace, and independent run-state key.

The Combat Heroes family keeps ground and aerial rules separate. The aerial roster supplies a firing grid and critical-hit charts for each ship. The panel resolves combat and records damage on the active run while players select their printed picture-views in the reader.

The two editions of Kaloyan and the Golden Seal share the panel, run-state adapter and combat rules in `engines/kaloyan/`. Each edition loads its own guard and duel presets, labels and run history. The guard fight uses a single-use prayer. The duel checks wounds and position, and stops at one point of player Strength. The reader handles the surrounding choices.

Simulator panels access runs through `battlesim/run-context.js`. Localized editions can instantiate the original panel from their own definition, which supplies the book ID for opponent data, the translation prefix, and the saved-state key. A localized roster can use a stable roster key to link paired opponents within its edition or attach display names to the names used by existing combat rules. Army skirmishes load their casualty table and encounter sizes from the roster and keep troop counts separate from personal combat. The Devil’s Eye editions share the same opposed-total combat engine, with the printed Magic Dozen loaded from roster metadata. Ongoing legacy fights retain their saved resolution rules. With no active run, the run context supplies an isolated display copy and blocks saves and mutating requests. The shared layout disables editing controls while preserving close controls and expandable reports.

The shared group battle panel applies optional `groupBattle` rules from the opponent preset at selection time and persists their progress in the run. A printed round or hit limit can stop an encounter without awarding victory. The reader handles the next story choice.

Shared engine families live under `engines/`. Engines own combat calculations, phases, actions, validation, and reusable panel behavior. Book adapters supply identity, application wiring, source-language strings, and declarative options. Opponents, charts, encounter exceptions, and printed combat notes remain in the database. Localized editions load their own roster and retain an independent run-state key while sharing the source edition’s combat engine. A naval preset can supply a fixed dice formula and a destination in another volume. The panel omits crew modifiers for those presets and displays the destination without navigating the reader.

An engine shared across editions resolves supplemental rules against that edition’s loaded roster. Older saved fights keep their captured combat stats and can use the roster for rules that are absent from the saved data. Combat dice presets can declare which ship or crew inputs they use and whether the result counts as a battle outcome or leads to a separate encounter in the reader.

The Quahnarren engine stores a separate Battle Box for each opponent in the saved fight. Its panel uses encounter data to select combat order and apply opening modifiers or encounter-specific objectives.

The percentile combat panel in `engines/cthulhu-solo/` is shared by its book adapters. Encounter data can load investigator and weapon presets, specify per-round attacks and escape rules, and select the corresponding percentile rules. Classic encounters use resistance-table checks and explicitly defined opening volleys. Other variants can enable review of skill rolls before applying damage.
Party encounters can define opening fire, reinforcement checks, damage allocation and opponent retreat conditions. The shared panel keeps these actions in the current fight and leaves section navigation to the reader.

Extend an existing family when its combat model fits. Add family behavior through explicit options or encounter metadata rather than checks for a particular book ID. Separate setup values, captured encounter rules, mutable combat state, and confirmed outcomes. Undefined source values require explicit player input; rendering must not invent them.

The Son of the Desert editions share the naval combat, panel and state logic. Each edition loads its own position keys and battle rules so that localized map letters match the printed chart while saved fights retain independent state keys.

The Pontiac family shares its panel, saved-state access and combat rules across language editions. Each edition supplies its own identity, state key, translation prefix and database opponent roster. Its appendix resolves each side’s attack with two six-sided dice, includes the player’s weapon bonus on either turn and awards equal totals to the player.

The Magic Bowstring shares its combat panel and round resolver across editions. The troll wins by landing the required number of blows and loses on reaching the damage limit. Each edition loads its own opponent list and encounter modifiers, including initiative and variable defence. Combat history stays with the edition and the player chooses where to turn after the fight.

The Daemon’s Forest family shares its one-to-twelve random-number combat and saved-state logic across language editions. Each edition keeps its own controls, translation keys and opponent roster. Its separate tentacle encounter applies the printed two-point LIFE deduction and displays the reader’s outcome without navigating or recording an invented battle result.

The Fighting Fantasy family accepts character profiles with separate starting dice and combat modifiers, exact or threshold Stamina outcomes, combat deadlines, and independent simultaneous attack rolls as explicit options. Its group controls let players change the target and, when specified, choose which opponent sits out the next round. Encounters can admit opponents on specified rounds, fill vacant places from a reserve, or replace a defeated opponent without stopping the other attacks. Roster entries can define opening, round-start and incoming-hit checks, optional attack tactics, and separate physical and poison damage. Combat outcomes can return control to the reader at the printed section. The Appointment with F.E.A.R., House of Hell, and Rings of Kether engines support multiple editions with separate identities, localized rosters, and saved-state keys. Appointment with F.E.A.R. encounter data can end a fight at the printed round or wound count without recording an outcome.

Encounter options also support Skill loss on wounds, ally damage and item costs at the end of a complete round, required combat equipment, and round-limited Luck outcomes. Recovery options can override the family’s default potion behavior without changing other books.

Opening volleys can spend ammunition or an encounter-specific consumable. Companion combat tracks the ally’s Stamina separately and can provide a single attack or hand off a duel to the player while preserving the opponent’s remaining Stamina. The Fighting Fantasy engine tracks hit streaks per opponent and supports encounters where incoming hits increase Infection or where a phase restricts the player to defending.

An encounter can use a vehicle’s or ally’s Skill and Stamina from separate fields in the saved simulator state. The engine writes combat changes back to those fields and retains the player’s personal stats, including any personal injury declared by the encounter.

Catalog rules can define opponents without a Stamina score, group size rolled at fight start, and Luck checks at the start or end of a round. Combat items can alter group attacks, change a printed victory destination, or bypass a fight. These options apply only when enabled for the encounter or edition.

`layout.js` supplies common control placement and themed dropdowns while retaining underlying select values and events. Its observers exist only while the dialog is open. `battlesim.css` owns the common text scale, compact controls, and semantic log colors. Controls and setup use the left column; results and bounded history use the right.

Pending actions validate account, book, run identity, and state revision before saving. Combat resources belong to that encounter or its explicit continuation. Campaign travel, narrative choices, and story inventory stay outside the combat engine.

The shared d20 catalog loader fetches encounter rules and combatant profiles together. The data can define shared initiative for selected groups, party-size variants, attack schedules and limited uses, and reinforcements with chance and arrival timing. Damage components and conditions can use the same saving throw. The simulator records combat state on the active run and offers manual controls for tactical rulings from the source rules.

The Eternal Champions engine keeps player and opponent turns separate. Encounter data controls initiative, opponent grouping, retreat thresholds, damage absorption, and assists after a completed round.

The Dark Eye solo engine resolves threshold rolls for attack and defense, then applies damage after protection. Encounter presets can set opening attacks, defense restrictions, transformed combat profiles, damage thresholds, and round limits.

The sLAng combat-check engine resolves an opposed difference of two dice with the selected combat skill, an encounter difficulty, applicable traits and optional action-point expenditure. Encounter presets carry difficulty ranges and printed outcome destinations, while the shared run-state adapter records the result once. Narrative choices remain in the reader.

The drama-check engine uses the common run-state adapter for single combat checks with variable adjective bonuses, wound penalties and player-selected drama expenditure. Encounter definitions and outcome destinations come from the database.

The Valsorth engine resolves round-based d20 attacks, opening archery, group attack bonuses, equipped weapons and armour, spells, and temporary combat effects. Its database roster provides encounter-specific limits, allies, immunities and transitions. Players can enter carried-over enemy resistance or wounds for explicit continuations without linking independent fights or advancing the reader automatically.

Saved fights retain their rule version, turn, participants, resources, pending decisions, and history. Rendering does not migrate or reset them. Each completed outcome is recorded once; canceled or incomplete encounters must not be reported as victories.

Custom encounters use the common opponent editor. Missing or derived source attributes remain explicitly unavailable until the appropriate engine resolves them; setup must not invent substitute values. Ordinary custom fights do not require a preset.

The Desert of Fire engine shares its 1–12 chance-table combat between language editions. Optional modifiers and group encounters are selected within the panel, with roster presets supplied by the database and independent per-edition saved fight history.

Controls and setup remain in the left column; results and history remain in the right. Panels use shared button styles and `--bsim-text-size`. Verify both lazy loaders and the architecture browser fixture when adding a simulator.

The shared layout applies `battlesim/number-controls.js` to numeric fields, including dynamically rendered opponents. It preserves input elements and their existing handlers, honors numeric bounds and steps, and leaves existing book-specific steppers in place. Editing locks also disable the shared stepper buttons.

Family-specific file layout is documented by each module's responsibility header. Dispatchers select shared combat modules from declarative encounter metadata; book adapters supply identity and application wiring.

## Accounting and seasonal services

Database modules own account balances, purchase validation, award authorization, and uniqueness. Browser bars and floaters display server results. Purchases and awards use transactions and durable receipts so duplicate requests cannot repeat a financial operation.

Purchased, earned, spent, and shared-market balances remain distinct. Some internal gem identifiers retain legacy names for compatibility; player-facing labels come from the interface translation tables. Existing migration markers and accounting receipts must be retained across deployments.

Seasonal calendar data and the shared scheduling module resolve live presentation. The server supplies the authoritative selection; account preview overrides affect presentation only. Boundary notifications synchronize connected clients. Participation records and processed payout reports are persisted separately from presentation.

## Open-world series

Open-world series share run identity, character data, possessions, and a notebook across member books. Per-book graphs, encounter instances, logs, and local progress remain associated with their books.

Portal travel saves the departing context, records the transition, and opens the destination with the shared run. Compatible simulator character values can travel; ongoing fights and local encounter state do not. Incompatible rule families retain separate simulator character data.

Journey views and feed events use series-run identity to avoid counting one cross-book adventure as unrelated starts. Shared-state writes must preserve the histories and local state of books that are not being updated.

## Parties, feedback, forum, and email

Parties synchronize the participants' shared book state. Invitation acceptance and membership changes enforce ownership and active-party restrictions. SSE fan-out reaches authorized participants, and stopping a party leaves each player with the current progress.

Feedback threads and attachments have independent visibility for each side. Deletion is permanent only after both sides delete the thread; new replies can make a hidden conversation visible again. Failed file cleanup is queued for retry.

Forum modules separate HTTP handlers, database operations, and server-rendered pages. Posting and moderation checks remain server-side. Attachment validation and escaping apply to both user and operator content.

`server/email.js` owns transport configuration and feedback emails. `server/email-delivery.js` records delivery outcomes in the ignored `logs/` directory using bounded rotation and restricted file permissions. Logs omit message content, attachments, passwords, and authentication tokens. Saved SMTP settings override environment defaults. A blank password save retains the existing secret. Delivery failures must not discard the stored feedback message.

## Exports, backups, and restoration

Player exports are generated by `server/export.js`. Full exports contain account-owned JSON data and readable per-book HTML, with graph snapshots where available. Per-book exports are restricted to that account's copy. Filenames are sanitized before archive creation.

`server/backup.js` creates a consistent SQLite snapshot daily at server-local midnight and catches up at startup if that day's archive is missing. It compresses snapshots and retains 30 days of automatic archives. Successful compression removes the temporary raw snapshot. Failed creation preserves earlier recovery archives.

The admin backup list accepts database backup ZIPs only, excluding source and test files.

Automatic ZIPs contain the database only. A full restoration also requires protected reading images, covers, avatars, book attachments, and feedback attachments from the corresponding filesystem backup. Preserve configuration separately. A player export is not a replacement for a server backup.

Use SQLite's backup facility for a live database rather than copying only the main database file while writes are in progress. Maintenance tools that change catalogs or schema must preserve player state and unrelated records. Filesystem migrations need reference and ownership checks before removing old locations.

## Configuration and maintenance

| Setting or source | Responsibility |
|-------------------|----------------|
| `PORT` | HTTP port; defaults to 3000 |
| `.env` | Server environment defaults and secrets |
| `admin_settings.app_version` and `VERSION` | Release version; keep synchronized |
| `admin_settings.app_url` | Trusted public URL for generated account links |
| SMTP settings | Mail transport; saved values override environment defaults |
| `size_ignore_patterns` | Paths excluded from informational app-size scans |
| `xp_config` | Configurable XP event amounts |
| Migration markers | Once-only schema/data operations; not ordinary editable settings |

Admin tools expose version, notes, SMTP, XP configuration, backups, and maintenance actions. Their operational instructions are in the Admin Guide. The running process and configuration should be managed through the project's established deployment procedure; editing documentation does not require a restart.

## Internationalization

`i18n.js` is the compatibility entry point; `i18n/runtime.js` owns language selection, lookup, interpolation, and DOM application. English core tables are grouped by domain under `i18n/en/`.

Simulator translations load separately through `i18n/battlesim.js`. Preserve established translation keys and source-language behavior when extracting modules. The admin interface is English-only.

Add new user-facing strings to the appropriate domain table and use the shared translation functions. Update reviewed translation snapshots with intentional copy changes; integrity checks cover duplicate keys, missing lookups, interpolation, lazy loading, and DOM bindings. Keep source-book text unchanged rather than translating or rewriting it as interface copy.

## Tests and documentation

Use Node.js 22 for the current test runner and ESM helpers.

```text
npm test
npm run docs:build
npm run docs:check
node scripts/check-battlesim-registration.js
```

`npm test` runs the configured unit and persistence tests. Standalone browser launchers run explicitly. Use the relevant desktop/mobile fixtures for DOM behavior, lazy loading, layout, and saved-state recovery.

Generic combat tests use synthetic values. Roster checks use `test/helpers/roster-db.cjs`, which opens the installed catalog read-only without application initialization or migrations. `GAMEBOOKS_TEST_DATABASE` selects an alternative catalog for those checks. Persistence tests use isolated databases.

The documentation sources and generated outputs are:

| Source | Generated output |
|--------|------------------|
| `docs/user-guide.md` | `public/guide.html` |
| `docs/admin.md` | `admin/admin-guide.html` |
| `docs/technical.md` | `admin/technical.html` |

Edit the Markdown sources, regenerate with `npm run docs:build`, and verify with `npm run docs:check`. Do not hand-edit the generated HTML. Keep each guide focused on its audience; temporary audits, rollout notes, source-book rules, and repair histories belong elsewhere.
