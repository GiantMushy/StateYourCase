---
paths:
  - "src/game/**"
  - "src/data/**"
  - "src/i18n/**"
  - "src/screens/**"
  - "src/shell/Menu.tsx"
  - "src/shell/Rulebook.tsx"
---

# Game rules: decided behaviour

The app is the reference. "Unity" notes say how the original build differed; don't restore its behaviour.

- New Game also resets accusation flags (Unity forgot to).
- Online screens are visual only — networking was never implemented in Unity either.
- The game lasts a set number of rounds (menu setting, 1-5, default 3); nobody wins early at 500
  (Unity: 3 rounds or 500, whichever came first). On the Scoreboard, once a bar passes 500 the scale
  stretches to it, frame by frame during the reveal (`scaleFor`): the leader stays at the top, the
  other bars and the marker lines shrink with it, and the lines thin out (`markerSteps`: labels
  at least 140 units apart) with a short fade. Totals may run to four digits (Unity cut bars off at
  500 and its scale never changed). With Corruptions off (and DM Shuffle off) it shows one column
  per team, named after the team, or after its player for a one-player team (`buildRows`):
  nothing can split a team's members then (Unity: always one per player). The bar key is hidden
  then: every bar is green. With DM Shuffle the DM has a column too (up to eight, 98 apart), so
  this round's DM can be crowned the winner (Unity: non-DM players only); it and its name are
  faded (`DM_ALPHA`) until the final board's winners show, since the DM sat the round out.
- Nobody goes below zero (not in Unity): totals are floored at 0 (`playerGameTotal`,
  `commitRoundScores`). On the Scoreboard a penalty that takes a total under zero shows the
  negative total and its "-N" for a moment, then the counter climbs back to 0.
- Menu → Game Setup (not in Unity; all locked from Assign Groups to the final scores): Morfís, Metrics,
  Corruptions, Team Voting, Topic Rotation, DM Shuffle, and counts for the rounds and the timer's
  minutes per team (1-5, default 1; Unity: a fixed 60 s). Morfís (a plain debate-club debate)
  holds Metrics, Corruptions, Team Voting and Topic Rotation off and greys them out; their own
  values come back when it is turned off (`isOn` in `store.ts`). The list scrolls when the screen
  is too short for it. Settings are saved in local storage (`loadSettings`), so they survive
  closing the app.
- Only the DM votes when Team Voting is off or there are two teams (as in Unity for two). With
  Metrics on that's the metric vote, worth double whenever the teams cast no votes; with Metrics
  off the DM ranks every team on the Voting screen, scored like a team's ballot (Unity skipped
  straight to the scores), and the reveal calls it "Moderator's Votes". Team Voting off with 4+
  teams gives the metric vote a third pick, Best Overall (`dmMetricSlots`, `metric3Score`).
- Vote scoring (not in Unity): teams tied on ballot points share a place, each getting its full
  points, and the next team takes the place after them; a team with no ballot points gets no
  placement (Unity broke ties by group order). With Corruptions off every vote's points double
  (placement, the DM's ranking, metric picks), since votes are all there is to score.
- The DM's vote can hold seven teams (eight players, all solo): four rows of cards, a little
  closer (Unity had six buttons and left the seventh out). One team may fill several of the DM's
  slots through clones; a clone sent back to the grid stays as its team's card when the team has
  none there (Unity destroyed it, leaving the team no card to pick again).
- The DM isn't handed a phone they already hold (Unity always was): with Corruptions off the DM
  screen follows Assign Positions directly, and the DM's vote follows the DM screen or the
  objections directly. After the teams' votes the phone still goes back to the DM.
- DM Shuffle picks the next DM among those who have been DM the fewest times (`dmHistory`), so
  nobody is DM twice before everyone has been DM (Unity: anyone but the current DM). Their
  hand-off reads "Hand the Phone to / the next DM" (`MutexInfo.nextDm`, word-art lettering).
- When a team's time runs out (not in Unity, which loaded the next tape at once) the DM screen
  holds: 00:00 blinks red, the tape darkens under "Time's up!", the deck jolts and the phone
  buzzes; Play stays down and Pause is disabled until the DM presses Stop, which loads the next
  tape (`TimerState` 'TimeUp').
- A ballot with as many slots as cards (a team ranking two or three others, the DM ranking two or
  three teams) fills its last slot by itself, the card gliding there (`ballot.auto`). Taking
  either it or the voter's last pick out sends both back; dragging one onto the other swaps them.
- Topic Rotation off: rounds after the first keep the topic and each team's side, and open past
  Topic Selection (on Metric Selection, or Assign Positions with Metrics off, with no back arrow).
- A one-player group's voting hand-off says "I am" (Unity: always "We are").
- The debate ends with the objections (not in Unity): the DM screen's Next first asks whether every
  completed corruption is marked (when any are in play; once every group has spoken, every
  corruption is listed under Active for that, where Speech and Betrayal had dropped to Inactive),
  then opens `Accusations` ("Any objections?": the Accusation panel, no time limit) before voting. Its back arrow reopens the DM
  screen finished (`debateDone`). The DM screen keeps its Accusation tab. With the Corruptions
  setting off, Next goes straight to voting as in Unity.
- Judging an accusation (both places): once the accused is picked, a popup shows their corruption
  (the DM screen's card, read-only, or "has no corruption") with Correct / Incorrect and what each
  is worth (Unity: two buttons under the list, judged from memory). The points move as soon as
  the DM answers; the finger poke afterwards is only the show, so leaving the screen mid-poke
  loses nothing.
- One word for the hidden tasks: "Corruption(s)" / "Spilling(ar)" everywhere a player reads it
  (the menu setting, the end-of-debate check, the accusation popup, the rulebook), never "secret
  objective". Code still says objective for the task text on a corruption card.
- Metric names are party words: Funny, Creative, On Topic, Facts, Passion (Fyndni, Skapandi, Við
  efnið, Staðreyndir, Ástríða); Unity's were Comedy, Creativity, On Topic, Factual, Enthusiasm. The
  `Metric` ids keep Unity's names. Metric Selection's note ("You decide whether to tell the
  players…") comes before the header, so a DM reading aloud sees it first (Unity: after).
- `Corruptions.csv` objectives 44 and 45 escaped quotes as `\""` (Unity's parser, like ours, then
  cut the text and shifted the row's other columns); they use `""` here.
