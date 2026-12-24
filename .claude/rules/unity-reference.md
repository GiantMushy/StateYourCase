---
paths:
  - "reference/**"
---

# Reading the Unity reference

```bash
node reference/unity/tools/tree.cjs reference/unity/dumps/06_topic.json            # whole screen
node reference/unity/tools/tree.cjs reference/unity/dumps/06_topic.json "Topic Description/Header"
```

Each line: `name rect(x,y,w,h on a 979×2118 canvas) a[anchorMin]-[anchorMax] pv[pivot] pos[…] sz[…]`,
then components: `Img(sprite color type b<border L/B/R/T> ppu<mult>/<spritePPU>)`,
`TMP("text" font size auto[min,max] color align style m<margins>)`, layout groups, buttons
(`onClick` targets), animators (controller name), and custom scripts with their Inspector fields.
Dumps were taken in Play mode, so some values reflect the live animator state (e.g. a disabled
button's face shows `#42424278`); `full.json` is the edit-mode scene with defaults.
Screenshots (`reference/unity/screenshots/NN_*.png`, 540×1169 = iPhone aspect) show each state.
Original C# lives in `../Partyament/Assets/Scripts`.
