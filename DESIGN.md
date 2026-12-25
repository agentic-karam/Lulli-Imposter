---
name: Lulli Imposter
description: A Christmas party seen through frosted glass. Warm blurred lights behind, glass panels in front, one loud solid-colour card per screen, and a bauble in a bad disguise.
colors:
  canvas: { light: "#fff6e9", dark: "#0b1a1c" }
  ink: { light: "#1c1a24", dark: "#fff6e9" }
  berry: "#d3264a"      # primary action
  gold: "#f6c453"       # money and the secret card
  mint: "#9fdcc4"       # caught / live
  lavender: "#b8a4ed"   # imposter got away
  peach: "#ffb084"      # accents
typography:
  display: Fredoka Variable, 600
  body: Figtree Variable, 400-700, never below 14px
rounded: { control: 18px, panel: 28px, pill: 9999px }
touch: { minimum: 48px, primary: 56px }
---

Structure follows the DESIGN.md format from awesome-design-md. The approach borrows from its
Clay entry: warm canvas, saturated single-colour cards, rounded display type, hand-made
character. The palette, glass treatment and mascot are this project's own.

## Rules
- **One loud card per screen.** Everything else is glass. Lobby: the QR. Round: the secret card. Result: the verdict.
- **The secret card looks the same for everybody.** Same colour, same layout, same size of text. Someone across the table must not be able to spot the imposter by colour.
- **Glass** is a translucent fill, a light top edge and a blur. Never put glass on glass: rows inside a panel use a plain tint.
- **Berry is for the next step only.** One berry button at a time. Voiding and removing are quiet.
- **Money is always gold or bold, whole dollars, tabular figures.**
- **Jokes go in the margins** (avatars, quips, titles). Buttons and errors say plainly what happens.
- Motion is transform and opacity only, and stops under prefers-reduced-motion.
