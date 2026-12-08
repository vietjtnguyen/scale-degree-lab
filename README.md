# Scale Degree Lab

The original editable learning sandbox remains in `index.html`. The read-only import experiment lives in `import.html` on main. The gh-pages branch is the published snapshot of main.

## Run the development version

Clone the repository, check out main, then run:

    python3 -m http.server 8000

Open http://localhost:8000/import.html. The browser needs access to jsDelivr for alphaTab 1.9.0, its font, Dockview 8.8.2, and Tonal 6.4.3 (chord theory). No build step, server-side parsing, or score upload is required. Select the built-in rhythm example or a local MusicXML (.musicxml, .xml, .mxl), Guitar Pro (.gp3–.gp8, .gpx, .gp), or alphaTex file. The selected importer determines whether a specific file is supported.

## Panel workspace

The import workspace occupies the browser viewport; only panels scroll. Import and layout management are dialogs, while the toolbar exposes part and derived-score transposition, with note names, diatonic colors (including tonic and mode), and harmony in separate groups on the View Settings toolbar. Dockview provides resizable split groups, draggable tabs, maximize/restore and layout serialization. Add closed views with the toolbar, choose docking direction, change the view in a panel (swap if already open), and set its scale. Piano and fretboard default to Fit: both axes respond to the available panel space with at most 20% relative aspect-ratio distortion, a 50% minimum native scale, and a 300% maximum. Below the minimum they scroll instead of shrinking further. Disable Fit for fixed native-size zoom. The guitar fretboard uses broad markers and larger degree labels; a Tuning button in its panel controls opens the tuning dialog, leaving the full panel body for the diagram. Notation retains uniform glyph scaling and alphaTab's width-based reflow. Layout, Fit, panel zoom, and inferred staff signature overrides are stored locally in the browser; Reset layout restores the defaults. Phones start with tabbed views, desktops with split views. Each view is a singleton because the notation renderer and synchronized DOM bindings currently have one instance; duplicate views are deliberately not supported. A failed Dockview load falls back to stacked views. The original editable sandbox is unchanged. Old layouts with an Imported tab panel are migrated: if Source score already exists the duplicate panel is closed; otherwise Imported tab becomes Source score.

The last successful import is retained as original bytes in IndexedDB and restored automatically on reload, together with selected part, semitone shift, tuning, viewer settings and panel configuration stored in localStorage. Import dialogue includes Forget saved score (the current in-memory score remains open). Failed imports do not replace the last successful file; browser storage restrictions can prevent restoration. No files are uploaded.

## Architecture

- alphaTab is the canonical imported score and engraving engine: Score / Track / Staff / Bar / Voice / Beat / Note. Preserve this hierarchy, rhythmic information and relationships rather than quantizing to the old quarter-note slot array.
- import-workspace.mjs is the adapter and interaction controller. It uses the documented bounds lookup after rendering to link noteheads/tab numbers with concert-pitch instrument projections.
- score-projections.mjs creates independent alphaTab scores and contains the deterministic fingering policy, tested in score-projections.test.mjs.
- panels.mjs owns the Dockview adapter, singleton view mounting and local layout persistence; musical state remains in import-workspace.mjs.
- harmony.mjs indexes imported chord annotations by bar and displayed beat onset. It uses Tonal for symbol interpretation and transposition; unknown symbols with an explicit imported diagram can expose its pitch-class set, while unknown symbols without a diagram are flagged.
- theory.mjs is the independent pitch-class, key/mode, spelling and tuning module. The analysis key is a view state, not a mutation of the score's written key. Chromatic pitches currently get a neutral color, and readout spelling is derived from the analysis key rather than guaranteed to match the source accidental.
- index.html is the original prototype, intentionally unchanged.

## Scope and next steps

The workspace is an integration prototype, not a finished reader. The single Source score view delegates directly to alphaTab's native rendering of the selected imported part (standard notation, tab, or both). Piano and six-string fretboard are projections of sounding pitches, not arrangements. Grand staff, guitar staff and inferred tab are independent projection scores engraved by alphaTab, including when the imported part is tab-only. Grand staff splits notes at middle C; guitar staff uses octave-up display. Inferred tab is recomputed from concert pitches and lab tuning: maximize distinct strings per simultaneous onset, then prefer the highest string for higher pitches, within 0–18 frets. Missing notes and wide spans are flagged; held notes across onsets and ergonomic fingering are not optimized. Imported score state is not mutated. Projection scores preserve basic rhythmic structure, but do not guarantee all source articulation, spelling, ties, or complex polyphonic engraving. Playback and MIDI import remain future work.

