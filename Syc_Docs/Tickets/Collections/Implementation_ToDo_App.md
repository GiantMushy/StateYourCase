# Implementation ToDo: App items

Source: Google Sheet **"Implementation ToDo"** (Sheet1), pulled 2026-11-25. Checked against the code and synced with the sheet on 2026-12-07.
https://docs.google.com/spreadsheets/d/1YMnKtxNFHG88mgbRSWBU9s8em6CutA3EP35WQztgS6s/edit?gid=0#gid=0

- Only rows with **Scope = App** (76 of 102). Website rows are left out.
- Rows 93–103 were added to the sheet on 2026-12-07 for work that came from playtesting rather than from a sheet row.
- **Row** = the row number in the sheet (the header is row 1). Use it to find the item when marking it done.
- *Wanted* is my reading of the request, not the original text. *UX questions* are what I need answered before building it.

| Status | Count |
|---|---|
| Not started | 9 |
| Completed (not yet tested) | 27 |
| Completed & Tested | 26 |
| Veto'd | 11 |
| Out of Scope | 3 |

## Overlapping items

Several rows ask for the same thing. They should be decided and marked together.

| Rows | Topic |
|---|---|
| 2, 50, 81 (built) | Rulebook. One fix: rebuilt as translated text plus icons. |
| 25, 59 (built) | The "1" / "2" numbers on the metric slots |
| 28, 38 (both done) | Scoreboard pacing |
| 34, 84 (built), 86 (veto'd), 24 (done) | Points and round count with 3 players |
| 37, 57 (both done) | Debate Time hand-over between groups |
| 82 (built), 58 (out of scope) | See-through boxes on Assign Positions |
| 87, 88, 89, 62 (62 Completed) | Store: paid packs, App Store, Google Play, Android |

---

## Open items (Not started)

| Waiting on | Rows |
|---|---|
| A decision on 3-player scores | 34 |
| Store accounts, pricing and a release date | 87, 88, 89 |
| Art or text from the team | 51 (Oliver's logos), 85 (new descriptions), 63 (whether Oliver draws the dice frames) |
| Deferred to later | 103 (Icelandic translations) |
| In progress | 90 |

### P0

#### Row 87 · P0 Feature · Sell packs in the app
Toto
- **Wanted:** Packs are bought through the App Store / Google Play and unlocked after purchase.
  - The locked look already exists: only Classic is unlocked, and the other packs show a lock.
  - Still missing: real in-app purchases, restoring purchases on a new phone, and remembering what was bought. No purchase plugin is installed yet.
- **UX questions:**
  - Which packs are free? Only Classic?
  - Prices: per pack, a bundle of all packs, or both?
  - What happens when you tap a locked pack: a buy button on the card, a popup with price and description, or a store page?
  - Where does "Restore purchases" go (Apple requires one)? The menu?
  - Can a locked pack be previewed (sample topics) before buying?

#### Row 88 · P0 Feature · Publish to the App Store
Toto
- **Wanted:** Get the iOS build live on the App Store. TestFlight builds already work (cloud workflow, version 2.0, build 3).
- **UX questions:**
  - Who owns the Apple developer account and the store listing (text, screenshots, age rating, privacy details)?
  - Is the app free with in-app purchases (row 87), or paid up front? Does the release wait for purchases?
  - Is there a target release date?

#### Row 89 · P0 Feature · Publish to Google Play
Toto · See also row 62 (now Completed)
- **Wanted:** Get the Android build live on Google Play. A signed bundle is already in closed testing (version 2.0, versionCode 2).
- **UX questions:**
  - Same as row 88: listing owner, free vs paid, whether it waits for row 87, and release date.
  - Google requires a closed test with a minimum number of testers before production. Who are the testers?

### P1

#### Row 34 · P1 Bug · 3-player games score too low
Toto · Related to rows 24, 84 and 86
- **Wanted:** With 3 players (DM + 2 solo players), nobody gets near 500 in 3 rounds. Row 24 already doubled the metric points when there are only two teams.
- **Since 2026-12-07:** the game always lasts the set number of rounds and nobody wins at 500 (row 84), so 500 is no longer a target. The DM can score too if DM Shuffle is on (row 86's answer).
- **UX questions:**
  - Does a low score still matter now? Or does it just feel low?
  - If it should be higher, which lever: more points for 3 players, or more rounds (now a setting)?

#### Row 90 · P1 Feature · Fix the frame rate
Toto
- **Status: in progress.**
- **Wanted:** Find out why the game stutters and fix it.
- **Done, on `main`:** the menu's frame loop stops when idle; screen transitions run on the GPU, start their clocks after the slow first frame, and on iPhone wait 50 ms longer before they start (Safari's engine hands them to the GPU a few frames late), so slides no longer turn into cuts. The device smoke tests (`npm run ios:smoke`, `node scripts/android-smoke.mjs`) film every animation on simulators and emulators.
- **Done, merged into `main` on 2026-12-07:**
  - The DM screen's tape swap no longer redraws the whole screen every frame. That stalled iPads for about a third of a second after Stop.
  - Pack Selection's swipe and spring-back run on the GPU.
  - Slides use a gentler spring, so one late frame no longer looks like a jump.
  - The Scoreboard crown's bob and the cassette reels are CSS animations instead of frame loops.
- **Still open:** the Debate Time screen was slow to build when it opens. Not re-measured since the changes above.
- **UX questions:**
  - Which phone and which screen were stuttering? I need that to reproduce it, or to confirm it's fixed.

### P2

#### Row 103 · P2 Feature · Icelandic translations
Toto · Deferred on 2026-12-07
- **Wanted:** Translate what is still English in the Icelandic version, and have a native speaker read the Icelandic I wrote.
- **Still English:** For / Against (Assign Positions, the DM's tapes), Shuffle and All Solo (Assign Groups), "Discussion Moderator" (Assign Groups).
- **To check:**
  - "frumvarp" on Topic Selection (a debate topic isn't a bill).
  - "Búin!" on the corruption screen is feminine only.
  - "DM Stokkun" uses the English abbreviation; everywhere else the DM is "Þingstjóri".
  - "Efnis skipting" (chosen by you) and the other new strings: Umferð/Umferðir, Mínúta/Mínútur, the Morfís note, Atkvæði þingstjóra, Best í heild, "næsta þingstjóra" on the hand-off, "Tíminn er búinn!", and the rulebook.
- **UX questions:** Who reads the Icelandic through?

#### Row 51 · P2 Feature · Redraw the Iceland and Politics pack logos
Oliver (drawing)
- **Wanted:** Oliver redraws those two logos to match the crisper style of the others. The dev side is just swapping the images.
- **UX questions:** none. Deliver them at the same size as the current ones (2029×2048 PNG).

### P3

#### Row 63 · P3 Feature · Rolling dice animation on Topic Selection
Oliver
- **Wanted:** The dice on the shuffle-topic button rolls when pressed. Today the icon doesn't move.
- **UX questions:**
  - Will Oliver draw frames, or should I animate the existing dice icon in code (tumble and land)?
  - Should the topic text change while the dice rolls, or after it lands?

#### Row 85 · P3 Feature · Clearer pack descriptions
Toto · Waiting on new text
- **Wanted:** Keep the pack names, rewrite the descriptions so they're clearer.
- **UX questions:**
  - Who writes the new descriptions, in both languages? Blocked until they arrive.

---

## Completed, not yet tested: new features

Rows 2–91 below have been on `main` since 2026-12-03 (merged from `Toto_Workspace` and `UX_Bugfixes_03.12.26`) and were marked "Completed" in the sheet on 2026-12-07. Row 84 and rows 93–102 were built on 2026-12-07 on `iOS_Polish_03.12.26` and merged into `main` the same day. Each needs a test before being marked "Completed & Tested".

#### Row 84 · P2 Feature · A fixed number of rounds; the scoreboard rescales past 500
Bjarki · Decided 2026-12-07: fixed rounds
- **What was done:**
  - The game always lasts the set number of rounds: a new **Rounds** setting in the menu, 1 to 5, default 3. Nobody wins early at 500 any more; the highest total after the last round wins.
  - Scoreboard: once a bar passes 500, the scale stretches to it while the bars grow, so that player stays at the top and everyone else's bar, and the marker lines, shrink to match. The lines thin out as the scale grows (labels every 100, then 200, then 500), fading in and out. Totals can now run to four digits.
  - The rulebook's "How to win" follows the Rounds setting.
- **What to test:** A game where someone passes 500: watch the bars and lines rescale during the reveal. A 1-round and a 5-round game.

#### Rows 93, 94 · P1 / P2 Feature · New settings, and the scoreboard by team · requested 2026-12-07
- **Team Voting** (on by default). Off: the teams don't vote; only the DM does.
  - With Metrics on, that's the DM's metric vote. Metric points are doubled whenever the teams don't vote, as they already were for two teams (row 24).
  - With Metrics off, the DM gets the teams' voting screen and ranks every team, scored like a team's ballot. The same now happens in two-team games with Metrics off (before, they skipped straight to the scores). The score reveal calls it "Moderator's Votes".
- **Topic Rotation** (on by default). Off: later rounds keep the first round's topic and each team's side (Assign Positions doesn't reshuffle them), and skip Topic Selection. They open on Metric Selection, or on Assign Positions with Metrics off, with no back arrow.
- **Morfís** (off by default), at the top of the list: holds Metrics, Corruptions, Team Voting and Topic Rotation off and greys them out, with a note ("Morfís: just debating, no extras"). Their own values come back when Morfís is turned off. DM Shuffle and the counts are unaffected.
- **Minutes** (1 to 5, default 1): each team's time on the DM screen's timer.
- **Rounds**: see row 84.
- All settings are locked from Assign Groups until the final scores, like the others. The list scrolls on a screen too short for it. Since row 100 they are also remembered between launches.
- **Scoreboard by team** (row 94): with Corruptions off (or Morfís), the scoreboard shows one column per team instead of one per player, since the members can't score differently. A one-player team shows its player's name. With DM Shuffle on it stays one column per player (each player's score depends on when they were DM). The key under the header ("Votes" / "Corruptions") is hidden then.
- **Icelandic:** Liðskosningar and Efnis skipting were chosen on 2026-12-07. Mine, still to read through: Umferð/Umferðir, Mínúta/Mínútur, "Morfís: bara rökræður, ekkert aukalega", Atkvæði þingstjóra, Best í heild.
- **What to test:** A Morfís game of 2 rounds: no metrics or corruptions, the DM ranks the teams, round 2 opens on Assign Positions with the same topic and sides, and the scoreboard shows teams. A game with Team Voting off and 3+ teams. The timer at 3 minutes.

#### Row 95 · P1 Bug · Playthrough fixes · 2026-12-07
Found by playing nine scripted games (3 to 8 players, many settings), decided 2026-12-07.
- **DM Shuffle:** the scoreboard now has a column for this round's DM too, so they can be crowned the winner (before, the final DM was left off and someone else could win). The next DM is always someone who has been DM the fewest times, so nobody is DM twice before everyone has been.
- **Accusations:** a correct accusation counts as soon as the DM taps Correct. Before, tapping Next within a second (during the finger poke) threw it away.
- **Seven teams** (8 players, all solo): the DM's vote shows all seven (before, the seventh was missing).
- **Ties in the team vote:** tied teams share the place and each get its full points (e.g. both 100); the next team takes the place after them. A team nobody voted for gets nothing. Before, team number broke ties.
- **No negative scores:** a total can't go below zero. On the scoreboard, a penalty that takes someone under zero shows the "-20" for a moment, then the counter climbs back to 0.
- **Corruptions off doubles every vote's points:** placement (200 / 150 / 100), the DM's ranking and metric picks.
- **Team Voting off with 4+ teams:** the DM's metric vote gets a third pick, "Best Overall", worth the same as a metric. One team may take several picks.
- **End of the debate:** once every group has spoken, the DM screen lists every corruption under Active, so none are hidden when the DM is asked whether they're all marked (Speech and Betrayal used to drop to Inactive).
- **Fewer hand-offs:** the DM isn't asked to take a phone they already hold: before the DM screen with Corruptions off, and before the DM's vote after the objections.
- **What to test:** A DM Shuffle game where the last DM is leading. A correct accusation with Next tapped straight away. An 8-player all-solo game with Team Voting off (seven teams, three picks). A 3-team round where the votes go in a circle (all three get 75). A wrong accusation from someone on 0 points.

#### Rows 96–102 · Second playthrough fixes · 2026-12-07
Toto · Found by playing ten more scripted games (3 to 8 players, every setting combination not yet tried), chosen by you the same day. Played through once more by hand in the browser.
- **Row 96 · P2 Bug · Long names.** 12-character names now shrink to fit instead of running under the name list's edit icon, out of the cards on Assign Groups and Assign Positions, or breaking mid-word on the hand-off screen, the voting cards and under the scoreboard bars. Under the bars a very long name comes out small (about 60% size): the room is fixed by the 70° slant, left as is.
- **Row 97 · P1 Feature · Time's up on the DM timer.** When a team's time runs out, 00:00 blinks red, the tape darkens under "Time's up!", the deck jolts and the phone buzzes lightly. Play stays down and Pause is disabled until the DM presses Stop, which loads the next tape (before, the next tape loaded at once). The buzz uses Capacitor's Haptics plugin (iPhones can't vibrate from a web page): the iOS and Android apps need a rebuild to get it.
- **Row 98 · P2 Feature · DM Shuffle hand-off.** A new DM's hand-off reads "Hand the Phone to / the next DM / [name]". The first DM and the mid-round hand-offs are unchanged.
- **Row 99 · P2 Feature · The last vote fills itself.** When the slots and cards are equal in number (a team ranking the other two or three teams, or the DM ranking two or three), the last card glides into the last slot. Clicking either it or the voter's last pick sends both back; dragging one onto the other swaps them. The DM's metric picks are unchanged.
- **Row 100 · P2 Feature · Settings are remembered** between app launches (local storage).
- **Row 101 · P3 Feature · This round's DM is faded on the scoreboard** (DM Shuffle only): their column and name, until the final board's winners show.
- **Row 102 · P2 Bug · Typo:** "Let's try this again..." on the New Game title card.
- **What to test:** On a phone: let a team's time run out (feel the buzz in the app build), play a DM Shuffle game into round 2, vote with 3 teams, close and reopen the app to check the settings, and enter a 12-letter name.
- **Found but not taken up:** the 7th and 8th scoreboard columns sit under the scale numbers (already Veto'd as row 43); going back from Assign Positions clears the DM's metric picks; DM Shuffle can't be turned on from the final scoreboard after a game with teams; the rulebook doesn't explain scoring; DM Shuffle with fewer rounds than players favours whoever is never DM.

#### Rows 2, 50, 81 · P0 Bug / P1 / P2 · Rulebook rebuilt as translated text
Toto (2, 50) · All (81)
- **Wanted:** The menu's rulebook should follow the language setting (row 2). It was one English image (`Frame 8`) with "Open Data Privacy Page" baked in (row 50) and the spy icon on top of the Corruptions text (row 81).
- **What was done:** The rulebook is now real text in both languages, with the original four icons cut out of the full-size art. "Open Data Privacy Page" is gone, and the spy icon no longer overlaps text.
- **Defaults I chose (change them if you disagree):**
  - The Icelandic text is my draft and needs a read-through by a native speaker. The titles are "Svona spilarðu" and "Svona vinnurðu": "Hvernig á að spila" didn't fit on one line.
  - "How to win" states the real rule: "The game ends after 3 rounds. The player with the most points wins!" The count follows the Rounds setting (row 84).
  - The English text keeps the original wording, with small grammar fixes.
- **What to test:** Open the rulebook from the menu in both languages; check the text fits and the icons sit clear of it.
- **Still open:** Should the rulebook also cover the newer parts (metrics, DM voting, accusations, the 3-player rules)?

#### Rows 25, 59 · P0 / P2 Feature · Stars instead of "1" and "2" on the metric slots
Toto (25) · All (59)
- **Wanted:** On Metric Selection the slots were numbered "1" and "2", which players read as 1st and 2nd place, but both metrics are worth the same points.
- **What was done:** Each slot has the same small star on both sides, drawn in the digits' style (white face, dark outline, 3D lip). The Voting screen keeps its 1/2/3: those really are ranks (3/2/1 points).
- **What to test:** Metric Selection in both languages, with one and two metrics picked.
- **Still open:** Should the screen also say both metrics count equally?

#### Row 52 · P1 Feature · Metric screen: the DM may keep the metrics secret
All
- **Wanted:** A DM reading the header aloud only learned afterwards that they could have kept the metrics secret. Put the "you decide whether to share" message first.
- **What was done:** The note now comes first, above the header, reworded as a lead-in: "You decide whether to tell the players which metrics you pick." / "Þú ræður hvort þú segir leikmönnunum hvaða mælikvarða þú velur." The header art is unchanged.
- **What to test:** Read Metric Selection top to bottom in both languages.

#### Row 54 · P1 Feature · More party-like metric words
All
- **Wanted:** Rename the metrics to fun party words.
- **What was done:** Funny, Creative, On Topic, Facts, Passion (were Comedy, Creativity, On Topic, Factual, Enthusiasm). Icelandic (my translation, needs a read-through): Fyndni, Skapandi, Við efnið, Staðreyndir, Ástríða. They show on Metric Selection, the DM's vote and the scoreboard; the scoring is unchanged.
- **What to test:** The names on all three screens, in both languages; long Icelandic names should fit on one line.

#### Row 82 · P2 Feature · Solid boxes on Assign Positions
All · Covers row 58 (Out of Scope in Unity)
- **Wanted:** The group boxes on Assign Positions should be solid instead of see-through.
- **What was done:** Light teal (chosen from a mock-up on 2026-12-03). The group frames on both Assign Positions and Assign Groups are filled; the player rows were already solid. Assign Groups' empty group at the bottom is now a dashed box with a "+" and no fill (it fills while a card hovers over it); it no longer has its own name field. Shuffle / All Solo keep the list's scroll position. Topic Selection's topic box got the same solid fill (requested 2026-12-03).
- **What to test:** Assign Groups and Assign Positions with 3 and 8 players; drag a card onto the "+" box.

#### Row 91 · P0 Feature · Separate Accusation screen after the DM screen
Toto
- **Answers:** keep the DM screen's Accusation tab; no time limit; before voting.
- **What was done:** After the last group's debate, the DM screen's Next asks "Have you marked every corruption that was completed?" (Not yet / Yes; skipped when nobody has one). Yes opens a new "Any objections?" / "Einhver mótmæli?" screen with the accusation panel; Next there starts the voting, and its back arrow returns to the finished DM screen. With Corruptions off, Next goes straight to voting.
- **Also:** judging an accusation (on this screen and the DM screen's tab) opens a popup with the accused's corruption card, Correct / Incorrect and the points at stake, so the DM can check the guess.
- **What to test:** A full round with corruptions on: a correct and a wrong accusation, Back from the objections screen, then a round with Corruptions off.

---

## Completed, not yet tested: fixes

Status is "Completed"; these need a test before being marked "Completed & Tested".

| Row | Pri | What was done | What to test |
|---|---|---|---|
| 10 | P1 Bug | The game is locked to portrait | Rotate the phone on Android and iOS (and iPad): the game should stay upright |
| 12 | P1 Bug | Menu text moved below the camera notch | Open the menu on an iPhone 15 or other notched phone |
| 15 | P1 Bug | Scoreboard no longer changes text size; bars stop at 500; the header becomes "[X] Wins!" and the winner is highlighted | Finish a game where two players pass 500; the higher score should win |
| 30 | P1 Feature | Add-players screen shows "Min: 3 Max: 8" | Check both languages |
| 32 | P1 Feature | A one-player group with no name shows that player's name | Leave a solo group unnamed and check the voting screen and the scoreboard |
| 46 | P2 Bug | Launch no longer flashes other text before the Classic description | Cold-start the app |
| 62 | P2 Feature | Android app (Capacitor), signed bundle in the Play closed test | Install the closed-test build from Play and play a round |

## Completed & Tested

| Row | Pri | Item |
|---|---|---|
| 3 | P0 Bug | Audio toggle hidden from settings (easy to bring back) |
| 4 | P0 Bug | Assign Positions no longer squished after going back |
| 5 | P0 Bug | With only two teams, only the DM votes |
| 6 | P0 Bug | Scoreboard fixed |
| 7 | P0 Feature | Victory screen when a player reaches 500 |
| 9 | P0 Feature | iPad screen size supported |
| 11 | P1 Bug | Feedback / Privacy links ask to confirm, then open the website |
| 13 | P1 Bug | Assign Groups keeps its scroll position when moving players |
| 14 | P1 Bug | Going back from Metric Selection no longer reshuffles the topic |
| 16 | P1 Bug | Objective card headers show the right type, not always "Speech" |
| 23 | P1 Bug | Betrayal checkbox on the DM screen is red, not green |
| 24 | P1 Bug | Metric points doubled when there are only two teams |
| 26 | P1 Feature | Objectives taken by an accusation show "Points Stolen" |
| 28 | P1 Bug | Scoreboard pace (confirmed fixed 2026-12-03) |
| 31 | P1 Feature | Shuffle / All Solo: player cards fly to their new places, one after another |
| 36 | P1 Feature | "I'm done" button text |
| 37 | P1 Bug | Debate Time hand-over between groups: the cassette deck (confirmed fixed 2026-12-03) |
| 38 | P1 Feature | Scoreboard slower; hold to speed it up (since 2026-12-03: each phase is called out mid-screen and lands with a shake; a tap skips to the end) |
| 44 | P2 Bug | Betrayal corruptions are visible and work in this game |
| 48 | P2 Feature | Players can't vote for themselves |
| 53 | P2 Feature | With 7 players, the first name no longer sits under the back arrow |
| 55 | P2 Feature | No leftover corruption title when you have no corruption |
| 56 | P2 Feature | A solo player sees "I'm done", not "We're done" |
| 57 | P1 Feature | Debate Time: the next group no longer slides in sideways (same fix as row 37) |
| 61 | P3 Feature | Shuffle Randomly / Everyone Solo buttons on Assign Groups |
| 83 | P2 Feature | Digits allowed in group and player names (12-character limit) |

## Veto'd and Out of Scope

| Row | Pri | Status | Item | Note |
|---|---|---|---|---|
| 27 | P1 Feature | Veto'd | Menu links slide oddly when a dropdown opens | Too hard in Unity. Might be worth another look now that the menu is rebuilt in the new app. |
| 29 | P1 Feature | Veto'd | Privacy page is full of ads | Non-issue (third-party host) |
| 33 | P1 Feature | Veto'd | Extra empty group column with 5 players | Non-issue |
| 35 | P1 Bug | Out of Scope | 9 players (4 v 4 + DM) | Wait |
| 43 | P2 Bug | Veto'd | 8th player's bar covers the scoreboard's 100–500 labels | Bar is see-through; looks fine |
| 45 | P2 Bug | Veto'd | Overlapping "y" in headers | Veto: Þorri |
| 47 | P2 Bug | Veto'd | Pack carousel feels like it hits a wall at the end | Non-issue |
| 49 | P1 Feature | Out of Scope | Music with an on/off toggle | Later (the toggle is hidden, row 3) |
| 58 | P1 Feature | Out of Scope | Assign Positions columns not see-through | Out of scope in Unity; built under row 82 |
| 60 | P3 Feature | Veto'd | Assign Positions scrolls far too far | Non-issue; the new app also only scrolls until the last team reaches mid-screen |
| 64 | P3 Feature | Veto'd | Drop the local/online explanation text | Keep it |
| 65 | P3 Feature | Veto'd | Skip the "Hand the phone to the DM" screen | Keep it (dummy-proofing) |
| 86 | P3 Feature | Veto'd | Rotate the DM between rounds with 3 players | Turn on DM Shuffle in Settings (decided 2026-12-07) |
| 92 | P0 Bug | Veto'd | Change teams or the DM mid-game without restarting | Teams stay fixed for the whole game; the DM can already change each round with DM Shuffle (decided 2026-12-03) |
