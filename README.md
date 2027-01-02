# ChatSnake — Chat Arena Overlay (OBS Browser Source)

A transparent OBS Browser Source overlay with a Slither.io-style arena. Your Twitch chat plays against aggressive bots and each other. There is no mouse player and no steering: viewer snakes steer themselves, find orbs, hunt smaller snakes, take risks, and fight for kills; lobby bots only wander, snack on nearby dots, and make mistakes.

The site name comes from your streamer name: set your Twitch channel (or `brand.streamer`) and the overlay, control panel, browser tab, and relay log show a name like `Maddogo_66 ChatSnake` instead of a generic title.

Each viewer gets their own snake when they type `join` in your chat. After that, their normal chat messages show in a bubble above their snake. The camera shows viewer snakes, so viewers can see their own snake.

The background is clear (fully transparent) by default. There is no fill and no grid, so it sits cleanly over your stream. You can also fill it with any color from the control panel, with `?bg=` in the overlay URL, or in `config.js`.

## Quick start

1. **Start the relay.** On Windows, double-click `ChatSnake.exe` (no install needed), or double-click `start-relay.cmd` to type your Twitch channel first. On Linux or macOS, run `./start-relay.sh`. When the launcher asks for a Twitch channel, type your channel name (without `#`), or press Enter to skip direct chat. You can also skip the prompt and type your Twitch username later in the control panel **Twitch channel** card (see below).
2. **Add the OBS Browser Source.** URL: `http://127.0.0.1:8787/?relay=1` — width `1920`, height `1080`, and tick **Shutdown source when not visible** off so the arena keeps running. To hear sound in your stream, right-click the source, open **Properties**, and tick **Control audio via OBS**.
3. **Talk in your Twitch chat.** Type `join` to get your snake, then talk to show a bubble on it. The camera moves to your snake and follows it for 12 seconds.

The page also opens from a local file. Add `?relay=http://127.0.0.1:8787` to connect it to the relay. The relay serves the overlay, the test panel (`/panel`), and the event stream on one port.

### Browser-only version (no install, no launcher)

The same overlay runs from a web link with no relay, no exe, and no local program. Each page reads public Twitch chat itself over WebSocket (`twitch-direct.js`) and keeps its settings in the browser.

- **Overlay URL:** `https://mogger21.github.io/slither-stream/?relay=1&channel=yourchannel` — add it to OBS as a Browser Source (width 1920, height 1080). Put your Twitch name in `channel=`.
- **Control panel:** `https://mogger21.github.io/slither-stream/panel.html`. The header shows **Browser mode — no launcher needed**. You can change the join gate, the background, and the Twitch username there.
- **OBS and browser storage are separate.** The panel saves settings in the browser where it runs. An OBS Browser Source has its own storage, so give it its settings in the URL: `?channel=YourName` (reads chat and sets the site name), `?bg=clear` or `?bg=101820` (background), `?join=0` (plain chat can join without typing join). Without `?join=`, the join gate uses `chatArena.requireJoin` from `config.js` (on by default).
- **Top-left badge:** the overlay shows **CHAT LIVE #name** when it reads chat, **CHAT CONNECTING…** while it connects, and **CHAT OFFLINE** when no channel is set or Twitch is not reachable.
- **Relay is still better when you have it.** The relay keeps its own live settings, delivers panel changes to OBS at once, and gives `/api/health` and `/event` for tests and bots. When a relay answers on `/api/health`, the overlay uses it. When no relay answers (GitHub Pages, any static host, or `file://`), the page switches to browser-only mode on its own. Add `?relay=off` to force browser-only mode.
- **Same Twitch limit:** browser mode reads public chat, bits, subs, resubs, gifted subs, community gifts, and raids from Twitch chat. Follows and channel point redeems still need a bot and the relay.
- **Static hosting:** any static host works. Upload `index.html`, `style.css`, `game.js`, `config.js`, `sfx.js`, `twitch-direct.js`, and `panel.html`. GitHub Pages serves them from the `main` branch of the GitHub repository.

### Windows exe (easiest setup)

`ChatSnake.exe` is the relay itself, built as one Windows program. It needs no Bun and no Node.js. Keep it in the same folder as `index.html`, `style.css`, `game.js`, `config.js`, `sfx.js`, `twitch-direct.js`, and `panel.html`.

- Double-click `ChatSnake.exe`. It starts the relay on port 8787 and opens the control panel in your browser.
- For Twitch chat, run `start-relay.cmd` instead. It asks for your channel name, then starts `ChatSnake.exe`.
- `ChatSnake.exe --no-open` (or env `NO_OPEN=1`) starts it without opening the browser.
- **Signing:** Windows does not trust `ChatSnake.exe` by default. See `docs/SIGNING.md` for what the signature is, how to trust the certificate, and how to run the exe. SmartScreen may show **"Windows protected your PC"**; `docs/SIGNING.md` gives the steps for that too.

### Reading Twitch chat directly

The relay reads your public Twitch chat with an anonymous, read-only connection. It needs no token, never posts to chat, and needs Bun or Node.js 22+.

```sh
TWITCH_CHANNEL=yourchannel ./start-relay.sh
```

Or on Windows PowerShell: `$env:TWITCH_CHANNEL="yourchannel"; .\start-relay.cmd`. The launcher prompt does the same thing.

Without `TWITCH_CHANNEL`, you can still POST events to `http://127.0.0.1:8787/event` from a bot, or click the test buttons on `http://127.0.0.1:8787/panel`.

### Twitch username in the control panel

The top card of the control panel (`/panel`) is **Twitch channel**. Type your Twitch username in the **Your Twitch username** box and click **Save** (or press Enter). The relay starts reading your channel chat, bits, subs, resubs, gifted subs, community gifts, and raids right away, with no restart. The card shows the live state: **Reading chat for #name**, **Connecting to #name chat…**, or **Chat reading is off**.

- You can paste your name with `@`, `#`, spaces, or a full `twitch.tv/...` link; the relay keeps only the username.
- Names use 2 to 25 letters, numbers, or `_`. Any other text shows a clear error and is not saved.
- Leave the box empty and click **Save** to turn chat reading off.
- If `STREAMER_NAME` is not set, the site title uses the saved username too (for example `Maddogo_66 ChatSnake`).
- The relay saves the username in a small file `chatsnake-settings.json` next to the relay (or `ChatSnake.exe`), so it comes back on the next start. If that folder is read-only, the value stays in memory. `TWITCH_CHANNEL=yourchannel` still sets the starting channel and wins over the saved value.
- In browser-only mode (no relay), the panel saves the username, join gate, and background in the browser under the localStorage key `chatsnake.settings.v1` instead. Overlays in the same browser follow these settings at once. Give an OBS Browser Source the channel in its URL (`?channel=name`).

## Tutorial in the control panel

The control panel (`/panel`) has a full-width **Tutorial** card at the top of the page, below the header and above the settings cards. It is open by default. It shows you how to set up the overlay and how viewers play.

