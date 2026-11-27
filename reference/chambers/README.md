# Parliament chamber diagrams (the background art)

`public/sprites/chamber-*.svg` are the team's Figma drawings of the EU members' parliament chambers,
plus the UK's, the EU's and Iceland's, one black SVG per country in Figma's own units, cropped to its
ink. They come from two exports of the Figma file (`figma/`):

- `group30.svg` ("Group 30"): the first set.
- `group31.svg` ("Group 31"): Lithuania and Estonia redrawn, and Cyprus, Ireland, Luxembourg, Malta
  and the Netherlands added. The rest of it repeats Group 30.

`convert.py` lists which export and which shapes make up each country. It also evens out a few slips:

- Bulgaria's and the Czech Republic's bars are each made one thickness, evenly spaced.
- Sweden's podium is levelled and mirrored, without the sliver above it.
- Cyprus loses three stray pieces, and its podium's three arcs are put on one centre.

The background (`src/shell/Background.tsx`) scales each drawing so its lines are Figma width 5
(10.9 canvas units), with the EU 664 units wide. Drawings drawn with thinner lines therefore come out
bigger: Denmark (width 1.5) at 3.3 times, Spain and Romania (2) at 2.5 times. `layout.py` puts the 12
biggest on the right ring, 30° apart, and the rest, with Iceland twice, on the left ring, 20° apart
(both radius 2000, as the team set them up). It orders each ring so neighbours never touch while
they spin.

## Regenerate

Python 3; Node with the project's Playwright and Chrome.

```bash
python -I convert.py figma/group30.svg figma/group31.svg out   # one SVG per country, and widths.json
node crop.mjs out                                              # crops each viewBox to its ink
python -I layout.py out                                        # the two Seat arrays for Background.tsx
```

Copy `out/chamber-*.svg` to `public/sprites/` and set each "Chamber …" entry's `w`/`h` in
`src/assets/spriteManifest.json` to its viewBox's size.

To bring in a new Figma export, add its shapes to `COUNTRIES` in `convert.py`. Each shape's index is
its place among the file's `<path>`/`<rect>` elements.