## Harmonic exploration and transposition

Score hover and tap use actual rendered notehead bounds before staff-local beat bounds, so simultaneous beats and rests on another staff do not intercept note selection. A small notehead hit margin makes the selection less sensitive to pointer movement. Bounds are refreshed after engraving/reflow.

Enable **Note names (N)** in the viewer settings, or press `n` to toggle the reading aid. It is off by default and labels only highlighted notes in source, grand staff, guitar staff and inferred tab. Small blue badges show the note letter and accidental (no octave). Staff labels use the model’s display pitch and the local written key, honoring forced accidentals; tab-only labels use sounding pitch. Names do not change with analysis key overrides. Source labels retain the original written note name; when it differs from the linked projection name (e.g. written B on an E-flat saxophone sounds as D, or derived views are transposed), the badge shows both as B → D. Octave-only differences do not require a second name. The shortcut is ignored when editing inputs, using native selects, or interacting with a dialog.

Harmony follows the last annotated chord as you hover or tap score beats, including across measures. Use Pin or click a rendered chord label to retain a chord while exploring other pitches. Uncheck Highlight harmony to restore the unfiltered instruments; re-enabling it restores any pinned chord. Rendered chord labels are clickable when alphaTab exposes matching SVG text. Individual notes are blue; chord tones retain scale-degree color and gain outlines, with heavier outlines for chord roots. Non-chord positions are dimmed. Chord pitch classes are not a prescribed guitar voicing.

Transpose accepts a signed integer number of semitones (including multiple octaves), bounded by the selected part's MIDI pitch range, and shifts its derived pitches, recomputes inferred tablature, shifts followed written key signatures (choosing conventional enharmonic signatures), and transposes supported chord symbols. The viewer tonic and mode independently follow the score or use explicit overrides. Their Follow score options show the active score key (including source → derived tonic when transposed). Diatonic coloring can be disabled without changing degree labels, chord highlights, note selection or the score. The native Source score is unchanged; selecting a source note highlights its shifted counterpart in the derived views. Original diagrams are not copied into projections. Unsupported chord symbols remain identified in the harmony readout but are not rendered as transposed labels. Out-of-range MIDI shifts are rejected.

Each inferred staff has an independent Signature control next to zoom. Follow score (default) preserves the transposed source signature and changes across measures. Select a diatonic mode and tonic to use a fixed signature instead; the relative major and accidental count are displayed. Only conventional signatures with up to seven sharps or flats are offered, with enharmonic spellings distinguished. Overrides affect engraving, not sounding pitches, chord symbols, global analysis or the native source.

Diatonic colors also paint translucent lanes behind conventional five-line pitched staves in Source score, Grand staff and Guitar staff. The adapter matches rendered SVG staff-line runs with alphaTab bar bounds, then colors each line and space using its local written signature, clef, display transposition, and analysis mode/tonic. Follow-score analysis uses each measure’s own key. Accidentals on individual notes can override their lane’s default pitch. Percussion, tablature, hidden-clef and unsupported staff layouts are skipped. The lanes are decoration only and rebuild on engraving and panel resize; they do not affect note selection or the underlying score.

Next validate actual MusicXML and Guitar Pro fixtures, including multi-staff piano, transposing guitar, ties, tuplets, rests, chords, meter changes, accidentals and repeated sections. Add browser integration tests before publishing. A separate projected staff/tab renderer can follow once the source model and pitch/notation mappings are validated.

Run pure theory regression tests with Node:

    node --test *.test.mjs

## References

- https://www.alphatab.net/docs/reference/score
- https://www.alphatab.net/docs/features/interact/bounds-lookup
- https://www.alphatab.net/docs/getting-started/installation-web

alphaTab is distributed under its own license (see upstream). This prototype loads it from a pinned CDN URL.