- **Setup checklist:** 6 steps with a checkbox for each step: start the launcher, add the OBS Browser Source (`http://127.0.0.1:8787/?relay=1`, width 1920, height 1080), optional OBS audio, your Twitch username, a test with `Mia: join`, and tell viewers to type `join`.
- **Viewer guide:** a note that viewers do not steer (every snake plays itself with programmed rules), a table of viewer chat commands, and a summary of subs, bits, raids, and more. It also lists 3 troubleshooting items.
- **Saved progress:** the browser remembers which setup steps you checked under the localStorage key `chatsnake.tutorial.v1`. Progress is per browser, not per stream.
- **Collapse and reset:** a collapse button hides the checklist content. A **Reset** button clears the checked steps.
- **Reopen:** the **Tutorial** button in the panel header (next to **Open overlay**) opens the card and scrolls to it. It works even when the relay is offline.

## Name and branding

The site title is `streamer + gameName`, for example `Maddogo_66 ChatSnake`. The streamer name is used on the overlay brand, the control panel header, the browser tab title, the favicon letter, and the relay startup log. Pick one of these ways to set it (first one wins):

1. **Page URL:** add `?channel=Maddogo_66` to the overlay or panel URL. It overrides the other sources for that page only.
2. **`config.js`:** set `brand.streamer` to your name (for example `'Maddogo_66'`).
3. **Relay environment:** start the relay with `TWITCH_CHANNEL=maddogo_66` (the channel name is used as your streamer name) or with `STREAMER_NAME=Maddogo_66`. If the name has capitals or different wording, use `STREAMER_NAME`.
4. **Control panel:** type your Twitch username in the **Twitch channel** card. The relay uses it as the streamer name when `STREAMER_NAME` is not set.

Other brand settings:

- `brand.gameName` in `config.js` (default `'ChatSnake'`) or env `GAME_NAME` changes the game word after your name. With no streamer name, this word is the whole title.
- `brand.accent` in `config.js` (default `'#a3ff12'`) changes the highlight color of the icon and favicon.
- `GET /api/brand` returns the current name as JSON: `{ "ok": true, "streamer": "Maddogo_66", "gameName": "ChatSnake", "title": "Maddogo_66 ChatSnake" }`. `/api/health` includes the same `brand` object.

Internal names (`window.SLITHER_CONFIG`, `SlitherWidget`, file names) stay the same.

## How viewers play

Every snake plays itself with programmed rules. Viewers do not steer. A chatter must type `join` first; only then do they get a snake in the fight.

| What the viewer types | What happens |
| --- | --- |
| `join`, `play`, `start` | Joins the viewer with a snake and moves the camera to that snake. This is the only way to get in from chat. |
| Any other chat message after joining (for example `hello chat`) | Shows the message in a bubble above their snake, adds **10 length** to their snake, and moves the camera to that snake. |
| An emoji-only message after joining (for example `🔥🔥🔥`, or only Twitch native emotes) | Same as normal chat, but adds **25 length** and a **1s boost** instead of 10 length. Has an 8s cooldown per viewer; during the cooldown it gives 10 length. |
| Any chat message before joining | Nothing. No snake, no bubble, no camera move, no sound. |
| `boost`, `go`, `zoom`, `speed` | Free golden boost for 1.3s. Works only after the viewer joined. Needs length above 13 and a 2.5s cooldown. |
| `orbs`, `orb`, `food`, `feed`, `snack` | Drops 5 golden orbs near that viewer's snake. These orbs are worth the most in the game. Works only after the viewer joined. 20s cooldown. |

If a chatter never typed `join`, they cannot get in: their plain chat and their commands do nothing. To let plain chat and `boost`/`orbs` join them instead, turn the join requirement switch off in the control panel, or set `chatArena.requireJoin` to `false` in `config.js` when no relay is used.

### Join requirement switch

The control panel (`/panel`) has a **Chat settings** switch at the top of the page: **Players must type join to get a snake**. It turns the join requirement on or off for every connected overlay at once, with no restart and no need to edit `config.js`.

- **On (default):** a chatter must type `join` (or `play` / `start`) before they get a snake. Plain chat and `boost`/`orbs` do nothing until then.
- **Off:** plain chat joins a viewer automatically, and `boost`/`orbs` work for new chatters too. `join` still works.

The setting lives in the relay's memory while it runs. Start the relay with `REQUIRE_JOIN=false` to begin with the switch off. Without a relay, the overlay uses `chatArena.requireJoin` from `config.js` as its default.

For bot builders: `GET /api/settings` returns `{"ok":true,"requireJoin":true,"background":"clear","twitchChannel":""}`. `POST /api/settings` with `{"requireJoin":false}`, `{"background":"#101820"}`, `{"background":"clear"}`, or `{"twitchChannel":"yourname"}` changes the setting and returns the delivered overlay count. Send `{"twitchChannel":""}` to turn chat reading off. Connected overlays get a live `settings` event over `/events` (`{"type":"settings","requireJoin":false,"background":"clear","twitchChannel":""}`), and a newly connected overlay gets the current settings right away.

### Overlay background

The control panel (`/panel`) has an **Overlay background** card below **Chat settings**. Pick any color with the color picker or a preset swatch, or click **Clear** to go back to a transparent background. The change goes live to every connected overlay at once, with no restart.

- **Clear (default):** the page is fully transparent, so your stream shows behind the arena.
- **Any color:** the page behind the arena is filled with that color. The HUD panels stay on top.

Other ways to set the background:

- **One overlay only:** add `?bg=101820` (or `?bg=%23101820`) to the overlay URL, or `?bg=clear` for transparent. A `?bg=` value pins that one overlay, so the control panel color does not change it.
- **No relay:** set `ui.background` in `config.js` to `'clear'` or a hex color such as `'#101820'`.
- **Relay starting value:** start the relay with `BACKGROUND=#101820` (or `BACKGROUND=clear`). The env name `OVERLAY_BG` also works. The default is `clear`.

The background value is the word `clear` or a hex color (`#rgb` or `#rrggbb`). Other values are rejected.

Commands work **without** a leading `!`. A leading `!` also works while free typing is on. Commands must be the whole chat message. There are no steering commands: `up`, `down`, `left`, and `right` are normal chat now.

Any number of viewers can join from chat. There is no viewer limit, and every viewer keeps their own snake. A dead viewer snake respawns after 2.2s.

### Cheat code

A viewer who types `kill all clankers` kills every bot snake in the arena: filler bots and named bot snakes only. Viewer snakes are never killed. The phrase is exact (extra spaces allowed, and an optional `!` at the start or end is ignored) and works with or without a leading `!`, even when `!` is required. The chatter gets all the points: the total score of the killed bots is added to their viewer snake. If they have not joined yet, they join and get a viewer snake. If their snake is dead, the points are saved for their next spawn. Killed bots drop their usual dots and respawn as normal. The overlay shows a `CHEAT` toast with the chatter name, the number of bots killed, and the points given.

### Chat bubbles

Each viewer snake shows a chat bubble above its name with the latest normal chat message from that viewer. Commands are ignored: they never replace the bubble, with or without `!`. This includes `play`, `boost`, `orbs` (and all aliases) and the mod command `!nobang`.

