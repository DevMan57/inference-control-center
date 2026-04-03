# Icon Notes

The app requires a proper `icon.ico` (Windows) in this resources/ directory for packaging.

To generate from the SVG:

1. Install Inkscape or use an online SVG→ICO converter
2. Convert `icon.svg` to a multi-size `.ico` containing 16×16, 32×32, 48×48, 256×256
3. Save as `resources/icon.ico`

Quick method using ImageMagick (if installed):
```
magick convert -background none icon.svg -define icon:auto-resize=256,128,96,64,48,32,16 icon.ico
```

Quick method using Node (install `png-to-ico` or `@electron/icon`):
```
npx electron-icon-builder --input=./resources/icon.svg --output=./resources
```

The `electron-builder.yml` already references `resources/icon.ico`.
