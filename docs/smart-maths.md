# Teaching animations in the slide editor

Off by default. Set SMART_MATHS_OWNER_ID to one administrator's user ID and restart the service for a private rehearsal. Reload LessonScope. Only that administrator's own decks qualify. Remove the setting and restart to disable. No schema changes or additional generation calls are required.

Use a Grade 1–5 Maths lesson with an I do model slide containing a single calculation such as 58 + 99. Eligible examples are selected automatically in the slide editor. Use Preview and choose to rehearse or change the selection (up to eight). Untick Animate teaching steps to use the standard download. Save to Google Slides converts the same animated PowerPoint when Animate teaching steps is selected. A standard fallback is labelled; check the click sequence in Google Slides presentation mode after conversion. The raw Google Drive export remains unchanged. Each demonstration occupies its original slide and retains the speaker notes. Basic slides use the original timing, guided slides reveal individual steps and demonstrations use calculation or cycle diagrams. The editor, saved deck and regular export remain separate. Rehearse again after edits.

Teacher models across subjects can also use two to six short ordered steps or a four-stage cycle. Review selections again after editing or switching decks. The pilot handles addition and non-negative subtraction with whole operands through 9,999. It skips ambiguous examples and pupil tasks. The animation worker falls back to the standard file on failure, timeout or input above 24 MiB. A failed standard export still requires resolving the original warning.

## Before wider release

- On Mac and Windows, run the downloaded file in PowerPoint Slide Show. Check the starting state, one reveal per click, previous and next, presenter notes, and transitions back to original slides.
- Check 58 + 99 = 157, 999 + 1 = 1,000 and 1,000 − 456 = 544. Verify arrows, crossing out, place values and answer alignment on a classroom display.
- Confirm all original slides, animations and media remain usable, including after saving and reopening. Test standard download independently.
- Keep volunteer access disabled until desktop playback and owner review pass.

## Cross-subject selection

Teach, I Do, Model and Mini-Lesson can use the same layouts. Explain also qualifies in Explicit Instruction and 5E. Inquiry explanations and student activities stay on the standard path. An assigned alignment must identify a teacher model.

Vocabulary and shortcut pairs use separate clicks for the cue and response. Comparisons reveal each side, concept diagrams add branches, and dated entries reveal in the supplied chronological order. Short explanations reveal one point at a time. The generator uses existing lesson content and does not infer missing definitions, dates or solutions. Unsupported combinations retain the standard slide.

## Teaching library and export choices

The manual subject and topic form includes **Browse animated teaching examples** for the owner pilot. Search the server-owned examples, preview in Class view, download a single editable PowerPoint, or use the example in the teaching focus. The last option fills the form, preserves existing focus text and asks before changing a populated subject or topic. Generation remains teacher initiated. An approved lesson takes precedence over the suggested model. No private lesson data is sent to the catalogue.

Download, Save to Drive and Save to Google Slides share the verified animation selection. Native click playback depends on the destination application. To avoid relying on converted timings, select **Use separate pages for each step**. The checkbox shows the exact new count and resets after selection changes. Each selected model then gets one initial page followed by one page per click. Unselected pages retain their original content. The server rejects stale revisions, incorrect totals, more than eight selected examples and step copies over 160 pages. An unverifiable step copy never uploads automatically.

To reproduce the subject packs run `node scripts/build-teaching-packs.cjs /tmp/animated.zip /tmp/pages.zip` with unused output names. The second archive is optional. Its short files contain up to eight examples and include an index of page ranges. Tests validate the generated files and a mock Google upload. Check actual converted playback before expanding the pilot.