A bubble stays for 7 seconds, then fades out. Long messages are cut at 60 characters with `…`.

Every normal chat message from a joined viewer also adds `chatArena.chatSizeBonus` length to their snake. The default is 10. If the snake is alive, it grows at once. If the snake is dead, the 10 length is added when it respawns. Commands (`join`, `boost`, `orbs`, and `!nobang`) do not add this length. Chat messages from viewers who never joined do not add it either.

**Emoji messages:** if a normal chat message is only emoji (for example `🔥🔥🔥` or `😂😂`), or only Twitch native emotes (Twitch sends the emote positions in its IRC `emotes` tag, so a message made only of channel emotes counts), it gives that joined viewer **`chatArena.emojiSizeBonus` (25) length** and a **`chatArena.emojiBoostSeconds` (1) second free boost** instead of the normal 10 length, and shows an `EMOJI` toast. Each viewer has an `chatArena.emojiCooldownSeconds` (8) cooldown: while it runs, the emoji message counts as normal chat and gives 10 length. Emoji mixed with words (for example `nice 🔥`) is normal chat and gives 10 length. Commands never count, and chat from viewers who never joined still does nothing. To send an emoji-only test event with `POST /event`, add `"emoji": true` to a `keyword` event, or just send emoji text.

### Moderator command

The moderator command always uses `!`. It toggles whether viewers must type `!` before commands:

| Chat message (broadcaster or mod only) | Effect |
| --- | --- |
| `!nobang off` | Viewers must type `!` before `join`, `boost`, and `orbs`, for example `!join` and `!boost`. Normal chat still shows a bubble for joined viewers. |
| `!nobang on` | Viewers type commands without `!` again (default). |
| `!nobang` | Toggles the current setting. |

The relay marks the broadcaster and Twitch moderators from Twitch tags (`mod=1` or a moderator/broadcaster badge). Messages from other viewers are ignored for this command. When you send test events to `/event`, add `"mod": true` to act as a moderator.

## Subs, bits, raids, gifts, and more

These events do not add a viewer snake by themselves. If the viewer already typed `join`, the event rewards their snake: orbs drop near it, and they get a free boost. Most events also give their snake +12 length; `submysterygift` does not. If the viewer never joined, no viewer snake is created; the orb drop still happens at the camera target. Rules are in `config.js` under `events.rules`.

| Event | What happens in the arena |
| --- | --- |
| `sub` (new subscriber) | Joined viewer: snake +12, 6 golden orbs near their snake, 3s boost |
| `resub` (returning subscriber) | Joined viewer: snake +12, 8 golden orbs, 4s boost. The toast shows the months |
| `subgift` (one gifted sub) | The gift recipient: snake +12, 4 golden orbs, 2s boost |
| `submysterygift` (community gift) | Gifter: +1 rainbow orb per gifted sub (max 20) and +1s boost per gifted sub (max 6s) |
| `bits` | Joined viewer: snake +12, +1 rainbow orb per 10 bits (max 20), and 1.5s boost per 100 bits (works from 100 bits, max 4s) |
| `raid` | Joined raider: snake +12, 8 golden orbs, +1 rainbow orb per 10 raiders (max 20), 3s boost plus 1s per 10 raiders (up to 9s extra) |
| `follow` | Joined viewer: snake +12, 3 golden orbs, 1.5s boost |
| `redeem` (channel point reward) | Joined viewer: snake +12, 5 golden orbs, 2s boost |

How the relay gets each event:

- **From Twitch chat by itself:** new subs, resubs, gifted subs, community gifts, bits (cheers), and raids. The relay reads Twitch `USERNOTICE` messages and sends them as `sub`, `resub`, `subgift`, `submysterygift`, bits, and `raid`.
- **From your bot via `POST /event` only:** `follow` and `redeem`. Twitch chat does not send follows or channel point redeems to the relay. Send them from Streamer.bot, Streamlabs, or your own bot.

Bits, raids, resubs, and community gifts include the amount in the toast. Event types with no matching rule (for example `host`) do nothing.

## Camera and HUD

- The camera shows viewer snakes. When a joined viewer joins, chats, or uses the `boost` or `orbs` command, the camera moves to their snake and stays for 12 seconds (`camera.viewerHoldSeconds`). Events like subs, bits, and raids do not move the camera.
- With many chatters, the camera does not jump nonstop: while a viewer snake is on camera, chat can switch the camera to a different viewer at most once every 2 seconds (`camera.focusGapSeconds`). The same viewer chatting again still refreshes the hold. Manual spectate on a bot is still taken over by a chatter.
- With several viewers, the camera rotates between their alive snakes. When no viewer snake is alive (for example right after a death, or before anyone joins), the camera shows the leading bot.
- The stats panel shows the snake on camera: `ON CAMERA` length, `RANK`, `TOP` (best length in the arena), and `KILLS`.
- The leaderboard highlights the snake on camera. Viewer snakes have light blue names, and a small gold crown is drawn before the name of each alive viewer snake in the arena.
- The `CHAT ARENA` panel lists the commands and shows the number of players and bots.
- `?hud=0` hides the whole HUD for a clean overlay, including the spectate bar. The arena, snakes, orbs, and minimap stay.

### Kill feed

The kill feed sits on the left side of the screen and shows recent kills as `Killer ⚔ Victim`, using each snake's skin colors. It lists every real snake kill (viewers and bots, including head-on wins); deaths on the wall are not listed. Each row leaves after `ui.killFeedSeconds` (6) seconds, and at most `ui.killFeedMax` (5) rows stay at once. Set `ui.killFeed` to `false` to turn it off. `?hud=0` hides it with the rest of the HUD.

### Spectate controls

The bar at the bottom of the page lets you watch any snake in the browser:

- **Arrows:** the left and right arrow buttons switch the camera to the previous or next alive snake, sorted by score. The name in the middle shows the watched snake.
- **Search:** type a player name in the search box and press Enter. The camera jumps to the first alive snake whose name matches exactly, then a name that starts with the text, then a name that contains it. If no alive snake matches, the box shows a red ring.
- When a viewer talks in chat, the camera goes back to that viewer. If the watched snake dies, the camera returns to normal rotation.
- The spectate bar is part of the HUD. Add `?hud=0` to the URL to hide it with the rest of the HUD.

## Gameplay rules

