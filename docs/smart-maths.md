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

## Visual design in the slide editor

In the owner pilot, open a model's preview on its slide card. **Compare designs** shows the final state of each available design. Studio uses content-specific art when the data supports it. Paper uses a quieter heading and Classic retains the original treatment. Select a design, rehearse, then apply the selection for export. Choices belong to the current preview. Editing the source invalidates that preview. Layout changes keep the same number of clicks. The server builds the alternatives from the saved lesson and accepts only an available design name for each selected slide.

Computer parts, clocks, plotting, place value, supported food chains and input systems, word building, rhythm, timelines and shortcuts use editable shapes. Unsupported subject matter retains the verified original model. The guided library uses different arrangements for a question and response, parallel examples and longer explanations. An exact match is required to show a specific illustration. New compositions check cumulative text bounds and overlap before use. This check does not predict every font substitution or validate scientific content.

In Studio rhythm examples, reveal all four beats, then use **Play rhythm**. The browser synthesises a short clap for each sounding beat and highlights every beat including rests. Audio is local and is not included in exported files. Reduced motion keeps the click sequence and removes entrance motion.

Run `node scripts/benchmark-teaching.cjs /tmp/example.pptx --topics` to exercise the eight cross-subject examples across presets. The offline player build includes searchable visual thumbnails. Its first view is a teacher catalogue with final answers visible. Open the example and enter **Class view** before projecting.

### Classroom checks in the owner pilot

Open a teaching example or preview a model in the existing generator. Review the teacher guide and edit the question before projecting. Class view hides the guide. Check the class by hand or show the eight-digit code for /check-in.html. Explain the answer after reviewing responses. Use a fresh example to confirm understanding. A confidence response never counts as a correct answer.

Device checks require a single server process. One room per owner, five minutes, at most 100 votes. Codes and tab tokens reduce accidental duplication but cannot verify identity. Never use this for grading. Poll results live in memory. Editing a question clears the prior comparison. Nothing from the check changes a saved slide, a student record or a report. With fewer than three answers, gather more evidence. Below 60% model again, below 80% practise together, otherwise try a new example. These are suggestions. The teacher chooses the next activity.

Plan from class evidence uses a single recorded assessment and the matching roster. TeacherScope sync counts are labels only. Review the proposed focus before adding it. Student 360 can supply a separate editable skill prompt via copy and paste.

The offline player supports the pen, guides, question editing, hand counts and review. Live polls, simulation inputs and assessment access require the server. The grade selector adapts coaching, not the source example.

## Live classroom models

In the pilot, open **Interactive tools** in lesson planning, or use the **Interactive only** filter in the examples library and choose **Explore live**. Matched lesson cards and class previews can also open a board. A board marked **Practice example** starts with a related demonstration. Only an exact supported match starts from the slide values. Opening, drawing on, or resetting a board leaves the source deck unchanged.

- Drag a clock hand or edit the hour and minute. Moving the minute hand past 12 carries the hour. Try 3:45 plus 15 minutes. Use **Hide answer** before asking the class, then **Reveal**.
- Use **Step** or the right arrow for one change, **Play** to advance, **Challenge** for a task and **Check** for feedback. The pen draws over the diagram. Lock stops changes to the model.
- **Copy link** shares a snapshot of the model and its numeric controls. The public player at `/interactive.html` reads the URL fragment and does not require a login. Links exclude class names, lesson text, annotations, poll data and credentials. Anyone with a link can view the example.
- Keep **Link interactive models from slide titles** selected when exporting teaching slides. The underlined title opens an external browser board. Use separate reveal pages for Google Slides when the order matters. PowerPoint click animations and the editable browser board are independent.
- **Save to Google Sheets** creates a new file in the teacher's connected Drive. It uses the existing Drive connection. **Download workbook** creates an Excel file for local use or import. Only authenticated pilot teachers can use the server export routes. Edit the yellow cells on Explore. The link in B29 opens a snapshot of the current valid settings. Board edits do not write back to the spreadsheet.
- Spreadsheet models use formulas, validation and cell diagrams. Touch gestures, ink and playback run in the browser. Inspect the input and result cells when a spreadsheet viewer does not recalculate automatically.

Run `node --test tests/teaching-lab.test.js` for model, workbook, pilot access and deck link checks. Run `node scripts/build-teaching-player.cjs /tmp/lesson-player.html --portable` with a fresh path for the offline edition with embedded workbook templates. Drive saves and opening shared links require network access.

## Presenting with an overlay

In **Class view**, tap the underlined heading or **Explore live**. Use **Move left** or **Move right** to uncover the example. **Compact** hides the settings on larger screens. **Expand** fills the screen. **Back to slide** closes the model and retains the original reveal and pen marks. Changing slides starts the next example from the beginning. The board is an independent practice space and can start with different values from the explanation.

Build both portable files with `node scripts/build-slide-overlay.cjs /tmp/slide-output` in a new output directory. Open LessonScope-Live.html directly for a six-topic presentation without an extension. For Google Slides, extract LessonScope-Slides.zip, then use Chrome's Load unpacked option to select the folder containing manifest.json. Keep that folder in place. Reload Google Slides, start Slideshow and tap a linked heading. Control-click or Command-click keeps the normal link behaviour.

The extension runs locally in supported Google Slides presentation frames. Its script recognises only canonical LessonScope numeric model links. It has no background service, storage, analytics or remote code. It does not edit the deck. If Chrome extensions are unavailable or the slideshow uses an unsupported link format, use the ordinary link or LessonScope Class view.

## Teach live

Use **Teach live** on a generated lesson to present current slide edits, or select **Teach live** in **My lessons** to present the saved snapshot. Opening that snapshot does not call the resume endpoint, regenerate slides, create a new version or update the editor. Where a lesson only has a plan, **Teach live · Goals** projects the topic, learning outcome and success criteria. Teacher-only sections remain private. Protected assessments and projects are excluded.

Choose **Reveal** or the right arrow to advance. **Interact** opens a matching model and **Done** returns to the same step. For slides without a match, choose a model from **Interactive tools**. If the browser declines full screen, the player fills the tab. **Exit** returns to the launch point.

Use `node scripts/build-teach-live.cjs /tmp/Teach-live.html` with a fresh file path for a portable demonstration. Run `node --test tests/teach-live.test.js` for the saved lesson access and portable example tests.

### Practising and running a class

Open **My lessons → Try Teach live with a sample** for a three-slide rehearsal. The sample uses no credits, opens no device room and leaves saved lessons alone. In a real lesson, use **Guide** for a reminder. After the first check, the guide lives inside **Review**.

- Use **Draw** to mark a step with the pen or highlighter. **Done** restores normal slide taps. The most recent 60 marked steps keep up to 80 strokes each while presenting. Annotations are temporary. For text slides, resizing can move text relative to the ink.
- Start **Timer** for 30 seconds or 1, 2 or 5 minutes. **Done** keeps the countdown running across slides. Open **Timer** again to pause, resume or reset.
- **Ask class** uses a separate practice question where one is available. Otherwise it asks learners to rate their confidence. Enter hand counts or, in the authorised online pilot, open device voting. A check does not affect grades. Choose **Show next activity** for a suggested response.
- **Review** shows anonymous rounds, including repeat counts for the same question. Return to a round's original reveal or choose **Save summary** for a text download. Exit warns about unsaved rounds. Reloading or closing the browser discards the session.
- When text cannot fit at a readable size, **Read more** moves down the slide before revealing answers or moving on. This behaviour applies to Teach live only. It does not change exported files.
