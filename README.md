# Scale Degree Lab

The original editable learning sandbox remains in `index.html`. The read-only import experiment lives in `import.html` on main. The published gh-pages branch is deliberately unchanged.

## Run the development version

Clone the repository, check out main, then run:

    python3 -m http.server 8000

Open http://localhost:8000/import.html. The browser needs access to jsDelivr for alphaTab 1.9.0 and its font. No build step, server-side parsing, or score upload is required. Select the built-in rhythm example or a local MusicXML (.musicxml, .xml, .mxl), Guitar Pro (.gp3–.gp8, .gpx, .gp), or alphaTex file. The selected importer determines whether a specific file is supported.

## Architecture

- alphaTab is the canonical imported score and engraving engine: Score / Track / Staff / Bar / Voice / Beat / Note. Preserve this hierarchy, rhythmic information and relationships rather than quantizing to the old quarter-note slot array.
- import-workspace.mjs is the adapter and interaction controller. It uses the documented bounds lookup after rendering to link noteheads/tab numbers with concert-pitch instrument projections.
- theory.mjs is the independent pitch-class, key/mode, spelling and tuning module. The analysis key is a view state, not a mutation of the score's written key. Chromatic pitches currently get a neutral color, and readout spelling is derived from the analysis key rather than guaranteed to match the source accidental.
- index.html is the original prototype, intentionally unchanged.

## Scope and next steps

The workspace is an integration prototype, not a finished reader. Original notation and existing tab are delegated to alphaTab. Piano and six-string fretboard are projections of sounding pitches, not arrangements. It does not yet synthesize grand staff/guitar staff/tab for every input, compute playable chord fingerings, add colored staff lanes, play audio, transpose the imported score, or import MIDI.

For colored lanes, start with an adapter exposing staff-system bounds, staff type, clef, written-to-sounding transposition, staff line coordinates and key context per measure. Paint a translucent SVG or HTML overlay that follows engraving/reflow. Notehead bounds alone do not define the full staff grid; avoid deriving lane positions from one arbitrary note or treating tab strings as pitch lanes. Investigate supported renderer extension points before considering a fork.

Next validate actual MusicXML and Guitar Pro fixtures, including multi-staff piano, transposing guitar, ties, tuplets, rests, chords, meter changes, accidentals and repeated sections. Add browser integration tests before publishing. A separate projected staff/tab renderer can follow once the source model and pitch/notation mappings are validated.

Run pure theory regression tests with Node:

    node --test theory.test.mjs

## References

- https://www.alphatab.net/docs/reference/score
- https://www.alphatab.net/docs/features/interact/bounds-lookup
- https://www.alphatab.net/docs/getting-started/installation-web

alphaTab is distributed under its own license (see upstream). This prototype loads it from a pinned CDN URL.