- **Two bot controllers:** there are two separate behaviour systems, both written with ordinary rules (if/else, distance checks, vectors, steering), not machine-learning models. `LobbyBotController` runs every auto-spawned lobby bot (filler bots and named event bots): it wanders, picks random directions, sometimes moves to the nearest dot in a short range, reacts slowly to nearby bigger snakes, looks only a short straight line ahead for bodies, never hunts, never predicts enemy movement, uses no pathfinding, and makes frequent mistakes. `PlayerBotController` runs every Twitch viewer snake from `join`: it seeks food with trig scoring, detects surrounding snakes, avoids collisions, hunts smaller snakes when safe, encircles prey, flees and escapes danger, prioritises survival, grows efficiently, and makes an occasional small steering mistake. Both share the same snake physics, rendering, collision detection, and Twitch integration. `SlitherWidget.getState().snakes[].controller` shows which controller a snake uses.
- **AI and hunting:** viewer snakes (`PlayerBotController`) put kills first. A viewer snake hunts whenever a huntable target is available: the hunt chance is `bots.huntChanceBase` (1) + aggression × `bots.huntChanceAggro` (0), so it is always 1. Hunts last 4.5 to 8.5 s, and the rest between hunts is only 0.4 to 1.1 s. Viewer snakes pick prey up to 97% of their own score within `bots.huntRange` (1150), aim ahead of the prey to cut it off (`bots.interceptLeadSeconds` 0.65), cut across the prey's front so it runs into their body, and use short boosts (`bots.cutOffBoostRange` 680) to finish a cut-off and to sprint after prey. They react fast (`bots.thinkSeconds` 0.12 to 0.22 s) and look ahead before turning. A viewer snake will charge prey that is heading straight at it only when the snake is at least `collision.headOnSizeEdge` (1.12) bigger, because it wins that head-on. Lobby bots never hunt: they keep wandering or eating nearby dots.
- **Small snakes take risks:** a smaller viewer snake with no smaller prey to hunt splits 50/50. With `bots.smallRiskyHuntChance` (0.5) chance it attacks the largest snake it can find within `bots.riskyHuntRange` (1600), as long as that snake is at least `bots.riskyHuntMinEdge` (1.12) times the smaller snake's score. It aims ahead and cuts across the big snake's front so the big snake runs into its body; it does not charge head-on. The other 50% of the time it eats dots.
- **Smooth movement:** the viewer controller keeps a smoothed aim line (`bots.aimSmoothing` 6, how fast the aim line follows the target per second) and a small straight-line steering bonus. Viewer snakes follow one invisible line and turn smoothly instead of wobbling. The viewer controller now and then makes a small steering mistake (chance `bots.viewerMistakeChance` 0.05 per decision, then a 3 to 7 s cooldown, slip `bots.viewerMistakeAngle` 0.4 rad for about 0.2 s, never while fleeing). Lobby bots do not smooth their aim: they steer straight at their wander point or dot with a slow wobble and a basic wall turn.
- **Smart encircle (big snakes trap small snakes):** when a viewer snake is at least `bots.encircleEdge` (1.25) times bigger than its prey (score ratio), it tries to wrap its body around the smaller snake and trap it. The ring radius is sized from the big snake's own body length (`bots.encircleCoilFactor` 0.9), so the loop can really close. The big snake curls across the prey's nose, predicts where the prey will be, and aims a step ahead along the ring (`bots.encircleSweepAngle` 0.75 rad). While the ring is still open it **boosts** around the far side to get in front of the prey and close the loop; it uses `bots.orbitBoostSeconds` (0.5 s) and `bots.orbitBoostCooldownSeconds` (1.2 to 2.2 s), and only boosts with open space ahead, away from the wall, and with spare length. Once the ring is closed (about `bots.encircleCloseAngle` 4.6 rad swept, about 264°), it tightens the ring (`bots.encircleTightenFactor` 0.8) and squeezes more as the sweep grows, down to nearly touching the prey, so the small snake runs into the body and dies. It keeps circling until the prey dies or gets away: while it is circling, the hunt timer is extended, up to `bots.encircleMaxSeconds` (18 s), and it gives up only if the prey gets farther than `bots.encircleRange` × `bots.encircleEscapeRangeFactor` (520 × 1.8). Once the ring is closed it squeezes down toward the prey until the prey's head hits the body. It does not start a ring close to the arena wall. Smaller snakes use the normal intercept and cut-off attack. The snake AI state shows `encircle` (`closing`, `ring`, or `null`) and `ring` (radians swept around the prey) so you can watch it work.
- **Eat the kill dots after the trap:** when the trapped snake dies, the killer switches to its feast: it eats only the death dots from that same kill (its own kill id), ignoring event and arena dots. Bigger kills drop more dots, so the feast lasts longer: `bots.feastSeconds` (8 s) + victim score × `bots.feastSecondsPerScore` (0.06), up to `bots.feastMaxSeconds` (16 s), and the feast is extended while kill dots are still on the map. The killer keeps eating its kill, and boosts toward valuable kill dots, unless a bigger snake is about to hit it. When the kill dots are gone or the feast cap is reached, it goes back to hunting.
- **Viewers are harder to trap:** a bigger snake needs a larger size lead to circle a viewer snake: `bots.encircleEdge` × `bots.viewerEncircleEdgeFactor` (1.25 × 1.7 ≈ 2.13). A viewer snake also spots a ring forming around it from farther away and spends a cheap boost to break out through the gap, even when the ring body is close (`bots.viewerBoostDrainFactor` and `bots.viewerHuntBoostCooldownFactor` apply). Viewer snakes close their rings earlier (75% of the sweep) and squeeze faster than bots. Viewers also look for bot prey first, and viewer snakes look for viewer prey last (weight 0.35). Lobby bots never hunt or circle, so only viewer snakes make rings and trap prey.
- **Risk and fear:** viewer snakes are not easily scared. They only flee from snakes that are at least `bots.fearRatio` (1.25) times their own score, and only when those are close (`bots.fearRange` 200 minus aggression × 40, divided by the viewer's skill). The steering buffer around other heads is smaller (`bots.hazardMargin` 1.35) and avoidance weights are lower, so viewer snakes slip past danger and take more risks. Viewer snakes only boost with open space ahead. Lobby bots react slowly and only flee when a bigger snake is very close (`bots.lobbySenseRange` 170, checked every `bots.lobbySenseSeconds` 0.8 to 1.4 s), and they never boost on purpose.
- **Sprint for kills:** snakes boost much more during a hunt. A hunting snake sprints to cut off prey when the prey is within `bots.cutOffBoostRange` (680) × its brain skill, the aim is within `bots.huntBoostAngle` (0.62 rad) of its heading, it has open space ahead, and its length is above `minBoostScore + 1` (14). A sprint burst lasts `bots.huntBoostSeconds` (0.7) seconds, and the next sprint can start after `bots.huntBoostCooldownSeconds` (1.1 to 2.2 s). A snake that circles prey sprints to close the loop again when prey slips out, for `bots.orbitBoostSeconds` (0.5 s), with a cooldown of `bots.orbitBoostCooldownSeconds` (1.2 to 2.2 s). A threat blocks a hunt sprint only when it is close (within 260 px). Smaller snakes on a risky hunt still sprint only after they are ahead of the big snake.
- **Clutch moves:** snakes now try last-second plays. **Kill lunge:** in a hunt, when prey is within `bots.lungeRange` (260) and roughly ahead, the snake lunges (a `bots.lungeSeconds` 0.5 s sprint) to finish the kill, even if its normal sprint cooldown is not ready. **Matador dodge:** when a bigger snake is about to hit a fleeing snake head-on (within about 300 px), the snake can (chance `bots.clutchChance` 0.45, cooldown `bots.clutchCooldownSeconds` 3 to 6 s, burst `bots.clutchSeconds` 0.5 s) snap a hard turn across the bigger snake's nose and sprint sideways, so the bigger snake misses or runs into its body. **Clutch escape:** when a fleeing snake is trapped near the wall (inside `bots.clutchEscapeMargin` 260 px of the wall) with a bigger snake close behind, it sprints along the wall toward the middle of the map instead of hitting the wall. The current clutch move shows on the snake AI state as `clutch` (`lunge`, `matador`, or `escape`).
- **Boost when necessary:** every viewer snake aims to grow and reach #1 on the leaderboard. It uses a short boost to finish a cut-off, to keep a prey inside its circle, to escape a bigger snake, or to grab a valuable orb worth at least `bots.orbBoostMinValue` (5) that is 120 to `bots.orbBoostRange` (320) px ahead, when the snake has spare score (`minBoostScore + 6`). Free boosts from subs, bits, raids, and the `boost` command still apply to lobby bots too.
- **Center pull:** viewer snakes steer toward the middle of the map only near the edge: the pull starts when they are farther out than `bots.centerStart` (0.78) of the arena radius, with strength `bots.centerPull` (0.7). They do not prefer the middle for food or targets, and idle wandering picks a nearby point in a random direction instead of the middle. Fleeing viewer snakes only get a weak pull. Lobby bots use a basic wall turn instead.
- **Food priority and being alone:** when a viewer snake eats dots, it chooses in this order: 1) event dots (sub, bits, and raid drops, plus `orbs` / `feed` drops) anywhere on the map; 2) dots dropped when any snake dies anywhere on the map, focused on the closest ones; 3) arena-spawned dots (random spawn dots and boost trail dots) nearby within `bots.foodRange` (900). When no other snake is within `bots.aloneRadius` (about 700 px), the snake still hunts when a target is in range, and eats dots in a wider range (`bots.aloneFoodRange` 1700). After a snake gets a kill, its AI feasts on that kill: it focuses only on the death dots dropped by that same kill (its own kill id), ignoring event and arena dots, and boosts toward them when useful. It keeps at this for up to `bots.feastSeconds` (8) seconds, or until those dots are gone. It lets go of the kill drops only to flee when a bigger snake is about to hit it (imminent danger); once the kill drops are gone or the feast time runs out, it goes right back to hunting.
- **Eating pathfinding:** when a viewer snake looks for food, it checks if the line to an orb is clear along the way to the orb, not only for a short distance ahead. If a snake body blocks the way to the chosen orb, the snake steers around the body on the side with more open space. If the orb stays blocked for a moment, the snake skips that orb for 1.2 to 2.2 s and picks another one. Steering also adds a small pull toward a nearby chosen orb, so snakes turn onto close orbs instead of passing them. The snake AI state shows `foodDist` (distance to the chosen orb) and `foodDetour` (which side the snake is passing a blocker on). Lobby bots use no pathfinding: they pick the nearest dot within `bots.lobbyFoodRange` (300) with no line check, hold it for a moment, then pick again.
- **Viewer food pathfinding:** viewer snakes (player bots) use trig math to reach dots faster. Each dot is scored with sin, cos, and tan: `cos` of the heading error tells how far the dot is in front of the snake (1 = dead ahead, -1 = straight behind), `sin` gives the sideways error, and `tan` of the turn angle adds a path cost that grows fast for dots behind the snake (`bots.viewerFoodTurn` 70). The viewer keeps the average distance to its chosen dot. If the average distance stops falling for `bots.viewerFoodLagSeconds` (1.6), or the dot stops getting closer for about 0.6 × that, the viewer drops the dot and ignores it for `bots.viewerFoodSkipSeconds` (3), then picks another dot. So a viewer snake never circles one dot forever. Viewers also chain dots: they pick a second dot that lies ahead on the way to the first dot within `bots.viewerFoodChainRange` (520), give it a small steering bonus, and steer toward it when the first dot is almost eaten. Viewer food aim is smoother and faster (aim rate 2.6 instead of 1 in food mode), with a `tan`-based sideways arc correction toward the dot. Lobby bots do not use this pathfinding: they only pick the nearest dot in a short range, hold it for a moment, and sometimes miss it.
- **Viewer snakes are smart and strong; lobby bots are simple:** the two bot types use separate controllers, not one shared brain. Viewer snakes (`PlayerBotController`) use `bots.viewerSkill` (2.2): they think fast (think delay divided by 2.2), search far for orbs and prey (range × 2.2), look further ahead, aim with a longer intercept lead, check more steering options, and fear fewer snakes. Lobby bots (`LobbyBotController`) do not use skill multipliers: they think slowly (`bots.lobbyThinkSeconds` 0.45 to 0.95 s), wander to nearby random points (`bots.lobbyWanderSeconds` 2.2 to 4.8 s), only see dots within `bots.lobbyFoodRange` (300), look only a short straight line ahead for bodies (`bots.lobbyAvoidLook` 85, turn away chance `bots.lobbyAvoidChance` 0.5), sense nearby bigger snakes slowly (`bots.lobbySenseRange` 170, `bots.lobbySenseSeconds` 0.8 to 1.4 s), never hunt, never predict enemy movement, use no pathfinding, and make frequent mistakes. `bots.fillerSkill` is kept only for compatibility and status output. Viewer snakes also get physical advantages over bots: they move 20% faster than unboosted bot speed (`bots.viewerSpeedBonus` 1.2 on top of `bots.speed` 0.9), turn 18% tighter (`bots.viewerTurnBonus` 1.18), pay 40% less score for paid boosts (`bots.viewerBoostDrainFactor` 0.6), get 50% shorter hunt sprint, lunge, and clutch cooldowns (`bots.viewerHuntBoostCooldownFactor` 0.5), have double clutch chance (`bots.viewerClutchChanceBonus` 2, capped at 1), and need only 85% of the normal wall margin for a hunt sprint. Viewer snakes also start longer: `chatArena.viewerStartScore` is 25 (bots start at 14 to 150). A small gold crown is drawn before the name of each alive viewer snake so viewers can spot their snake easily.
- **Map size:** the map starts at radius `arena.radius` (2700) and grows with every joined viewer snake from chat: `radius = sqrt(radius² + viewers × arena.areaPerViewer / PI)`, up to `arena.maxRadius` (20000). With `arena.areaPerViewer` 1500000 the map gives about radius 8040 at 120 joined viewers and about 14900 at 450. Ambient orbs fill the bigger map: the orb target grows with area from `world.ambientOrbs` (420), with the base cap `world.maxOrbs` (1600) scaled the same way. Viewers are never capped.
- **Filler bots:** filler bots shrink as real viewers join. The regular bot target is `bots.count` (14) minus joined viewers × `bots.replacePerViewer` (1), clamped between `bots.minTotal` (2) and `bots.count` (14). So 0 viewers means 14 filler bots, 5 viewers means 9, and 12 or more viewers leave 2. Extra filler bots are removed quietly (no orbs dropped) when the target drops. `bots.maxTotal` (120) is the hard cap for all non-viewer bots (filler + named).
- **Collision:** a head dies when it touches the arena ring (`distance from center + head radius > arena radius`, so the hitbox matches the drawn ring) or another snake's body. Body hitboxes cover the whole drawn body line (not just dots), including the neck, so heads cannot slip between body parts or through a neck. Collision checks also use the head's movement path for the frame, so a fast boosting head cannot jump over a thin body or an orb on a slow frame. A snake cannot die on a just-spawned snake during its 1.7s spawn grace.
- **Head-on collisions:** two heads hit each other when they touch: `(a.radius + b.radius) * 0.97` (`collision.headOnFactor`). This is slightly wider than the head-vs-body reach, so two heads always use the head-on rule instead of a body kill. Head vs body uses `head radius × 0.94 + body radius × 0.97` (`collision.headBodyHeadFactor`, `collision.headBodyBodyFactor`), which matches the drawn snake width closely. The snake with the higher score wins the head-on: the smaller snake dies and the winner gets the kill and feasts at the spot. If the scores are within 12% of each other (`collision.headOnSizeEdge`, default 1.12), both die. A snake that dies in a frame cannot kill another snake in the same frame. Viewer snakes respawn after 2.2s; bots respawn as regular bots.
- **Orbs:** orbs stay still. The magnet is tiny (`world.orbMagnetBase` 6 px plus `world.orbMagnetPerRadius` 0.2 times snake radius, and only 4 px more during a boost; pull strength `world.orbPullImpulse` 600, max speed `world.orbPullMaxSpeed` 150), so orbs do not fly to snakes. A snake picks up an orb instantly when its head comes near or its head path for the frame runs over it. The eat radius is `world.orbEatSnakeFactor` (1.25) times the snake radius plus `world.orbEatOrbFactor` (0.95) times the orb radius. Orbs stay inside the arena ring.
- **Orb values:** random spawn orbs are low value: 0.5 to 1 each (`world.ambientValue`). Orbs dropped by a dead snake are worth more: 2.8 to 10 each. Orbs from the `orbs` / `feed` command are worth the most: 12 each (`chatArena.feedOrbValue`). Event orbs from subs, bits, and raids keep their values from `events.rules`.
- **Orb rewards for bots:** a snake run by a bot controller gains only half the value of a random spawn orb (`world.ambientBotValueFactor` 0.5), so map dots are weak food for bots. Orbs dropped by a dead snake give a bot 1.5 times their value (`world.killBotValueFactor` 1.5), capped at 11.5 per orb (`world.botKillValueCap`) so feed orbs (12) stay the most valuable. The food priority order already puts event dots first, death dots second (closest first), and arena-spawned dots last, so kills and fights are the fast way up the leaderboard. Feed orbs and event orbs from subs, bits, and raids keep their full value.

