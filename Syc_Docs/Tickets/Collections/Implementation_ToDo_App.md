# Implementation ToDo: App items

Source: Google Sheet **"Implementation ToDo"** (Sheet1), pulled 2026-11-25.
https://docs.google.com/spreadsheets/d/1YMnKtxNFHG88mgbRSWBU9s8em6CutA3EP35WQztgS6s/edit?gid=0#gid=0

- Only rows with **Scope = App** (65 of 91). Website rows are left out.
- **Row** = the row number in the sheet (the header is row 1). Use it to find the item when marking it done.
- *Wanted* is my reading of the request, not the original text. *UX questions* are what I need answered before building it.

| Status | Count |
|---|---|
| Not started | 22 |
| Completed (not yet tested) | 6 |
| Completed & Tested | 23 |
| Veto'd | 11 |
| Out of Scope | 3 |

## Overlapping items

Several rows ask for the same thing. They should be decided and marked together.

| Rows | Topic |
|---|---|
| 2, 50, 81 | Rulebook. It's a single English image; rebuilding it as text fixes all three. |
| 25, 59 | The "1" / "2" numbers on the metric slots |
| 28, 38 (both done) | Scoreboard pacing |
| 34, 84, 86 (and 24, done) | Points and round count with 3 players |
| 37, 57 (both done) | Debate Time hand-over between groups |
| 82, 58 (out of scope) | See-through boxes on Assign Positions |
| 87, 88, 89, 62 | Store: paid packs, App Store, Google Play, Android |

---

## Open items (Not started)

### P0

#### Row 2 · P0 Bug · Rulebook stays in English when the language is Icelandic
Toto · Same fix as rows 50 and 81
- **Status: built on `Toto_Workspace`, not yet tested.** Covers rows 2, 50 and 81.
- **Wanted:** The menu's rulebook should follow the language setting. Today it's one English image (`Frame 8`), so the fix is to rebuild it as translated text plus icons (row 50).
- **What was done:** The rulebook is now real text in both languages, with the original four icons cut out of the full-size art. "Open Data Privacy Page" is gone, and the spy icon no longer overlaps text.
- **Defaults I chose (change them if you disagree):**
  - The Icelandic text is my draft and needs a read-through by a native speaker. The titles are "Svona spilarðu" and "Svona vinnurðu": "Hvernig á að spila" didn't fit on one line.
  - "How to win" now states the real rule: "The game ends after 3 rounds, or sooner if someone reaches 500 points." The numbers come from the game config, so they stay right if row 84 changes them.
  - The English text keeps the original wording, with small grammar fixes.
- **Still open:** Should the rulebook also cover the newer parts (metrics, DM voting, accusations, the 3-player rules)?

#### Row 25 · P0 Feature · Replace "1" and "2" on the metric slots
Toto · Same as row 59
- **Status: built on `Toto_Workspace`, not yet tested.** Covers row 59 too.
- **What was done:** Each slot now has the same small star on both sides, drawn in the digits' style (white face, dark outline, 3D lip). The Voting screen's 1/2/3 are unchanged.
- **Wanted:** On Metric Selection, the DM picks two metrics, and the slots are numbered "1" and "2". Players read that as 1st and 2nd place, but both metrics are worth the same points. Replace the numbers with something that doesn't suggest a ranking.
  - Leave the Voting screen as it is: its 1/2/3 really are ranks (3/2/1 points).
- **UX questions:**
  - What goes in place of the numbers: stars, bullets, the metric's own icon, or nothing (just two empty slots)?
  - Should the screen also say both metrics count equally?

#### Row 87 · P0 Feature · Sell packs in the app
Toto
- **Wanted:** Packs are bought through the App Store / Google Play and unlocked after purchase.
  - The locked look already exists: only Classic is unlocked, and the other packs show a lock.
  - Still missing: real in-app purchases, restoring purchases on a new phone, and remembering what was bought.
- **UX questions:**
  - Which packs are free? Only Classic?
  - Prices: per pack, a bundle of all packs, or both?
  - What happens when you tap a locked pack: a buy button on the card, a popup with price and description, or a store page?
  - Where does "Restore purchases" go (Apple requires one)? The menu?
  - Can a locked pack be previewed (sample topics) before buying?

#### Row 88 · P0 Feature · Publish to the App Store
Toto
- **Wanted:** Get the iOS build live on the App Store. TestFlight builds already work (cloud workflow, build 3).
- **UX questions:**
  - Who owns the Apple developer account and the store listing (text, screenshots, age rating, privacy details)?
  - Is the app free with in-app purchases (row 87), or paid up front? Does the release wait for purchases?
  - Is there a target release date?

