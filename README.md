# Tint Lab

A Figma-like lab for iterating on gradients — standalone wallpaper gradients, horizons, meshes and frosted
washes — built with Next.js and the [Toolcraft](https://toolcraft.sh) UI library.

- **Horizon, Repeating and Free modes.** Horizon splits a frame into a sky and a ground gradient with a horizon line and optional labels (gradient hex codes, local time or custom text). Repeating tiles any gradient into mirrored bands. Free gives you linear, radial, angular and diamond gradients.
- **Mesh and Frost.** Mesh builds soft colour-blob gradients whose points you drag on the canvas. Frost turns any gradient into the soft, frosted "app sidebar" wash: blurred, with a tint veil that fades top to bottom. Start from the *Frosted sidebar* preset. An optional glass panel composites a frosted window or card on top for mockups.
- **Iterate fast.** Hue offset, saturation, grain, sRGB / OKLab blending, one-key randomize (`R`), and 4 variations at a time (`⇧R`).
- **Image → gradient.** Paste (`⌘V`), drop or place (`⇧⌘K`) any image. The app fits linear, radial, angular and horizon models in OKLab and picks the best match. Soft photos fall back to a mesh. The colour profile is then simplified into editable stops.
- **Wallpaper-grade export.** Every PNG is rendered pixel by pixel at the target size, with dithering against banding: frame 1×/2×, MacBook Pro 16″ (3456×2234), 4K, 5K, 6K and 4K portrait. Rendering runs in a Web Worker. You can also copy the CSS or JSON.
- **Canvas.** Pan and zoom like Figma (wheel / pinch, Space-drag, `⇧1` fit, `⇧2` selection, `⇧0` 100%). Draw frames with `F`, resize from the corners (Shift keeps the ratio), and rename by double-clicking. Undo / redo is built in, and the document auto-saves to IndexedDB.

## Develop

```bash
npm install
npm run dev
```

`src/toolcraft/ui` is the vendored Toolcraft component library (MIT, Pixel Point).
The gradient engine lives in `src/lib/gradient`.