## Sound effects

Sound is made in the browser with Web Audio. It needs no audio files and no extra download. Sounds play for eating, kills, death, boosts, joins, orbs drops, the mod toggle, subs, bits, and raids.

- **Mute one overlay:** add `?sfx=0` to the URL, for example `http://127.0.0.1:8787/?relay=1&sfx=0`.
- **Mute all overlays or change volume:** set `sound.enabled` to `false` or change `sound.volume` (0 to 1) in `config.js`.
- **Hear sound in your stream:** in OBS, open the Browser source properties and tick **Control audio via OBS**. The sound then shows in the OBS audio mixer.
- In a normal browser tab, click the page once if the sound is silent, because browsers allow audio after the first click.

## Configuration (`config.js`)

- `version`: shown in the overlay and in `SlitherWidget.version`.
- `brand.streamer`: your Twitch name (default `''`), used in the site title like `Maddogo_66 ChatSnake`. Empty means use the relay env `STREAMER_NAME` / `TWITCH_CHANNEL`, or `?channel=Name` in the URL. `brand.gameName`: the game word after your name (default `'ChatSnake'`); env `GAME_NAME` overrides it in the relay. `brand.accent`: highlight color for the icon and favicon (default `'#a3ff12'`).
- `arena.radius`: base map radius in game units. `arena.areaPerViewer`: extra map area (px²) for each joined viewer snake from chat (default 1500000). `arena.maxRadius`: safety cap for the map radius (default 20000).
- `chatArena.requireJoin`: the default join gate when no relay is used. When `true` (default), a chatter must type `join` (or `play` / `start`) before they get a snake; plain chat and `boost`/`orbs` do nothing until then. Set to `false` to let plain chat and `boost`/`orbs` join them like before. With the relay, the control panel switch changes this live without editing `config.js`.
- `chatArena.viewerStartScore`, `respawnSeconds`: starting length (25 for viewer snakes) and respawn delay. There is no viewer limit.
- `chatArena.boostSeconds`, `boostCooldownSeconds`: free boost time and cooldown.
- `chatArena.orbsPerDrop`, `orbsCooldownSeconds`: snack orbs and cooldown.
- `chatArena.commandsWithoutBang`: start with free typing on or off (default on). The mod command changes this at run time.
- `chatArena.bubbleSeconds`, `bubbleMaxChars`: how long a chat bubble shows and how many characters it holds.
- `chatArena.feedOrbValue`: value of each orb from the `orbs` / `feed` command (12, the highest in the game).
- `chatArena.chatSizeBonus`: length added to a joined viewer's snake for each normal chat message (default 10). Commands do not add it. Set it to `0` to turn it off.
- `chatArena.emojiSizeBonus`: length added instead of `chatSizeBonus` when a normal chat message is only emoji or only Twitch native emotes (default 25). `chatArena.emojiBoostSeconds`: free boost in seconds for that emoji message (default 1). `chatArena.emojiCooldownSeconds`: wait in seconds before the same viewer can get the emoji bonus again (default 8); during the wait the message gives the normal `chatSizeBonus`.
- `sound.enabled`, `sound.volume`: turn sound effects on or off and set their volume (0 to 1).
- `bots.count`, `bots.minTotal`, `bots.replacePerViewer`, `bots.maxTotal`, `bots.minScore`, `bots.maxScore`, `bots.speed`: bot settings. `bots.count` is the filler bot target with 0 viewers. The target is `count − joined viewers × replacePerViewer`, clamped between `minTotal` and `count`, so real viewers replace filler bots. `bots.maxTotal` is the hard cap for all non-viewer bots (filler + named); viewers are never capped.
- `bots.aggression`: min/max aggression (higher means more hunts). `bots.huntRange`: max distance to look for prey. `bots.huntChanceBase`, `bots.huntChanceAggro`: hunt chance formula `base + aggression × aggro`; defaults are 1 and 0, so viewer snakes always hunt whenever a hunt target is available (lobby bots never hunt). `bots.smallRiskyHuntChance`: chance (0.5) that a smaller snake with no smaller prey attacks the largest snake it can find instead of eating dots. `bots.riskyHuntRange`: max distance (1600) to look for that bigger snake. `bots.riskyHuntMinEdge`: the target must be at least this much bigger (score ratio, 1.12) to be a risky-hunt target. `bots.huntSeconds`, `bots.huntCooldownSeconds`: how long a hunt lasts and the wait before the next hunt. `bots.interceptLeadSeconds`: how far ahead of the prey the bot aims. `bots.cutOffBoostRange`: distance under which bots boost to cut off prey (680). `bots.huntBoostSeconds`, `bots.huntBoostAngle`, `bots.huntBoostMinMargin`, `bots.huntBoostCooldownSeconds`: how long a hunt sprint lasts (0.7 s), how far off the aim may be (0.62 rad), the open-space margin needed (110 px), and the wait between sprints (1.1 to 2.2 s). `bots.orbitBoostSeconds`, `bots.orbitBoostCooldownSeconds`: sprint burst and wait when closing an encircle loop (0.5 s, 1.2 to 2.2 s). `bots.lungeRange`, `bots.lungeSeconds`: distance (260 px) and burst (0.5 s) of a kill lunge. `bots.clutchChance`, `bots.clutchSeconds`, `bots.clutchCooldownSeconds`, `bots.clutchEscapeMargin`: chance (0.45), burst (0.5 s), wait (3 to 6 s), and wall distance (260 px) for clutch moves (matador dodge and wall escape). `bots.aimSmoothing`: how fast the smoothed aim line follows the target per second (higher means a tighter, straighter path). `bots.encircleEdge`, `bots.encircleRange`, `bots.orbitRadiusFactor`: when and how a bigger snake circles around its prey. `bots.encircleCoilFactor` (0.9), `bots.encircleSweepAngle` (0.75), `bots.encircleTightenFactor` (0.8), `bots.encircleCloseAngle` (4.6), `bots.encircleMaxSeconds` (18), `bots.encircleEscapeRangeFactor` (1.8): size of the trap ring, lead along the ring, squeeze after closing, sweep that counts as a closed ring, longest single wrap, and how far the prey may get before the big snake gives up. `bots.viewerEncircleEdgeFactor` (1.7): extra size lead needed to circle a viewer snake. `bots.orbBoostMinValue`, `bots.orbBoostRange`: when bots boost to grab a valuable orb. `bots.feastSeconds` (8), `bots.feastSecondsPerScore` (0.06), `bots.feastMaxSeconds` (16): how long a killer eats the dots from its own kill. `bots.aloneRadius`, `bots.aloneFoodRange`: when no other snake is closer than `aloneRadius`, the bot widens its arena-dot search to `aloneFoodRange` (it still hunts first). `bots.foodRange`: orb search range in normal food mode. `bots.thinkSeconds`: min/max seconds between AI decisions. `bots.centerStart`, `bots.centerPull`: where (fraction of arena radius, 0.78) and how strongly (0.7) viewer snakes steer toward the map center; this only applies near the edge of the map (lobby bots use a basic wall turn at 0.88 of the radius). `bots.viewerSkill`: brain multiplier for viewer snakes (2.2 = smarter). `bots.fillerSkill`: kept only for compatibility and status output (0.35); lobby bots use the `bots.lobby*` keys below. `bots.viewerSpeedBonus`: viewer snake speed multiplier (1.2). `bots.viewerTurnBonus`: viewer snake turn rate multiplier (1.18). `bots.viewerBoostDrainFactor`: viewers lose only this fraction of the normal score cost while boosting (0.6 = 40% cheaper). `bots.viewerHuntBoostCooldownFactor`: viewer hunt sprint, orbit sprint, lunge, and clutch cooldowns are multiplied by this (0.5 = 50% shorter). `bots.viewerClutchChanceBonus`: viewer clutch chance multiplier (2, capped at 1). `bots.viewerFoodTurn`, `bots.viewerFoodLagSeconds`, `bots.viewerFoodSkipSeconds`, `bots.viewerFoodChainRange`: viewer-only food pathfinding (lobby bots do not use these). `viewerFoodTurn` (70) is the path cost multiplier for an off-axis dot (tan of the turn angle × this). `viewerFoodLagSeconds` (1.6) is how long a viewer's average distance to a dot may stop falling before it drops that dot. `viewerFoodSkipSeconds` (3) is how long it ignores a dropped dot. `viewerFoodChainRange` (520) is the max distance to chain a second dot on the way to the first dot. `bots.fearRatio`, `bots.fearRange`: how much bigger and how close a snake must be before a viewer snake flees (lobby bots use only `bots.lobbySenseRange` and only react to bigger snakes that are close). `bots.hazardMargin`: steering safety buffer around other heads (lower means more risk taking).
- `bots.lobbyThinkSeconds`, `bots.lobbyWanderSeconds`, `bots.lobbyFoodRange`, `bots.lobbyFoodChance`, `bots.lobbySenseRange`, `bots.lobbySenseSeconds`, `bots.lobbyAvoidLook`, `bots.lobbyAvoidChance`: `LobbyBotController` settings for filler and named bots (think delay, wander delay, food range, chance to look for food, nearby snake range and delay, look-ahead distance, turn-away chance). `bots.viewerMistakeChance`, `bots.viewerMistakeAngle`: `PlayerBotController` chance per viewer decision and angle (radians) for a small steering mistake (then a 3 to 7 s cooldown). `bots.fillerSkill` is kept for compatibility and status output only.
- `collision.headOnFactor`: head-on hit radius factor, `(a.radius + b.radius) * this` (default 0.97, slightly wider than the head-vs-body reach). `collision.headBodyHeadFactor` (default 0.94) and `collision.headBodyBodyFactor` (default 0.97): head-vs-body hit radius is `head radius × headBodyHeadFactor + body radius × headBodyBodyFactor`. `collision.headOnSizeEdge`: score ratio that wins a head-on (default 1.12, so 12% bigger wins). Closer scores kill both. Bots also use `headOnSizeEdge` when they decide to charge prey head-on.
- `world`: orb counts, speeds, boost drain, minimum length to boost, and `ambientValue` (value range of random spawn orbs). `ambientOrbs` and `maxOrbs` are base values for the base arena; both scale up as the map grows. Orbs dropped by a dead snake use 2.8 to 10 in `game.js`. Orbs stay still and are eaten when a head runs over them: tiny magnet `orbMagnetBase` (6), `orbMagnetPerRadius` (0.2), weak pull `orbPullImpulse` (600), `orbPullMaxSpeed` (150), eat radius `orbEatSnakeFactor` (1.25) times snake radius plus `orbEatOrbFactor` (0.95) times orb radius. Bot orb rewards: `ambientBotValueFactor` (0.5) for random spawn orbs, `killBotValueFactor` (1.5) for orbs from dead snakes, capped at `botKillValueCap` (11.5) per orb.
- `camera`: zoom range, `viewerHoldSeconds` (how long the camera stays on one viewer snake), and `focusGapSeconds` (while a viewer is on camera, chat switches the camera to a different viewer at most this often; default 2 seconds).
- `ui`: HUD (`hud`), `background` (overlay background behind the arena: `'clear'` for transparent or a hex color such as `'#101820'`, default `'clear'`), `leaderboardSize`, toast time (`toastSeconds`), `hintSeconds`, and the kill feed: `killFeed` (show recent kills, default true), `killFeedSeconds` (how long each kill row stays, default 6), `killFeedMax` (most rows at once, default 5).
- `events.relay`: `null` uses the relay when `/api/health` answers, and switches to browser-only mode (direct Twitch chat plus browser settings) when no relay answers. `'off'` forces browser-only mode.
- `events.rules`: alert mappings. Each rule has `on` (any event type: `sub`, `resub`, `subgift`, `submysterygift`, `bits`, `raid`, `follow`, `redeem`, `keyword`), `match` (optional regex on the message text), `label`, and `actions` (`orbs`, `boost`, `nameSnake`). The default rules for all of these types are already in `config.js`.