#### Row 89 · P0 Feature · Publish to Google Play
Toto · See also row 62
- **Wanted:** Get the Android build live on Google Play. A signed bundle is already in closed testing (versionCode 2).
- **UX questions:**
  - Same as row 88: listing owner, free vs paid, whether it waits for row 87, and release date.
  - Google requires a closed test with a minimum number of testers before production. Who are the testers?

#### Row 91 · P0 Feature · Separate Accusation screen after the DM screen
Toto · No description in the sheet
- **Status: built on `Toto_Workspace`, not yet tested.**
- **Answers:** keep the DM screen's Accusation tab; no time limit; before voting.
- **What was done:** After the last group's debate, the DM screen's Next asks "Have you marked every secret objective that was completed?" (Not yet / Yes; skipped when nobody has one). Yes opens a new "Any objections?" screen with the accusation panel; Next there starts the voting, and its back arrow returns to the finished DM screen. With Secret Objectives off, Next goes straight to voting.
- **Also:** judging an accusation (on this screen and the DM screen's tab) now opens a popup with the accused's secret objective card, Correct / Incorrect and the points at stake, so the DM can check the guess.
- **Wanted:** Today, accusations are a tab inside the DM's Debate Time screen. The request is a dedicated accusation step after the debates end and before voting.
- **UX questions:**
  - Should the Accusation tab be removed from the DM screen, or can players still accuse during the debate?
  - Order of play: Debate Time → Accusations → Voting?
  - Does the DM hold the phone, as now (pick accuser → pick accused → Correct/Incorrect)?
  - Is there a time limit, or a "Done accusing" button?
  - Is it still one accusation per player per round, with the same wrong-guess penalty (−20)?

### P1

#### Row 31 · P1 Feature · Animation for Shuffle / Everyone Solo on Assign Groups
Oliver
- **Status: built on `UX_Bugfixes_03.12.26`, not yet tested.**
- **What was done:** After Shuffle or All Solo, each player card flies from where it was to its new place on a spring (the screen transitions' motion), one after another from the top. Group frames change at once; the cards travel into them. Reduced-motion settings skip it.
- **Wanted:** When you press Shuffle or Everyone Solo on Assign Groups, the players jump to their new groups instantly. Animate them moving instead.
- **UX questions:**
  - Should the player cards fly to their new groups (staggered, like the screen transitions)? Or is Oliver designing something specific?
  - Should Shuffle play a short "shuffling" effect before the cards land?

#### Row 34 · P1 Bug · 3-player games score too low
Toto · Related to rows 24, 84 and 86
- **Wanted:** With 3 players (DM + 2 solo players), nobody gets near 500 in 3 rounds. Row 24 already doubled the metric points when there are only two teams.
- **UX questions:**
  - Since the game ends after 3 rounds anyway (row 84), does reaching 500 matter? Or does it just feel low?
  - If it should be higher, which lever: more points, a lower win score for 3 players (e.g. 300), or more rounds?
  - If the DM never rotates (row 86), the DM can't score at all in a 3-player game. Is that OK?

#### Row 50 · P1 Feature · Rebuild the rulebook as text and icons
Toto · Fixes rows 2 and 81
- **Status: built on `Toto_Workspace`, not yet tested** (see row 2).
- **Wanted:** The rulebook image has "Open Data Privacy Page" baked in under "How to win". Replace the whole image with real text and icons, translated to Icelandic.
- **UX questions:**
  - Same as row 2 (who writes the Icelandic text, whether to update the rules).
  - Can we get the original icon files (confused person, debating people, spy, podium), or should I pick matching icons?
  - Keep the same layout (title, paragraph, icon, repeated), or use something easier to skim, like numbered steps?

#### Row 52 · P1 Feature · Metric screen wording: DM may keep the metrics secret
All · Dev note: "????"
- **Status: built on `UX_Bugfixes_03.12.26`, not yet tested.**
- **What was done:** The note now comes first, above the header, reworded so it reads as a lead-in: "You decide whether to tell the players which metrics you pick." / "Þú ræður hvort þú segir leikmönnunum hvaða mælikvarða þú velur." The header art is unchanged.
- **Wanted:** On Metric Selection, the header asks "Which metrics will the players be judged on?" and the line below adds "You can choose whether or not you share this with the players". A DM reading aloud only learns they could have kept it secret after already reading it out. Put the "you decide whether to share" message first.
- **UX questions:**
  - Should the "share it or keep it to yourself" note move above the header, or replace it?
  - Exact wording in both languages? The header is currently an image, so new wording means new header art or switching to plain text.

#### Row 54 · P1 Feature · More party-like metric words
All · Dev note: "????"
- **Status: built on `UX_Bugfixes_03.12.26`, not yet tested.**
- **What was done:** Funny, Creative, On Topic, Facts, Passion. Icelandic (my translation, needs a read-through): Fyndni, Skapandi, Við efnið, Staðreyndir, Ástríða. They show on Metric Selection, the DM's vote and the scoreboard; the scoring is unchanged.
- **Wanted:** Rename the metrics to fun party words. The suggested set is Funny, Creative, On Topic, Facts, Passion.
  - The current set is Comedy, Creativity, On Topic, Factual, Enthusiasm, so the real changes are Comedy→Funny, Factual→Facts and Enthusiasm→Passion.
- **UX questions:**
  - Final English list, and the Icelandic words for each?
  - Just rename, or also add or swap metrics?

#### Row 90 · P1 Feature · Fix the frame rate
Toto
- **Wanted:** Find out why the game stutters and fix it.
  - Today's work on `Toto_Workspace` fixed one cause: the menu animation ran every frame even when idle. Screen transitions now run on the GPU.
  - Known remaining cost: the Debate Time screen is slow to build when it opens, which can hitch older phones.
- **UX questions:**
  - Which phone and which screen were stuttering? I need that to reproduce it.

### P2

#### Row 51 · P2 Feature · Redraw the Iceland and Politics pack logos
Oliver (drawing)
- **Wanted:** Oliver redraws those two logos to match the crisper style of the others. The dev side is just swapping the images.
- **UX questions:** none. Deliver them at the same size as the current ones (2029×2048 PNG).

#### Row 59 · P2 Feature · Replace "1" and "2" on the metrics
All · Duplicate of row 25 (P0)
- **Status: built on `Toto_Workspace`, not yet tested** (see row 25).
- **Wanted:** Same as row 25. The dev note asks "what do we put instead?"
- **UX questions:** See row 25. Close this when row 25 is done.

#### Row 62 · P2 Feature · Enable Android
Bjarki
- **Wanted:** An Android version of the app.
  - The Capacitor Android app already exists in this repo.
  - A signed bundle has been uploaded to a Play closed test.
- **UX questions:**
  - Is anything left here beyond publishing (row 89)? If not, mark it done.

#### Row 81 · P2 Feature · Rulebook: the corruption icon overlaps the text
All · Fixed by row 50
- **Status: built on `Toto_Workspace`, not yet tested** (see row 2).
- **Wanted:** In the rulebook's Corruptions section, the spy icon sits on top of "at the beginning of the round". It's part of the image, so rebuilding the rulebook (row 50) fixes it. That answers the dev note's "which corruptions guy?"
- **UX questions:** none

#### Row 82 · P2 Feature · Assign Positions: solid boxes, not see-through
All · Same as row 58 (Out of Scope in Unity)
- **Status: built on `UX_Bugfixes_03.12.26`, not yet tested.** Covers row 58 too.
- **What was done:** Light teal (chosen from a mock-up on 2026-12-03). The group frames on both Assign Positions and Assign Groups are filled; the player rows were already solid. Assign Groups' empty group at the bottom is now a dashed box with a "+" and no fill (it fills while a card hovers over it); it no longer has its own name field. Shuffle / All Solo keep the list's scroll position. Topic Selection's topic box got the same solid fill (requested 2026-12-03).
- **Wanted:** My reading: on Assign Positions, the group boxes (or the player name boxes inside them) should be solid instead of see-through. That was out of scope in Unity, but it's easy in the new app.
- **UX questions:**
  - Did I read this right? Which boxes: the group containers, the player rows, or both?
  - What colour? Same as the Assign Groups containers?

#### Row 83 · P2 Feature · Allow numbers in group and player names
All · Dev note: "Do we want to allow digits?"
- **Status: checked 2026-12-03: works.** The name fields filter no characters, so digits are accepted in player and group names (only the 12-character limit applies). Tried "007" and "R2D2" in the browser.
- **Wanted:** Players couldn't type digits in group or player names. Unity's name field blocked them. The new app doesn't seem to filter characters, so this may already work. Needs a check on a phone.
- **UX questions:**
  - Allow digits? (I'd say yes.)
  - Any characters we *don't* want, such as emoji? Max length stays 12.

#### Row 84 · P2 Feature · Play to 500 instead of a fixed 3 rounds
Bjarki
- **Wanted:** Today, the game ends after 3 rounds or when someone reaches 500, whichever comes first. The ticket suggests playing until someone reaches 500, usually 3 to 4 rounds, capped at 5.
- **UX questions:**
  - Keep "3 rounds or 500", or switch to "first to 500, max 5 rounds"?
  - Should the round count be a setting in the menu, next to Metrics / Corruptions / DM Shuffle?

### P3

#### Row 63 · P3 Feature · Rolling dice animation on Topic Selection
Oliver
- **Wanted:** The dice on the shuffle-topic button rolls when pressed.
- **UX questions:**
  - Will Oliver draw frames, or should I animate the existing dice icon in code (tumble and land)?
  - Should the topic text change while the dice rolls, or after it lands?

#### Row 85 · P3 Feature · Clearer pack descriptions
Toto · Waiting on new text
- **Wanted:** Keep the pack names, rewrite the descriptions so they're clearer.
- **UX questions:**
  - Who writes the new descriptions, in both languages? Blocked until they arrive.

#### Row 86 · P3 Feature · Rotate the DM between rounds with 3 players?
All · Dev note: "???"
- **Wanted:** A decision. There's already a "DM Shuffle" setting in the menu that rotates the DM each round. It's off by default and only allowed when everyone plays solo, which is always the case with 3 players.
- **UX questions:**
  - Should DM Shuffle turn on automatically for 3-player games, so everyone gets to score?
  - Or leave it as a manual setting, and maybe mention it on the add-players screen?

---

## Completed, not yet tested

Status is "Completed"; these need a test before being marked "Completed & Tested".

| Row | Pri | What was done | What to test |
|---|---|---|---|
| 10 | P1 Bug | The game is locked to portrait | Rotate the phone on Android and iOS (and iPad): the game should stay upright |
| 12 | P1 Bug | Menu text moved below the camera notch | Open the menu on an iPhone 15 or other notched phone |
| 15 | P1 Bug | Scoreboard no longer changes text size; bars stop at 500; the header becomes "[X] Wins!" and the winner is highlighted | Finish a game where two players pass 500; the higher score should win |
| 30 | P1 Feature | Add-players screen shows "Min: 3 Max: 8" | Check both languages |
| 32 | P1 Feature | A one-player group with no name shows that player's name | Leave a solo group unnamed and check the voting screen and the scoreboard |
| 46 | P2 Bug | Launch no longer flashes other text before the Classic description | Cold-start the app |

## Completed & Tested

| Row | Pri | Item |
|---|---|---|
| 3 | P0 Bug | Audio toggle hidden from settings (easy to bring back) |
| 28 | P1 Bug | Scoreboard pace (confirmed fixed 2026-12-03) |
| 37 | P1 Bug | Debate Time hand-over between groups: the cassette deck (confirmed fixed 2026-12-03) |
| 57 | P1 Feature | Debate Time: the next group no longer slides in sideways (same fix as row 37) |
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
| 36 | P1 Feature | "I'm done" button text |
| 38 | P1 Feature | Scoreboard slower; hold to speed it up (since 2026-12-03: each phase is called out mid-screen and lands with a shake; a tap skips to the end) |
| 44 | P2 Bug | Betrayal corruptions are visible and work in this game |
| 48 | P2 Feature | Players can't vote for themselves |
| 55 | P2 Feature | No leftover corruption title when you have no corruption |
| 56 | P2 Feature | A solo player sees "I'm done", not "We're done" |
| 61 | P3 Feature | Shuffle Randomly / Everyone Solo buttons on Assign Groups |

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
| 53 | P2 Feature | Veto'd | With 7 players, the first name overlaps the back arrow | The veto note looks copied from row 43. The new app adds top padding so the list doesn't run under the back arrow, so this may already be fixed. Re-check with 7 players. |
| 58 | P1 Feature | Out of Scope | Assign Positions columns not see-through | Out of scope in Unity; now easy. See row 82. |
| 60 | P3 Feature | Veto'd | Assign Positions scrolls far too far | Non-issue; the new app also only scrolls until the last team reaches mid-screen |
| 64 | P3 Feature | Veto'd | Drop the local/online explanation text | Keep it |
| 65 | P3 Feature | Veto'd | Skip the "Hand the phone to the DM" screen | Keep it (dummy-proofing) |
| 92 | P0 Bug | Veto'd | Change teams or the DM mid-game without restarting | Teams stay fixed for the whole game; the DM can already change each round with DM Shuffle (decided 2026-12-03) |
