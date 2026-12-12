# Open design decisions

Things the design refresh (PR #21) found and left for a product decision. Remove an entry when it is decided and done.

## Recolour the logo mark per palette

The header logo is a fixed indigo asset. It matches Dusk but sits off-palette on Ember's cream and terracotta (and on any family added later).

- Decision needed: keep one brand colour everywhere, or tint the mark with each palette's `primary`.
- If tinting: ship the mark as an inline SVG using `currentColor` (or a CSS variable) rather than a raster, and check it at 16 px for the favicon, which can stay fixed.
- Not done in the refresh because it changes the brand mark.

## Smaller leftovers from the refresh

- Card edges: only the border was firmed (Dusk light). Card against page background is about 1.09:1, so separation leans on the border.
- Placeholders: dimmed in dark palettes, but the watercolour banners still look near-identical in a grid. More variety needs more artwork.
- Admin Save: no visible reason when disabled.
- No unsaved-changes indicator on forms.
- Recipe page is centred while reading pages start on the header edge. Leave unless it looks wrong in use.
