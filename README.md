# Offline Image to PDF (Local Web App)

This project builds a single HTML file that converts one or more photos into a
printable PDF entirely on-device. It is designed for iPhone use without hosting
or any server uploads.

## Features

- Single or multi-image PDF creation.
- Reorder images before export.
- Paper sizes: A4, A5, A6 with portrait or landscape.
- 1-up mode (one image per page) with optional content frame sizing.
- N-up mode (multiple images per sheet) with auto grid and manual override.
- Fit or Fill (crop) behavior.
- Max PDF size target using JPEG compression and downsampling.

## Build (Windows)

```bash
npm install
npm run build
```

The build output is a single file at `dist/index.html`.

## iPhone Offline Usage (no hosting)

1. Send `dist/index.html` to the iPhone (AirDrop, email, WhatsApp, or Files).
2. Save it under **Files → On My iPhone**.
3. Tap the file to open it in Safari.

### Create a Home Screen icon (recommended)

Use an iOS Shortcut so it opens like an app:

1. Open **Shortcuts** and create a new shortcut.
2. Add **Get File** and select the saved `index.html`.
3. Add **Open File** and connect it to the result of Get File.
4. Name the shortcut and choose **Add to Home Screen**.

## Export flow on iPhone

- Generate the PDF, then tap **Open PDF**.
- From the PDF viewer, use **Share** or **Print**.

## Manual test checklist

- Single image, multiple images, mixed orientations.
- A4/A5/A6 in both portrait and landscape.
- 1-up with content frame different from sheet (A5 on A4).
- N-up auto grid and manual grid override.
- Export with a strict size limit vs no limit.
