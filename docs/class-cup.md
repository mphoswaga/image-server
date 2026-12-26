# Class Cup

Open /class-cup.html on localhost or HTTPS. From the repository root after npm ci,
run PORT=4341 node tests/e2e/server.js for a local server with temporary test data.
Run node --test tests/class-cup.test.js and npx playwright test class-cup.spec.js.
Set CUP_SHOTS=1 to take layout snapshots during the test.

## Guest round

Only nicknames, selection, target and each class’s latest completed mic and
practice results live in sessionStorage. Closing the tab can erase everything.
No account import or network calls. Practice is separate and never competitive.
Check mic shows relative RMS × 1000. Set the target above ordinary room noise.
The wick dims at target, goes out at twice target and recovers below 90%
of each threshold. Smoothing uses a 180 ms time constant and transitions
need 600 ms of stability. These are starting values for classroom testing,
not calibrated measurements or evidence of engagement. Hidden or unfocused time,
digital silence without signal, muted inputs and gaps over 300 ms earn nothing.
The clock continues. Leaving the page voids an unfinished round.

## Phase 2 — private weekly history

Offer signed-in teachers an explicit selection of guest nicknames and individual
results to import. Keep nicknames only. Define a teaching week in Asia/Ho_Chi_Minh
by default. Enforce one counted mic round per class and week, with explicit
penalty-free voids and no silent retries. Show missed classes as Not played.
Compare exact qualifying time, share ties, and limit prizes to comparable
rooms and equipment. Other comparisons are friendly. At 90 seconds the teacher
can approve a short game at the next ICT lesson actually taught. A skipped class or holiday does not consume the reward. Leaders choose from eligible
LessonScope games. No automatic announcement, sending, publishing or launch.

## Phase 3 — private invited Cups

An authenticated host owns a private Cup with expiring, revocable invites,
member removal and closure. Guests join with least access and explicitly
select, preview and submit a completed result and nickname. Never upload
on completion. Limit sharing to nickname, aggregate qualifying time, chamber
count and necessary comparable conditions. Exclude pupil identities, school,
audio, raw levels and live mic state. No public board. Before implementation
settle round deduplication, retention and deletion deadlines, ownership on
host departure, guest withdrawal and effects of closure or removal.