## Sending events yourself

```sh
curl -X POST http://127.0.0.1:8787/event \
  -H "Content-Type: application/json" \
  -d '{"type":"keyword","user":"Mia","text":"join"}'
```

- `type` values: `keyword`, `sub`, `resub`, `subgift`, `submysterygift`, `bits`, `raid`, `follow`, `redeem`. Aliases also work: `subscription`/`giftsub`/`gift_sub` → `sub`, `cheer` → `bits`, `chat`/`message`/`command` → `keyword`.
- `user` is the viewer name that owns the snake. A plain chat event shows a bubble only if that user already joined with `join`; `boost` and `orbs` also work only after joining.
- `mod: true` marks the message as from a moderator.
- `emoji: true` on a `keyword` event marks the message as emoji-only (like Twitch native emotes). Plain emoji text such as `🔥🔥🔥` is also detected by itself.
- `amount` is the count for the event: bits for `bits`, raiders for `raid`, months for `resub`/`subgift`, and gifted subs for `submysterygift`.

From the page console or another script:

```js
SlitherWidget.trigger({ type: 'keyword', user: 'Mia', text: 'join' });
SlitherWidget.getState();
```

`getState()` returns `mode: 'chat-arena'`, `commandsWithoutBang`, the `cameraTarget`, the list of `viewers`, all alive `snakes`, and `viewerAdvantage` (`speed`, `turn`, `boostDrain`, `skill`, `fillerSkill`, `huntBoostCooldown`, `clutchChance`), which shows the current viewer bonuses.

## Files

| File | Purpose |
| --- | --- |
| `index.html`, `style.css`, `game.js`, `config.js`, `sfx.js` | The overlay |
| `sfx.js` | Small Web Audio sound effects engine, no audio files |
| `twitch-direct.js` | Browser-only Twitch chat reader (anonymous WebSocket, no relay or exe) |
| `relay.mjs` | Local event relay, static file server, optional Twitch chat reader |
| `panel.html` | Control panel at `/panel` (tutorial, Twitch channel, settings, quick tests) |
| `start-relay.cmd`, `start-relay.sh` | Launchers that find ChatSnake.exe, Bun, or Node and start the relay |
| `ChatSnake.exe` | Windows single-file relay (no Bun or Node.js needed; see `docs/SIGNING.md` for the signature and trust steps) |
| `docs/preview.png`, `docs/panel.png` | Reference screenshots |
| `docs/SIGNING.md` | How to run `ChatSnake.exe`, what the signature is, and how to trust the certificate |
| `signing/` (may be included) | Certificate file and `trust-cert.ps1` helper; see `docs/SIGNING.md` |

## Performance

The game and relay are tuned to stay smooth with hundreds of snakes:

- **Relay:** static files are cached in memory and sent gzip-compressed when the browser or OBS accepts it. Slow overlay clients that fall more than 1 MiB behind are skipped for new event frames instead of growing memory. The Twitch chat reader does not re-copy its line buffer for each line.
- **Overlay drawing:** the game reuses its working arrays and grids in hot loops, uses numeric collision pair keys instead of strings, caches boost glow sprites, chat bubble text widths, viewer crown widths and orb sprites, rebuilds the orb grid only when orbs are added, eaten, or moved, computes orb reach once per snake per frame, uses a fast angle difference, pools leaderboard rows, skips HUD text writes when a value did not change, reorders the leaderboard only when its rows change, uses longer color bands on long snakes, draws tiny particles as squares, and skips eaten orbs so they are not drawn for an extra frame.
- **HUD style:** no HUD panel uses backdrop blur any more (it forced a repaint of the animated arena behind every panel). Panels use slightly darker backgrounds so they stay easy to read. The panel and overlay also set CSS containment on cards, logs and the HUD, and the panel pauses health polling while its tab is hidden.
- **Sound:** noise buffers are cached and audio nodes are cleaned up after each sound.
- **Control panel:** health checks skip DOM writes when nothing changed and pause while the browser tab is hidden.

## Troubleshooting

- **The chat command does nothing.** Check that your Twitch username is saved in the control panel **Twitch channel** card, or that the relay was started with `TWITCH_CHANNEL`, and that `http://127.0.0.1:8787/api/health` shows `"twitch":{"enabled":true,"connected":true,...}`. Check the command spelling. For `boost` and `orbs`, the viewer must type `join` first. If free typing is off, commands need `!`.
- **A viewer gets no snake.** Check that the viewer typed `join` (or `play` / `start`) in chat. Plain chat and commands do nothing until they join. Also check the relay is running and that the message reached the arena. There is no viewer cap, so any chatter who types `join` gets a snake. If a viewer snake dies, it respawns after 2.2s.
- **`!nobang` does nothing.** Only the broadcaster or a Twitch moderator can use it. Check that the viewer has a mod badge in your channel.
- **The overlay is black.** The page background is clear (transparent) by default; black comes from OBS or the page behind it. Set the Browser Source to a transparent background, open the overlay URL in a normal browser tab to test, or click **Clear** in the control panel **Overlay background** card (or add `?bg=clear` to the URL). To get a color on purpose, pick one in that card.
- **Events show offline.** The relay is not reachable, or its port is blocked. Keep the relay window open and check `/api/health`.
- **CHAT OFFLINE in the top-left corner (browser-only mode).** The overlay has no channel to read. Add `?channel=yourname` to the overlay URL, or save your Twitch username in the panel on the same origin and reload. Check that the Twitch name is right.
- **OBS does not follow the panel changes in browser-only mode.** OBS keeps its own browser storage, separate from your normal browser. Put `?channel=yourname`, `?bg=clear`, and `?join=0` in the OBS Browser Source URL. The relay version pushes panel changes to OBS live.
- **The name still shows ChatSnake only.** Set `brand.streamer` in `config.js`, add `?channel=YourName` to the URL, type your Twitch username in the control panel, or start the relay with `STREAMER_NAME=YourName` (or `TWITCH_CHANNEL=yourchannel`). Check `http://127.0.0.1:8787/api/brand` to see the current name.
- **The snake does not boost.** Viewers need length above 13 to boost, and each boost has a short cooldown.

## Notes

- The page is a clean-room remake with no Slither.io art, logos, or source code.
- The arena uses spatial grids for orbs, snake heads, and collisions, and prunes steering checks, so it stays fast with hundreds of joined viewers.
- The relay reads public Twitch chat and keeps messages only in memory. It does not write chat to disk. Browser-only mode also reads public Twitch chat as an anonymous, read-only user and sends no chat messages.
- The relay binds to `127.0.0.1` by default. Set `HOST=0.0.0.0` only on a trusted network or behind a tunnel.
- `127.0.0.1` means the computer running the relay. OBS on the same PC reaches it directly.
