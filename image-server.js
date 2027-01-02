const lessonLearning = require('./lesson-learning');
const assessmentCodeQuest = require('./assessment-codequest');
const assessmentDataTable = require('./assessment-data-table');
const dataStationTopic = require('./public/data-station-topic');
const activityTemplates = require('./activity-template-library');
require('dotenv').config();
const crypto = require('crypto');
const fs = require('fs');
const express = require('express');
const multer = require('multer');
const cookieParser = require('cookie-parser');
const path = require('path');
const { buildDeck, rebuildDeck, alternativeImage, findReusableImage, searchLibrary, getLibraryImage, listLibrary, addLibraryImages, libraryStats, getLibraryByTopic, recentLibraryImages, removeLibraryImage } = require('./generate');
const quota = require('./quota');
const { generateOneSlide } = require('./content');
const { extractText, extractPptxSlides, saveTemplate, listTemplates, getTemplate, renameTemplate, deleteTemplate, loadOriginalById, loadTemplate, loadOriginal, templatePromptText, TYPES } = require('./template');
const { TEMPLATE_PROMPT_LIMIT, generateLessonPlan, planToText, isAllowedBlankPlanSection } = require('./lesson-plan');
const { sequenceDetails, groupSectionsByLesson, assertLessonFields, combineOrderedLessons } = require('./lesson-sequence');
const { getTeachingModel, normalizeTeachingModelId, listTeachingModels } = require('./teaching-models');
const { fillDocx, fillXlsx } = require('./fill-template');
const { animateBuffer } = require('./animate-pptx');
const { addImages, fetchWikimediaImages } = require('./admin-images');
const { searchGifs, saveGif, giphyConfigured } = require('./giphy');
const { generateImage } = require('./ai-image');
const { parseFraction, detectLabelledDiagram } = require('./concept-diagram');
const { generateDiagram } = require('./svg-diagram');
const { generateStudyNotes, generateWorksheet, generateExitTicket, generateQuiz, generateHomework, generateActivities, generateGame } = require('./lesson-pack');
const { normalizeVideo, suggestVideos, thumbnailDataUrl } = require('./youtube');
const { studyNotesDocx, worksheetDocx, exitTicketDocx, quizDocx, homeworkDocx, activitiesDocx, lessonPackZip } = require('./docgen');
const unit = require('./unit');
const weekPlanner = require('./week-planner');
const { objectivesFromDeck, criteriaFromDeck } = require('./deck-fields');
const planningSource = require('./planning-source');
const games = require('./games');
const lessonDesign = require('./lesson-design');
const assignments = require('./assignments');
const { normalizeLessonPurpose, normalizeAssessmentOptions } = require('./assessment-draft');
const gradebook = require('./gradebook');
const { gradeAnswer } = require('./auto-grade');
const roster = require('./roster');
const rosterMerge = require('./roster-merge');
const studentAccount = require('./student-account');
const apikeys = require('./apikeys');
const oauth = require('./oauth');
const audit = require('./audit');
const webhooks = require('./webhooks');
const { DATA_DIR, writeJsonAtomic } = require('./storage');
const { cookieOptions, createRateLimiter, securityHeaders } = require('./security');
const { requireUploads, requirePresentationUpload, PRESENTATION_LIMITS } = require('./upload-security');
const observability = require('./observability');

const storedMathRepairs = games.repairStoredMathAnswers();
if (storedMathRepairs.questionsChanged) {
  console.warn(`Corrected ${storedMathRepairs.questionsChanged} deterministic math answer key(s) across ${storedMathRepairs.gamesChanged} saved game(s).`);
}

// Add transitions/animations; never let it break the download.
function safeAnimate(buffer, band) {
  if (process.env.POWERPOINT_ANIMATIONS === 'false') return buffer;
  try { return animateBuffer(buffer, band); }
  catch (err) { console.log('animation skipped:', err.message); return buffer; }
}
const { findByEmail, sessionSecret, signup, login, findOrCreateSocialUser, issueToken, verifyToken, getUserById, listUsers, deleteUser, userHasEducScopeIdentity, verifyPassword, listAllUserIds, requireAuth, requireAdmin, COOKIE_NAME, createPasswordResetToken, resetPasswordWithToken, listPasskeys, deletePasskey } = require('./auth');
const { sendEmail } = require('./email');
const webauthn = require('./webauthn');
const socialAuth = require('./social-auth');
const googleDrive = require('./google-drive');
const credits = require('./credits');
const billing = require('./billing');
const wallet = require('./wallet');
const educscope = require('./educscope');
const prices = require('./credit-prices');
const lessonAssistant = require('./lesson-assistant');
const releaseManager = require('./release-manager');
const planningFramework = require('./planning-framework');
const lessonWorkspaces = require('./lesson-workspaces');
const { newsletterSource, generateNewsletter } = require('./newsletter');
const practice = require('./practice');
const practiceLive = require('./practice-live');
const { createFishQuestLive } = require('./fishquest-live');
const { createColonyQuestMultiplayer } = require('./colonyquest-multiplayer-live');
const colonyQuestCore = require('./public/colonyquest-core');
const { runWithUser, usageSnapshot, usageSince, declareAction } = require('./ai-client');
const usage = require('./usage');
const jwt = require('jsonwebtoken');

const { MEDIA_DIR, mediaWriteDir, resolveMedia } = require('./media');
const PUBLIC_DIR = path.join(__dirname, 'public');
const mergedDuplicateRosters = rosterMerge.mergeExactDuplicateRosters();
for (const report of mergedDuplicateRosters) {
  console.info('Merged duplicate roster:', JSON.stringify(report));
}
const GAME_COOKIE = 'lc_game';
const JWT_SECRET = (() => {
  try { return require('fs').readFileSync(require('path').join(require('./storage').DATA_DIR, '.session-secret'), 'utf8').trim(); } catch { return process.env.JWT_SECRET || 'dev-secret'; }
})();

// Issue a student game/assignment session. `kind` is 'game' (default,
// unchanged) or 'assignment' — same cookie, same JWT infra. 30 days (matches
// the teacher's own session TTL) so a student is never timed out mid-task —
// a session was previously 8h, which silently expired students who kept a
// tab open across a school day or worked on a take-home assignment overnight.
function issueGameToken(payload, kind = 'game') {
  return jwt.sign({ type: kind, ...payload }, JWT_SECRET, { expiresIn: '30d' });
}

// Accepts either lc_game (student) or lc_token (teacher).
// Student path: sets req.gameSession = { studentId, name, gameId } for a game
// session, or { studentId, name, assignmentId } for an assignment session —
// only the relevant id is populated, so existing game routes' `gameId` checks
// are unaffected by assignment tokens (assignmentId is simply undefined there).
// Teacher path: sets req.userId (existing behaviour).
function requireGameAccess(req, res, next) {
  // A teacher may also have an old learner cookie from previewing another
  // game. Their signed-in teacher session must win, otherwise that stale
  // learner cookie makes a perfectly valid preview look like the wrong game.
  const teacherTok = req.cookies && req.cookies[COOKIE_NAME];
  if (teacherTok) {
    try {
      const p = verifyToken(teacherTok);
      if (p) { const user = getUserById(p); if (user && user.role !== 'student') { req.userId = p; req.user = user; return next(); } }
    } catch {}
  }
  const gameTok = req.cookies && req.cookies[GAME_COOKIE];
  if (gameTok) {
    try {
      const p = jwt.verify(gameTok, JWT_SECRET);
      // A stale scoped cookie must not override the learner's general account
      // when they open a different game after signing in with PIN or Google.
      if (p.type === 'game' && p.gameId === req.params.id) {
        req.gameSession = { studentId: p.studentId, gameId: p.gameId, name: p.name, rosterId: p.rosterId || null };
        return next();
      }
    } catch {}
  }
  // A learner who signed in through /start (including Google) has a general
  // student cookie rather than a game-specific one. Recover the scoped game
  // session here so direct game links work without asking for the PIN again.
  const student = optionalStudentSession(req);
  if (student && req.params && req.params.id) {
    const game = games.getGame(req.params.id);
    if (game) {
      const assignedRosterIds = games.getRosterIds(game);
      const match = assignedRosterIds.length ? studentInGameRosters(game, student.studentId) : null;
      if (assignedRosterIds.length && !match) return res.status(403).json({ error: 'This game is not assigned to your class.' });
      const recovered = {
        studentId: student.studentId,
        gameId: game.id,
        name: match ? match.student.name : student.name,
        rosterId: match ? match.rosterId : null,
      };
      req.gameSession = recovered;
      res.cookie(GAME_COOKIE, issueGameToken(recovered), cookieOptions(30 * 24 * 60 * 60 * 1000));
      return next();
    }
  }
  res.status(401).json({ error: 'Not authenticated.' });
}

// Assignment pages can recover from a missing assignment-scoped lc_game cookie
// by verifying the longer-lived student identity cookie and reissuing lc_game.
// Keep this separate from requireGameAccess so game routes still require a
// session scoped to the current game.
function requireAssignmentAccess(req, res, next) {
  // The owner may preview an assignment while an old learner cookie is still
  // present in the browser. Resolve the signed-in teacher first and authorise
  // ownership in the route before returning any questions.
  const teacherTok = req.cookies && req.cookies[COOKIE_NAME];
  if (teacherTok) {
    try {
      const p = verifyToken(teacherTok);
      if (p) { const user = getUserById(p); if (user && user.role !== 'student') { req.userId = p; req.user = user; return next(); } }
    } catch {}
  }
  const gameTok = req.cookies && req.cookies[GAME_COOKIE];
  if (gameTok) {
    try {
      const p = jwt.verify(gameTok, JWT_SECRET);
      // Ignore a cookie from another assignment. The general lc_student
      // identity below can safely issue a new assignment-scoped session.
      if (p.type === 'assignment' && p.assignmentId === req.params.id) {
        req.gameSession = { studentId: p.studentId, assignmentId: p.assignmentId, name: p.name };
        return next();
      }
    } catch {}
  }
  const student = optionalStudentSession(req);
  if (student) { req.studentSession = student; return next(); }
  res.status(401).json({ error: 'Not authenticated.' });
}

// General student identity — NOT scoped to one game/assignment, unlike
// lc_game above. Established once via /api/student/login (Student ID + PIN),
// then reused to browse "my work" and join new games/assignments by Room
// Code without re-entering credentials each time. Separate cookie so an
// active game/assignment session (lc_game) is never clobbered by browsing.
const STUDENT_COOKIE = 'lc_student';
function issueStudentToken(studentId, name) {
  return jwt.sign({ type: 'student', studentId, name }, JWT_SECRET, { expiresIn: '30d' });
}
function requireStudentAccess(req, res, next) {
  const tok = req.cookies && req.cookies[STUDENT_COOKIE];
  if (tok) {
    try {
      const p = jwt.verify(tok, JWT_SECRET);
      if (p.type === 'student') { req.studentSession = { studentId: p.studentId, name: p.name }; return next(); }
    } catch {}
  }
  res.status(401).json({ error: 'Not signed in.' });
}

function optionalStudentSession(req) {
  const tok = req.cookies && req.cookies[STUDENT_COOKIE];
  if (!tok) return null;
  try {
    const p = jwt.verify(tok, JWT_SECRET);
    return p.type === 'student' ? { studentId: p.studentId, name: p.name } : null;
  } catch {
    return null;
  }
}

function requirePracticeEnabled(req, res, next) {
  if (!practice.enabled()) return res.status(404).json({ error: 'LessonScope Practice is not enabled.' });
  next();
}

function assignmentStudentSession(req, res, a) {
  if (req.userId) return null;
  if (req.gameSession && req.gameSession.assignmentId === a.id) {
    const matched = assignmentStudentInCohort(a, req.gameSession.studentId);
    if (a.rosterId && !matched) return null;
    return { ...req.gameSession, name: matched ? matched.name : req.gameSession.name };
  }
  if (req.gameSession && req.gameSession.assignmentId && req.gameSession.assignmentId !== a.id) return null;

  const student = optionalStudentSession(req);
  if (!student || !student.studentId) return null;

  let displayName = student.name || student.studentId;
  if (a.rosterId) {
    const s = assignmentStudentInCohort(a, student.studentId);
    if (!s) return null;
    displayName = s.name;
  }

  const recovered = { studentId: student.studentId, assignmentId: a.id, name: displayName };
  res.cookie(GAME_COOKIE, issueGameToken(recovered, 'assignment'), cookieOptions(30 * 24 * 60 * 60 * 1000));
  return recovered;
}

function assignmentViewer(req, res, assignment) {
  const session = assignmentStudentSession(req, res, assignment);
  if (session) return { session, teacherPreview: false };
  if (req.userId === assignment.teacherId) return { session: null, teacherPreview: true };
  if (req.userId) res.status(403).json({ error: 'Not your assignment.' });
  else res.status(401).json({ code: 'ASSIGNMENT_REJOIN_REQUIRED', error: 'Join this assignment with the learner account assigned to it.' });
  return null;
}

function rejectUnpublishedAssessment(req, res, assignment) {
  if (assignments.deliveryState(assignment).mode === 'manual') {
    res.status(404).json({ error: 'This assessment is marked by your teacher.' });
    return true;
  }
  if (!assignment || assignment.type !== 'assessment' || assignment.status !== 'draft') return false;
  if (req.userId && req.userId === assignment.teacherId) return false;
  res.status(409).json({ code: 'assessment_not_published', error: 'Your teacher is still editing this test or project.' });
  return true;
}

const app = express();
app.disable('x-powered-by');
// Behind Railway's TLS-terminating proxy: honour X-Forwarded-Proto/For so
// req.protocol is 'https' (needed to build correct OAuth/passkey redirect
// URIs) and req.ip is the real client address for audit logs.
app.set('trust proxy', true);

// Isolate the invitation-only classroom preview from logins, pupil sessions and activity records.
app.use('/living-city-test', securityHeaders, require('./living-city-preview'));
const PORT = process.env.PORT || 4000;
// Multer stops at its boundary; allow one extra byte so validation accepts exactly 150 MB.
const presentationUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: PRESENTATION_LIMITS.maxBytes + 1, files: 1 } });
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } });

// Stripe webhook needs the raw body for signature verification, so its parser
// must run BEFORE express.json (which would otherwise consume the stream).
app.use('/api/billing/webhook', express.raw({ type: '*/*' }));
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());
app.use(require('./activity-log').middleware((req,res)=>{
  // New identity cookies cover PIN/password/passkey joins without reading submitted credentials.
  const cookies={};
  for(const line of [].concat(res.getHeader('set-cookie')||[])){
    const pair=String(line).split(';')[0],split=pair.indexOf('=');
    if(split>0)cookies[pair.slice(0,split)]=decodeURIComponent(pair.slice(split+1));
  }
  const studentActor=token=>{try{const p=jwt.verify(token,JWT_SECRET);return p.studentId?{id:p.studentId,name:p.name||p.studentId,role:'student'}:null;}catch{return null;}};
  const userActor=id=>{const user=id&&getUserById(id);return user?{id:user.id,name:user.name||user.email,email:user.email,role:user.role==='admin'?'admin':user.role==='student'?'student':'teacher'}:null;};
  for(const key of [STUDENT_COOKIE,GAME_COOKIE])if(cookies[key]){const actor=studentActor(cookies[key]);if(actor)return actor;}
  if(cookies[COOKIE_NAME]){const actor=userActor(verifyToken(cookies[COOKIE_NAME]));if(actor)return actor;}
  if(req.userId)return userActor(req.userId);
  const session=req.studentSession||req.gameSession;
  if(session?.studentId)return {id:session.studentId,name:session.name||session.studentId,role:'student'};
  for(const key of [STUDENT_COOKIE,GAME_COOKIE])if(req.cookies?.[key]){const actor=studentActor(req.cookies[key]);if(actor)return actor;}
  return req.cookies?.[COOKIE_NAME]?userActor(verifyToken(req.cookies[COOKIE_NAME])):null;
}));

app.use(securityHeaders);
require('./living-city/routes.cjs')(app,{requireAuth,roster,DATA_DIR,writeJsonAtomic});

// Only this standalone document may ask for a microphone.
app.get(['/class-cup.html', '/silent-ecosystem.html'], (req, res) => {
  res.set('Cache-Control', 'no-store, max-age=0');
  res.set('CDN-Cache-Control', 'no-store');
  res.set('Cloudflare-CDN-Cache-Control', 'no-store');
  res.setHeader('Permissions-Policy', 'camera=(), geolocation=(), microphone=(self)');
  res.sendFile(path.join(__dirname, 'public', 'class-cup.html'));
});

const authLimiter = createRateLimiter({ name: 'auth', windowMs: 15 * 60_000, max: Number(process.env.AUTH_RATE_LIMIT || 40) });
const joinLimiter = createRateLimiter({ name: 'student-join', windowMs: 5 * 60_000, max: Number(process.env.JOIN_RATE_LIMIT || 80) });
const checkpointLimiter = createRateLimiter({ name: 'practice-checkpoint', windowMs: 60_000, max: Number(process.env.CHECKPOINT_RATE_LIMIT || 300) });
const generationLimiter = createRateLimiter({ name: 'generation', windowMs: 5 * 60_000, max: Number(process.env.GENERATION_RATE_LIMIT || 40) });
const uploadLimiter = createRateLimiter({ name: 'upload', windowMs: 5 * 60_000, max: Number(process.env.UPLOAD_RATE_LIMIT || 30) });

app.use(['/api/signup', '/api/student/signup', '/api/login', '/api/password-reset/request', '/api/password-reset/confirm', '/api/webauthn/login/options', '/api/webauthn/login/verify'], authLimiter);
app.use(['/api/student/login', '/api/student/google/link', '/api/student/join-room', '/api/student/pin/reset-request', '/api/practice/live-sessions/:code/join', '/api/assignment/:id/enter', '/api/assignment/:id/pin/reset-request', '/api/game/:id/enter', '/api/game/:id/pin/reset-request'], joinLimiter);
app.use('/api/practice/live-sessions/:code/checkpoints', checkpointLimiter);
app.use(['/api/assistant', '/api/lesson-plan', '/api/pack', '/api/slide'], generationLimiter);
app.use(['/api/templates', '/api/planning-frameworks', '/api/units', '/api/planning-sources', '/api/source-materials', '/api/import', '/api/game/from-pptx', '/api/roster/preview'], uploadLimiter);

// Attribute every AI call in this request to the signed-in user (for cost
// tracking). Reads the auth cookie once; AsyncLocalStorage carries it through
// all the awaited generator calls. Unauthenticated requests → no owner.
app.use((req, res, next) => {
  let uid = null;
  try { const tok = req.cookies && req.cookies[COOKIE_NAME]; uid = (tok && verifyToken(tok)) || null; } catch {}
  runWithUser(uid, () => next());
});

// Runtime images (Unsplash/AI/materials) live on the persistent volume and are
// served first; committed starter images fall through to public/. Both map the
// same root-relative relpaths, so an image URL resolves from whichever has it.
require('./lessonscope-web-app').registerWebApp(app);
require('./fishquest-board-assets').registerFishBoardAssets(app);
require('./tomato-tag').registerPage(app);
const colonyPages = require('./colonyquest-assets').registerColonyAssets(app);
app.use(express.static(MEDIA_DIR));
app.get('/fishquest-client.js', (req, res) => {
  res.set('Cache-Control', 'no-store, max-age=0');
  res.sendFile(path.join(__dirname, 'public', 'fishquest-client.js'));
});
app.get('/colonyquest-core.js', (req, res) => {
  res.set('Cache-Control', 'no-store, max-age=0');
  res.set('CDN-Cache-Control', 'no-store');
  res.set('Cloudflare-CDN-Cache-Control', 'no-store');
  res.sendFile(path.join(__dirname, 'public', 'colonyquest-core.js'));
});
app.get('/colonyquest.js', (req, res) => {
  res.set('Cache-Control', 'no-store, max-age=0');
  res.set('CDN-Cache-Control', 'no-store');
  res.set('Cloudflare-CDN-Cache-Control', 'no-store');
  res.sendFile(path.join(__dirname, 'public', 'colonyquest.js'));
});
app.get(['/codequest-music.js', '/codequest.html', '/codequest.js', '/codequest.css', '/codequest-core.js', '/blockquest-input.js', '/blockquest-motion.js', '/blockquest-world.js', '/blockquest-world.css', '/blockquest-live.html', '/blockquest-live.js', '/blockquest-live.css', '/blockquest.html', '/blockquest.js', '/blockquest-core.js', '/blockquest-audio.js', '/blockquest.css', '/blockquest-neon.css', '/games-hub.js', '/colonyquest-live.js', '/games-welcome.js', '/moonquest.js', '/moonquest.css', '/moonquest-report.js', '/newsletters.html', '/newsletters.js', '/newsletters.css', '/family-newsletter.html', '/family-newsletter.js', '/family-newsletter.css', '/newsletter-checklist.js'], (req, res) => {
  res.set('Cache-Control', 'no-store, max-age=0');
  res.set('CDN-Cache-Control', 'no-store');
  res.set('Cloudflare-CDN-Cache-Control', 'no-store');
  res.sendFile(path.join(__dirname, 'public', path.basename(req.path)));
});
app.use(express.static(path.join(__dirname, 'public')));
app.use(observability.requestMiddleware);
require('./school-newsletter-routes').register(app, { requireAuth, upload, requireUploads, generationLimiter, uploadLimiter });

// Guided curriculum advice only. This endpoint cannot mutate plans, generate
// paid artefacts, or access student records. Any future action-taking tool must
// go through the existing reserve -> capture/release lifecycle instead.
app.post('/api/assistant/message', requireAuth, async (req, res) => {
  try {
    declareFree('lessonscope.assistant_advice');
    const reply = await lessonAssistant.answer({
      message: req.body && req.body.message,
      context: req.body && req.body.context,
      history: req.body && req.body.history,
    });
    res.json(reply);
  } catch (err) {
    console.error('LessonScope assistant failed:', err.message);
    res.status(400).json({ error: err.message || 'The assistant could not answer just now.' });
  }
});

app.post('/api/assistant/edit', requireAuth, async (req, res) => {
  try {
    declareFree('lessonscope.assistant_advice');
    const proposal = await lessonAssistant.proposeEdit({
      instruction: req.body && req.body.instruction,
      target: req.body && req.body.target,
      context: req.body && req.body.context,
    });
    res.json(proposal);
  } catch (err) {
    console.error('LessonScope assistant edit failed:', err.message);
    res.status(400).json({ error: err.message || 'The assistant could not prepare that edit.' });
  }
});

// Health check for the host (Railway): confirms the process booted and the
// port is bound. Must not depend on any API keys or external services.
// Which commit is actually serving this request.
//
// Pushed is not deployed. Work has sat unshipped here while it was looked for
// in the browser, and there was no way to tell from outside — so the running
// commit is now something you can read, and scripts/deployed.js compares it
// against local main.
//
// Railway sets RAILWAY_GIT_COMMIT_SHA on every build. The git fallback is for
// running locally, where the working tree is the answer.
const RUNNING_COMMIT = (() => {
  if (process.env.RAILWAY_GIT_COMMIT_SHA) return process.env.RAILWAY_GIT_COMMIT_SHA.slice(0, 40);
  try {
    return require('child_process').execSync('git rev-parse HEAD', { cwd: __dirname, encoding: 'utf8' }).trim();
  } catch { return 'unknown'; }
})();

app.get('/healthz', (req, res) => res.json({
  ok: true,
  uptime: process.uptime(),
  commit: RUNNING_COMMIT,
  commitShort: RUNNING_COMMIT.slice(0, 7),
  // Which optional integrations this instance can actually use. Whether a key
  // is present is not a secret, and without it "I cannot see the button" is a
  // guessing game between a stale browser cache and a missing variable.
  integrations: {
    gifs: giphyConfigured(),
    youtube: !!process.env.YOUTUBE_API_KEY,
    images: !!process.env.UNSPLASH_ACCESS_KEY,
  },
}));

app.get('/readyz', (req, res) => {
  const ready = observability.readiness();
  res.status(ready.ok ? 200 : 503).json({
    ...ready,
    commit: RUNNING_COMMIT,
    commitShort: RUNNING_COMMIT.slice(0, 7),
  });
});

// ── Auth ──────────────────────────────────────────────────────────────────
const setSession = (res, userId) => res.cookie(COOKIE_NAME, issueToken(userId), cookieOptions(30 * 24 * 60 * 60 * 1000));

function educscopeOnlyAuthEnabled() {
  return educscope.configured() && process.env.LESSONSCOPE_LOCAL_AUTH_ENABLED !== 'true';
}

function educscopeOnlyResponse(res) {
  return res.status(403).json({
    error: 'Use your EducScope account to sign in.',
    educscopeRequired: true,
    loginUrl: educscope.loginUrl(),
  });
}

const teacherAccess = require('./teacher-access');
const gameJoinPolicy = require('./game-join-policy');
app.get('/api/teacher-invite/:code', (req, res) => {
  try { res.json(teacherAccess.previewInvite(req.params.code)); }
  catch (err) { res.status(400).json({ error: err.message }); }
});
app.post('/api/teacher-access/claim', requireAuth, (req, res) => {
  try {
    teacherAccess.claimInvite(req.body?.code, req.user);
    res.json({ user: getUserById(req.userId) });
  } catch (err) { res.status(400).json({ error: err.message }); }
});
app.get('/api/admin/teacher-invites', requireAdmin, (req, res) => {
  res.json({ invites: teacherAccess.listInvites().map(i => ({ ...i, teacher: i.claimedBy ? getUserById(i.claimedBy) : null })) });
});
app.post('/api/admin/teacher-invites', requireAdmin, (req, res) => {
  try { res.json({ invite: teacherAccess.createInvite(req.body?.mode, req.userId) }); }
  catch (err) { res.status(400).json({ error: err.message }); }
});
app.delete('/api/admin/teacher-invites/:code', requireAdmin, (req, res) => {
  try { teacherAccess.revoke(req.params.code); res.json({ ok: true }); }
  catch (err) { res.status(400).json({ error: err.message }); }
});
app.post('/api/admin/teacher-invites/:code/upgrade', requireAdmin, (req, res) => {
  const invite = teacherAccess.listInvites().find(i => i.code === req.params.code);
  if (!invite?.claimedBy) return res.status(400).json({ error: 'The teacher must accept this invitation first.' });
  teacherAccess.upgrade(invite.claimedBy);
  res.json({ ok: true });
});
app.get('/api/admin/accounts', requireAdmin, (req, res) => {
  res.json({ users: listUsers().map(u => ({ ...u, pinFreeGames: gameJoinPolicy.enabled(u.id) })).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))) });
});
app.put('/api/admin/accounts/:id/game-joining', requireAdmin, (req, res) => {
  const teacher = getUserById(req.params.id);
  if (!teacher || teacher.role === 'student') return res.status(404).json({ error: 'Teacher not found.' });
  try { res.json({ pinFreeGames: gameJoinPolicy.set(teacher.id, req.body?.enabled, req.userId) }); }
  catch (err) { res.status(400).json({ error: err.message }); }
});
app.delete('/api/admin/accounts/:id', requireAdmin, (req, res) => {
  try {
    const user = deleteUser(req.params.id, req.userId);
    res.json({ ok: true, user });
  } catch (err) { res.status(400).json({ error: err.message }); }
});

app.post('/api/signup', async (req, res) => {
  if (educscopeOnlyAuthEnabled()) return educscopeOnlyResponse(res);
  try {
    const { email, password, name } = req.body || {};
    const user = await signup(email, password, name);
    setSession(res, user.id);
    res.json({ user });
  } catch (err) { res.status(400).json({ error: err.message }); }
});

// Students sign up from a game link — always the 'student' role.
app.post('/api/student/signup', async (req, res) => {
  try {
    const { email, password, name } = req.body || {};
    const user = await signup(email, password, name, 'student');
    setSession(res, user.id);
    res.json({ user });
  } catch (err) { res.status(400).json({ error: err.message }); }
});

app.post('/api/login', async (req, res) => {
  if (educscopeOnlyAuthEnabled()) return educscopeOnlyResponse(res);
  const { email, password } = req.body || {};
  const user = await login(email, password);
  if (!user) return res.status(401).json({ error: 'Incorrect email or password.' });
  setSession(res, user.id);
  res.json({ user });
});

app.get('/api/educscope/session', async (req, res) => {
  if (!educscope.configured()) {
    return res.json({ authenticated: false, loginUrl: educscope.loginUrl(), reason: 'educscope_not_configured' });
  }
  try {
    const account = await educscope.fetchAccount(req);
    if (!account.authenticated) {
      return res.json({ authenticated: false, loginUrl: account.loginUrl || educscope.loginUrl() });
    }
    const { profile } = account;
    const user = await findOrCreateSocialUser({
      provider: 'educscope',
      providerUserId: profile.userId,
      email: profile.email,
      name: profile.name,
      organizationId: profile.organizationId,
    });
    if (user.role === 'student') {
      res.clearCookie(COOKIE_NAME);
      return res.status(403).json({ authenticated: false, studentOnly: true, loginUrl: '/start', error: 'This is a student account. Please sign in at /start to join your class.' });
    }
    roster.assignOrganization(user.id, profile.organizationId);
    const correctedNames = roster.reconcileOrganizationStudentNames(profile.organizationId);
    correctedNames.forEach(item => assignments.renameAssessmentStudent(
      item.teacherId, item.rosterId, item.studentId, item.name));
    setSession(res, user.id);
    audit.log('educscope.session', {
      userId: user.id,
      email: user.email,
      educscopeUserId: profile.userId,
      organizationId: profile.organizationId,
      ip: req.ip,
    });
    res.json({ authenticated: true, loginUrl: account.loginUrl || educscope.loginUrl(), user });
  } catch (err) {
    console.error('EducScope session bridge failed:', err.message);
    res.status(502).json({ authenticated: false, loginUrl: educscope.loginUrl(), error: 'EducScope sign-in is not available right now.' });
  }
});

app.post('/api/educscope/token', async (req, res) => {
  if (!educscope.configured()) {
    return res.json({ authenticated: false, loginUrl: educscope.loginUrl(), reason: 'educscope_not_configured' });
  }
  try {
    const account = await educscope.verifyBridgeToken(req.body && req.body.token);
    if (!account.authenticated) {
      return res.status(401).json({ authenticated: false, loginUrl: account.loginUrl || educscope.loginUrl() });
    }
    const { profile } = account;
    const user = await findOrCreateSocialUser({
      provider: 'educscope',
      providerUserId: profile.userId,
      email: profile.email,
      name: profile.name,
      organizationId: profile.organizationId,
    });
    if (user.role === 'student') {
      res.clearCookie(COOKIE_NAME);
      return res.status(403).json({ authenticated: false, studentOnly: true, loginUrl: '/start', error: 'This is a student account. Please sign in at /start to join your class.' });
    }
    roster.assignOrganization(user.id, profile.organizationId);
    const correctedNames = roster.reconcileOrganizationStudentNames(profile.organizationId);
    correctedNames.forEach(item => assignments.renameAssessmentStudent(
      item.teacherId, item.rosterId, item.studentId, item.name));
    setSession(res, user.id);
    audit.log('educscope.token_session', {
      userId: user.id,
      email: user.email,
      educscopeUserId: profile.userId,
      organizationId: profile.organizationId,
      ip: req.ip,
    });
    res.json({ authenticated: true, loginUrl: account.loginUrl || educscope.loginUrl(), user });
  } catch (err) {
    console.error('EducScope token bridge failed:', err.message);
    res.status(502).json({ authenticated: false, loginUrl: educscope.loginUrl(), error: 'EducScope sign-in is not available right now.' });
  }
});

app.post('/api/logout', (req, res) => {
  res.clearCookie(COOKIE_NAME);
  // Also end the shared EducScope session — without this the session bridge
  // re-signs the teacher in on the very next page load ("sign out doesn't work").
  educscope.clearSharedSession(res);
  educscope.bust(req.userId);
  res.json({ ok: true });
});

// Always responds the same way whether or not the email has an account —
// otherwise this endpoint could be used to test which emails are registered.
app.post('/api/password-reset/request', async (req, res) => {
  if (educscopeOnlyAuthEnabled()) {
    return res.json({
      ok: true,
      message: 'EducScope manages password reset for the whole suite.',
      educscopeRequired: true,
      loginUrl: educscope.loginUrl(),
    });
  }
  const email = String(req.body && req.body.email || '').trim();
  if (!email) return res.status(400).json({ error: 'Enter your email address.' });
  try {
    const token = await createPasswordResetToken(email);
    if (token) {
      const base = `${req.protocol}://${req.get('host')}`;
      const link = `${base}/?resetToken=${encodeURIComponent(token)}`;
      await sendEmail({
        to: email, subject: 'Reset your LessonScope password',
        html: `<p>Click the link below to set a new password. This link expires in 1 hour.</p><p><a href="${link}">${link}</a></p><p>If you didn't request this, you can ignore this email.</p>`,
      });
    }
    res.json({ ok: true, message: 'If an account exists for that email, a reset link has been sent.' });
  } catch (err) {
    console.error('Password reset request failed:', err.message);
    res.status(500).json({ error: 'Could not send the reset email — try again shortly.' });
  }
});

app.post('/api/password-reset/confirm', async (req, res) => {
  if (educscopeOnlyAuthEnabled()) {
    return res.status(403).json({
      error: 'EducScope handles password reset for LessonScope.',
      educscopeRequired: true,
      loginUrl: educscope.loginUrl(),
    });
  }
  const { token, password } = req.body || {};
  try {
    await resetPasswordWithToken(token, password);
    res.json({ ok: true });
  } catch (err) { res.status(400).json({ error: err.message }); }
});

app.get('/api/me', requireAuth, async (req, res) => {
  // Suite-wide sign-out propagation: if this account signs in via EducScope
  // and the shared EducScope session has ended (signed out in another app),
  // end the local session too. EducScope being unreachable is NOT a sign-out —
  // fail open and keep the local session.
  if (educscope.configured() && userHasEducScopeIdentity(req.userId)) {
    try {
      const account = await educscope.fetchAccount(req);
      if (!account.authenticated) {
        res.clearCookie(COOKIE_NAME);
        educscope.clearSharedSession(res);
        educscope.bust(req.userId);
        return res.status(401).json({ error: 'Signed out of EducScope.', needLogin: true, loginUrl: account.loginUrl || educscope.loginUrl() });
      }
    } catch {}
  }
  res.json({ user: req.user, smartMathsPilot: require('./smart-routes').enabled(req) });
});

// ── Passkeys (WebAuthn) ──────────────────────────────────────────────────
// The app is reachable on more than one domain (a railway.app URL and a
// custom domain), and WebAuthn's rpID/origin must exactly match whichever
// domain actually served the page — so these are computed per-request
// rather than hardcoded to one domain.
const rpIDFor = req => req.hostname;
const originFor = req => `${req.protocol}://${req.get('host')}`;

// Teacher: list their own passkeys (never the public key itself, just what's
// needed to show "MacBook Touch ID · added 2 Jul" with a delete button).
app.get('/api/webauthn/passkeys', requireAuth, (req, res) => res.json({ passkeys: listPasskeys(req.userId) }));

app.delete('/api/webauthn/passkeys/:id', requireAuth, (req, res) => {
  const ok = deletePasskey(req.userId, req.params.id);
  if (!ok) return res.status(404).json({ error: 'Passkey not found.' });
  res.json({ ok: true });
});

// Add a passkey to the CURRENTLY signed-in teacher's account — requires
// being logged in already (via password), same as adding a second factor.
app.get('/api/webauthn/register/options', requireAuth, async (req, res) => {
  try {
    const options = await webauthn.getRegistrationOptions(req.userId, req.user.email, rpIDFor(req));
    res.json(options);
  } catch (err) { res.status(400).json({ error: err.message }); }
});

app.post('/api/webauthn/register/verify', requireAuth, async (req, res) => {
  try {
    const label = String((req.body && req.body.label) || 'Passkey').slice(0, 60);
    await webauthn.verifyRegistration(req.userId, req.body && req.body.response, rpIDFor(req), originFor(req), label);
    res.json({ ok: true });
  } catch (err) { res.status(400).json({ error: err.message }); }
});

// Sign in with a passkey — public, no prior auth. Discoverable/usernameless:
// the browser shows the teacher which of their passkeys to use, so no email
// needs to be typed first.
app.get('/api/webauthn/login/options', async (req, res) => {
  if (educscopeOnlyAuthEnabled()) return educscopeOnlyResponse(res);
  try {
    const { options, requestId } = await webauthn.getLoginOptions(rpIDFor(req));
    res.json({ options, requestId });
  } catch (err) { res.status(400).json({ error: err.message }); }
});

app.post('/api/webauthn/login/verify', async (req, res) => {
  if (educscopeOnlyAuthEnabled()) return educscopeOnlyResponse(res);
  try {
    const userId = await webauthn.verifyLogin(req.body && req.body.requestId, req.body && req.body.response, rpIDFor(req), originFor(req));
    setSession(res, userId);
    res.json({ user: getUserById(userId) });
  } catch (err) { res.status(400).json({ error: err.message }); }
});

// ── Social login (Sign in with Google / Microsoft) ─────────────────────────
// Which providers are configured (frontend shows only these buttons).
app.get('/api/auth/providers', (req, res) => {
  if (educscopeOnlyAuthEnabled()) return res.json({ providers: [] });
  res.json({ providers: socialAuth.enabledProviders() });
});

// Student accounts remain separate from teacher/EducScope accounts. Google is
// offered as an optional way into an existing Student ID account; the first
// sign-in is linked only after the learner proves the account's PIN.
app.get('/api/student/auth/providers', (req, res) => {
  const providers = socialAuth.enabledProviders().filter(provider => provider.id === 'google');
  res.json({ providers });
});

const OAUTH_STATE_COOKIE = 'lc_social_state';
const STUDENT_SOCIAL_LINK_COOKIE = 'lc_student_social_link';
const socialRedirectUri = (req, provider) => `${originFor(req)}/auth/${provider}/callback`;
function safeLocalReturn(value, fallback = '/start') {
  const candidate = String(value || '');
  if (!candidate.startsWith('/') || candidate.startsWith('//') || /[\\\r\n]/.test(candidate)) return fallback;
  try {
    const parsed = new URL(candidate, 'http://lessonscope.local');
    if (parsed.origin !== 'http://lessonscope.local') return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch { return fallback; }
}
function encodeSocialIntent(intent) {
  return Buffer.from(JSON.stringify(intent)).toString('base64url');
}
function decodeSocialIntent(value) {
  try {
    const parsed = JSON.parse(Buffer.from(String(value || ''), 'base64url').toString('utf8'));
    return parsed && parsed.provider && parsed.state ? parsed : null;
  } catch {
    const [provider, state] = String(value || '').split(':');
    return provider && state ? { provider, state, audience: 'teacher', returnTo: '/' } : null;
  }
}
function pendingStudentSocial(req) {
  const token = req.cookies && req.cookies[STUDENT_SOCIAL_LINK_COOKIE];
  if (!token) return null;
  try {
    const pending = jwt.verify(token, JWT_SECRET);
    return pending.type === 'student-social-link' ? pending : null;
  } catch { return null; }
}
const DRIVE_STATE_COOKIE = 'lc_drive_state';
const DRIVE_RETURN_COOKIE = 'lc_drive_return';
function publicOriginFor(req) {
  const configured = process.env.GOOGLE_REDIRECT_ORIGIN;
  if (configured) return String(configured).replace(/\/+$/, '');
  const host = String(req.get('host') || req.hostname || '').toLowerCase();
  if (host.includes('localhost') || host.startsWith('127.0.0.1') || host.startsWith('[::1]')) return originFor(req);
  return 'https://lesson.educscope.com';
}
const driveRedirectUri = req => `${publicOriginFor(req)}/integrations/google-drive/callback`;

// ── Google Drive export integration ────────────────────────────────────────
app.get('/api/google-drive/status', requireAuth, (req, res) => {
  res.json({
    configured: googleDrive.configured(),
    connected: googleDrive.configured() && googleDrive.connected(req.userId),
    connectUrl: '/integrations/google-drive/connect',
    redirectUri: driveRedirectUri(req),
  });
});

app.get('/integrations/google-drive/connect', requireAuth, (req, res) => {
  if (!googleDrive.configured()) return res.redirect('/?driveError=' + encodeURIComponent('Google Drive export is not configured yet.'));
  const state = googleDrive.randomState();
  res.cookie(DRIVE_STATE_COOKIE, state, cookieOptions(10 * 60 * 1000));
  const deckId = String(req.query.deckId || '').trim().slice(0, 96);
  const exportTarget = req.query.export === 'slides' ? 'slides' : req.query.export === 'drive' ? 'drive' : '';
  if (deckId && exportTarget) {
    res.cookie(DRIVE_RETURN_COOKIE, JSON.stringify({ deckId, exportTarget }), cookieOptions(10 * 60 * 1000));
  }
  res.redirect(googleDrive.buildAuthUrl({ redirectUri: driveRedirectUri(req), state }));
});

app.get('/integrations/google-drive/callback', requireAuth, async (req, res) => {
  const fail = msg => {
    res.clearCookie(DRIVE_STATE_COOKIE);
    res.clearCookie(DRIVE_RETURN_COOKIE);
    return res.redirect('/?driveError=' + encodeURIComponent(msg || 'Google Drive connection failed.'));
  };
  try {
    if (req.query.error) return fail('Google Drive connection was cancelled.');
    const cookie = req.cookies && req.cookies[DRIVE_STATE_COOKIE];
    res.clearCookie(DRIVE_STATE_COOKIE);
    if (!cookie || cookie !== req.query.state) return fail('Google Drive connection expired. Please try again.');
    if (!req.query.code) return fail('No authorization code returned from Google.');
    const tokens = await googleDrive.exchangeCode({ code: req.query.code, redirectUri: driveRedirectUri(req) });
    googleDrive.saveConnection(req.userId, tokens);
    audit.log('google_drive.connect', { userId: req.userId, ip: req.ip });
    let returnTo = '/?drive=connected';
    const rawReturn = req.cookies && req.cookies[DRIVE_RETURN_COOKIE];
    res.clearCookie(DRIVE_RETURN_COOKIE);
    try {
      const parsed = JSON.parse(rawReturn || '{}');
      if (parsed && parsed.deckId && (parsed.exportTarget === 'drive' || parsed.exportTarget === 'slides')) {
        returnTo += `&deckId=${encodeURIComponent(String(parsed.deckId))}&export=${encodeURIComponent(parsed.exportTarget)}`;
      }
    } catch {}
    res.redirect(returnTo);
  } catch (err) {
    console.error('Google Drive connect failed:', err.message);
    fail(err.message);
  }
});

app.post('/api/google-drive/disconnect', requireAuth, (req, res) => {
  const disconnected = googleDrive.deleteConnection(req.userId);
  if (disconnected) audit.log('google_drive.disconnect', { userId: req.userId, ip: req.ip });
  res.json({ ok: true, connected: false });
});

// Start sign-in: set a short-lived CSRF-state cookie and bounce to the provider.
app.get('/auth/:provider', (req, res) => {
  const provider = req.params.provider;
  const audience = req.query.student === '1' ? 'student' : 'teacher';
  if (audience === 'teacher' && educscopeOnlyAuthEnabled()) return res.redirect(educscope.loginUrl() || '/');
  const failurePath = audience === 'student' ? '/start?googleError=' : '/?authError=';
  if (audience === 'student' && provider !== 'google') return res.redirect(failurePath + encodeURIComponent('Students can use Google sign-in.'));
  if (!socialAuth.isEnabled(provider)) return res.redirect(failurePath + encodeURIComponent('That sign-in method is not available.'));
  const state = socialAuth.randomState();
  const returnTo = safeLocalReturn(req.query.next, audience === 'student' ? '/start' : '/');
  if (audience === 'student') res.clearCookie(STUDENT_SOCIAL_LINK_COOKIE);
  res.cookie(OAUTH_STATE_COOKIE, encodeSocialIntent({ provider, state, audience, returnTo }), cookieOptions(10 * 60 * 1000));
  res.redirect(socialAuth.buildAuthUrl(provider, { redirectUri: socialRedirectUri(req, provider), state }));
});

// Provider redirects back here with ?code&state. Verify state, exchange the
// code, find-or-create the teacher, set the session, and land them in the app.
app.get('/auth/:provider/callback', async (req, res) => {
  const provider = req.params.provider;
  const intent = decodeSocialIntent(req.cookies && req.cookies[OAUTH_STATE_COOKIE]);
  const studentIntent = intent && intent.audience === 'student';
  const fail = msg => {
    if (studentIntent) res.clearCookie(STUDENT_SOCIAL_LINK_COOKIE);
    return res.redirect((studentIntent ? '/start?googleError=' : '/?authError=') + encodeURIComponent(msg));
  };
  res.clearCookie(OAUTH_STATE_COOKIE);
  try {
    if (req.query.error) return fail(`${provider} sign-in was cancelled.`);
    if (!intent || intent.provider !== provider || intent.state !== req.query.state) return fail('Sign-in session expired — please try again.');
    if (!studentIntent && educscopeOnlyAuthEnabled()) return res.redirect(educscope.loginUrl() || '/');
    if (!socialAuth.isEnabled(provider)) return fail('That sign-in method is not available.');
    if (!req.query.code) return fail('No authorization code returned.');

    const profile = await socialAuth.fetchProfile(provider, { code: req.query.code, redirectUri: socialRedirectUri(req, provider) });
    if (studentIntent || require('./auth').isStudentAccount(profile)) {
      res.clearCookie(COOKIE_NAME);
      if (provider !== 'google' || !profile.emailVerified) return fail('Use a verified school Google account.');
      const linked = studentAccount.findByIdentity(provider, profile.providerUserId);
      if (linked) {
        const matches = roster.findStudentAcrossAllTeachers(linked.studentId);
        if (!matches.length) return fail('This Student ID is not in a current class. Ask your teacher for help.');
        const displayName = matches[0].name || linked.studentId;
        res.cookie(STUDENT_COOKIE, issueStudentToken(linked.studentId, displayName), cookieOptions(30 * 24 * 60 * 60 * 1000));
        res.clearCookie(STUDENT_SOCIAL_LINK_COOKIE);
        audit.log('student.social_login', { provider, studentId: linked.studentId, email: profile.email, ip: req.ip });
        return res.redirect((studentIntent ? safeLocalReturn(intent.returnTo) : '/start'));
      }
      const linkToken = jwt.sign({
        type: 'student-social-link', provider, providerUserId: profile.providerUserId,
        email: profile.email, name: profile.name, returnTo: (studentIntent ? safeLocalReturn(intent.returnTo) : '/start'),
      }, JWT_SECRET, { expiresIn: '10m' });
      res.cookie(STUDENT_SOCIAL_LINK_COOKIE, linkToken, cookieOptions(10 * 60 * 1000));
      const next = (studentIntent ? safeLocalReturn(intent.returnTo) : '/start');
      return res.redirect(`/start?google=link${next !== '/start' ? `&next=${encodeURIComponent(next)}` : ''}`);
    }
    const user = await findOrCreateSocialUser(profile);
    if (user.role === 'student') { res.clearCookie(COOKIE_NAME); return res.redirect('/start'); }
    setSession(res, user.id);
    audit.log('social.login', { provider, userId: user.id, email: user.email, ip: req.ip });
    res.redirect('/');
  } catch (err) {
    console.error('Social login failed:', err.message);
    fail(err.message || 'Sign-in failed. Please try again.');
  }
});

// ── Credits & billing (shared wallet across LessonScope + TeacherScope) ─────
// Enforcement is OFF unless BILLING_ENABLED=true, so turning this on is a
// deliberate switch — deploying the code changes nothing for live teachers.
const billingOn = () => process.env.BILLING_ENABLED === 'true';

// Credit lifecycle — every paid AI action is reserve → run → capture (success)
// or release (failure), routed through the EducScope wallet (wallet.js). The
// app never deducts credits directly; it only names an `action` and lets the
// wallet price/hold/settle it. A failed generation is always released, so it
// never costs a teacher a credit.

// The organization a teacher's credits belong to. In remote (production) mode
// this is the TRUSTED EducScope organization.id resolved server-side and stashed
// on the request by reserve(); in local/beta mode it falls back to the teacher's
// email (the identity the local wallet keys on).
function orgIdFallback(req) { return String(req.user.email || '').trim().toLowerCase(); }
function orgId(req) { return req._orgId || orgIdFallback(req); }

function optionalLocalAuth(req, _res, next) {
  try {
    const token = req.cookies && req.cookies[COOKIE_NAME];
    const uid = token && verifyToken(token);
    const user = uid && getUserById(uid);
    if (user) {
      req.userId = uid;
      req.user = user;
    }
  } catch {}
  next();
}

function requireCreditsPanelAccess(req, res, next) {
  if (educscope.configured()) return optionalLocalAuth(req, res, next);
  return requireAuth(req, res, next);
}

// A stable idempotency key so a retried request never reserves twice. A client
// may supply its own Idempotency-Key header (the UI will send a fresh one per
// click, so a network retry of that click dedupes). Otherwise we derive one:
// from an explicit `seed` when the caller has a natural per-attempt identity
// (e.g. deck+slide+regen-count), else from the user + action + request body.
function idemKey(req, action, seed) {
  const supplied = req.get('Idempotency-Key');
  if (supplied) return String(supplied).slice(0, 100);
  const basis = seed != null ? String(seed) : JSON.stringify(req.body || {});
  const h = crypto.createHash('sha256').update(`${req.userId}:${action}:${basis}`).digest('hex');
  return `${action}:${h.slice(0, 32)}`;
}

// Credits an action costs THIS request: nothing when billing is off or for
// admins (so live teachers stay free until EducScope flips billing on),
// otherwise the published price.
function costOf(req, action) { return (billingOn() && req.user.role !== 'admin') ? prices.priceFor(action) : 0; }

// Reserve before doing the work. Returns { reservation, block } — if `block` is
// set, the route should `res.status(402).json(block)` and do nothing else.
// opts.credits sets an explicit price (used by fair-use regeneration); omit it
// to use the published price. opts.idemSeed gives the reservation a natural
// per-attempt identity so intentional repeats stay distinct (see idemKey).
// Name a deliberately-free AI action, so the ai-client guard can tell "free on
// purpose" apart from "nobody thought about billing". Throws via assertKnown if
// the action isn't catalogued.
function declareFree(action) { declareAction(prices.assertKnown(action)); }

async function reserve(req, action, opts = {}) {
  // Record what this request is doing before any AI call happens, so an
  // undeclared call downstream is detectable (see ai-client assertDeclared).
  declareAction(prices.assertKnown(action));
  // Local free-trial grant is a local-wallet concept; no-op in remote mode.
  if (!educscope.configured() && req.user.role !== 'admin') credits.ensureFreeGrant(req.user.email);

  const amount = opts.credits != null
    ? ((billingOn() && req.user.role !== 'admin') ? Math.max(0, opts.credits) : 0)
    : costOf(req, action);

  // Nothing to charge (billing OFF, admin, or a free action) → skip the wallet
  // AND the EducScope session check entirely; generation proceeds freely. This
  // is what keeps a billing-OFF deploy completely non-blocking — the login /
  // session behaviour is still verifiable via the read-only Credits panel.
  if (amount === 0) return { reservation: null, block: null };

  // Paid action (billing on): resolve the TRUSTED EducScope org id server-side.
  // A teacher not signed into EducScope is prompted to log in.
  let organizationId, educscopeUserId = null;
  try {
    const ident = await educscope.resolveIdentity(req);
    if (ident.unauthenticated) {
      return { reservation: null, block: { error: 'Sign in to EducScope to keep generating.', needLogin: true, loginUrl: ident.loginUrl } };
    }
    organizationId = ident.local ? orgIdFallback(req) : ident.organizationId;
    educscopeUserId = ident.userId || null;
  } catch (e) {
    observability.recordFailure('wallet', { requestId: req.requestId, operation: 'identity', error: e.message });
    // Can't resolve the org: fail closed in remote mode, open in local/beta.
    if (wallet.failClosed()) return { reservation: null, block: { error: 'Credits are temporarily unavailable — please try again in a moment.', walletUnavailable: true } };
    organizationId = orgIdFallback(req);
  }
  req._orgId = organizationId;
  try {
    const reservation = await wallet.reserveCredits({
      organizationId, product: 'lessonscope', action,
      credits: amount, idempotencyKey: idemKey(req, action, opts.idemSeed),
      metadata: { userId: req.userId, educscopeUserId, email: req.user.email },
    });
    reservation._before = usageSnapshot();   // baseline to diff this action's AI usage against
    return { reservation, block: null };
  } catch (e) {
    if (e.needCredits) return { reservation: null, block: { error: 'You are out of credits. Top up to keep generating.', needCredits: true, balance: e.balance, action, cost: prices.priceFor(action) } };
    observability.recordFailure('wallet', { requestId: req.requestId, operation: 'reserve', error: e.message });
    // A wallet OUTAGE: fail open in local/beta, fail closed once the remote
    // EducScope wallet is live (never give paid AI away when the ledger is down).
    if (wallet.failClosed()) return { reservation: null, block: { error: 'Credits are temporarily unavailable — please try again in a moment.', walletUnavailable: true } };
    return { reservation: null, block: null };
  }
}

// Capture after the work succeeds — attaches the model/token/cost this action
// actually incurred and logs the full metadata record.
async function capture(req, reservation, action, resultRef) {
  if (!reservation) return;
  const u = usageSince(reservation._before) || {};
  const meta = {
    provider: 'openai',
    model: (u.models && u.models[0]) || null,
    inputTokens: u.promptTokens || 0,
    outputTokens: u.completionTokens || 0,
    estimatedCostCents: Math.round((u.costUSD || 0) * 100),
    resultRef: resultRef || null,
  };
  try { await wallet.captureReservation({ reservationId: reservation.reservationId, ...meta }); }
  catch (e) { observability.recordFailure('wallet', { requestId: req.requestId, operation: 'capture', error: e.message }); }
  educscope.bust(req.userId);   // balance changed → next read re-fetches from EducScope
  audit.log('credits.capture', {
    userId: req.userId, organizationId: orgId(req), product: 'lessonscope', action,
    reservationId: reservation.reservationId, credits: reservation.credits, ...meta, status: 'success',
  });
}

// Release when the work fails — the teacher keeps their credit.
async function release(req, reservation, action, reason) {
  if (!reservation) return;
  try { await wallet.releaseReservation({ reservationId: reservation.reservationId, reason: reason || 'failed' }); }
  catch (e) { observability.recordFailure('wallet', { requestId: req.requestId, operation: 'release', error: e.message }); }
  educscope.bust(req.userId);   // hold released → next read re-fetches from EducScope
  audit.log('credits.release', {
    userId: req.userId, organizationId: orgId(req), product: 'lessonscope', action,
    reservationId: reservation.reservationId, credits: reservation.credits,
    status: 'failed', errorReason: String(reason || '').slice(0, 300),
  });
}

// This teacher's balance + history (drives the Credits panel). In remote mode
// the balance is EducScope's wallet.available (resolved server-side from the
// shared session); a missing/expired EducScope session returns { needLogin }.
app.get('/api/credits', requireCreditsPanelAccess, async (req, res) => {
  const admin = req.user && req.user.role === 'admin';
  if (educscope.configured()) {
    try {
      const ident = await educscope.resolveIdentity(req, { fresh: true });
      if (ident.unauthenticated) return res.json({ needLogin: true, loginUrl: ident.loginUrl, billingEnabled: billingOn(), source: 'educscope' });
      return res.json({
        balance: admin ? null : ident.available,
        wallet: admin ? null : ident.wallet,
        subscription: admin ? null : ident.wallet?.subscription || null,
        included: admin ? null : ident.wallet?.included || null,
        purchased: admin ? null : ident.wallet?.purchased || null,
        unlimited: admin,
        billingEnabled: billingOn(),
        source: 'educscope',
        organizationId: ident.organizationId,
        accountUrl: process.env.EDUCSCOPE_ACCOUNT_URL || '',
        history: [],
      });
    } catch (e) {
      observability.recordFailure('wallet', { requestId: req.requestId, operation: 'balance', error: e.message });
      return res.json({ walletUnavailable: true, billingEnabled: billingOn(), source: 'educscope' });
    }
  }
  // Local/beta wallet (unchanged).
  if (!admin) credits.ensureFreeGrant(req.user.email);
  res.json({
    balance: admin ? null : credits.getBalance(req.user.email),
    unlimited: admin,
    billingEnabled: billingOn(),
    purchasable: billing.isConfigured(),
    freeCredits: credits.FREE_CREDITS,
    source: 'local',
    history: admin ? [] : credits.getHistory(req.user.email),
  });
});

// The credit price table (single source of truth) so the UI can show a cost
// badge next to each generation button. billingEnabled tells the UI whether
// those costs actually apply yet.
app.get('/api/credit-prices', requireCreditsPanelAccess, (req, res) => {
  res.json({
    ...prices.publicTable(),
    billingEnabled: billingOn(),
    unlimited: !!(req.user && req.user.role === 'admin'),
    // Where "top up" sends teachers. EducScope owns purchasing; until its wallet
    // is live this is a placeholder the local Credits page still backs up.
    accountUrl: process.env.EDUCSCOPE_ACCOUNT_URL || '',
  });
});

// Which packs are on sale (only when Stripe is configured).
app.get('/api/billing/packs', requireAuth, (req, res) => {
  res.json({ configured: billing.isConfigured(), enabled: billingOn(), currency: billing.CURRENCY, packs: billing.getPacks() });
});

// Start a hosted Stripe Checkout for a pack; returns the URL to redirect to.
app.post('/api/billing/checkout', requireAuth, async (req, res) => {
  if (!billing.isConfigured()) return res.status(400).json({ error: 'Payments are not set up yet.' });
  try {
    const origin = originFor(req);
    const url = await billing.createCheckoutSession({ packId: req.body && req.body.packId, email: req.user.email, successUrl: origin + '/', cancelUrl: origin + '/' });
    res.json({ url });
  } catch (err) { console.error('Checkout failed:', err.message); res.status(400).json({ error: err.message }); }
});

// Payment webhook — the source of truth for completed purchases. Verifies the
// signature, then credits the buyer (idempotent on the transaction reference).
app.post('/api/billing/webhook', (req, res) => {
  let event;
  try { event = billing.constructEvent(req.body, req.headers['x-signature']); }
  catch (err) { console.error('Webhook signature check failed:', err.message); return res.status(400).send(`Webhook Error: ${err.message}`); }
  try {
    if (event.type === 'checkout.session.completed') {
      const s = event.data.object;
      const email = (s.metadata && s.metadata.email) || (s.customer_details && s.customer_details.email) || '';
      const amount = parseInt((s.metadata && s.metadata.credits) || '0', 10);
      if (email && amount > 0) {
        const { credited, balance } = credits.grantOnce(event.id, email, amount, 'purchase');
        audit.log('credits.purchase', { email, amount, credited, balance, ref: s.id, via: 'webhook' });
      }
    }
    res.json({ received: true });
  } catch (err) { console.error('Webhook handling failed:', err.message); res.status(500).json({ error: 'handler failed' }); }
});

// Return-redirect balance check. When the processor supports server-side
// verification (some do), confirm + credit here too (idempotent); otherwise
// this just reports the current balance while the webhook does the crediting.
app.get('/api/billing/verify', requireAuth, async (req, res) => {
  const reference = req.query.reference;
  try {
    if (reference && typeof billing.verifyTransaction === 'function') {
      const t = await billing.verifyTransaction(String(reference));
      if (t.success && t.email && t.credits > 0) {
        const { credited, balance } = credits.grantOnce(t.reference, t.email, t.credits, 'purchase');
        if (credited) audit.log('credits.purchase', { email: t.email, amount: t.credits, balance, ref: t.reference, via: 'verify' });
      }
      return res.json({ status: t.success ? 'success' : 'pending', balance: credits.getBalance(req.user.email) });
    }
    res.json({ status: 'unknown', balance: credits.getBalance(req.user.email) });
  } catch (err) { console.error('Verify failed:', err.message); res.status(400).json({ error: err.message }); }
});

app.get('/api/config/apps', requireAuth, (req, res) => {
  res.json({
    teacherScopeUrl: process.env.TEACHERSCOPE_APP_URL || 'https://curriculum-comment-generator-production-801b.up.railway.app',
    // The picker hides its GIFs button without a key, rather than offering a
    // search that can only fail.
    gifs: giphyConfigured(),
  });
});

app.get('/api/presets', requireAuth, (req, res) => {
  const { PRESETS } = require('./slide-presets');
  res.json({ presets: PRESETS.map(p => ({ id: p.id, name: p.name, group: p.group, layout: p.layout, dark: p.dark, bg: p.bg, primary: p.primary, accent: p.accent, soft: p.soft, text: p.text, headingFont: p.headingFont || p.font, design: p.design || 'classic' })) });
});

app.get('/api/teaching-models', requireAuth, (req, res) => {
  res.json({ models: listTeachingModels(), defaultModelId: 'standard' });
});

// In-memory deck state so the editable preview can mutate before download.
// Snapshotted to DATA_DIR periodically so an in-progress deck survives a
// server restart/redeploy, not just the TTL below — a teacher mid-edit
// shouldn't have to regenerate (and re-spend AI calls) because we shipped
// a deploy while they were working.
const decks = new Map(); // id -> { subject, topic, grade, tone, focus, slides, images, createdAt }
const DECK_TTL = 6 * 60 * 60 * 1000; // 6 hours — covers a full teaching day of prep/interruptions
// Fair-use counter for plan rewrites. A plan is iterated on BEFORE any deck
// exists, so there is no deck to hang the count on — key it on the lesson the
// teacher is working on instead. Purged on the same schedule as decks.
const planRegens = new Map(); // `${userId}:${subject}:${topic}` -> { n, at }
const planRegenKey = (userId, subject, topic) => `${userId}:${String(subject).toLowerCase()}:${String(topic).toLowerCase()}`;
const DECKS_PATH = path.join(DATA_DIR, 'decks.json');

function loadDecks() {
  try {
    const raw = JSON.parse(fs.readFileSync(DECKS_PATH, 'utf8'));
    const now = Date.now();
    let restored = 0;
    for (const [id, d] of Object.entries(raw)) {
      const lastTouched = d && (Number(d.touchedAt) || Number(d.createdAt));
      if (d && lastTouched && now - lastTouched <= DECK_TTL) { decks.set(id, d); restored++; }
    }
    if (restored) console.log(`Restored ${restored} in-progress deck(s) from disk.`);
  } catch { /* no snapshot yet, or unreadable — start empty, same as before this change */ }
}
loadDecks();

function persistDecks() {
  try {
    writeJsonAtomic(DECKS_PATH, Object.fromEntries(decks));
    return true;
  } catch (e) {
    console.error('Deck snapshot failed:', e.message);
    return false;
  }
}

function purgeOldDecks() {
  const now = Date.now();
  let purged = false;
  for (const [id, d] of decks) if (now - (Number(d.touchedAt) || Number(d.createdAt)) > DECK_TTL) { decks.delete(id); purged = true; }
  for (const [k, v] of planRegens) if (now - v.at > DECK_TTL) planRegens.delete(k);
  if (purged) persistDecks();
}
setInterval(purgeOldDecks, 12 * 60 * 1000).unref();
// Snapshot regularly so a crash loses at most this window of edits, not
// the whole in-progress deck (every mutation site would be more precise
// but far more invasive — this covers the same ground with one call site).
setInterval(persistDecks, 30 * 1000).unref();

// Build a preview entry the frontend can render + edit.
function previewEntry(slide, image, presetId) {
  const preset = require('./slide-presets').getPreset(presetId);
  const showPicture = slide.visual?.type === 'diagram' || require('./primary-slide-design').wantsPicture(slide, preset);
  return {
    pictureMode: slide.pictureMode || 'auto',
    design: preset.design || 'classic',
    type: slide.type,
    modelStage: slide.modelStage || null,
    modelStageLabel: slide.modelStageLabel || null,
    modelLabel: slide.modelLabel || null,
    assessmentPhaseType: slide.assessmentPhaseType || null,
    assessmentPhaseIndex: Number.isInteger(slide.assessmentPhaseIndex) ? slide.assessmentPhaseIndex : null,
    assessmentProtected: !!slide.assessmentProtected || !!slide.assessmentPhaseType,
    title: slide.title,
    subtitle: slide.subtitle || null,
    bullets: slide.bullets || [],
    reveal: require('./classroom-visuals').revealText(slide),
    classroomVisual: preset.design==='primary'?require('./classroom-visuals').displayVisual(slide):null,
    example: slide.example || null,
    imageQuery: slide.imageQuery || null,
    image: showPicture && image?.relpath ? '/' + image.relpath : null,
    imageSource: image ? (image.source || 'library') : null,
    // an animated concept diagram replaces the photo for fraction slides
    fraction: parseFraction(slide.example) || parseFraction(slide.title) || parseFraction(slide.imageQuery) || null,
    // a step/cycle process diagram (any subject)
    visual: (slide.visual && (slide.visual.type === 'steps' || slide.visual.type === 'cycle') && Array.isArray(slide.visual.items) && slide.visual.items.length >= 2) ? slide.visual : null,
    youtube: slide.youtube || null,
    differentiation: slide.differentiation || null,
    shortcuts: (Array.isArray(slide.shortcuts) && slide.shortcuts.length) ? slide.shortcuts : null,
    table: slide.table || null,
    lessonReview: slide.lessonReview || null,
    alignment: slide.alignment || null,
    worked: (slide.worked && slide.worked.task && Array.isArray(slide.worked.steps) && slide.worked.steps.length) ? slide.worked : null,
    labelled: detectLabelledDiagram(`${slide.title || ''} ${slide.imageQuery || ''} ${slide.example || ''}`),
  };
}

function makeVideoSlide(video, sourceSlide = {}) {
  return {
    type: 'video',
    title: video.title || 'Lesson video',
    bullets: [],
    example: '',
    imageQuery: '',
    youtube: video,
    modelStage: sourceSlide.modelStage || null,
    modelStageLabel: sourceSlide.modelStageLabel || null,
    modelLabel: sourceSlide.modelLabel || null,
    assessmentPhaseType: sourceSlide.assessmentPhaseType || null,
    assessmentPhaseIndex: Number.isInteger(sourceSlide.assessmentPhaseIndex) ? sourceSlide.assessmentPhaseIndex : null,
    assessmentProtected: !!sourceSlide.assessmentProtected || !!sourceSlide.assessmentPhaseType,
    speakerNotes: `Teacher-reviewed video for: ${sourceSlide.title || 'this lesson slide'}`,
  };
}

function deckContextPayload(deck) {
  const assessment = normalizeAssessmentOptions(deck.assessmentOptions || {});
  const sequence = deck.lessonSequence && deck.lessonSequence.enabled ? deck.lessonSequence : null;
  return {
    subject: deck.subject || '',
    topic: deck.topic || '',
    grade: deck.grade || 'middle school',
    lessonSettings: deck.lessonSettings || null,
    slideCount: Number(deck.requestedSlideCount) || 5,
    tone: deck.tone || 'clear and engaging',
    focus: deck.focus || '',
    objectives: deck.objectives || '',
    teachingModelId: deck.teachingModelId || 'standard',
    lessonPurpose: deck.lessonPurpose || 'lesson',
    assessmentTotalMarks: assessment.totalMarks,
    assessmentStructure: assessment.structure,
    assessmentDeliveryMode: assessment.deliveryMode,
    assessmentBrief: assessment.brief,
    assessmentQuestionTypes: assessment.questionTypes,
    assessmentMcqCount: assessment.mcqCount,
    assessmentDraft: deck.assessmentDraft || null,
    assessmentPublishedId: deck.assessmentPublishedId || null,
    sequenceEnabled: !!sequence,
    sequenceLessonCount: sequence ? sequence.lessonCount : undefined,
    periodMinutes: sequence ? sequence.periodMinutes : undefined,
    lessonPlanText: deck.lessonPlanText || '',
    sourceMaterialText: deck.sourceMaterialText || '',
    sourceMaterialImages: Array.isArray(deck.sourceMaterialImages) ? deck.sourceMaterialImages : [],
    templateId: deck.templateId || null,
    planningFrameworkId: deck.planningFrameworkId || null,
    successCriteria: Array.isArray(deck.successCriteria) ? deck.successCriteria : [],
    resources: Array.isArray(deck.resources) ? deck.resources : [],
    unitId: deck.unitId || null,
    unitName: deck.unitName || '',
    lessonIndex: deck.lessonIndex == null ? null : deck.lessonIndex,
    weekNumber: deck.weekNumber == null ? null : deck.weekNumber,
    useWeekPlanner: !!deck.useWeekPlanner,
    weekPlannerId: deck.weekPlannerId || null,
    presetId: deck.presetId || null,
  };
}

function deckPreviewPayload(id, deck) {
  return {
    deckId: id,
    presetId: deck.presetId || 'ocean-classic',
    filename: deckFilename(deck),
    band: deck.band || null,
    slideCount: deck.slides.length,
    slideOverflow: require('./slide-overflow').summary(deck.slides),
    teachingModelId: deck.teachingModelId || null,
    lessonPurpose: deck.lessonPurpose || 'lesson',
    context: deckContextPayload(deck),
    sourceText: deck.lessonPlanText || deck.sourceText || '',
    slides: deck.slides.map((s, i) => ({
      ...previewEntry(s, deck.images[i], deck.presetId),
      assessmentProtected: deck.lessonPurpose === 'test' || !!s.assessmentProtected || !!s.assessmentPhaseType,
    })),
  };
}

app.get('/api/library', (req, res) => res.json(listLibrary()));

// Teacher-reviewed YouTube suggestions. Search is metadata-only: LessonScope
// never downloads or proxies a YouTube video.
app.get('/api/youtube/suggestions', requireAuth, async (req, res) => {
  try {
    // Search on what the slide actually teaches. The topic can be a themed
    // lesson name ("data-cafe") that means nothing on YouTube, whereas the
    // slide's own title and bullets name the real concepts.
    const deck = decks.get(String(req.query.deckId || ''));
    const slide = deck && deck.slides ? deck.slides[Number(req.query.index)] : null;
    const result = await suggestVideos({
      subject: clip(req.query.subject, LIMITS.subject),
      topic: clip(req.query.topic, LIMITS.topic),
      grade: clip(req.query.grade, 80),
      title: clip(slide && slide.title, 200),
      bullets: slide && Array.isArray(slide.bullets) ? slide.bullets.slice(0, 8).map(b => clip(b, 300)) : [],
      objectives: clip(deck && deck.objectives, LIMITS.objectives),
      limit: req.query.limit,
    });
    res.json(result);
  } catch (err) {
    console.error('YouTube suggestion failed:', err.message);
    res.status(502).json({ error: 'YouTube suggestions are temporarily unavailable.' });
  }
});

// ── Admin: grow the image library ─────────────────────────────────────────
app.get('/api/admin/stats', requireAdmin, (req, res) => res.json(libraryStats()));

app.get('/api/admin/operations', requireAdmin, (req, res) => {
  res.json({ operations: observability.snapshot(), readiness: observability.readiness(), commit: RUNNING_COMMIT });
});

// Browse images for a specific topic (admin only).
app.get('/api/admin/images', requireAdmin, (req, res) => {
  const { subject, topic } = req.query;
  if (!subject || !topic) return res.status(400).json({ error: 'subject and topic are required.' });
  const images = getLibraryByTopic(subject, topic).map(i => ({
    relpath: i.relpath, image: '/' + i.relpath,
    caption: i.caption || '', source: i.source || '', addedAt: i.addedAt || null,
  }));
  res.json({ images });
});

// Images added in the last N days (default 7), newest first.
app.get('/api/admin/images/recent', requireAdmin, (req, res) => {
  const days = Math.min(90, Math.max(1, parseInt(req.query.days) || 7));
  const images = recentLibraryImages(days).map(i => ({
    relpath: i.relpath, image: '/' + i.relpath,
    caption: i.caption || '', source: i.source || '', addedAt: i.addedAt,
    subject: i.subject, topic: i.topic,
  }));
  res.json({ images, days });
});

// Delete one image from the library and from disk.
app.delete('/api/admin/images', requireAdmin, (req, res) => {
  const { relpath } = req.body || {};
  if (!relpath || typeof relpath !== 'string' || relpath.includes('..') || relpath.startsWith('/')) {
    return res.status(400).json({ error: 'Invalid relpath.' });
  }
  const found = removeLibraryImage(relpath);
  if (!found) return res.status(404).json({ error: 'Image not found in library.' });
  // Remove the actual file wherever it lives (persistent volume or committed seed).
  const onDisk = resolveMedia(relpath);
  if (onDisk) { try { fs.unlinkSync(onDisk); } catch { /* already gone */ } }
  res.json({ ok: true });
});

// AI cost: totals, per-user (with emails), and per-model — so the admin can
// see what the app is costing and price it.
app.get('/api/admin/usage', requireAdmin, (req, res) => {
  const u = usage.summary();
  const byUser = Object.entries(u.byUser || {}).map(([uid, b]) => {
    const who = uid === 'system' ? { email: '(system / CLI)', name: 'System' } : (getUserById(uid) || {});
    return { userId: uid, email: who.email || uid, name: who.name || '', ...b };
  }).sort((a, b) => b.costUSD - a.costUSD);
  res.json({ totals: u.totals, byUser, byModel: u.byModel || {}, pricing: usage.PRICING, updatedAt: u.updatedAt });
});

// Application release history and protected code rollback. This restores only
// repository code; persistent teacher data and the Railway volume are never
// modified by these endpoints.
app.get('/api/admin/releases', requireAdmin, async (req, res) => {
  try { res.json({ releaseManager: await releaseManager.status() }); }
  catch (err) {
    console.error('Release history failed:', err.message);
    res.status(500).json({ error: 'Could not load release history.' });
  }
});

const rollbackAttempts = new Map();
app.post('/api/admin/rollback', requireAdmin, async (req, res) => {
  const now = Date.now();
  const attempts = (rollbackAttempts.get(req.userId) || []).filter(at => now - at < 15 * 60 * 1000);
  if (attempts.length >= 5) return res.status(429).json({ error: 'Too many rollback attempts. Try again in 15 minutes.' });
  try {
    const result = await releaseManager.rollback({
      targetSha: req.body && req.body.targetSha,
      verificationCode: req.body && req.body.verificationCode,
      requestedBy: req.user && req.user.email,
    });
    rollbackAttempts.delete(req.userId);
    audit.log('admin.code_rollback', {
      userId: req.userId,
      targetSha: result.target && result.target.sha,
      rollbackCommitSha: result.rollbackCommitSha || null,
      skipped: !!result.skipped,
      ip: req.ip,
    });
    res.json(result);
  } catch (err) {
    attempts.push(now);
    rollbackAttempts.set(req.userId, attempts);
    audit.log('admin.code_rollback_failed', { userId: req.userId, error: err.message, ip: req.ip });
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/admin/add-images', requireAdmin, async (req, res) => {
  declareFree('lessonscope.caption_image');
  const { subject, topic, count } = req.body || {};
  if (!subject || !topic) return res.status(400).json({ error: 'Subject and topic are required.' });
  try {
    const added = await addImages({ subject, topic, count });
    if (added.length) addLibraryImages(added);
    res.json({
      added: added.length,
      captioned: added.filter(a => a.caption).length,
      subject, topic,
      sample: added.slice(0, 3).map(a => ({ filename: a.filename, caption: a.caption })),
    });
  } catch (err) {
    console.error('Add images failed:', err.message);
    res.status(400).json({ error: err.message });
  }
});

// ── Lesson-plan template packs (save many; pick one per lesson) ────────────
const publicTemplate = t => ({ id: t.id, name: t.name, type: t.type, grade: t.grade || '', filename: t.filename, ext: t.ext, uploadedAt: t.uploadedAt, hasOriginal: !!t.hasOriginal });

app.get('/api/templates', requireAuth, (req, res) => {
  res.json({ templates: listTemplates(req.userId).map(publicTemplate), types: TYPES });
});

app.post('/api/templates', requireAuth, upload.single('file'), requireUploads('template'), async (req, res) => {
  try {
    let text, filename, buffer = null;
    if (req.file) {
      filename = req.file.originalname;
      buffer = req.file.buffer;
      text = await extractText(buffer, filename);
    } else if (req.body && req.body.text) {
      filename = 'pasted-template.txt';
      text = String(req.body.text);
    } else {
      return res.status(400).json({ error: 'Upload a file or paste template text.' });
    }
    // A week-tracker workbook is a different thing entirely: a living file with
    // a tab per week that we append lessons to, rather than a document whose
    // headings we mirror. Detect it here so the teacher just uploads their
    // lesson plan and the app works out which kind it is.
    if (buffer && /\.xlsx?$/i.test(filename || '')) {
      try {
        const installed = await weekPlanner.installPlanner(req.userId, buffer, filename, {
          name: req.body && req.body.name,
          grade: req.body && req.body.grade,
        });
        if (installed.ok) {
          return res.json({
            weekPlanner: {
              id: installed.id,
              name: installed.name,
              grade: installed.grade || '',
              filename,
              templateSheet: installed.templateSheet,
              weeks: installed.weeks,
              fieldCount: (installed.fields || []).length,
            },
          });
        }
      } catch (err) {
        console.error('Week-planner detection failed:', err.message);  // fall through to a normal template
      }
    }

    if (!text || !text.trim()) return res.status(400).json({ error: 'Could not read any text from that file.' });
    const rec = saveTemplate(req.userId, { name: req.body && req.body.name, type: req.body && req.body.type, grade: req.body && req.body.grade, filename, text, buffer });
    // Only the first TEMPLATE_PROMPT_LIMIT characters reach the generator. Say
    // so at upload: silently dropping the end of a long template means the
    // teacher's later sections quietly stop appearing and nothing explains why.
    const truncatedBy = Math.max(0, text.trim().length - TEMPLATE_PROMPT_LIMIT);
    res.json({
      template: publicTemplate(rec),
      ...(truncatedBy ? {
        warning: `This template is long, so only its first ${TEMPLATE_PROMPT_LIMIT.toLocaleString()} characters guide the lesson plan — about ${truncatedBy.toLocaleString()} characters at the end won't be used. Trim it to the sections you want mirrored for the best result.`,
      } : {}),
    });
  } catch (err) {
    console.error('Template upload failed:', err.message);
    res.status(400).json({ error: err.message });
  }
});

app.patch('/api/templates/:id', requireAuth, (req, res) => {
  const rec = renameTemplate(req.userId, req.params.id, { name: req.body && req.body.name, type: req.body && req.body.type, grade: req.body && req.body.grade });
  if (!rec) return res.status(404).json({ error: 'Template not found.' });
  res.json({ template: publicTemplate(rec) });
});

app.delete('/api/templates/:id', requireAuth, (req, res) => {
  const ok = deleteTemplate(req.userId, req.params.id);
  if (!ok) return res.status(404).json({ error: 'Template not found.' });
  res.json({ ok: true });
});

// ── Personal planning frameworks ──────────────────────────────────────────
// Frameworks shape pedagogy; templates shape the exported document and source
// materials provide lesson facts. Keeping these separate prevents a school
// rubric from being mistaken for either a blank form or textbook content.
const publicFramework = f => ({
  id: f.id, ownerType: 'personal', name: f.name, type: f.type,
  appliesTo: f.appliesTo, filename: f.filename, status: f.status,
  active: !!f.active, summary: f.summary || '', requirements: f.requirements || [],
  avoidances: f.avoidances || [], version: f.version || 1,
  versionCount: 1 + ((f.versions || []).length), createdAt: f.createdAt, updatedAt: f.updatedAt,
});

app.get('/api/planning-frameworks', requireAuth, (req, res) => {
  res.json({
    frameworks: planningFramework.list(req.userId).map(publicFramework),
    types: planningFramework.TYPES,
    appliesTo: planningFramework.APPLIES_TO,
    scope: 'personal',
  });
});

app.post('/api/planning-frameworks', requireAuth, upload.single('file'), requireUploads('template'), async (req, res) => {
  if (req.user.role === 'student') return res.status(403).json({ error: 'Teacher account required.' });
  try {
    if (!req.file) return res.status(400).json({ error: 'Choose a framework file.' });
    declareFree('lessonscope.parse_planning_framework');
    const filename = req.file.originalname || 'planning-framework';
    const text = String(await extractText(req.file.buffer, filename) || '').trim();
    if (!text) return res.status(400).json({ error: 'Could not read any text from that file.' });
    const draft = await planningFramework.analyze(text);
    const rec = planningFramework.create(req.userId, {
      name: req.body && req.body.name,
      type: req.body && req.body.type,
      appliesTo: req.body && req.body.appliesTo,
      filename, sourceText: text, buffer: req.file.buffer, draft,
    });
    audit.log('planning_framework.created', { userId: req.userId, frameworkId: rec.id, type: rec.type });
    res.json({ framework: publicFramework(rec), needsReview: true });
  } catch (err) {
    console.error('Planning framework upload failed:', err.message);
    res.status(400).json({ error: err.message });
  }
});

app.patch('/api/planning-frameworks/:id', requireAuth, (req, res) => {
  try {
    const rec = planningFramework.update(req.userId, req.params.id, req.body || {});
    if (!rec) return res.status(404).json({ error: 'Planning framework not found.' });
    audit.log('planning_framework.updated', { userId: req.userId, frameworkId: rec.id, active: rec.active, version: rec.version });
    res.json({ framework: publicFramework(rec) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/planning-frameworks/:id', requireAuth, (req, res) => {
  const ok = planningFramework.remove(req.userId, req.params.id);
  if (!ok) return res.status(404).json({ error: 'Planning framework not found.' });
  audit.log('planning_framework.deleted', { userId: req.userId, frameworkId: req.params.id });
  res.json({ ok: true });
});

// ── Week-tracker lesson plan ───────────────────────────────────────────────
// The teacher's living workbook: a tab per week, a column per lesson. Uploaded
// through /api/templates (detected there), appended to as lessons are
// generated, and downloadable at any point with every week to date.
app.get('/api/week-planner', requireAuth, async (req, res) => {
  const planners = weekPlanner.listPlanners(req.userId);
  const activeId = weekPlanner.activePlannerId(req.userId);
  const present = weekPlanner.hasPlanner(req.userId);
  let meta = weekPlanner.readPlannerMeta(req.userId);
  // Workbooks installed before the app recorded how many lessons a week holds
  // have no shape in their meta. Read it back off the workbook once, so those
  // teachers get the lesson selector without re-uploading.
  if (present && meta && !meta.shape) {
    try { meta = { ...meta, ...(await weekPlanner.refreshMeta(req.userId)) }; } catch {}
  }
  res.json({ present, activeId, planners, ...(meta || {}) });
});

app.post('/api/week-planner/:id/select', requireAuth, async (req, res) => {
  const planner = weekPlanner.selectPlanner(req.userId, req.params.id);
  if (!planner) return res.status(404).json({ error: 'Lesson-plan template not found.' });
  let meta = weekPlanner.readPlannerMeta(req.userId, planner.id);
  if (meta && !meta.shape) {
    try { meta = { ...meta, ...(await weekPlanner.refreshMeta(req.userId, planner.id)) }; } catch {}
  }
  res.json({ ok: true, planner: meta });
});

app.patch('/api/week-planner/:id', requireAuth, (req, res) => {
  const planner = weekPlanner.updatePlanner(req.userId, req.params.id, {
    name: req.body && req.body.name,
    grade: req.body && req.body.grade,
  });
  if (!planner) return res.status(404).json({ error: 'Lesson-plan template not found.' });
  res.json({ planner });
});

app.get('/api/week-planner/download', requireAuth, async (req, res) => {
  const id = req.query && req.query.id;
  const buffer = await weekPlanner.plannerBuffer(req.userId, id);
  if (!buffer) return res.status(404).json({ error: 'No week-by-week lesson plan uploaded yet.' });
  const meta = weekPlanner.readPlannerMeta(req.userId, id) || {};
  const name = String(meta.filename || 'lesson-plan.xlsx').replace(/[^a-z0-9.\-_ ]/gi, '_');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
  res.send(buffer);
});

app.delete('/api/week-planner', requireAuth, (req, res) => {
  if (!weekPlanner.hasPlanner(req.userId)) return res.status(404).json({ error: 'Nothing to remove.' });
  weekPlanner.deletePlanner(req.userId);
  res.json({ ok: true });
});

app.delete('/api/week-planner/:id', requireAuth, (req, res) => {
  if (!weekPlanner.deletePlanner(req.userId, req.params.id)) return res.status(404).json({ error: 'Lesson-plan template not found.' });
  res.json({ ok: true, activeId: weekPlanner.activePlannerId(req.userId) });
});

// Download the lesson plan filled into the ORIGINAL template (exact layout).
app.post('/api/lesson-plan/download', requireAuth, async (req, res) => {
  let sections = (req.body && req.body.sections) || [];
  const templateId = req.body && req.body.templateId;

  // No plan on screen but a deck in hand — which is exactly where a teacher who
  // started from their slides ends up. The deck already carries the lesson:
  // titles, the points taught, examples, vocabulary and speaker notes. Write the
  // plan from that rather than telling them to go back and make one.
  let generatedFromDeck = null;
  // Set when the plan could not be shaped to the teacher's own form. The body
  // of this route is a file, so it travels as a header the client reads.
  let planWarning = null;
  if (!sections.length && req.body && req.body.deckId) {
    const deck = decks.get(String(req.body.deckId));
    if (!deck) return res.status(404).json({ error: 'That lesson has expired — generate it again.' });
    const source = deckAsPlanSource(deck);
    if (!source.trim()) return res.status(400).json({ error: 'These slides have no text to build a plan from.' });

    const deckObjectives = String(deck.objectives || '').trim() || objectivesFromDeck(deck);
    if (!deckObjectives) return res.status(400).json({ error: 'No learning objectives were found in these slides. Add the learning objectives in Start from your slides, then generate the lesson plan.' });
    const { reservation, block } = await reserve(req, 'lessonscope.generate_lesson_plan');
    if (block) return res.status(402).json(block);
    try {
      const tpl = (templateId && getTemplate(req.userId, templateId)) || loadTemplate(req.userId);
      let outline = null, plannerText = '';
      let plannerUnreadable = false;
      if (!tpl) {
        // Swallowing this produced a plan in a shape the teacher never asked
        // for — generic headings instead of their workbook's rows — with
        // nothing to explain it. They still get a plan for their credit, but
        // the response says the format could not be matched.
        try {
          const wb = await weekPlanner.loadPlanner(req.userId);
          if (wb) { outline = weekPlanner.fieldOutline(wb); plannerText = weekPlanner.templateTextFromWorkbook(wb); }
        } catch (err) {
          plannerUnreadable = weekPlanner.hasPlanner(req.userId);
          console.error('Week planner could not be read for the plan prompt:', err.message);
        }
      }
      const storedAssessmentOptions = normalizeAssessmentOptions(deck.assessmentOptions || {});
      const plan = await generateLessonPlan({
        subject: String(deck.subject || '').toLowerCase(),
        topic: String(deck.topic || '').toLowerCase(),
        grade: deck.grade, tone: deck.tone,
        // The deck IS the lesson, so it grounds the plan. Real objectives are
        // kept separate from the supporting slide content.
        objectives: deckObjectives,
        successCriteria: criteriaFromDeck(deck).split('\n').filter(Boolean),
        templateText: tpl ? templatePromptText(req.userId, tpl) : plannerText,
        sourceMaterialText: source,
        lessonSettings: deck.lessonSettings || null,
        teachingModel: deck.teachingModelId,
        lessonPurpose: deck.lessonPurpose,
        assessmentTotalMarks: storedAssessmentOptions.totalMarks,
        assessmentStructure: storedAssessmentOptions.structure,
        assessmentDeliveryMode: storedAssessmentOptions.deliveryMode,
        assessmentBrief: storedAssessmentOptions.brief,
        assessmentQuestionTypes: storedAssessmentOptions.questionTypes,
        assessmentMcqCount: storedAssessmentOptions.mcqCount,
        sequence: deck.lessonSequence || null,
        structuredSequence: !!(outline && deck.lessonSequence && deck.lessonSequence.enabled),
      });
      sections = outline
        ? ((deck.lessonSequence && deck.lessonSequence.enabled) ? orderSequenceSectionsByOutline : orderSectionsByOutline)(plan.sections, outline, {
            objectives: String(deck.objectives || '').trim() || objectivesFromDeck(deck),
            successCriteria: plan.successCriteria,
            subject: deck.subject, topic: deck.topic,
          }, deck.lessonSequence)
        : plan.sections;
      await capture(req, reservation, 'lessonscope.generate_lesson_plan', `${deck.subject}-${deck.topic}`);
      generatedFromDeck = true;
      if (plannerUnreadable) planWarning = 'Your week-by-week plan could not be read, so this plan uses a standard structure rather than your own fields.';
    } catch (err) {
      await release(req, reservation, 'lessonscope.generate_lesson_plan', err.message);
      console.error('Plan-from-deck failed:', err.message);
      return res.status(400).json({ error: err.message });
    }
  }

  if (!sections.length) return res.status(400).json({ error: 'No lesson plan to download.' });
  const orig = templateId ? loadOriginalById(req.userId, templateId) : loadOriginal(req.userId);
  if (!orig) {
    // A teacher on the week-by-week workbook has no single-document template to
    // fill — their plan IS the workbook. File THIS lesson into it first: asking
    // for the plan at the review stage should hand back a workbook containing
    // the plan on screen, not the empty file they uploaded. Filing is keyed on
    // week + topic, so doing it here and again when the slides are generated
    // updates the same column instead of leaving a duplicate.
    if (weekPlanner.hasPlanner(req.userId)) {
      // When the plan came from a deck, the deck is the source of truth for what
      // the lesson is — req.body carries only what the page happened to know.
      const deck = req.body && req.body.deckId ? decks.get(String(req.body.deckId)) : null;
      await addLessonToWeekPlanner(req, {
        subject: clip((deck && deck.subject) || req.body.subject, LIMITS.subject),
        topic: clip((deck && deck.topic) || req.body.topic, LIMITS.topic),
        objectives: clip((deck && deck.objectives) || req.body.objectives || (deck && objectivesFromDeck(deck)), LIMITS.objectives),
        successCriteria: (Array.isArray(req.body.successCriteria) && req.body.successCriteria.length)
          ? req.body.successCriteria
          : (deck ? criteriaFromDeck(deck).split('\n').filter(Boolean) : []),
        lessonPlan: { sections },
        slides: (deck && deck.slides) || [],
        sequence: (deck && deck.lessonSequence) || lessonSequenceFromBody(req.body),
      });
      let plannerBuf = null;
      try {
        plannerBuf = await weekPlanner.plannerBuffer(req.userId);
      } catch (err) {
        // Distinguished from "nothing uploaded": telling someone to re-upload
        // a template they can see in the app is worse than saying nothing.
        console.error('Week planner could not be read for download:', err.message);
        return res.status(500).json({
          error: 'Your week-by-week plan is stored but could not be opened. Re-upload it to repair the file — your lessons so far are in the copy you last downloaded.',
        });
      }
      if (plannerBuf) {
        const meta = weekPlanner.readPlannerMeta(req.userId) || {};
        const name = String(meta.filename || 'lesson-plan.xlsx').replace(/[^a-z0-9.\-_ ]/gi, '_');
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
        if (planWarning) res.setHeader('X-Plan-Warning', planWarning);
        return res.send(plannerBuf);
      }
    }
    return res.status(400).json({ error: 'No original template file is stored. Please re-upload your template — the app now keeps the original so it can fill it.' });
  }
  try {
    let out, mime, name;
    const base = orig.filename.replace(/\.[^.]+$/, '');
    if (orig.ext === '.docx') {
      out = fillDocx(orig.buffer, sections);
      mime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
      name = `${base} (lesson plan).docx`;
    } else if (orig.ext === '.xlsx' || orig.ext === '.xls') {
      out = fillXlsx(orig.buffer, sections);
      mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      name = `${base} (lesson plan).xlsx`;
    } else {
      return res.status(400).json({ error: `Exact-template download supports Word (.docx) and Excel (.xlsx). Your template is "${orig.ext}", which can't be refilled in place.` });
    }
    console.log(`Lesson plan filled ${out.filled}/${out.total} sections into ${orig.filename}`);
    // Nothing matched: the file would come back byte-for-byte as uploaded, which
    // reads as the app ignoring the lesson. Say so instead of shipping it — the
    // plan itself is safe on screen, and a Word download still gets them their
    // lesson while they sort the template out.
    if (!out.filled) {
      return res.status(422).json({
        error: `None of the headings in "${orig.filename}" matched this lesson plan, so nothing could be filled in. `
          + `The plan uses: ${sections.slice(0, 6).map(s => s.heading).filter(Boolean).join(', ')}. `
          + `Rename your template's headings to match, or re-upload the template and rewrite the plan so it follows your form.`,
        filled: 0,
        total: out.total,
        skipped: out.skipped,
      });
    }
    res.setHeader('Content-Type', mime);
    res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
    res.setHeader('X-Sections-Filled', `${out.filled}/${out.total}`);
    if (planWarning) res.setHeader('X-Plan-Warning', planWarning);
    res.send(out.buffer);
  } catch (err) {
    console.error('Lesson plan download failed:', err.message);
    res.status(400).json({ error: 'Could not fill the template: ' + err.message });
  }
});

// ── Scheme of work / unit management ──────────────────────────────────────
// Upload a scheme of work → LLM parses it into a structured unit.
// The unit is then available as context for lesson plans and decks.

app.post('/api/units', requireAuth, upload.single('file'), requireUploads('template'), async (req, res) => {
  declareFree('lessonscope.parse_unit');
  try {
    let text, filename;
    if (req.file) {
      filename = req.file.originalname;
      text = await extractText(req.file.buffer, filename);
    } else if (req.body && req.body.text) {
      filename = 'pasted-scheme.txt';
      text = String(req.body.text);
    } else {
      return res.status(400).json({ error: 'Upload a scheme of work file or paste text.' });
    }
    if (!text || !text.trim()) return res.status(400).json({ error: 'Could not read any text from that file.' });
    const parsed = await unit.parseUnit(text);
    const rec = await unit.saveUnit(req.userId, parsed, filename);
    res.json({ unit: { id: rec.id, name: rec.name, subject: rec.subject, grade: rec.grade, lessonCount: rec.lessons.length, createdAt: rec.createdAt } });
  } catch (err) {
    console.error('Unit parse failed:', err.message);
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/units', requireAuth, (req, res) => {
  res.json({ units: unit.listUnits(req.userId) });
});

app.get('/api/units/:id', requireAuth, (req, res) => {
  const u = unit.getUnit(req.userId, req.params.id);
  if (!u) return res.status(404).json({ error: 'Unit not found.' });
  res.json({ unit: u });
});

app.delete('/api/units/:id', requireAuth, (req, res) => {
  unit.deleteUnit(req.userId, req.params.id);
  res.json({ ok: true });
});

// ── Planning sources (pacing guides / year plans / weekly plans) ─────────────
app.post('/api/planning-sources', requireAuth, upload.single('file'), requireUploads('planning'), async (req, res) => {
  declareFree('lessonscope.parse_pacing_guide');
  if (!req.file) return res.status(400).json({ error: 'Upload an Excel file (.xlsx).' });
  const { originalname, buffer } = req.file;
  const ext = path.extname(originalname).toLowerCase();
  if (ext !== '.xlsx' && ext !== '.xls') return res.status(400).json({ error: 'Only Excel files (.xlsx / .xls) are supported for planning sources.' });
  try {
    const { items, gradesFound, subject, extractionMode, warnings } = await planningSource.parseExcelSourceWithAi(buffer, originalname);
    if (!items.length) return res.status(400).json({ error: 'No weekly data could be extracted. Check that your file has weekly/unit planning information or try a clearer export from Excel.' });
    const rec = await planningSource.savePlanningSource(req.userId, { fileName: originalname, items, gradesFound, subject, sourceType: req.body.sourceType || 'pacing_guide' });
    res.json({ source: { id: rec.id, fileName: rec.fileName, sourceType: rec.sourceType, subject: rec.subject, gradesFound: rec.gradesFound, uploadedAt: rec.uploadedAt, itemCount: items.length, extractionMode, warnings: warnings || [] } });
  } catch (err) {
    console.error('Planning source parse failed:', err.message);
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/planning-sources', requireAuth, (req, res) => {
  res.json({ sources: planningSource.listPlanningSources(req.userId) });
});

app.get('/api/planning-sources/:id', requireAuth, (req, res) => {
  const src = planningSource.getPlanningSource(req.userId, req.params.id);
  if (!src) return res.status(404).json({ error: 'Not found.' });
  // Return without the full items array (can be large)
  const { items: _, ...meta } = src;
  res.json({ source: { ...meta, itemCount: (src.items || []).length } });
});

app.get('/api/planning-sources/:id/items', requireAuth, (req, res) => {
  const { grade, week } = req.query;
  const items = planningSource.queryItems(req.userId, req.params.id, { grade, week });
  // Also return list of all available weeks for this source+grade (for carousel)
  const allForGrade = planningSource.queryItems(req.userId, req.params.id, { grade });
  const weeks = [...new Set(allForGrade.map(i => i.weekNumber))].sort((a, b) => a - b);
  res.json({ items, availableWeeks: weeks, grade, week: week ? parseInt(week, 10) : null });
});

app.delete('/api/planning-sources/:id', requireAuth, (req, res) => {
  planningSource.deletePlanningSource(req.userId, req.params.id);
  res.json({ ok: true });
});

// Hard truncation limits — enforce here as a server-side backstop so malformed
// or oversized requests can't inflate token budgets even if the UI is bypassed.
const LIMITS = { subject: 60, topic: 80, objectives: 12000, focus: 400, source: 24000 };
function clip(val, max) { return String(val || '').slice(0, max); }
function validatedLessonSettings(req) {
  if (!req.body.lessonSettings) return null;
  const sequence = lessonSequenceFromBody(req.body);
  const settings = lessonDesign.normalize(req.body.lessonSettings, { lessonPurpose: normalizeLessonPurpose(req.body.lessonPurpose), lessonCount: sequence?.lessonCount || 1 });
  if (sequence && settings.durationMinutes !== sequence.periodMinutes) throw new Error('Lesson duration and minutes per period must match.');
  if (settings.game?.existingId) {
    const g = settings.game.mode === 'moonquest' ? moonquestStore.read('game', settings.game.existingId) : games.getGame(settings.game.existingId);
    if (!g || g.teacherId !== req.userId || (settings.game.mode !== 'moonquest' && (g.mode || 'arcade') !== settings.game.mode)) throw new Error('Choose an existing game belonging to your account and matching the selected game type.');
  }
  return settings;
}
function lessonSequenceFromBody(body) {
  const enabled = body && (body.sequenceEnabled === true || body.sequenceEnabled === 'true' || body.sequenceEnabled === 'on');
  if (!enabled) return null;
  const lessonCount = Math.min(10, Math.max(2, parseInt(body.sequenceLessonCount, 10) || 3));
  const periodMinutes = Math.min(180, Math.max(5, parseInt(body.periodMinutes, 10) || 35));
  return { enabled: true, lessonCount, periodMinutes };
}
const MATERIAL_IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp']);
const MATERIAL_DOC_EXTS = new Set(['.docx', '.pdf', '.xlsx', '.xls', '.csv', '.txt', '.md', '.pptx', '.ppt']);
const MATERIAL_DIR = path.join(MEDIA_DIR, 'lesson-materials');
function safeBaseName(name) {
  return String(name || 'material').replace(/\.[^.]+$/, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').slice(0, 48) || 'material';
}
function sourceMaterialText(body) {
  return clip(body && body.sourceMaterialText, LIMITS.source);
}
function sourceMaterialImages(body) {
  const arr = Array.isArray(body && body.sourceMaterialImages) ? body.sourceMaterialImages : [];
  return arr.filter(img => {
    const rel = String(img && img.relpath || '');
    return rel.startsWith('lesson-materials/') && !rel.includes('..');
  }).map(img => ({
    relpath: String(img.relpath),
    filename: clip(img.filename, 120),
    caption: clip(img.caption || img.filename || 'Teacher uploaded source material', 220),
    keywords: Array.isArray(img.keywords) ? img.keywords.slice(0, 20).map(k => clip(k, 40)) : [],
    source: 'teacher-upload',
  }));
}
function mergeSourceIntoPlanText(planText, materialText) {
  const plan = clip(planText, LIMITS.source);
  const material = clip(materialText, 6000);
  if (!material) return plan;
  return clip(`${plan}\n\n--- OPTIONAL TEACHER SOURCE MATERIALS ---\n${material}\n--- END SOURCE MATERIALS ---`, LIMITS.source);
}
// A raw lesson-plan / source-text block (from an uploaded plan or slides) can
// ground generation instead of a structured {sections} plan. Prefer the
// structured plan when present; otherwise fall back to the raw text.
function resolvePlanText(body) {
  const sections = body && body.lessonPlan && body.lessonPlan.sections;
  if (Array.isArray(sections) && sections.length) return planToText(body.lessonPlan);
  return clip(body && body.lessonPlanText, LIMITS.source);
}

app.post('/api/source-materials/preview', requireAuth, upload.array('files', 8), requireUploads('source', { maxTotalBytes: 30 * 1024 * 1024 }), async (req, res) => {
  if (req.user.role === 'student') return res.status(403).json({ error: 'Teacher account required.' });
  const files = req.files || [];
  if (!files.length) return res.status(400).json({ error: 'Choose at least one file.' });
  const textParts = [];
  const images = [];
  const skipped = [];
  fs.mkdirSync(MATERIAL_DIR, { recursive: true });
  for (const file of files) {
    const filename = file.originalname || 'material';
    const ext = path.extname(filename).toLowerCase();
    try {
      if (MATERIAL_IMAGE_EXTS.has(ext)) {
        const id = crypto.randomUUID();
        const savedName = `${safeBaseName(req.userId)}-${id}-${safeBaseName(filename)}${ext === '.jpeg' ? '.jpg' : ext}`;
        const relpath = path.posix.join('lesson-materials', savedName);
        fs.writeFileSync(path.join(MEDIA_DIR, relpath), file.buffer);
        images.push({
          relpath,
          filename,
          caption: `${safeBaseName(filename).replace(/-/g, ' ')} teacher uploaded source image`,
          keywords: safeBaseName(filename).split('-').filter(Boolean).slice(0, 12),
          source: 'teacher-upload',
        });
      } else if (MATERIAL_DOC_EXTS.has(ext)) {
        const text = (await extractText(file.buffer, filename) || '').trim();
        if (text) textParts.push(`# ${filename}\n${text.slice(0, 7000)}`);
        else skipped.push(`${filename}: no readable text found`);
      } else {
        skipped.push(`${filename}: unsupported file type`);
      }
    } catch (err) {
      skipped.push(`${filename}: ${err.message}`);
    }
  }
  if (!textParts.length && !images.length) {
    return res.status(400).json({ error: skipped[0] || 'No readable material found.' });
  }
  res.json({
    ok: true,
    fileCount: files.length,
    text: clip(textParts.join('\n\n'), LIMITS.source),
    images,
    skipped,
  });
});

// ── Lesson plan generation (objectives + stored template → plan) ──────────
const lessonPlanJobs = require('./slide-generation-jobs').createSlideGenerationJobs({
  file: path.join(DATA_DIR, 'lesson-plan-jobs.json'), ttl: DECK_TTL, deduplicateRunning: false,
  interruptedMessage: 'Lesson planning was interrupted by a restart. Your PowerPoint is saved. Retry this lesson.',
  failureMessage: 'The lesson plan could not be prepared. Your PowerPoint is saved.'
});
app.get('/api/lesson-plan-jobs/:key', requireAuth, (req, res) => {
  res.set('Cache-Control', 'no-store');
  const job = lessonPlanJobs.getByKey(req.userId, req.params.key);
  if (!job) return res.status(404).json({ error: 'This lesson plan request was not found.' });
  res.json(job);
});
app.post('/api/lesson-plan', requireAuth, async (req, res, next) => {
  try {
    if (req.body.background === true) {
      const job = lessonPlanJobs.start(req.userId, req.body, () => generatePlanRequest(req));
      return res.status(job.status === 'running' ? 202 : 200).json(job);
    }
    const reply = await generatePlanRequest(req);
    res.status(reply.httpStatus).json(reply.result);
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    next(error);
  }
});
async function generatePlanRequest(req) {
  let lessonSettings;
  try { lessonSettings = validatedLessonSettings(req); } catch (err) { return { httpStatus: 400, result: { error: err.message } }; }
  const { grade, tone, templateId, unitId, lessonIndex, regenerate } = req.body || {};
  const teachingModelId = normalizeTeachingModelId(req.body && req.body.teachingModelId);
  const lessonPurpose = normalizeLessonPurpose(req.body && req.body.lessonPurpose);
  const assessmentOptions = normalizeAssessmentOptions(req.body || {});
  const subject = clip(req.body.subject, LIMITS.subject);
  const topic = clip(req.body.topic, LIMITS.topic);
  const objectiveOverride = clip(lessonLearning.periodObjectives(req.body), LIMITS.objectives);
  const objectives = objectiveOverride || clip(req.body.objectives, LIMITS.objectives);
  const lessonSequence = lessonSequenceFromBody(req.body);
  const sequenceLessonNumber = lessonSequence
    ? Math.min(lessonSequence.lessonCount, Math.max(1, parseInt(req.body.sequenceLessonNumber, 10) || 1))
    : null;
  if (!subject || !topic) return { httpStatus: 400, result: { error: 'subject and topic are required' } };
  if (!objectives.trim()) return { httpStatus: 400, result: { error: 'Please paste the lesson objectives.' } };
  if (lessonPurpose !== 'lesson' && assessmentOptions.phaseRequirementIssue) {
    return { httpStatus: 400, result: { error: `Check the assessment Requirements: ${assessmentOptions.phaseRequirementIssue}.` } };
  }
  if (lessonPurpose !== 'lesson' && assessmentOptions.totalMarks < assessmentOptions.questionTypes.length) {
    return { httpStatus: 400, result: { error: 'The total marks must leave at least one mark for every selected item type.' } };
  }
  // Writing the plan costs a credit; rewriting it is free within fair-use, the
  // same deal slides get — landing on a plan that matches the school's format
  // usually takes a pass or two, and that shouldn't cost a credit each time.
  const isRewrite = !!regenerate;
  const regenKey = planRegenKey(req.userId, subject, topic);
  const used = isRewrite ? ((planRegens.get(regenKey) || {}).n || 0) : 0;
  const action = isRewrite ? 'lessonscope.regenerate_lesson_plan' : 'lessonscope.generate_lesson_plan';
  const opts = isRewrite
    ? { credits: used < prices.FREE_REGENS ? 0 : prices.REGEN_BATCH_COST, idemSeed: `${regenKey}:${used}` }
    : {};
  const { reservation, block } = await reserve(req, action, opts);
  if (block) return { httpStatus: 402, result: block };
  try {
    const tpl = (templateId && getTemplate(req.userId, templateId)) || loadTemplate(req.userId);
    const framework = req.body.planningFrameworkId
      ? planningFramework.get(req.userId, req.body.planningFrameworkId)
      : null;
    const u = unitId ? unit.getUnit(req.userId, unitId) : null;
    const unitBlock = u ? unit.buildUnitBlock(u, lessonIndex) : '';

    // If the teacher keeps a week-by-week workbook, the plan they review must
    // use THEIR row labels ("Intro (10m)", "SC", "Assessment"), not a generic
    // structure — otherwise they are editing headings that never appear in the
    // file they actually keep. Their own template wins if they picked one.
    let plannerOutline = null;
    let plannerTemplateText = '';
    if (!tpl) {
      try {
        const wb = await weekPlanner.loadPlanner(req.userId);
        if (wb) {
          plannerOutline = weekPlanner.fieldOutline(wb);
          plannerTemplateText = weekPlanner.templateTextFromWorkbook(wb);
        }
      } catch (err) { console.error('Week-planner outline failed:', err.message); }
    }

    const plan = await generateLessonPlan({
      subject: subject.toLowerCase(), topic: topic.toLowerCase(),
      grade, tone, objectives,
      successCriteria: objectiveOverride ? [] : (Array.isArray(req.body.successCriteria) ? req.body.successCriteria : []),
      explicitPeriodObjectives: !!objectiveOverride,
      templateText: tpl ? templatePromptText(req.userId, tpl) : plannerTemplateText, unitBlock,
      sourceMaterialText: sourceMaterialText(req.body), planningFrameworkText: planningFramework.promptText(framework),
      lessonSettings,
      teachingModel: teachingModelId, sequence: lessonSequence, structuredSequence: false,
      sequenceLessonNumber, previousLessonPlanText: clip(req.body.previousLessonPlanText, 96000), regenerate: !!regenerate,
      lessonIntent: lessonLearning.periodIntent(req.body),
      sequenceLessonPurposes: lessonSequence && Array.isArray(req.body.sequenceLessonPurposes) ? req.body.sequenceLessonPurposes.slice(0,lessonSequence.lessonCount).map(x=>x==='reflect'?'reflect':'teach') : [],
      reflectionMcqCount: Math.max(1,Math.min(20,parseInt(req.body.reflectionMcqCount,10)||8)),
      lessonPurpose,
      assessmentTotalMarks: assessmentOptions.totalMarks,
      assessmentStructure: assessmentOptions.structure,
      assessmentDeliveryMode: assessmentOptions.deliveryMode,
      assessmentBrief: assessmentOptions.brief,
      assessmentQuestionTypes: assessmentOptions.questionTypes,
      assessmentMcqCount: assessmentOptions.mcqCount,
      assessmentPhases: assessmentOptions.phaseRequirements,
    });

    // Show the workbook's fields in their own order, with the objectives and
    // success criteria the school actually set — read-only, because they are
    // copied from the pacing guide and must never be reworded.
    const sections = plannerOutline
      ? orderSectionsByOutline(plan.sections, plannerOutline, {
          objectives,
          successCriteria: plan.successCriteria,
          subject, topic,
          unit: clip(req.body.unitName || req.body.unit, 200) || topic,
          period: clip(req.body.period, 120) || (lessonSettings ? `${lessonSettings.durationMinutes} minutes` : null) || (lessonSequence
            ? `${lessonSequence.periodMinutes} minutes`
            : lessonPurpose === 'project' ? 'Project assessment session'
              : lessonPurpose === 'test' ? 'Test assessment session' : 'Lesson session'),
        })
      : plan.sections;

    const blank = sections.filter(section => !isAllowedBlankPlanSection(section) && !String(section && section.content || '').trim());
    if (blank.length) throw new Error(`The ${lessonPurpose} plan could not fill these required fields: ${blank.map(section => section.heading).join(', ')}. Please generate it again.`);

    await capture(req, reservation, action, `${subject}-${topic}`);
    if (isRewrite) planRegens.set(regenKey, { n: used + 1, at: Date.now() });

    return { httpStatus: 200, result: {
      sections, objectives, learningOutcome:plan.learningOutcome||'', lessonIntent:lessonLearning.periodIntent(req.body), successCriteria: plan.successCriteria, addedSuccessCriteria:plan.addedSuccessCriteria||[], teachingModelId:plan.teachingModelId||teachingModelId, lessonPurpose, assessmentDraft: plan.assessmentDraft, model: getTeachingModel(plan.teachingModelId||teachingModelId),
      sequence: lessonSequence, sequenceLessonNumber,
      weekPlannerFields: plannerOutline ? plannerOutline.map(f => f.label) : null,
      usedTemplate: !!tpl, templateName: tpl ? tpl.name : null, templateId: tpl ? tpl.id : null,
      planningFramework: framework && framework.active ? { id: framework.id, name: framework.name, version: framework.version } : null,
      rewritesUsed: isRewrite ? used + 1 : 0, freeRewrites: prices.FREE_REGENS,
    } };
  } catch (err) {
    await release(req, reservation, action, err.message);
    console.error('Lesson plan failed:', err.message);
    if (req.body.background === true && err.qualityIssues?.length) {
      return { httpStatus: 422, result: {
        error: 'Your slides are saved. Review the lesson checks below, then retry the plan.',
        issues: err.qualityIssues
      } };
    }
    return { httpStatus: 400, result: { error: err.message } };
  }
}

// ── Import flows: teacher already has a lesson plan or slides ───────────────
// Path A — "I have a lesson plan": upload it (Word/PDF/text), skip objectives,
// and go straight to slides. The extracted plan text grounds the slides (and
// the lesson pack afterwards) exactly like an accepted in-app plan would.
app.post('/api/import/lesson-plan', requireAuth, upload.single('file'), requireUploads('template'), async (req, res) => {
  if (req.user.role === 'student') return res.status(403).json({ error: 'Teacher account required.' });
  if (!req.file) return res.status(400).json({ error: 'Please choose your lesson-plan file.' });
  const subject = clip(req.body.subject, LIMITS.subject);
  const topic = clip(req.body.topic, LIMITS.topic);
  if (!subject || !topic) return res.status(400).json({ error: 'Enter the subject and topic for this lesson.' });
  let lessonSettings;try { lessonSettings = req.body.durationMinutes ? lessonDesign.normalize({durationMinutes:req.body.durationMinutes}) : null; } catch (err) { return res.status(400).json({error:err.message}); }
  const { reservation, block } = await reserve(req, 'lessonscope.import_plan_to_slides');
  if (block) return res.status(402).json(block);
  try {
    const planText = (await extractText(req.file.buffer, req.file.originalname) || '').trim();
    if (!planText) { await release(req, reservation, 'lessonscope.import_plan_to_slides', 'unreadable file'); return res.status(400).json({ error: "Couldn't read any text from that file — try a Word, PDF, or text export." }); }
    const { slideCount, grade, tone, presetId } = req.body || {};
    const teachingModelId = normalizeTeachingModelId(req.body && req.body.teachingModelId);
    const focus = clip(req.body.focus, LIMITS.focus);
    const materialText = sourceMaterialText(req.body);
    const materialImages = sourceMaterialImages(req.body);
    const groundedPlanText = mergeSourceIntoPlanText(planText, materialText);
    const built = await buildDeck({ subject, topic, slideCount, grade, tone, focus, objectives: '', lessonPlanText: groundedPlanText, sourceMaterialText: materialText, sourceImages: materialImages, teachingModelId, extras: {lessonSettings,teachingAnimations:require("./smart-routes").enabled(req)}, skipAssemble: true, presetId: presetId || null });
    const id = crypto.randomUUID();
    decks.set(id, {
      ownerId: req.userId,
      subject: String(subject).toLowerCase(), topic: String(topic).toLowerCase(),
      grade: grade || 'middle school', tone, focus, band: built.band,
      slides: built.slides, images: built.images, createdAt: Date.now(), touchedAt: Date.now(),
      lessonSettings, requestedSlideCount:Number(slideCount)||5, objectives: '', lessonPlanText: groundedPlanText, sourceMaterialText: materialText, sourceMaterialImages: materialImages, teachingModelId, presetId: presetId || null,
    });
    await capture(req, reservation, 'lessonscope.import_plan_to_slides', id);
    const filename = `${subject}-${topic}.pptx`.replace(/[^a-z0-9.\-]/gi, '_');
    res.json({
      deckId: id, filename, presetId: presetId || 'ocean-classic', band: built.band, slideCount: built.slides.length, slideOverflow: require('./slide-overflow').summary(built.slides), teachingModelId, sourceText: groundedPlanText,
      slides: built.slides.map((s, i) => previewEntry(s, built.images[i], presetId)),
    });
  } catch (err) {
    await release(req, reservation, 'lessonscope.import_plan_to_slides', err.message);
    console.error('Import lesson plan failed:', err.message);
    res.status(400).json({ error: err.message });
  }
});

// Path B — "I have slides": upload a .pptx. We parse it into a real deck the
// teacher can see and edit on the system, and keep the slide text so the
// lesson pack (worksheet/quiz/exit ticket) and games are grounded in exactly
// what they uploaded. They can then optionally generate a lesson plan from it,
// or go straight to the pack. No AI visuals are fetched (fast + no library
// pollution); the teacher swaps in images per-slide if they want.
const slideImportJobs = require('./slide-generation-jobs').createSlideGenerationJobs({
  file: path.join(DATA_DIR, 'slide-import-jobs.json'), ttl: DECK_TTL,
  pollAfterMs: 750, deduplicateRunning: false,
  interruptedMessage: 'This PowerPoint import was interrupted by a restart. Retry this file.',
  failureMessage: 'Could not read this PowerPoint. Retry this file.'
});

app.get('/api/slide-import-jobs/:key', requireAuth, (req, res) => {
  res.set('Cache-Control', 'no-store');
  const job = slideImportJobs.getByKey(req.userId, req.params.key);
  if (!job) return res.status(404).json({ error: 'No upload has been received for this file.' });
  res.json(job);
});

app.post('/api/import/slides', requireAuth, presentationUpload.single('file'), requirePresentationUpload('slides'), async (req, res) => {
  if (req.user.role === 'student') return res.status(403).json({ error: 'Teacher account required.' });
  if (!req.file) return res.status(400).json({ error: 'Please choose your slides (.pptx) file.' });
  const ext = (req.file.originalname || '').toLowerCase();
  if (!ext.endsWith('.pptx')) return res.status(400).json({ error: 'Please upload PowerPoint slides (.pptx).' });
  const subject = clip(req.body.subject, LIMITS.subject);
  const topic = clip(req.body.topic, LIMITS.topic);
  if (!subject || !topic) return res.status(400).json({ error: 'Enter the subject and topic for these slides.' });
  let lessonSettings;try {lessonSettings=req.body.durationMinutes?lessonDesign.normalize({durationMinutes:req.body.durationMinutes}):null;}catch(err){return res.status(400).json({error:err.message});}
  const input = {
    subject, topic, lessonSettings,
    grade: req.body.grade || 'middle school', tone: req.body.tone || 'clear and engaging',
    objectives: clip(req.body.objectives, LIMITS.objectives).trim()
  };
  const buffer = req.file.buffer;
  const ownerId = req.userId;
  try {
    const key = req.body.importRequestId;
    if (key !== undefined) {
      const job = slideImportJobs.start(ownerId, {
        ...input, generationRequestId: key, digest: crypto.createHash('sha256').update(buffer).digest('hex')
      }, async () => {
        try {
          const result = await importPowerPoint(buffer, ownerId, input);
          // Persist the source before a completed receipt can be returned.
          if (!persistDecks()) {
            decks.delete(result.deckId);
            return { httpStatus: 503, result: { error: 'The slides could not be saved. Retry this file.' } };
          }
          return { httpStatus: 200, result };
        } catch (error) {
          return { httpStatus: 400, result: { error: error.message } };
        }
      });
      return res.status(job.status === 'running' ? 202 : 200).json(job);
    }
    res.json(await importPowerPoint(buffer, ownerId, input));
  } catch (err) {
    console.error('Import slides failed:', err.message);
    res.status(err.status || 400).json({ error: err.message });
  }
});

async function importPowerPoint(buffer, ownerId, { subject, topic, grade, tone, lessonSettings, objectives }) {
  const parsed = await extractPptxSlides(buffer);
  if (!parsed.length) throw new Error("No readable slide text was found in this PowerPoint. If its slides are pictures or scans, upload a copy with editable text, or start from objectives and paste the lesson content.");
  // Map the parsed slides into the deck shape the UI + downloader expect.
  const slides = parsed.map((p, i) => ({
    type: i === 0 ? 'title' : (i === parsed.length - 1 ? 'recap' : 'content'),
    title: p.title,
    subtitle: i === 0 ? (p.bullets[0] || null) : null,
    bullets: p.bullets,
    example: null,
    imageQuery: `${topic} ${p.title}`.slice(0, 80),
  }));
  const images = slides.map(() => null); // no image fetched on import
  const sourceText = parsed.map(p => [p.title, ...p.bullets].join('\n')).join('\n\n').slice(0, LIMITS.source);
  // Keep the wording found in the teacher's own slides for every resource
  // generated later from this restored lesson.
  const liftedObjectives = objectives || objectivesFromDeck({ slides: parsed });
  const liftedCriteria = criteriaFromDeck({ slides: parsed }).split('\n').filter(Boolean);
  const id = crypto.randomUUID();
  decks.set(id, {
    ownerId,
    subject: String(subject).toLowerCase(), topic: String(topic).toLowerCase(),
    grade, tone,
    focus: '', band: null, slides, images, createdAt: Date.now(),
    touchedAt: Date.now(),
    lessonSettings, objectives: liftedObjectives, lessonPlanText: sourceText, imported: true, presetId: null,
  });
  const filename = `${subject}-${topic}.pptx`.replace(/[^a-z0-9.\-]/gi, '_');
  return {
    deckId: id, filename, band: null, slideCount: slides.length, sourceText,
    objectives: liftedObjectives, successCriteria: liftedCriteria,
    slides: slides.map((s, i) => previewEntry(s, images[i])),
  };
}

// ── Lesson pack (worksheet, exit ticket, quiz) from the approved plan ───────
const PACK_GEN    = { notes: generateStudyNotes, worksheet: generateWorksheet, 'exit-ticket': generateExitTicket, quiz: generateQuiz, homework: generateHomework, activities: generateActivities };
// Only question-based items become student-submittable online assignments;
// homework and differentiated sheets are print-only (no question shape).
const PACK_SUBMITTABLE = new Set(['worksheet', 'exit-ticket', 'quiz']);
const PACK_RENDER = { notes: studyNotesDocx, worksheet: worksheetDocx, 'exit-ticket': exitTicketDocx, quiz: quizDocx, homework: homeworkDocx, activities: activitiesDocx };

// Full lesson pack: all three artifacts in parallel → zip download.
// Registered BEFORE '/api/pack/:type' — Express matches routes in
// registration order, and ':type' would otherwise swallow this literal
// path (req.params.type === 'full', which isn't a PACK_GEN key) before
// this handler is ever reached.
app.post('/api/pack/full', requireAuth, async (req, res) => {
  const { grade, tone, lessonPlan, unitId, lessonIndex } = req.body || {};
  const teachingModelId = normalizeTeachingModelId(req.body && req.body.teachingModelId);
  const lessonPurpose = normalizeLessonPurpose(req.body && req.body.lessonPurpose);
  const subject = clip(req.body.subject, LIMITS.subject);
  const topic = clip(req.body.topic, LIMITS.topic);
  const objectives = clip(req.body.objectives, LIMITS.objectives);
  if (!subject || !topic) return res.status(400).json({ error: 'subject and topic are required' });
  const { reservation, block } = await reserve(req, 'lessonscope.generate_lesson_pack');
  if (block) return res.status(402).json(block);
  try {
    const u = unitId ? unit.getUnit(req.userId, unitId) : null;
    const unitBlock = u ? unit.buildUnitBlock(u, lessonIndex) : '';
    const lessonPlanText = resolvePlanText(req.body);
    const ctx = { subject: subject.toLowerCase(), topic: topic.toLowerCase(), grade, tone, objectives, lessonPlanText, unitBlock, teachingModelId, lessonPurpose, assessmentDraft: req.body.assessmentDraft || null };
    const meta = { subject, topic, grade };

    const [nData, wData, etData, qData, hwData, acData] = await Promise.all([
      generateStudyNotes(ctx), generateWorksheet(ctx), generateExitTicket(ctx), generateQuiz(ctx), generateHomework(ctx), generateActivities(ctx),
    ]);
    const [nBuf, wBuf, etBuf, qBuf, hwBuf, acBuf] = await Promise.all([
      studyNotesDocx(nData, meta), worksheetDocx(wData, meta), exitTicketDocx(etData, meta), quizDocx(qData, meta), homeworkDocx(hwData, meta), activitiesDocx(acData, meta),
    ]);

    const base = String(topic).replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'lesson';
    const zipBuf = lessonPackZip(base, {
      studyNotes: nBuf, worksheet: wBuf, exitTicket: etBuf, quiz: qBuf, homework: hwBuf, activities: acBuf,
    });

    await capture(req, reservation, 'lessonscope.generate_lesson_pack', base);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${base}-lesson-pack.zip"`);
    res.send(zipBuf);
  } catch (err) {
    await release(req, reservation, 'lessonscope.generate_lesson_pack', err.message);
    console.error('Full pack failed:', err.message);
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/pack/:type', requireAuth, async (req, res) => {
  const gen = PACK_GEN[req.params.type];
  if (!gen) return res.status(404).json({ error: 'Unknown lesson-pack item.' });
  const { grade, tone, lessonPlan, unitId, lessonIndex, regenerate } = req.body || {};
  const teachingModelId = normalizeTeachingModelId(req.body && req.body.teachingModelId);
  const lessonPurpose = normalizeLessonPurpose(req.body && req.body.lessonPurpose);
  const subject = clip(req.body.subject, LIMITS.subject);
  const topic = clip(req.body.topic, LIMITS.topic);
  const objectives = clip(req.body.objectives, LIMITS.objectives);
  if (!subject || !topic) return res.status(400).json({ error: 'subject and topic are required' });
  const { reservation, block } = await reserve(req, 'lessonscope.generate_pack_item');
  if (block) return res.status(402).json(block);
  try {
    const u = unitId ? unit.getUnit(req.userId, unitId) : null;
    const unitBlock = u ? unit.buildUnitBlock(u, lessonIndex) : '';
    const lessonPlanText = resolvePlanText(req.body);
    const data = await gen({ subject: subject.toLowerCase(), topic: topic.toLowerCase(), grade, tone, objectives, lessonPlanText, unitBlock, teachingModelId, lessonPurpose, assessmentDraft: req.body.assessmentDraft || null, regenerate: !!regenerate });
    await capture(req, reservation, 'lessonscope.generate_pack_item', req.params.type);
    res.json({ type: req.params.type, data });
  } catch (err) {
    await release(req, reservation, 'lessonscope.generate_pack_item', err.message);
    console.error('Pack generation failed:', err.message);
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/pack/:type/download', requireAuth, async (req, res) => {
  const render = PACK_RENDER[req.params.type];
  if (!render) return res.status(404).json({ error: 'Unknown lesson-pack item.' });
  const { data, subject, topic, grade } = req.body || {};
  if (!data) return res.status(400).json({ error: 'Nothing to download.' });
  try {
    const buffer = await render(data, { subject, topic, grade });
    const base = String(topic || req.params.type).replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'lesson';
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', `attachment; filename="${base}-${req.params.type}.docx"`);
    res.send(buffer);
  } catch (err) {
    console.error('Pack download failed:', err.message);
    res.status(400).json({ error: err.message });
  }
});

// ── Online assignments (worksheet/exit-ticket/quiz, student-submittable) ────
// Publishes already-generated pack data (from /api/pack/:type) as a live,
// joinable assignment — same room-code/roster/cutoff pattern as games.
app.post('/api/pack/:type/publish', requireAuth, (req, res) => {
  if (!PACK_GEN[req.params.type]) return res.status(404).json({ error: 'Unknown lesson-pack item.' });
  if (!PACK_SUBMITTABLE.has(req.params.type)) return res.status(400).json({ error: 'This item is print-only — download it as a Word document instead.' });
  const { data, subject, topic, grade, rosterId, cutoffAt } = req.body || {};
  if (!data) return res.status(400).json({ error: 'Nothing to publish — generate the pack first.' });
  try {
    const rec = assignments.createAssignment({
      teacherId: req.userId, teacherName: req.user.name, type: req.params.type,
      subject, topic, grade, data, rosterId: rosterId || null, cutoffAt: cutoffAt || null,
    });
    res.json({ assignmentId: rec.id, path: `/assignment/${rec.id}`, roomCode: rec.roomCode, questionCount: rec.content.questions.length });
  } catch (err) {
    console.error('Publish assignment failed:', err.message);
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/assignment/:id/assessment-controls',requireAuth,(req,res)=>{
  const a=assignments.getAssignment(req.params.id);
  if(!a||a.teacherId!==req.userId)return res.status(404).json({error:'Quiz not found.'});
  try{
    const current=a.rosterId?roster.getRoster(req.userId,a.rosterId):null;
    const upgraded=assignments.enableQuizAssessmentControls(a.id,req.userId,current?.students||[]);
    if(a.type==='quiz')audit.log('quiz.assessment_controls_enabled',{userId:req.userId,assignmentId:a.id,ip:req.ip});
    res.json({ok:true,assessmentId:upgraded.id});
  }catch(error){res.status(400).json({error:error.message});}
});

const submittingAssignments = new Map();

function assignmentsWithClassworkMarks(teacherId) {
  const ids = new Set();
  for (const { id } of roster.listRosters(teacherId)) {
    const record = roster.getRoster(teacherId, id);
    for (const key of Object.keys(record?.gradebookManualMarks || {})) {
      const [assignmentId] = JSON.parse(key);
      ids.add(assignmentId);
    }
  }
  return ids;
}

app.get('/api/assignments', requireAuth, (req, res) => {
  const classwork = assignmentsWithClassworkMarks(req.userId);
  const list = assignments.listTeacherAssignments(req.userId, { includeDeletion: true });
  for (const task of list) {
    if (classwork.has(task.id)) task.deletionBlockedReason = 'This task has recorded classwork marks.';
    if (submittingAssignments.has(task.id)) task.deletionBlockedReason = 'LessonScope is saving a learner submission.';
  }
  res.json({ assignments: list });
});

app.delete('/api/assignment/:id', requireAuth, (req, res) => {
  const id = req.params.id;
  const task = /^[a-f0-9]{8}$/i.test(id) ? assignments.getAssignment(id) : null;
  if (!task || task.teacherId !== req.userId) return res.status(404).json({ error: 'Task not found.' });
  try {
    if (submittingAssignments.has(id)) return res.status(409).json({ error: 'LessonScope is saving a learner submission.' });
    if (assignmentsWithClassworkMarks(req.userId).has(id)) {
      return res.status(409).json({ error: 'This task has recorded classwork marks.' });
    }
    if (!assignments.deleteEmptyAssignment(id, req.userId)) return res.status(404).json({ error: 'Task not found.' });
    audit.log('assignment.deleted', { userId: req.userId, assignmentId: id, ip: req.ip });
    res.json({ ok: true });
  } catch (error) {
    if (error.status === 409) return res.status(409).json({ error: error.message });
    console.error('Delete task failed:', error.message);
    res.status(500).json({ error: 'Could not delete the task. Refresh the list before trying again.' });
  }
});

// Teacher-built, subject-neutral tests and projects. These publish into the
// existing assignment runtime, but retain their section/objective structure
// for marking, reporting, and future TeacherScope evidence transfer.
app.get('/api/admin/accounts/:id/overview', requireAdmin, (req,res)=>{
  try {
    const data=require('./admin-account-overview').overview(req.params.id);
    if(!data)return res.status(404).json({error:'Teacher account not found.'});
    res.setHeader('Cache-Control','no-store');res.json(data);
  }catch(error){res.status(500).json({error:'Could not load this account overview.'});}
});

app.get('/api/admin/activity', requireAdmin, (req,res)=>res.json(require('./activity-log').list(req.query, listUsers())));

app.get('/api/assessment-topics', requireAuth, (req, res) => {
  const topics = [
    ...assignments.listTeacherAssignments(req.userId).filter(a => a.status !== 'draft').map(a => ({ source: 'assignment', id: a.id, title: a.title, subject: a.subject, grade: a.grade })),
    ...games.listTeacherGames(req.userId).map(g => ({ source: 'game', id: g.id, title: g.lessonTitle || g.topic, subject: g.subject, grade: g.grade })),
  ];
  res.json({ topics });
});
app.post('/api/assessment-mcq', requireAuth, async (req, res) => {
  const body = req.body || {};
  const source = body.source === 'assignment' ? assignments.getAssignment(body.sourceId) : body.source === 'game' ? games.getGame(body.sourceId) : null;
  if (!source || source.teacherId !== req.userId || source.status === 'draft') return res.status(404).json({ error: 'Choose one of your published topics.' });
  const instructions = String(body.instructions || '').trim().slice(0, 6000);
  const grade = String(body.grade || source.grade || '').trim().slice(0, 60);
  if (!instructions || !grade) return res.status(400).json({ error: 'Enter a grade and instructions for the questions.' });
  const { reservation, block } = await reserve(req, 'lessonscope.generate_pack_item');
  if (block) return res.status(402).json(block);
  try {
    const subject = source.subject || 'General';
    const topic = source.title || source.lessonTitle || source.topic;
    const objectives = (source.objectives || []).map(o => o.text || o).join('\n');
    const quiz = await require('./lesson-pack').generateTopicMcq({ subject, grade, topic, instructions, objectives });
    const draft = { title: quiz.title, subject, grade, assessmentType: 'test', deliveryMode: 'self-paced', totalMarks: quiz.mcq.length, instructions: quiz.instructions,
      objectives: [{ id: 'topic-skill', text: objectives || 'Demonstrate understanding of ' + topic }],
      sections: [{ id: 'mcq', title: 'Multiple-choice questions', type: 'mcq', objectiveIds: ['topic-skill'], items: quiz.mcq.map((q,i) => ({ id: 'mcq-'+i, prompt: q.question, options: q.options, correctIndex: q.correctIndex, marks: 1 })) }] };
    assignments.normalizeAssessment(draft);
    await capture(req, reservation, 'lessonscope.generate_pack_item', 'topic-mcq');
    res.json({ assessment: draft });
  } catch (error) {
    await release(req, reservation, 'lessonscope.generate_pack_item', error.message);
    res.status(400).json({ error: error.message });
  }
});

app.post('/api/assessment-generate', requireAuth, async (req, res) => {
  const generator = require('./assessment-objective-generator');
  try { generator.objectiveAssessmentContext(req.body); }
  catch (error) { return res.status(400).json({ error: error.message }); }
  const { reservation, block } = await reserve(req, 'lessonscope.generate_pack_item');
  if (block) return res.status(402).json(block);
  try {
    const assessment = await generator.generateObjectiveAssessment(req.body);
    assignments.normalizeAssessment(assessment);
    await capture(req, reservation, 'lessonscope.generate_pack_item', 'objective-assessment');
    res.json({ assessment });
  } catch (error) {
    await release(req, reservation, 'lessonscope.generate_pack_item', error.message);
    res.status(400).json({ error: error.message });
  }
});

app.get('/activity-templates', requireAuth, (_req, res) => res.sendFile(path.join(__dirname, 'public', 'activity-templates.html')));
app.get('/api/activity-templates', requireAuth, (req, res) => res.json({ templates: activityTemplates.list(req.userId) }));
app.post('/api/activity-templates/treasure-choices', requireAuth, (req, res) => {
  try { res.json({ choices: assessmentCodeQuest.treasureChoices(req.body.activity, req.body.marks) }); }
  catch (error) { res.status(400).json({ error: error.message }); }
});
app.post('/api/activity-templates/preview', requireAuth, (req, res) => {
  try {
    const assessment = assignments.normalizeAssessment(req.body?.assessment);
    if (assessment.questions.some(question => !['codequest','data-table'].includes(question.kind))) throw new Error('Choose practical activity tasks.');
    const previewKey = crypto.createHash('sha256').update(JSON.stringify([req.userId,assessment])).digest('hex');
    const schoolFair = isSchoolFairProject(assessment.questions);
    const previewTables = schoolFair ? Object.fromEntries(assessment.questions.map(question => [
      question.id, assessmentDataTable.learnerView(question.activity, previewKey + ':' + question.id),
    ])) : undefined;
    res.json({assessment,previewKey,schoolFair,previewTables});
  } catch (error) { res.status(400).json({error:error.message}); }
});
app.post('/api/activity-templates/preview-results', requireAuth, async (req, res) => {
  try {
    const {questions} = assignments.normalizeAssessment(req.body?.assessment);
    if (questions.some(q => !['codequest','data-table'].includes(q.kind))) throw new Error('Choose practical activity tasks.');
    const answers = assignments.sanitizeLearnerAnswers(questions,req.body.answers);
    const unanswered = incompletePracticalAnswers(questions, answers).map(q => q.id);
    if (isSchoolFairProject(questions) && unanswered.length) {
      return res.status(400).json({error:'Answer every question before submitting.', missingQuestionIds:unanswered});
    }
    for (const q of questions) {
      if (unanswered.includes(q.id)) answers[q.id] = q.kind === 'codequest' ? [] : q.activity.inputs.map(() => null);
    }
    const {grades,totalMarks,maxMarks} = await buildAssessmentSubmission({content:{questions}}, {answers});
    res.json({grades,totalMarks,maxMarks,unanswered});
  } catch (error) { res.status(400).json({error:error.message}); }
});
function unitProjectRows(teacherId) {
  const plan = require('./activity-templates/unit-3-class-plan');
  const classes = roster.listRosters(teacherId);
  const existing = assignments.listTeacherAssignments(teacherId);
  return plan.classes.map(slot => {
    const matching = classes.filter(item => String(item.name).toUpperCase().replace(/^GRADE\s*/, '').replace(/\s/g, '') === slot.className);
    const selected = matching.length === 1 ? roster.getRoster(teacherId, matching[0].id) : null;
    const saved = selected && existing.find(item => {
      if (item.rosterId !== selected.id || item.activityTemplate?.id !== slot.templateId) return false;
      if (item.activityTemplate.version === slot.version) return true;
      const previous = assignments.getAssignment(item.id)?.lessonPolicy?.plan;
      return previous?.className === slot.className && previous.date === slot.date;
    });
    return { slot, selected: selected?.students?.length ? selected : null, saved };
  });
}
app.get('/api/activity-templates/class-plan', requireAuth, (req, res) => {
  res.json({ rows: unitProjectRows(req.userId).map(({slot,selected,saved}) => ({...slot, matched: !!selected, prepared: !!saved, preparedVersion: saved?.activityTemplate?.version || null})) });
});
app.post('/api/activity-templates/class-plan', requireAuth, (req, res) => {
  const rows = unitProjectRows(req.userId);
  if (rows.some(row => !row.selected)) return res.status(409).json({error:'Each planned class must match exactly one of your saved rosters with learners.'});
  const created = [];
  for (const {slot,selected,saved} of rows) {
    if (saved) continue;
    const data = activityTemplates.get(req.userId, slot.templateId, slot.version);
    const draft = assignments.createAssessment({
      teacherId:req.userId, teacherName:req.user.name, rosterId:selected.id, rosterSnapshot:selected.students,
      data:{...data,deliveryMode:'self-paced'}, activityTemplate:{id:slot.templateId,version:slot.version},
      oneLesson:true, lessonPlan:slot,
    });
    created.push(draft.id);
  }
  res.status(201).json({created:created.length,alreadyPrepared:rows.length-created.length});
});
app.post('/api/activity-templates', requireAuth, (req, res) => {
  try {
    const { sourceId, baseVersion, assessment, duplicate } = req.body || {};
    res.status(201).json(activityTemplates.save(req.userId, sourceId, baseVersion, assessment, duplicate === true));
  } catch (error) { res.status(400).json({ error: error.message }); }
});
app.post('/api/activity-templates/assign', requireAuth, (req, res) => {
  try {
    const { templateId, version, rosterId } = req.body || {};
    const selected = roster.getRoster(req.userId, String(rosterId || ''));
    if (!selected?.students?.length) return res.status(400).json({ error: 'Choose one of your classes with learners.' });
    const data = activityTemplates.get(req.userId, templateId, version);
    const record = assignments.createAssessment({
      teacherId: req.userId, teacherName: req.user.name, rosterId: selected.id, rosterSnapshot: selected.students,
      data: { ...data, deliveryMode: 'self-paced' }, activityTemplate: { id: templateId, version: Number(version) }, oneLesson: true,
    });
    res.status(201).json({ assessmentId: record.id, status: record.status, totalMarks: record.totalMarks });
  } catch (error) { res.status(400).json({ error: error.message }); }
});
function activityLessonStatus(record) {
  return { id: record.id, title: record.title, rosterId: record.rosterId, status: record.status,
    suggestedMinutes: record.lessonPolicy.suggestedMinutes || 40, active: assignments.currentLessonWindow(record), hasOpened: !!record.lessonPolicy.windows.length,
    canResume: !!record.lessonPolicy.windows.length && !record.teacherMarked && !assignments.assessmentIsFinalised(record),
    eligible: assignments.lessonEligible(record), attempts: record.lessonPolicy.attempts.length, plan: record.lessonPolicy.plan || null };
}
app.get('/api/activity-templates/lessons/:id', requireAuth, (req, res) => {
  const record = assignments.getAssignment(req.params.id);
  if (!record?.lessonPolicy || record.teacherId !== req.userId) return res.sendStatus(404);
  const drafts = new Map(assignments.loadDrafts(record.id).map(d => [assignments.normalizeStudentId(d.studentId), d]));
  const submitted = new Map(assignments.getSubmissions(record.id).map(s => [assignments.normalizeStudentId(s.studentId), s]));
  const started = new Set(record.lessonPolicy.attempts.map(a => a.studentId));
  const questions = record.content.questions;
  const savedWork = record.rosterSnapshot.map(student => {
    const id = assignments.normalizeStudentId(student.id);
    return (submitted.get(id) || drafts.get(id))?.answers || {};
  });
  res.json({ active: assignments.currentLessonWindow(record),
    tasks: questions.map(q => ({ id: q.id, title: q.question, instructions: q.sectionInstructions || '',
      ...(q.kind === 'data-table' ? {station: q.sectionTitle || q.question, topic: dataStationTopic(q.activity),
        withWork: savedWork.filter(answers => answers[q.id]?.some((value,i) =>
          value != null && value !== '' && value !== q.activity.inputs[i]?.initial)).length} : {}) })),
    learners: record.rosterSnapshot.map(student => {
      const id = assignments.normalizeStudentId(student.id);
      const draft = drafts.get(id);
      return { id, name: student.name, hasDraft: !!Object.keys(draft?.answers || {}).length, started: started.has(id), submitted: submitted.has(id),
        answered: submitted.has(id) ? questions.length : questions.length - assignments.incompleteAssessmentAnswers(questions, draft?.answers || {}).length };
    }) });
});
function classroomLearnerDraft(req, res) {
  const record = assignments.getAssignment(req.params.id);
  if (!record?.lessonPolicy || record.teacherId !== req.userId ||
      !record.content.questions.every(q => ['codequest','data-table'].includes(q.kind))) {
    res.status(404).json({error:'Practical assessment not found.'});
    return null;
  }
  const studentId = assignments.normalizeStudentId(req.params.studentId);
  const learner = record.rosterSnapshot.find(student => assignments.normalizeStudentId(student.id) === studentId);
  const draft = learner && assignments.getDraft(record.id, studentId);
  if (!draft || assignments.isAbsent(record,studentId) || assignments.getSubmission(record.id,studentId)) {
    res.status(409).json({error:'There is no unsubmitted work to review for this student.'});
    return null;
  }
  const answers = assignments.sanitizeLearnerAnswers(record.content.questions, draft.answers);
  if (!Object.keys(answers).length) {
    res.status(409).json({error:'This student has no saved work.'});
    return null;
  }
  return {record, studentId, learner, draft, answers};
}
app.get('/api/activity-templates/lessons/:id/work/:studentId', requireAuth, (req, res) => {
  const work = classroomLearnerDraft(req,res);
  if (!work) return;
  const {record, learner, draft, answers} = work;
  const questions = record.content.questions;
  res.json({ name:learner.name, answers, updatedAt:draft.updatedAt,
    canSubmit:!assignments.assessmentIsFinalised(record),
    tasks:questions.map(q => ({id:q.id, title:q.question, kind:q.kind,
      inputs:q.kind === 'data-table' ? q.activity.inputs.map(input => ({label:input.label})) : undefined})) });
});
app.post('/api/activity-templates/lessons/:id/work/:studentId', requireAuth, async (req, res) => {
  const work = classroomLearnerDraft(req,res);
  if (!work) return;
  const {record, studentId, learner, draft, answers} = work;
  const unchanged = () => assignments.getDraft(record.id,studentId)?.updatedAt === req.body?.updatedAt;
  if (assignments.assessmentIsFinalised(record) || !req.body?.updatedAt || !unchanged()) {
    return res.status(409).json({error:'The saved work changed or the assessment is finalised. Open the student’s work again.'});
  }
  try {
    const unanswered = new Set(assignments.incompleteAssessmentAnswers(record.content.questions,answers).map(q => q.id));
    const submission = await buildAssessmentSubmission(record, {
      studentId, name:learner.name, answers, storedDraft:draft, unanswered
    });
    if (!unchanged()) return res.status(409).json({error:'The student saved more work. Open their work again before submitting.'});
    assignments.saveNewSubmission(record.id, submission);
    notifyRecordedAssessmentSubmission(record, submission);
    audit.log('assessment.teacher_submitted_practical', { userId:req.userId, assessmentId:record.id, studentId, unanswered:unanswered.size, ip:req.ip });
    res.json({ok:true, totalMarks:submission.totalMarks, maxMarks:submission.maxMarks});
  } catch (error) {
    res.status(error.status || 409).json({error:error.message});
  }
});
app.get('/api/activity-templates/lessons', requireAuth, (req, res) => {
  const lessons = assignments.listTeacherAssignments(req.userId).filter(item => item.lessonPolicy)
    .map(item => activityLessonStatus(assignments.getAssignment(item.id)));
  res.json({ lessons });
});
app.post('/api/activity-templates/lessons/:id', requireAuth, (req, res) => {
  const record = assignments.getAssignment(req.params.id);
  if (!record || record.teacherId !== req.userId || !record.lessonPolicy) return res.status(404).json({ error: 'Lesson assessment not found.' });
  try {
    const { action, minutes, studentIds } = req.body || {};
    const updated = action === 'guide'
      ? assignments.setLessonTask(record.id, req.body.windowId, req.body.questionId)
      : assignments.manageLesson(record.id, action, minutes, studentIds);
    res.json(activityLessonStatus(updated));
  } catch (error) { res.status(409).json({ error: error.message }); }
});

function makeupStatus(record) {
  const active = record.makeupWindow?.endsAt > Date.now() ? record.makeupWindow : null;
  return { active, finalised: assignments.assessmentIsFinalised(record),
    students: assignments.makeupLearners(record).map(({id, name}) => ({id, name})) };
}
for (const method of ['get', 'post']) app[method]('/api/assignment/:id/makeup', requireAuth, (req, res) => {
  const record = assignments.getAssignment(req.params.id);
  if (!record || record.teacherId !== req.userId || record.type !== 'assessment') return res.status(404).json({error:'Assessment not found.'});
  try {
    const next = method === 'get' ? record : req.body?.close === true
      ? assignments.closeMakeupWindow(record.id)
      : assignments.openMakeupWindow(record.id, req.body?.minutes, req.body?.studentIds);
    res.json(makeupStatus(next));
  } catch (error) {
    res.status(409).json({error:error.message});
  }
});

app.post('/api/assessment', requireAuth, (req, res) => {
  const { assessment, rosterId, cutoffAt } = req.body || {};
  try {
    const selectedRosterId = String(rosterId || '').trim();
    if (!selectedRosterId) {
      return res.status(400).json({ error: 'Choose a class roster before publishing a test or project.' });
    }
    const selectedRoster = roster.getRoster(req.userId, selectedRosterId);
    if (!selectedRoster) {
      return res.status(404).json({ error: 'That saved class could not be found.' });
    }
    if (!Array.isArray(selectedRoster.students) || !selectedRoster.students.length) {
      return res.status(400).json({ error: 'The selected class has no learners.' });
    }
    // Plan-created tests/projects carry the saved lesson workspace that owns
    // their plan and deck. Resolve it inside the signed-in teacher's storage;
    // accepting an arbitrary matching string would let a forged client bypass
    // the workspace binding used during deck generation. The separate manual
    // assessment builder intentionally has no workspace and remains supported.
    const assessmentWorkspaceId = String(assessment && assessment.lessonWorkspaceId || '').trim();
    if (assessmentWorkspaceId && !lessonWorkspaces.get(req.userId, assessmentWorkspaceId)) {
      return res.status(404).json({ code: 'assessment_workspace_not_found', error: 'The saved lesson workspace could not be found.' });
    }
    const rec = assignments.createAssessment({
      teacherId: req.userId, teacherName: req.user.name,
      data: assessment, rosterId: selectedRosterId, rosterSnapshot: selectedRoster.students, cutoffAt: cutoffAt || null,
    });
    res.json({
      assessmentId: rec.id, assignmentId: rec.id, path: `/assignment/${rec.id}`,
      roomCode: rec.roomCode, totalMarks: rec.totalMarks,
      sectionCount: rec.sections.length, questionCount: rec.content.questions.length,
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Teacher: update the cutoff date for an assignment they own.
app.patch('/api/assignment/:id/cutoff', requireAuth, (req, res) => {
  const a = assignments.getAssignment(req.params.id);
  if (!a) return res.status(404).json({ error: 'Assignment not found.' });
  if (a.teacherId !== req.userId) return res.status(403).json({ error: 'Not your assignment.' });
  const updated = assignments.updateAssignmentCutoff(req.params.id, (req.body && req.body.cutoffAt) || null);
  res.json({ ok: true, cutoffAt: updated.cutoffAt });
});

// Teachers can explicitly confirm that they have reviewed and marked a test
// or project. This is separate from releasing results to learners.
app.patch('/api/assignment/:id/marked', requireAuth, (req, res) => {
  const assessment = assignments.getAssignment(req.params.id);
  if (!assessment) return res.status(404).json({ error: 'Assessment not found.' });
  if (assessment.teacherId !== req.userId) return res.status(403).json({ error: 'Not your assessment.' });
  if (assessment.type !== 'assessment') return res.status(400).json({ error: 'Only tests and projects can be marked here.' });
  const marked = !!(req.body && req.body.marked);
  const issue = teacherMarkedIssue(assessment, marked);
  if (issue) return res.status(409).json({ error: issue });
  res.json(recordTeacherReview(assessment, marked, req));
});

function teacherMarkedIssue(assessment, marked) {
  if (!marked && assignments.isReleased(assessment)) {
    return 'Recall the learner results before clearing the marked status.';
  }
  if (marked && assignments.deliveryState(assessment).mode === 'manual') {
    const completed = new Set(assignments.getSubmissions(assessment.id).map(submission => submission.studentId));
    const partial = assignments.loadDrafts(assessment.id).some(draft =>
      !completed.has(draft.studentId) && !assignments.isAbsent(assessment, draft.studentId) &&
      Object.keys(draft.observationGrades || {}).length);
    if (partial) return 'Finish entering marks for learners with partially marked practicals before completing this assessment.';
  }
  return '';
}

function recordTeacherReview(assessment, marked, req) {
  const updated = assignments.setTeacherMarked(assessment.id, marked);
  const submissions = assignments.getSubmissions(updated.id);
  const completeSubmissions = submissions.filter(submission => gradebook.teacherSubmissionResult(updated, submission));
  const recorded = marked ? completeSubmissions : [];
  const pendingResults = marked ? submissions.length - recorded.length : 0;

  // This tick is the teacher's instruction to put every complete learner
  // result on record. Releasing remains separate and only controls whether
  // learners can see those marks.
  // Notify connected reporting systems in both directions. Unticking removes
  // the assessment from the official feed, so consumers need the same refresh
  // signal they receive when it is placed on record.
  if (completeSubmissions.length) {
    const at = updated.teacherMarkedAt || new Date().toISOString();
    for (const submission of completeSubmissions) {
      setImmediate(() => webhooks.dispatch('result.created', {
        assessmentId: updated.id,
        assessmentVersion: updated.version || 1,
        rosterId: updated.rosterId || null,
        lessonWorkspaceId: updated.lessonWorkspaceId || null,
        unitId: updated.unitId || null,
        unitName: updated.unitName || null,
        studentId: submission.studentId,
        teacherMarked: marked,
        learnerVisible: assignments.isReleased(updated),
        at,
      }).catch(() => {}));
    }
  }
  audit.log('assessment.teacher_marked', {
    userId: req.userId, assessmentId: updated.id, rosterId: updated.rosterId || null,
    marked, recordedResults: recorded.length, pendingResults, ip: req.ip,
  });
  return {
    ok: true,
    teacherMarked: !!updated.teacherMarked,
    teacherMarkedAt: updated.teacherMarkedAt || null,
    recordedResults: recorded.length,
    pendingResults,
    rosterId: updated.rosterId || null,
  };
}

app.patch('/api/assignment/:id/school-captured', requireAuth, (req, res) => {
  const assessment = assignments.getAssignment(req.params.id);
  if (!assessment) return res.status(404).json({ error: 'Assessment not found.' });
  if (assessment.teacherId !== req.userId) return res.status(403).json({ error: 'Not your assessment.' });
  if (typeof req.body?.captured !== 'boolean') return res.status(400).json({ error: 'Provide a captured checkbox value.' });
  try {
    const updated = assignments.setSchoolSystemCaptured(assessment.id, req.body.captured);
    audit.log('assessment.school_captured', { userId: req.userId, assessmentId: updated.id, captured: updated.schoolSystemCaptured, ip: req.ip });
    res.json({ ok: true, schoolSystemCaptured: updated.schoolSystemCaptured, schoolSystemCapturedAt: updated.schoolSystemCapturedAt });
  } catch (error) { res.status(400).json({ error: error.message }); }
});

// Teachers may attach an older open assessment to a saved class, or correct
// the selected class, until learner work begins. The room code and assessment
// content stay unchanged; the selected roster is snapshotted at this point.
const {createNarration,narrationText,narrationContentType}=require('./assessment-narration');
const assessmentNarration=createNarration();
app.get('/api/assignment/:id/presentation-audio',requireAuth,async(req,res)=>{
  const record=assignments.getAssignment(req.params.id);
  if(!record || record.teacherId!==req.userId || record.type!=='assessment')return res.status(404).json({error:'Assessment not found.'});
  let text;
  try{text=narrationText(record,req.query.questionId,req.query.choice,req.query.slideIndex,req.query.bulletIndex,req.query.part);}
  catch(error){return res.status(400).json({error:error.message});}
  try{const audio=await assessmentNarration(req.userId,text);res.set('Cache-Control','private, no-store').type(narrationContentType(audio)).send(audio);}
  catch(error){
    console.error('Assessment narration failed:',error.code||error.status||'unavailable');
    res.status(503).json({error:error.code==='ASSESSMENT_NARRATION_TEXT_MISMATCH'
      ? 'The recording did not match the displayed text. Please read it aloud yourself.'
      : 'The natural voice is unavailable right now. Please read the displayed text aloud yourself.'});
  }
});

app.get('/api/assignment/:id/attendance',requireAuth,(req,res)=>{
  const a=assignments.getAssignment(req.params.id);
  if(!a || a.teacherId!==req.userId || a.type!=='assessment')return res.status(404).json({error:'Assessment not found.'});
  res.json({students:(a.rosterSnapshot||[]).map(s=>({id:s.id,name:s.name,status:assignments.isAbsent(a,s.id)?'absent':'present'}))});
});
app.patch('/api/assignment/:id/attendance',requireAuth,(req,res)=>{
  try{
    const result=assignments.setAttendance(req.params.id,req.userId,req.body?.studentId,req.body?.status);
    audit.log('assessment.attendance_changed',{userId:req.userId,assignmentId:req.params.id,studentId:req.body.studentId,status:result.status,ip:req.ip});
    res.json({ok:true,...result});
  }catch(error){res.status(400).json({error:error.message});}
});

app.get('/api/assignment/:id/missing-learners', requireAuth, (req,res)=>{
  const a=assignments.getAssignment(req.params.id);
  if(!a || a.teacherId!==req.userId || a.type!=='assessment')return res.status(404).json({error:'Assessment not found.'});
  const current=roster.getRoster(req.userId,a.rosterId);
  const existing=new Set((a.rosterSnapshot||[]).map(s=>roster.normalizeStudentId(s.id)));
  res.json({students:(current?.students||[]).filter(s=>!existing.has(roster.normalizeStudentId(s.id))).map(s=>({id:s.id,name:s.name}))});
});
app.post('/api/assignment/:id/learners', requireAuth, (req,res)=>{
  try{
    const result=assignments.addAssessmentLearners(req.params.id,req.userId,req.body?.studentIds);
    audit.log('assessment.learners_added',{userId:req.userId,assignmentId:req.params.id,added:result.added,ip:req.ip});
    res.json({ok:true,...result});
  }catch(error){res.status(400).json({error:error.message});}
});

app.patch('/api/assignment/:id/class', requireAuth, (req, res) => {
  const assessment = assignments.getAssignment(req.params.id);
  if (!assessment) return res.status(404).json({ error: 'Assessment not found.' });
  if (assessment.teacherId !== req.userId) return res.status(403).json({ error: 'Not your assessment.' });
  if (assessment.type !== 'assessment') return res.status(400).json({ error: 'Only tests and projects can be assigned here.' });
  const rosterId = String(req.body && req.body.rosterId || '').trim();
  const selectedRoster = rosterId ? roster.getRoster(req.userId, rosterId) : null;
  if (!selectedRoster) return res.status(404).json({ error: 'Choose a saved class roster.' });
  if (!Array.isArray(selectedRoster.students) || !selectedRoster.students.length) {
    return res.status(400).json({ error: 'The selected class has no learners.' });
  }
  try {
    const updated = assignments.updateAssessmentRoster(assessment.id, selectedRoster.id, selectedRoster.students);
    res.json({ ok: true, rosterId: updated.rosterId, rosterName: selectedRoster.name, rosterSize: updated.rosterSnapshot.length });
  } catch (err) {
    res.status(err.status || 400).json({ code: err.code || 'assessment_roster_update_failed', error: err.message });
  }
});

// A second class needs its own room and live phase timing. Copying the
// assessment keeps the content identical while isolating each class's roster,
// submissions, marks, and result release.
app.post('/api/assignment/:id/class-copy', requireAuth, (req, res) => {
  const assessment = assignments.getAssignment(req.params.id);
  if (!assessment) return res.status(404).json({ error: 'Assessment not found.' });
  if (assessment.teacherId !== req.userId) return res.status(403).json({ error: 'Not your assessment.' });
  if (assessment.type !== 'assessment') return res.status(400).json({ error: 'Only tests and projects can be given to another class.' });
  if (assessment.status === 'draft') return res.status(409).json({ code: 'assessment_not_published', error: 'Finish editing and publish this copy before duplicating it again.' });
  const rosterId = String(req.body && req.body.rosterId || '').trim();
  const selectedRoster = rosterId ? roster.getRoster(req.userId, rosterId) : null;
  if (!selectedRoster) return res.status(404).json({ error: 'Choose a saved class roster.' });
  if (!Array.isArray(selectedRoster.students) || !selectedRoster.students.length) {
    return res.status(400).json({ error: 'The selected class has no learners.' });
  }
  try {
    const copy = assignments.copyAssessmentToRoster({
      id: assessment.id,
      teacherId: req.userId,
      teacherName: req.user.name,
      rosterId: selectedRoster.id,
      rosterSnapshot: selectedRoster.students,
      cutoffAt: req.body && Object.prototype.hasOwnProperty.call(req.body, 'cutoffAt') ? req.body.cutoffAt : undefined,
    });
    res.json({
      ok: true, assessmentId: copy.id, path: `/assignment/${copy.id}`, roomCode: copy.roomCode,
      rosterId: copy.rosterId, rosterName: selectedRoster.name, rosterSize: copy.rosterSnapshot.length,
      status: copy.status, editRequired: true,
    });
  } catch (err) {
    res.status(err.status || 400).json({ code: err.code || 'assessment_class_copy_failed', error: err.message });
  }
});

app.get('/api/assignment/:id/edit', requireAuth, (req, res) => {
  const assessment = assignments.getAssignment(req.params.id);
  if (!assessment) return res.status(404).json({ error: 'Assessment not found.' });
  if (assessment.teacherId !== req.userId) return res.status(403).json({ error: 'Not your assessment.' });
  if (assessment.type !== 'assessment') {
    if (!assignments.legacyContentEditable(assessment)) return res.status(409).json({ error: 'Questions cannot be changed after learner work has been saved.' });
    return res.json({ assignmentId: assessment.id, type: assessment.type, version: assessment.version || 1, content: assessment.content });
  }
  if (!assignments.assessmentContentEditable(assessment)) {
    return res.status(409).json({ code: 'assessment_content_locked', error: 'Questions cannot be changed after a learner has started this class run.' });
  }
  res.json({
    assessmentId: assessment.id,
    rosterId: assessment.rosterId || null,
    cutoffAt: assessment.cutoffAt || null,
    status: assessment.status,
    assessment: {
      title: assessment.title,
      subject: assessment.subject,
      grade: assessment.grade,
      assessmentType: assessment.assessmentType,
      deliveryMode: assignments.deliveryState(assessment).mode,
      totalMarks: assessment.totalMarks,
      objectives: assessment.objectives || [],
      instructions: assessment.content && assessment.content.instructions || '',
      sections: assessment.sections || [],
      lessonWorkspaceId: assessment.lessonWorkspaceId || null,
      unitId: assessment.unitId || null,
      unitName: assessment.unitName || null,
    },
  });
});

app.patch('/api/assignment/:id/content', requireAuth, (req, res) => {
  const assessment = assignments.getAssignment(req.params.id);
  if (!assessment) return res.status(404).json({ error: 'Assessment not found.' });
  if (assessment.teacherId !== req.userId) return res.status(403).json({ error: 'Not your assessment.' });
  if (assessment.type !== 'assessment') {
    try {
      const updated = assignments.updateLegacyContent(assessment.id, req.body || {});
      return res.json({ ok: true, assignmentId: updated.id, version: updated.version });
    } catch (error) { return res.status(error.status || 400).json({ error: error.message }); }
  }
  try {
    const updated = assignments.updateAssessmentContent(
      assessment.id,
      req.body && req.body.assessment,
      req.body && Object.prototype.hasOwnProperty.call(req.body, 'cutoffAt') ? req.body.cutoffAt : undefined,
    );
    res.json({
      ok: true, assessmentId: updated.id, assignmentId: updated.id, path: `/assignment/${updated.id}`,
      roomCode: updated.roomCode, totalMarks: updated.totalMarks,
      sectionCount: updated.sections.length, questionCount: updated.content.questions.length,
      version: updated.version, status: updated.status,
    });
  } catch (err) {
    res.status(err.status || 400).json({ code: err.code || 'assessment_content_update_failed', error: err.message });
  }
});

app.patch('/api/assignment/:id/live-state', requireAuth, (req, res) => {
  const a = assignments.getAssignment(req.params.id);
  if (!a) return res.status(404).json({ error: 'Assessment not found.' });
  if (a.teacherId !== req.userId) return res.status(403).json({ error: 'Not your assessment.' });
  if (a.status === 'draft') return res.status(409).json({ code: 'assessment_not_published', error: 'Review and publish the duplicated assessment before starting it.' });
  try {
    const updated = assignments.updateDelivery(
      a.id,
      String(req.body && req.body.action || ''),
      req.body && req.body.questionIndex,
    );
    if (!updated) return res.status(400).json({ error: 'This item does not support live classroom controls.' });
    res.json({
      ok: true,
      delivery: assignments.deliveryState(updated),
      progress: assignments.draftProgress(updated),
      questionProgress: assignments.questionAnswerProgress(updated),
    });
  } catch (err) { res.status(400).json({ error: err.message }); }
});

app.get('/api/assignment/:id/presentation', requireAuth, (req, res) => {
  const a = assignments.getAssignment(req.params.id);
  if (!a) return res.status(404).json({ error: 'Assessment not found.' });
  if (a.teacherId !== req.userId) return res.status(403).json({ error: 'Not your assessment.' });
  if (a.type !== 'assessment') return res.status(400).json({ error: 'This item has no assessment presentation.' });
  const questionProgress = assignments.questionAnswerProgress(a);
  const cohort = a.rosterId ? assignmentCohortStudents(a).filter(s=>!assignments.isAbsent(a,s.id)) : [];
  const cohortSize = a.rosterId ? cohort.length : null;
  const question = questionProgress.question;
  const delivery = assignments.deliveryState(a);
  const activeSection = delivery.activeSectionIndex >= 0 ? (a.sections || [])[delivery.activeSectionIndex] || null : null;
  // The classroom presentation is teacher-authenticated. Give the teacher a
  // useful, class-scoped follow-up list, but never send answers, marks, or
  // school IDs to the projector page.
  const pickerLabels = new Map(classListForAssignment(a)
    .map(student => [student.handle, student.label]));
  const draftsByStudent = new Map(assignments.loadDrafts(a.id)
    .map(draft => [roster.normalizeStudentId(draft.studentId), draft]));
  const awaitingLearners = question
    ? cohort.filter(student => {
      const draft = draftsByStudent.get(roster.normalizeStudentId(student.id));
      return assignments.incompleteAssessmentAnswers([question], draft && draft.answers).length > 0;
    }).map(student => pickerLabels.get(studentHandle(a.id, student.id)) || learnerPickerLabel(student.name))
    : [];
  res.json({
    id: a.id,
    title: a.title,
    assessmentType: a.assessmentType,
    delivery,
    slides: assignments.presentationSlides(a),
    questionSyncAvailable: !!(activeSection && activeSection.type !== 'practical' && questionProgress.questionCount),
    currentQuestion: question ? {
      id: question.id,
      question: question.question,
      options: question.kind === 'mcq' ? question.options || [] : null,
      number: questionProgress.questionIndex + 1,
      total: questionProgress.questionCount,
      sectionTitle: question.sectionTitle || '',
    } : null,
    responseProgress: {
      answered: questionProgress.answeredCount,
      joined: questionProgress.participantCount,
      assigned: cohortSize,
      awaitingCount: awaitingLearners.length,
      awaitingLearners,
    },
  });
});

// Public: resolve a Room Code to EITHER a game or an assignment (shared join flow).
app.get('/api/join', (req, res) => {
  const code = String(req.query.code || '').trim().toUpperCase();
  if (!code) return res.status(400).json({ error: 'Enter a Room Code.' });
  if (/^[A-F0-9]{10}$/.test(code)) {
    const mission = moonquestStore.findCode(code);
    if (mission && mission.phase !== 'ended' && process.env.MOONQUEST_ENABLED !== 'false') return res.json({type:'moonquest',id:mission.id,url:'/moonquest/join?code='+code});
  }
  const gameId = games.getRoomCode(code);
  if (gameId) return res.json({ type: 'game', id: gameId });
  const assignmentId = assignments.getRoomCode(code);
  if (assignmentId) {
    const assignment = assignments.getAssignment(assignmentId);
    if (assignment && assignment.type === 'assessment' && assignment.status === 'draft') {
      return res.status(409).json({ code: 'assessment_not_published', error: 'Your teacher is still editing this test or project.' });
    }
    return res.json({ type: 'assignment', id: assignmentId });
  }
  res.status(404).json({ error: 'Room not found. Check the code and try again.' });
});

// Legacy "my work" lookup: a student with an established PIN can see every
// game/assignment they have submitted across rosters. First-time rostered
// learners are sent through /start so a raw Student ID is never enough to
// disclose their work or full name.
// Only rostered games/assignments are included — a free-form typed name on a
// no-roster activity can't be reliably tied back to this ID.
// Pure data gather, no auth/response concerns — shared by the legacy
// query-string endpoint and the session-based /api/student/my-work so
// they can never drift out of sync.
function gatherWork(studentId, includeFreeform, teacherScope = null) {
  studentId = roster.normalizeStudentId(studentId);
  const matches = roster.findStudentAcrossAllTeachers(studentId).filter(m => !teacherScope || m.teacherId === teacherScope);
  const work = [];
  const verifiedGames = new Set();
  let name = null;

  for (const m of matches) {
    const teacher = getUserById(m.teacherId) || {};
    name = name || m.name;
    for (const g of games.listTeacherGames(m.teacherId, { includeDeleted: true })) {
      const gameKey = `${m.teacherId}:${g.id}`;
      if (verifiedGames.has(gameKey)) continue;
      if (!games.hasRoster(g, m.rosterId)) continue;
      const mine = games.getResults(g.id).find(r => roster.normalizeStudentId(r.studentId) === studentId && (!r.rosterId || r.rosterId === m.rosterId));
      if (mine) {
        work.push({ kind: 'game', id: g.id, title: g.lessonTitle, subject: g.subject, topic: g.topic, teacherName: teacher.name || '', score: mine.score, total: mine.total, at: mine.at, path: g.deletedAt ? null : '/play/' + g.id, verified: true });
        verifiedGames.add(gameKey);
      }
    }
    for (const a of assignments.listTeacherAssignments(m.teacherId)) {
      if (a.rosterId !== m.rosterId) continue;
      const sub = assignments.getSubmission(a.id, studentId);
      if (sub) {
        const rec = assignments.getAssignment(a.id);
        const released = learnerResultsReleased(rec);
        work.push({ kind: 'assignment', id: a.id, title: a.title, subject: a.subject, topic: a.topic, type: a.type, teacherName: teacher.name || '', released, totalMarks: released ? sub.totalMarks : null, maxMarks: sub.maxMarks, at: sub.submittedAt, path: '/assignment/' + a.id, verified: true });
      }
    }
  }

  // Opt-in only — a no-roster activity stores whatever raw text the student
  // typed as their "name", with no verification at all. Matching on that
  // text can collide across different real students (two "John"s), so these
  // results are flagged verified:false and only searched when explicitly
  // asked for. Scans every teacher's every no-roster activity — unindexed,
  // matches this app's small-scale file model.
  if (includeFreeform) {
    const norm = s => String(s || '').trim().toLowerCase();
    const target = norm(studentId);
    const seen = new Set(work.map(w => w.kind + ':' + w.id));
    for (const teacherId of listAllUserIds()) {
      const teacher = getUserById(teacherId) || {};
      for (const g of games.listTeacherGames(teacherId, { includeDeleted: true })) {
        if (games.getRosterIds(g).length || seen.has('game:' + g.id)) continue;
        const mine = games.getResults(g.id).find(r => norm(r.studentId) === target || norm(r.name) === target);
        if (mine) { work.push({ kind: 'game', id: g.id, title: g.lessonTitle, subject: g.subject, topic: g.topic, teacherName: teacher.name || '', score: mine.score, total: mine.total, at: mine.at, path: g.deletedAt ? null : '/play/' + g.id, verified: false }); seen.add('game:' + g.id); }
      }
      for (const a of assignments.listTeacherAssignments(teacherId)) {
        if (a.rosterId || seen.has('assignment:' + a.id)) continue;
        const mine = assignments.getSubmissions(a.id).find(s => norm(s.studentId) === target || norm(s.name) === target);
        if (mine) {
          const released = learnerResultsReleased(assignments.getAssignment(a.id));
          work.push({ kind: 'assignment', id: a.id, title: a.title, subject: a.subject, topic: a.topic, type: a.type, teacherName: teacher.name || '', released, totalMarks: released ? mine.totalMarks : null, maxMarks: mine.maxMarks, at: mine.submittedAt, path: '/assignment/' + a.id, verified: false });
          seen.add('assignment:' + a.id);
        }
      }
    }
  }

  work.sort((x, y) => String(y.at || '').localeCompare(String(x.at || '')));
  return { name, work };
}

app.get('/api/my-work', (req, res) => {
  const studentId = roster.normalizeStudentId(req.query.studentId);
  if (!studentId) return res.status(400).json({ error: 'Enter your Student ID.' });
  const pin = req.query.pin ? String(req.query.pin).trim() : '';
  const includeFreeform = req.query.includeFreeform === '1' || req.query.includeFreeform === 'true';

  const matches = roster.findStudentAcrossAllTeachers(studentId);
  // PIN is a single global account per Student ID (student-account.js), so one
  // check covers every roster this ID appears in. A known rostered ID with no
  // PIN must establish its verified student session through /start first.
  const pinState = studentAccount.getAccountState(studentId);
  if (pinState === 'set') {
    if (!pin) return res.status(428).json({ needsPin: true, error: 'Enter your PIN to continue.' });
    if (!studentAccount.verifyPin(studentId, pin)) return res.status(403).json({ error: 'Incorrect PIN.' });
  } else if (matches.length) {
    return res.status(428).json({
      code: 'STUDENT_PIN_SETUP_REQUIRED',
      needsPinSetup: true,
      path: '/start',
      error: 'Set up your learner PIN on the student sign-in page to view your work.',
    });
  }

  const { name, work } = gatherWork(studentId, includeFreeform);
  if (!work.length) return res.status(404).json({ error: 'Student ID not found. Check with your teacher.' });
  res.json({ name: name || studentId, work });
});

// ── Unified student entry point (one link: Student ID -> PIN setup/verify
// -> browse "my work" + join by Room Code, no re-entering credentials) ─────

// Single endpoint for both first-time setup and returning verification —
// same pattern as /api/assignment/:id/enter, just not scoped to one activity.
app.post('/api/student/login', (req, res) => {
  const studentId = roster.normalizeStudentId(req.body && req.body.studentId);
  if (!studentId) return res.status(400).json({ error: 'Enter your Student ID.' });
  const pin = req.body && req.body.pin ? String(req.body.pin).trim() : '';

  const matches = roster.findStudentAcrossAllTeachers(studentId);
  if (!matches.length) return res.status(404).json({ error: 'Student ID not found. Check with your teacher.' });
  const displayName = matches[0].name;

  const pinState = studentAccount.getAccountState(studentId);
  if (pinState === 'unset') {
    if (!pin) return res.status(428).json({ needsPinSetup: true, error: 'Set up a 4-digit PIN to continue.' });
    if (!/^\d{4}$/.test(pin)) return res.status(400).json({ error: 'PIN must be exactly 4 digits.' });
    if (!studentAccount.setPin(studentId, pin)) return res.status(409).json({ error: pinSetupConflict(studentId, pin, 'A PIN was just set for this ID — enter it instead.') });
  } else {
    if (!pin) return res.status(428).json({ needsPin: true, error: 'Enter your PIN to continue.' });
    if (!studentAccount.verifyPin(studentId, pin)) return res.status(403).json({ error: 'Incorrect PIN.' });
  }

  res.cookie(STUDENT_COOKIE, issueStudentToken(studentId, displayName), cookieOptions(30 * 24 * 60 * 60 * 1000));
  res.json({ name: displayName });
});

app.get('/api/student/google/pending', (req, res) => {
  const pending = pendingStudentSocial(req);
  if (!pending || pending.provider !== 'google') return res.status(404).json({ error: 'Google sign-in has expired. Try again.' });
  res.json({ provider: 'google', email: pending.email, name: pending.name || '' });
});

// First Google use: prove the existing learner account once with Student ID
// and PIN, then attach the verified provider identity to that same record.
app.post('/api/student/google/link', (req, res) => {
  const pending = pendingStudentSocial(req);
  if (!pending || pending.provider !== 'google') return res.status(401).json({ error: 'Google sign-in has expired. Try again.' });
  const studentId = roster.normalizeStudentId(req.body && req.body.studentId);
  if (!studentId) return res.status(400).json({ error: 'Enter your Student ID.' });
  const matches = roster.findStudentAcrossAllTeachers(studentId);
  if (!matches.length) return res.status(404).json({ error: 'Student ID not found. Check with your teacher.' });
  if (studentAccount.getAccountState(studentId) === 'unset') {
    return res.status(428).json({ teacherPinRequired: true, error: 'Ask your teacher to give you a PIN first. Then connect Google again.' });
  }
  const pin = String(req.body && req.body.pin || '').trim();
  if (!pin) return res.status(428).json({ needsPin: true, error: 'Enter your current PIN to connect Google.' });
  if (!/^\d{4}$/.test(pin)) return res.status(400).json({ error: 'PIN must be exactly 4 digits.' });
  if (!studentAccount.verifyPin(studentId, pin)) return res.status(403).json({ error: 'Incorrect PIN.' });
  const linked = studentAccount.linkIdentity(studentId, pending);
  if (!linked.ok) {
    const message = linked.code === 'identity_in_use'
      ? 'This Google account is already connected to another learner. Ask your teacher for help.'
      : 'Google could not be connected. Try again.';
    return res.status(409).json({ error: message });
  }
  const displayName = matches[0].name || studentId;
  res.cookie(STUDENT_COOKIE, issueStudentToken(studentId, displayName), cookieOptions(30 * 24 * 60 * 60 * 1000));
  res.clearCookie(STUDENT_SOCIAL_LINK_COOKIE);
  audit.log('student.social_link', { provider: 'google', studentId, email: pending.email, ip: req.ip });
  res.json({ ok: true, name: displayName, path: safeLocalReturn(pending.returnTo) });
});

app.post('/api/student/pin/reset-request', (req, res) => {
  const studentId = roster.normalizeStudentId(req.body && req.body.studentId);
  if (!studentId) return res.status(400).json({ error: 'Enter your Student ID.' });
  const ok = studentAccount.requestPinReset(studentId);
  if (!ok) return res.status(404).json({ error: 'No account found for this ID yet.' });
  res.json({ ok: true });
});

// Already-logged-in check — lets /start skip straight to the dashboard on repeat visits.
app.get('/api/student/me', requireStudentAccess, (req, res) => res.json({ studentId: req.studentSession.studentId, name: req.studentSession.name }));

app.post('/api/student/logout', (req, res) => {
  res.clearCookie(STUDENT_COOKIE);
  res.clearCookie(GAME_COOKIE);
  res.json({ ok: true });
});

// Same data as /api/my-work, but identity comes from the verified session —
// no PIN passed in a URL query string.
app.get('/api/student/activities', requireStudentAccess, (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(require('./student-activities').discover(req.studentSession.studentId, {
    roster, games, assignments, moonquest: moonquestStore, fish: fishQuestLive, colony: colonyQuestMultiplayer,
  }));
});

app.get('/api/student/my-work', requireStudentAccess, (req, res) => {
  const includeFreeform = req.query.includeFreeform === '1' || req.query.includeFreeform === 'true';
  const { work } = gatherWork(req.studentSession.studentId, includeFreeform);
  res.json({ name: req.studentSession.name, work });
});

// Join a game/assignment by Room Code using the already-verified identity —
// no re-entering Student ID/PIN. Issues the same scoped lc_game session the
// old per-activity /enter flow does, so the target page just works.
app.post('/api/student/join-room', requireStudentAccess, (req, res) => {
  const code = String(req.body && req.body.code || '').trim().toUpperCase();
  if (!code) return res.status(400).json({ error: 'Enter a Room Code.' });
  const { studentId, name } = req.studentSession || {};
  if (!studentId) return res.status(401).json({ error: 'Not signed in.' });

  if (/^[A-F0-9]{10}$/.test(code)) {
    const mission = moonquestStore.findCode(code);
    if (!mission || mission.phase === 'ended' || process.env.MOONQUEST_ENABLED === 'false') return res.status(404).json({error:'This mission is unavailable. Check the room code.'});
    if (mission.test) return res.json({type:'moonquest',id:mission.id,path:'/moonquest/join?code='+code});
    const learner = mission.students.find(st => roster.normalizeStudentId(st.id) === roster.normalizeStudentId(studentId));
    if (!learner) return res.status(403).json({error:"You're not on the class list for this mission."});
    moonquestStore.join(mission.id, learner.id);
    const token = jwt.sign({type:'moonquest',sessionId:mission.id,studentId:learner.id}, sessionSecret(), {expiresIn:'12h'});
    return res.json({type:'moonquest',id:mission.id,token,path:'/moonquest?session='+mission.id});
  }
  const gameId = games.getRoomCode(code);
  const assignmentId = !gameId && assignments.getRoomCode(code);
  if (!gameId && !assignmentId) return res.status(404).json({ error: 'Room not found. Check the code and try again.' });

  if (gameId) {
    const g = games.getGame(gameId);
    if (games.isStudentRemoved(g, studentId)) return res.status(403).json({ error: 'Your teacher has removed you from this game.' });
    let displayName = name;
    let matchedRosterId = null;
    if (games.getRosterIds(g).length) {
      const match = studentInGameRosters(g, studentId);
      if (!match) return res.status(403).json({ error: "You're not on a class list for this game." });
      displayName = match.student.name;
      matchedRosterId = match.rosterId;
    }
    games.recordParticipant(gameId, studentId, displayName);
    const token = issueGameToken({ gameId, studentId, name: displayName, rosterId: matchedRosterId });
    res.cookie(GAME_COOKIE, token, cookieOptions(30 * 24 * 60 * 60 * 1000));
    return res.json({ type: 'game', id: gameId, path: '/play/' + gameId });
  }
  const a = assignments.getAssignment(assignmentId);
  let displayName = name;
  if (a.rosterId) {
    const s = assignmentStudentInCohort(a, studentId);
    if (!s) return res.status(403).json({ error: "You're not on the roster for this assignment." });
    displayName = s.name;
  }
  const token = issueGameToken({ assignmentId, studentId, name: displayName }, 'assignment');
  res.cookie(GAME_COOKIE, token, cookieOptions(30 * 24 * 60 * 60 * 1000));
  res.json({ type: 'assignment', id: assignmentId, path: '/assignment/' + assignmentId });
});

// LessonScope Practice is an isolated, feature-flagged student experience.
// It reuses the verified roster Student ID/PIN session but keeps its evidence
// model separate from knowledge games and graded assignments.
app.get('/api/practice/status', (req, res) => {
  res.json({
    enabled: practice.enabled(),
    studentPath: '/student/practice',
    guestPath: '/student/practice/guest',
    teacherPath: '/practice',
  });
});

app.get('/api/practice/catalog', requirePracticeEnabled, (req, res) => {
  res.json({ activities: practice.listActivities() });
});

app.get('/api/practice/live-sessions', requirePracticeEnabled, requireAuth, (req, res) => {
  if (req.user && req.user.role === 'student') return res.status(403).json({ error: 'Teacher account required.' });
  res.json({ rooms: practiceLive.teacherRooms(req.userId) });
});

app.post('/api/practice/live-sessions', requirePracticeEnabled, requireAuth, (req, res) => {
  if (req.user && req.user.role === 'student') return res.status(403).json({ error: 'Teacher account required.' });
  try {
    const rosterId = String(req.body && req.body.rosterId || '').trim();
    const classRoster = rosterId ? roster.getRoster(req.userId, rosterId) : null;
    if (rosterId && !classRoster) return res.status(404).json({ error: 'That saved class could not be found.', code: 'roster_not_found' });
    const room = practiceLive.createRoom({
      teacherId: req.userId,
      activityId: req.body && req.body.activityId,
      mode: req.body && req.body.mode || 'classwork',
      roster: classRoster,
      audioPolicy: req.body && req.body.audioPolicy,
      durationMinutes: req.body && req.body.durationMinutes,
      availabilityDays: req.body && req.body.availabilityDays,
    });
    const activityId = room.activity && room.activity.id;
    const world = activityId === 'typing-academy' ? '&world=typing' : activityId === 'g3-keyboard-kingdom' ? '&world=g3' : '';
    res.status(201).json({ room, joinPath: `/student/practice/guest?session=${room.code}${world}` });
  } catch (err) {
    res.status(err.code === 'activity_not_found' ? 404 : 400).json({ error: err.message, code: err.code || 'room_create_failed' });
  }
});

app.post('/api/practice/live-sessions/:code/start', requirePracticeEnabled, requireAuth, (req, res) => {
  if (req.user && req.user.role === 'student') return res.status(403).json({ error: 'Teacher account required.' });
  try {
    res.json({ room: practiceLive.startRoom(req.params.code, req.userId) });
  } catch (err) {
    const status = err.code === 'forbidden' ? 403
      : err.code === 'room_not_found' ? 404
        : err.code === 'room_closed' ? 410
          : 400;
    res.status(status).json({ error: err.message, code: err.code || 'room_start_failed' });
  }
});

app.patch('/api/practice/live-sessions/:code/pause', requirePracticeEnabled, requireAuth, (req, res) => {
  if (req.user && req.user.role === 'student') return res.status(403).json({ error: 'Teacher account required.' });
  try {
    res.json({ room: practiceLive.setRoomPaused(req.params.code, req.userId, req.body && req.body.paused !== false) });
  } catch (err) {
    const status = err.code === 'forbidden' ? 403
      : err.code === 'room_not_found' ? 404
        : err.code === 'room_closed' ? 410
          : 400;
    res.status(status).json({ error: err.message, code: err.code || 'room_pause_failed' });
  }
});

app.patch('/api/practice/live-sessions/:code/stage', requirePracticeEnabled, requireAuth, (req, res) => {
  if (req.user && req.user.role === 'student') return res.status(403).json({ error: 'Teacher account required.' });
  try {
    res.json({ room: practiceLive.setRoomStage(req.params.code, req.userId, req.body && req.body.stage) });
  } catch (err) {
    const status = err.code === 'forbidden' ? 403
      : err.code === 'room_not_found' ? 404
        : err.code === 'room_closed' ? 410
          : 400;
    res.status(status).json({ error: err.message, code: err.code || 'room_stage_failed' });
  }
});

app.patch('/api/practice/live-sessions/:code/audio', requirePracticeEnabled, requireAuth, (req, res) => {
  if (req.user && req.user.role === 'student') return res.status(403).json({ error: 'Teacher account required.' });
  try {
    res.json({ room: practiceLive.updateRoomAudio(req.params.code, req.userId, req.body || {}) });
  } catch (err) {
    const status = err.code === 'forbidden' ? 403
      : err.code === 'room_not_found' ? 404
        : err.code === 'room_closed' ? 410
          : 400;
    res.status(status).json({ error: err.message, code: err.code || 'room_audio_failed' });
  }
});

app.delete('/api/practice/live-sessions/:code', requirePracticeEnabled, requireAuth, (req, res) => {
  if (req.user && req.user.role === 'student') return res.status(403).json({ error: 'Teacher account required.' });
  try {
    res.json({ room: practiceLive.closeRoom(req.params.code, req.userId) });
  } catch (err) {
    const status = err.code === 'forbidden' ? 403 : err.code === 'room_not_found' ? 404 : 400;
    res.status(status).json({ error: err.message, code: err.code || 'room_close_failed' });
  }
});

app.get('/api/practice/live-sessions/:code', requirePracticeEnabled, (req, res) => {
  try {
    const token = req.get('X-Practice-Participant') || '';
    res.json(practiceLive.getRoomForParticipant(req.params.code, token));
  } catch (err) {
    const status = err.code === 'room_not_found' ? 404 : err.code === 'room_closed' ? 410 : 400;
    res.status(status).json({ error: err.message, code: err.code || 'room_unavailable' });
  }
});

app.get('/api/practice/live-sessions/:code/join', requirePracticeEnabled, (req, res) => {
  try {
    const join = practiceLive.getJoinRoster(req.params.code);
    const activityId = `practice:${join.code}`;
    res.json({
      code: join.code,
      title: join.activityTitle,
      hasRoster: Boolean(join.roster),
      rosterName: join.roster && join.roster.name,
      students: join.roster ? learnerPickerEntries(join.roster.students, activityId) : [],
    });
  } catch (err) {
    const status = err.code === 'room_not_found' ? 404 : err.code === 'room_closed' ? 410 : 400;
    res.status(status).json({ error: err.message, code: err.code || 'room_unavailable' });
  }
});

app.post('/api/practice/live-sessions/:code/join', requirePracticeEnabled, (req, res) => {
  try {
    const join = practiceLive.getJoinRoster(req.params.code);
    let input = req.body || {};
    if (join.roster) {
      const activityId = `practice:${join.code}`;
      const wantedHandle = String(input.handle || '');
      const student = join.roster.students.find((candidate) => studentHandle(activityId, candidate.id) === wantedHandle);
      if (!student) return res.status(403).json({ error: 'Choose your name from this class.', code: 'student_not_in_roster' });
      const studentId = roster.normalizeStudentId(student.id);
      const pin = String(input.pin || '').trim();
      const pinState = studentAccount.getAccountState(studentId);
      if (optionalStudentSession(req)?.studentId === studentId) {
        // Already authenticated as this roster learner; no second PIN challenge.
      } else if (pinState === 'unset') {
        if (!pin) return res.status(428).json({ needsPinSetup: true, error: 'Set up a 4-digit PIN to continue.' });
        if (!/^\d{4}$/.test(pin)) return res.status(400).json({ error: 'PIN must be exactly 4 digits.' });
        if (!studentAccount.setPin(studentId, pin)) return res.status(409).json({ error: pinSetupConflict(studentId, pin, 'A PIN was just set for this learner. Enter it instead.') });
      } else {
        if (!pin) return res.status(428).json({ needsPin: true, error: 'Enter your PIN to continue.' });
        if (!studentAccount.verifyPin(studentId, pin)) return res.status(403).json({ error: 'Incorrect PIN.' });
      }
      input = { studentId };
    }
    res.status(201).json(practiceLive.joinRoom(req.params.code, input));
  } catch (err) {
    const status = err.code === 'room_not_found' ? 404 : err.code === 'room_closed' ? 410 : 400;
    res.status(status).json({ error: err.message, code: err.code || 'room_join_failed' });
  }
});

app.post('/api/practice/live-sessions/:code/checkpoints', requirePracticeEnabled, (req, res) => {
  try {
    const token = req.get('X-Practice-Participant') || '';
    res.json(practiceLive.checkpointRoom(req.params.code, token, req.body || {}));
  } catch (err) {
    const status = err.code === 'participant_not_found' ? 401
      : err.code === 'room_not_found' ? 404
        : err.code === 'room_closed' ? 410
          : err.code === 'step_out_of_order' || err.code === 'attempt_complete' || err.code === 'room_not_started' ? 409
            : 400;
    res.status(status).json({ error: err.message, code: err.code || 'invalid_checkpoint' });
  }
});

app.get('/api/practice/preview', requirePracticeEnabled, requireAuth, (req, res) => {
  if (req.user && req.user.role === 'student') return res.status(403).json({ error: 'Teacher account required.' });
  res.json({
    preview: true,
    teacher: {
      id: req.userId,
      name: req.user.name || req.user.displayName || req.user.email || 'Teacher',
    },
    activities: practice.listActivities(),
  });
});

app.get('/api/practice/student/home', requirePracticeEnabled, requireStudentAccess, (req, res) => {
  res.json({
    student: { studentId: req.studentSession.studentId, name: req.studentSession.name },
    activities: practice.listActivities(),
    attempts: practice.studentSummary(req.studentSession.studentId),
  });
});

app.post('/api/practice/attempts', requirePracticeEnabled, requireStudentAccess, (req, res) => {
  try {
    const result = practice.createAttempt({
      studentId: req.studentSession.studentId,
      studentName: req.studentSession.name,
      activityId: req.body && req.body.activityId,
    });
    res.status(result.resumed ? 200 : 201).json(result);
  } catch (err) {
    res.status(err.code === 'activity_not_found' ? 404 : 400).json({ error: err.message });
  }
});

app.post('/api/practice/attempts/:id/checkpoints', requirePracticeEnabled, requireStudentAccess, (req, res) => {
  try {
    const result = practice.checkpointAttempt(req.params.id, req.studentSession.studentId, req.body || {});
    res.json(result);
  } catch (err) {
    const status = err.code === 'forbidden' ? 403
      : err.code === 'attempt_not_found' ? 404
        : err.code === 'step_out_of_order' || err.code === 'attempt_complete' ? 409
          : 400;
    res.status(status).json({ error: err.message, code: err.code || 'invalid_checkpoint' });
  }
});

app.get('/api/practice/results', requirePracticeEnabled, requireAuth, (req, res) => {
  if (req.user && req.user.role === 'student') return res.status(403).json({ error: 'Teacher account required.' });
  const rosterRecords = roster.listRosters(req.userId)
    .map((summary) => roster.getRoster(req.userId, summary.id))
    .filter(Boolean);
  const students = new Map();
  for (const classRoster of rosterRecords) {
    for (const student of classRoster.students || []) {
      const id = roster.normalizeStudentId(student.id);
      if (!students.has(id)) students.set(id, { id, name: student.name, rosters: [] });
      students.get(id).rosters.push({ id: classRoster.id, name: classRoster.name });
    }
  }
  const results = practice.teacherResults([...students.keys()]).map((result) => ({
    ...result,
    studentName: (students.get(result.studentId) || {}).name || result.studentName,
    rosters: (students.get(result.studentId) || {}).rosters || [],
  }));
  res.json({ activities: practice.listActivities(), students: [...students.values()], results });
});

// Student: enter an assignment with their Student ID — issues a short-lived session.
// A PIN protects one identity. Which identity depends on where the name came
// from, and the difference matters:
//
//   ROSTER — the key is the school's own student ID, which is unique to a
//   child across every class they are in, so one PIN follows them everywhere.
//
//   OPEN LINK — the key is a name someone typed, and names are not unique.
//   Keyed globally, the first "Ama Okafor" anywhere would own that name for
//   every teacher on the platform, and a child in another school could not
//   join under their own name. So an open game's claims are scoped to that
//   game and expire with it.
function pinKeyFor(activityId, studentId, hasRoster) {
  return hasRoster ? studentId : `open:${activityId}:${studentId}`;
}

// Names shown on a join screen belong to children, and a game link is
// shareable by definition. In Vietnamese school lists the family name is
// commonly first, while learners recognise the final two name parts. Keep the
// older first-name + surname-initial form for two-part names and show only the
// final two parts of longer names (for example Hoàng Mỹ Chi -> Mỹ Chi).
// A handle standing in for a student ID on a public page.
//
// The join screen has to name the children so a child can find themselves,
// but it must not publish the school's own identifiers — those are often
// admission numbers, and the endpoint is reachable by anyone holding the game
// link. So the list carries a handle that means nothing outside this activity,
// and the server turns it back into the real ID on entry.
//
// Derived rather than stored: an HMAC of the activity and the student ID under
// the session secret, so it is stable for one activity, different for every
// other, and not reversible by whoever is holding the link.
function studentHandle(activityId, studentId) {
  return crypto.createHmac('sha256', sessionSecret())
    .update(`${activityId}:${roster.normalizeStudentId(studentId)}`)
    .digest('hex').slice(0, 16);
}

function pinSetupConflict(studentId, pin, fallback) {
  return studentAccount.isRetiredTemporaryPin(studentId, pin)
    ? 'That temporary class PIN has expired or was already used. Choose your own new 4-digit PIN.'
    : fallback;
}

// Resolve a handle from the join screen back to the student it stands for.
// Returns null for anything that is not a handle for a child in THIS class,
// so a guessed or copied handle from another game resolves to nobody.
function studentFromHandle(teacherId, rosterId, activityId, handle) {
  const r = roster.getRoster(teacherId, rosterId);
  if (!r || !Array.isArray(r.students)) return null;
  const wanted = String(handle || '');
  if (!wanted) return null;
  return r.students.find((student) => studentHandle(activityId, student.id) === wanted) || null;
}

function learnerPickerLabel(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'Student';
  if (parts.length >= 3) return parts.slice(-2).join(' ');
  if (parts.length === 2) return `${parts[0]} ${parts[1][0].toUpperCase()}.`;
  return parts[0];
}

function learnerPickerEntries(students, activityId) {
  const prepared = students.map(student => {
    const parts = String(student.name || '').trim().split(/\s+/).filter(Boolean);
    return {
      student,
      base: learnerPickerLabel(student.name),
      family: parts.length >= 3 ? parts[0] : '',
      prefix: parts.length >= 3 ? parts.slice(0, -2).join(' ') : '',
    };
  });
  const baseCounts = new Map();
  for (const item of prepared) baseCounts.set(item.base, (baseCounts.get(item.base) || 0) + 1);
  const firstPass = prepared.map(item => ({
    ...item,
    label: baseCounts.get(item.base) > 1 && item.family ? `${item.base} (${item.family})` : item.base,
  }));
  const labelCounts = new Map();
  for (const item of firstPass) labelCounts.set(item.label, (labelCounts.get(item.label) || 0) + 1);
  const secondPass = firstPass.map(item => ({
    ...item,
    label: labelCounts.get(item.label) > 1 && item.prefix ? `${item.base} (${item.prefix})` : item.label,
  }));
  const finalCounts = new Map();
  for (const item of secondPass) finalCounts.set(item.label, (finalCounts.get(item.label) || 0) + 1);
  const seen = new Map();
  return secondPass.map(item => {
    let label = item.label;
    if (finalCounts.get(label) > 1) {
      const number = (seen.get(label) || 0) + 1;
      seen.set(label, number);
      label = `${label} · ${number}`;
    }
    return { handle: studentHandle(activityId, item.student.id), label };
  });
}

function classListFor(teacherId, rosterId, activityId) {
  const r = roster.getRoster(teacherId, rosterId);
  if (!r || !Array.isArray(r.students)) return [];
  return learnerPickerEntries(r.students, activityId);
}

// Formal assessments keep the exact selected class as a publication snapshot.
// Later edits to the reusable master roster must not add ghost non-submitters
// or lock out a learner who was in the class when the assessment was issued.
function assignmentCohortStudents(assignment) {
  if (assignment && assignment.type === 'assessment' && Array.isArray(assignment.rosterSnapshot)) {
    return assignment.rosterSnapshot;
  }
  const classRoster = assignment && assignment.rosterId
    ? roster.getRoster(assignment.teacherId, assignment.rosterId)
    : null;
  return classRoster && Array.isArray(classRoster.students) ? classRoster.students : [];
}

function assignmentStudentInCohort(assignment, studentId) {
  const wanted = roster.normalizeStudentId(studentId);
  return assignmentCohortStudents(assignment).find(student => roster.normalizeStudentId(student.id) === wanted) || null;
}

function studentFromAssignmentHandle(assignment, handle) {
  const wanted = String(handle || '');
  if (!wanted) return null;
  return assignmentCohortStudents(assignment)
    .find(student => studentHandle(assignment.id, student.id) === wanted) || null;
}

function classListForAssignment(assignment) {
  return learnerPickerEntries(assignmentCohortStudents(assignment), assignment.id);
}

function gameRosterRecords(game, includeRemoved = false) {
  return games.getRosterIds(game)
    .map(rosterId => roster.getRoster(game.teacherId, rosterId))
    .filter(Boolean).map(r => ({ ...r, students: includeRemoved ? r.students : (r.students || []).filter(st => !games.isStudentRemoved(game, st.id)) }));
}

function studentInGameRosters(game, studentId) {
  for (const classRoster of gameRosterRecords(game)) {
    const student = (classRoster.students || []).find(item =>
      roster.normalizeStudentId(item.id) === roster.normalizeStudentId(studentId));
    if (student && !games.isStudentRemoved(game, student.id)) return { student, rosterId: classRoster.id, rosterName: classRoster.name };
  }
  return null;
}

function studentFromGameHandle(game, handle) {
  for (const classRoster of gameRosterRecords(game)) {
    const student = studentFromHandle(game.teacherId, classRoster.id, game.id, handle);
    if (student && !games.isStudentRemoved(game, student.id)) return { student, rosterId: classRoster.id, rosterName: classRoster.name };
  }
  return null;
}

function classListForGame(game) {
  const seen = new Set();
  const students = [];
  for (const classRoster of gameRosterRecords(game)) {
    for (const item of learnerPickerEntries(classRoster.students, game.id)) {
      if (seen.has(item.handle)) continue;
      seen.add(item.handle);
      students.push(item);
    }
  }
  return students;
}

function combinedGameRoster(game, includeGender = false) {
  const records = gameRosterRecords(game);
  if (!records.length) return null;
  const seen = new Set();
  const students = [];
  for (const classRoster of records) {
    for (const student of classRoster.students || []) {
      const id = roster.normalizeStudentId(student.id);
      if (seen.has(id)) continue;
      seen.add(id);
      students.push({ id: student.id, name: student.name, rosterId: classRoster.id, rosterName: classRoster.name, ...(includeGender ? { gender: roster.normalizeGender(student.gender) } : {}) });
    }
  }
  return { id: records.map(item => item.id).join(','), name: records.map(item => item.name).join(' + '), students };
}

function gameSessionCanAccess(game, session) {
  if (!session) return true;
  if (games.isStudentRemoved(game, session.studentId)) return false;
  const rosterIds = games.getRosterIds(game);
  if (!rosterIds.length) return !session.rosterId;
  if (session.rosterId) return rosterIds.includes(session.rosterId);
  // Tokens issued before multi-class support did not record rosterId. Keep
  // those valid only while the learner still appears in an assigned class.
  return !!studentInGameRosters(game, session.studentId);
}

// What the join screen needs, and nothing else.
//
// The full meta routes sit behind a session, which a student does not have
// until they have joined — so the join screen could not find out whether a
// class list existed and guessed "Student ID" for everyone. This carries the
// class list and nothing that could be used to answer the questions.
//
// Deliberately public: the join screen is the one page that must work before
// any session exists. Names are first-name-and-initial for that reason, and
// no answers, questions or marks are included.
app.get('/api/assignment/:id/join', (req, res) => {
  const a = assignments.getAssignment(req.params.id);
  if (!a) return res.status(404).json({ error: 'Assignment not found.' });
  if (rejectUnpublishedAssessment(req, res, a)) return;
  res.json({
    title: a.title, teacherName: a.teacherName || null,
    hasRoster: !!a.rosterId,
    students: a.rosterId ? classListForAssignment(a) : [],
  });
});

app.get('/api/game/:id/join', (req, res) => {
  const g = games.getGame(req.params.id);
  if (!g) return res.status(404).json({ error: 'Game not found.' });
  const hasRoster = games.getRosterIds(g).length > 0;
  res.json({
    lessonTitle: g.lessonTitle, teacherName: g.teacherName || null,
    hasRoster, pinFreeGames: hasRoster && gameJoinPolicy.enabled(g.teacherId),
    students: hasRoster ? classListForGame(g) : [],
  });
});

app.post('/api/assignment/:id/enter', async (req, res) => {
  const a = assignments.getAssignment(req.params.id);
  if (!a) return res.status(404).json({ error: 'Assignment not found.' });
  if (rejectUnpublishedAssessment(req, res, a)) return;
  // The join screen sends a handle, not the school's own ID — see studentHandle.
  // A typed entry (no roster, or a child not on the list) still arrives as text.
  const fromList = a.rosterId
    ? studentFromAssignmentHandle(a, req.body && req.body.handle)
    : null;
  const studentId = fromList
    ? roster.normalizeStudentId(fromList.id)
    : roster.normalizeStudentId(req.body && req.body.studentId);
  if (!studentId) return res.status(400).json({ error: 'Enter your Student ID.' });
  const pin = req.body && req.body.pin ? String(req.body.pin).trim() : '';
  let displayName = roster.displayNameFrom(req.body && req.body.name, studentId);
  if (a.rosterId) {
    const s = fromList || assignmentStudentInCohort(a, studentId);
    if (!s) return res.status(403).json({ error: 'Student ID not found. Check with your teacher.' });
    displayName = s.name;
    const pinState = studentAccount.getAccountState(studentId);
    if (optionalStudentSession(req)?.studentId === studentId) {
      // Already authenticated as this roster learner; no second PIN challenge.
    } else if (pinState === 'unset') {
      if (!pin) return res.status(428).json({ needsPinSetup: true, error: 'Set up a 4-digit PIN to continue.' });
      if (!/^\d{4}$/.test(pin)) return res.status(400).json({ error: 'PIN must be exactly 4 digits.' });
      if (!studentAccount.setPin(studentId, pin)) return res.status(409).json({ error: pinSetupConflict(studentId, pin, 'A PIN was just set for this ID — enter it instead.') });
    } else {
      if (!pin) return res.status(428).json({ needsPin: true, error: 'Enter your PIN to continue.' });
      if (!studentAccount.verifyPin(studentId, pin)) return res.status(403).json({ error: 'Incorrect PIN.' });
    }
  } else {
    // No roster: the name is a claim, so the first person to use it in this
    // game sets its PIN and anyone using it afterwards has to know it. It stops
    // a classmate typing your name; it cannot stop one who watched you type.
    const key = pinKeyFor(a.id, studentId, false);
    const pinState = studentAccount.getAccountState(key);
    if (pinState === 'unset') {
      if (!pin) return res.status(428).json({ needsPinSetup: true, error: 'Choose a 4-digit PIN. You will need it to come back.' });
      if (!/^\d{4}$/.test(pin)) return res.status(400).json({ error: 'PIN must be exactly 4 digits.' });
      if (!studentAccount.setPin(key, pin)) return res.status(409).json({ error: pinSetupConflict(key, pin, 'That name was just taken — pick another, or ask your teacher.') });
    } else {
      if (!pin) return res.status(428).json({ needsPin: true, error: 'Enter your PIN to continue.' });
      if (!studentAccount.verifyPin(key, pin)) return res.status(403).json({ error: 'Incorrect PIN. Ask your teacher if you have forgotten it.' });
    }
  }
  const token = issueGameToken({ assignmentId: a.id, studentId, name: displayName }, 'assignment');
  res.cookie(GAME_COOKIE, token, cookieOptions(30 * 24 * 60 * 60 * 1000));
  res.cookie(STUDENT_COOKIE, issueStudentToken(studentId, displayName), cookieOptions(30 * 24 * 60 * 60 * 1000));
  res.json({ name: displayName });
});

// Student: forgot their PIN — flags it for the teacher; does NOT unlock
// anything by itself (see roster.js's requestPinReset).
app.post('/api/assignment/:id/pin/reset-request', (req, res) => {
  const a = assignments.getAssignment(req.params.id);
  if (!a || !a.rosterId) return res.status(404).json({ error: 'Assignment not found.' });
  if (rejectUnpublishedAssessment(req, res, a)) return;
  const fromList = studentFromAssignmentHandle(a, req.body && req.body.handle);
  const suppliedId = roster.normalizeStudentId(req.body && req.body.studentId);
  const student = fromList || assignmentStudentInCohort(a, suppliedId);
  if (!student) return res.status(403).json({ error: 'Student is not in the class for this assignment.' });
  const studentId = roster.normalizeStudentId(student.id);
  if (!studentId) return res.status(400).json({ error: 'Enter your Student ID.' });
  const ok = studentAccount.requestPinReset(studentId);
  if (!ok) return res.status(404).json({ error: 'No account found for this ID yet.' });
  res.json({ ok: true });
});

// Student: assignment meta (no answer keys).
app.get('/api/assignment/:id', requireAssignmentAccess, (req, res) => {
  const a = assignments.getAssignment(req.params.id);
  if (!a) return res.status(404).json({ error: 'Assignment not found.' });
  if (rejectUnpublishedAssessment(req, res, a)) return;
  const viewer = assignmentViewer(req, res, a);
  if (!viewer) return;
  res.json({ id: a.id, type: a.type, assessmentType: a.assessmentType || null, title: a.title, subject: a.subject, topic: a.topic, grade: a.grade, totalMarks: a.totalMarks || null, teacherName: a.teacherName, hasRoster: !!a.rosterId, students: a.rosterId ? classListForAssignment(a) : [], instructions: a.content.instructions, questionCount: a.content.questions.length, teacherPreview: viewer.teacherPreview, draftScope: viewer.session ? studentHandle(a.id, viewer.session.studentId) : null });
});

// Student: the questions, WITHOUT answer keys/correctIndex.
function allowAssessmentLesson(req, res, record, studentId, start = false) {
  try { assignments.checkLessonAccess(record, studentId, start); return true; }
  catch (error) {
    res.status(error.status || 409).json({ code: error.code || 'assessment_lesson_unavailable', error: error.message });
    return false;
  }
}
function isSchoolFairProject(questions) {
  return questions.every(question => question.kind === 'data-table') &&
    questions.some(question => question.id === 'paper-register-task') &&
    questions.some(question => question.id === 'order-units');
}

function learnerResultsReleased(assessment) {
  return !isSchoolFairProject(assessment?.content?.questions || []) && assignments.isReleased(assessment);
}

function incompletePracticalAnswers(questions, answers) {
  if (!isSchoolFairProject(questions)) return assignments.incompleteAssessmentAnswers(questions, answers);
  return questions.filter(question => {
    const values = answers[question.id];
    return !Array.isArray(values) || values.some(value => value === null);
  });
}

function guidedLessonQuestions(record, questions, taskId) {
  const position = record.content.questions.findIndex(question => question.id === taskId);
  if (!isSchoolFairProject(record.content.questions) || position < 0) return questions.filter(question => question.id === taskId);
  const available = new Set(record.content.questions.slice(0, position + 1).map(question => question.id));
  return questions.filter(question => available.has(question.id));
}

app.get('/api/assignment/:id/lesson-clock', requireAssignmentAccess, (req, res) => {
  const record = assignments.getAssignment(req.params.id);
  if (!record?.lessonPolicy && !record?.makeupWindow) return res.status(404).json({ error: 'Lesson not found.' });
  const session = assignmentStudentSession(req, res, record);
  if (!session) return res.status(401).json({ error: 'Rejoin the lesson.' });
  if (assignments.getSubmission(record.id,session.studentId)) return res.json({alreadySubmitted:true});
  if (!allowAssessmentLesson(req, res, record, session.studentId)) return;
  const window = assignments.makeupWindowFor(record, session.studentId) || assignments.currentLessonWindow(record);
  res.json({ endsAt: window?.endsAt || null, pausedRemainingMs: window?.pausedRemainingMs ?? null, questionId: window?.questionId || null, serverNow: Date.now() });
});
app.get('/api/assignment/:id/take', requireAssignmentAccess, (req, res) => {
  const a = assignments.getAssignment(req.params.id);
  if (!a) return res.status(404).json({ error: 'Assignment not found.' });
  if (rejectUnpublishedAssessment(req, res, a)) return;
  const viewer = assignmentViewer(req, res, a);
  if (!viewer) return;
  const session = viewer.session;
  const already = session && assignments.getSubmission(a.id, session.studentId);
  const makeup = session && assignments.makeupWindowFor(a, session.studentId);
  const lessonWindow = makeup || assignments.currentLessonWindow(a);
  if (session && !already && !allowAssessmentLesson(req, res, a, session.studentId, true)) return;
  const classDelivery = makeup ? {mode: 'self-paced', phase: 'open'} : assignments.deliveryState(a);
  let delivery = classDelivery;
  let visibleQuestions = a.content.questions;
  let activeSection = null;
  const draft = session ? assignments.getDraft(a.id, session.studentId) : null;
  let sectionCompleted = false;
  let learnerProgress = null;
  let activeQuestion = null;
  let questionSyncActive = false;
  if (a.type === 'assessment' && classDelivery.mode === 'live') {
    if (session && ['open', 'marking'].includes(classDelivery.phase)) {
      learnerProgress = assignments.learnerSectionProgress(a, draft);
      activeSection = learnerProgress.section;
      sectionCompleted = learnerProgress.completed;
      if (activeSection && (learnerProgress.index !== classDelivery.activeSectionIndex || classDelivery.phase === 'marking')) {
        delivery = {
          ...classDelivery,
          phase: 'open',
          activeSectionIndex: learnerProgress.index,
          catchingUp: true,
          classPhase: classDelivery.phase,
          classActiveSectionIndex: classDelivery.activeSectionIndex,
        };
      }
    } else {
      activeSection = classDelivery.activeSectionIndex >= 0 ? (a.sections || [])[classDelivery.activeSectionIndex] || null : null;
      sectionCompleted = !!(activeSection && draft && (draft.completedSectionIds || []).includes(activeSection.id));
    }
    if (delivery.phase === 'open' && activeSection) visibleQuestions = a.content.questions.filter(q => q.sectionId === activeSection.id);
    else if (!['marking', 'closed'].includes(delivery.phase)) visibleQuestions = [];
    if (session && activeSection && delivery.phase === 'open' && classDelivery.questionSyncEnabled && activeSection.type !== 'practical') {
      const questionProgress = assignments.learnerQuestionProgress(a, draft, learnerProgress);
      if (questionProgress.question) {
        visibleQuestions = [questionProgress.question];
        questionSyncActive = true;
        activeQuestion = {
          id: questionProgress.question.id,
          number: questionProgress.index + 1,
          total: questionProgress.total,
        };
        if (questionProgress.catchingUp && !delivery.catchingUp) {
          delivery = {
            ...delivery,
            catchingUp: true,
            classPhase: classDelivery.phase,
            classActiveSectionIndex: classDelivery.activeSectionIndex,
            classActiveQuestionIndex: classDelivery.activeQuestionIndex,
          };
        }
      }
    }
  }
  const lessonTask = !already && session && lessonWindow?.questionId;
  if (lessonTask) visibleQuestions = guidedLessonQuestions(a, a.content.questions, lessonTask);
  const schoolFair = isSchoolFairProject(a.content.questions);
  const visibleIds = new Set(visibleQuestions.map(q => q.id));
  const draftAnswers = Object.fromEntries(Object.entries(draft && draft.answers || {}).filter(([id]) => visibleIds.has(id)));
  res.json({
    title: a.title, instructions: a.content.instructions, schoolFair,
    questions: visibleQuestions.map(q => ({
      id: q.id, question: q.question, kind: q.kind, options: q.options || null, marks: q.marks,
      sectionId: q.sectionId || null, sectionTitle: q.sectionTitle || null, sectionInstructions: q.sectionInstructions || '', sectionType: q.sectionType || null,
      ...(q.kind === 'codequest' ? { mission: q.activity.mission, starter: q.activity.starter || [], checkpoint: q.activity.rubric.checkpoint?.cell || null, secondCheckpoint: q.activity.rubric.secondCheckpoint?.cell || null, targetBlocks: q.activity.rubric.improvement?.muchShorter.maxBlocks } : {}),
      ...(q.kind === 'data-table' ? { tableActivity: {
        ...assessmentDataTable.learnerView(q.activity, schoolFair && session ? studentHandle(a.id, session.studentId) + ':' + q.id : null),
        ...(schoolFair ? { requireEveryAnswer: true } : {}),
      } } : {}),
    })),
    delivery, activeSection: activeSection ? { id: activeSection.id, title: activeSection.title, index: delivery.activeSectionIndex, total: a.sections.length } : null,
    draftAnswers, confirmedCode:(draft?.confirmedCode || []).filter(id => visibleIds.has(id)), sectionCompleted, activeQuestion, questionSyncActive,
    alreadySubmitted: !!already,
    ...(session && !already && lessonWindow ? { lessonClock: { questionId: lessonTask || null, number: lessonTask ? a.content.questions.findIndex(q => q.id === lessonTask) + 1 : null, total: a.content.questions.length, endsAt: lessonWindow?.endsAt || null, firstEndsAt: lessonWindow?.firstEndsAt, pausedRemainingMs: lessonWindow?.pausedRemainingMs ?? null, serverNow: Date.now() } } : {}),
  });
});

// Server-side learner drafts make a live test recoverable after a refresh,
// device change, or temporary connection loss. Only the currently open
// section is accepted, so future questions cannot be answered early.
app.post('/api/assignment/:id/draft', requireAssignmentAccess, (req, res) => {
  const a = assignments.getAssignment(req.params.id);
  if (!a) return res.status(404).json({ error: 'Assessment not found.' });
  if (rejectUnpublishedAssessment(req, res, a)) return;
  const session = assignmentStudentSession(req, res, a);
  if (!session) return res.status(401).json({ error: 'Rejoin this assessment to save your work.' });
  if (assignments.assessmentIsFinalised(a)) return res.status(409).json({ code: 'assessment_finalised', error: 'This assessment is finalised.' });
  if (a.type === 'assessment' && assignments.getSubmission(a.id, session.studentId)) {
    return res.status(409).json({ code: 'assessment_already_submitted', error: 'This assessment has already been submitted.' });
  }
  if (!allowAssessmentLesson(req, res, a, session.studentId)) return;
  const makeup = assignments.makeupWindowFor(a, session.studentId);
  const delivery = makeup ? {mode: 'self-paced', phase: 'open'} : assignments.deliveryState(a);
  if (a.type === 'assessment' && delivery.mode === 'live' && !['open', 'marking'].includes(delivery.phase)) return res.status(409).json({ error: delivery.phase === 'paused' ? 'Your teacher paused the assessment.' : 'This section is not open.' });
  const existing = assignments.getDraft(a.id, session.studentId);
  const learnerProgress = delivery.mode === 'live' ? assignments.learnerSectionProgress(a, existing) : null;
  const activeSection = learnerProgress ? learnerProgress.section : null;
  if (a.type === 'assessment' && delivery.mode === 'live' && !activeSection) {
    return res.status(409).json({ code: 'assessment_sections_complete', error: 'All released sections are complete. Submit your assessment.' });
  }
  const sectionQuestions = (a.content.questions || []).filter(q => !activeSection || q.sectionId === activeSection.id);
  const questionProgress = delivery.mode === 'live' && delivery.questionSyncEnabled
    ? assignments.learnerQuestionProgress(a, existing, learnerProgress)
    : null;
  const guidedTask = !makeup && assignments.currentLessonWindow(a)?.questionId;
  const allowedQuestions = guidedTask ? guidedLessonQuestions(a, sectionQuestions, guidedTask) : questionProgress && questionProgress.question
    ? [questionProgress.question]
    : sectionQuestions;
  const safeAnswers = assignments.sanitizeLearnerAnswers(allowedQuestions, req.body && req.body.answers);
  const combined = { ...(existing && existing.answers || {}), ...safeAnswers };
  const missing = assignments.incompleteAssessmentAnswers(sectionQuestions, combined);
  const requestedComplete = !!(req.body && req.body.complete);
  const automaticallyComplete = !!(questionProgress && questionProgress.question && missing.length === 0);
  const complete = requestedComplete || automaticallyComplete;
  if (a.type === 'assessment' && requestedComplete) {
    if (missing.length) {
      return res.status(400).json({ code: 'assessment_section_incomplete', error: `Answer every question in this section before continuing (${missing.length} remaining).`, missingQuestionIds: missing.map(question => question.id) });
    }
  }
  const saved = assignments.saveDraft(a.id, { studentId: session.studentId, name: session.name, answers: safeAnswers,
    completedSectionId: complete && activeSection ? activeSection.id : null,
    practicalTasks: allowedQuestions.filter(q => ['codequest','data-table'].includes(q.kind)),
    codeRuns: req.body?.codeRuns, confirmedCode:req.body?.confirmedCode,
  });
  res.json({ ok: true, savedAt: saved.updatedAt, savedQuestionIds: Object.keys(safeAnswers), sectionCompleted: !!(activeSection && saved.completedSectionIds.includes(activeSection.id)) });
});

async function buildAssessmentSubmission(a, { studentId, name, answers, storedDraft, unanswered }) {
  const grades = {};
  let totalMarks = 0, maxMarks = 0;
  for (const q of a.content.questions) {
    maxMarks += q.marks;
    const given = answers[q.id];
    if (unanswered?.has(q.id)) {
      grades[q.id] = { marksAwarded:0, verdict:'incorrect', rationale:'No saved answer', source:'auto' };
    } else if (q.kind === 'mcq') {
      const correct = Number.isInteger(given) && given === q.correctIndex;
      grades[q.id] = { marksAwarded: correct ? q.marks : 0, verdict: correct ? 'correct' : 'incorrect', rationale: correct ? 'Correct option selected.' : 'Not the correct option.', source: 'auto' };
    } else if (q.kind === 'codequest') {
      grades[q.id] = assessmentCodeQuest.grade(q.activity, given);
    } else if (q.kind === 'data-table') {
      grades[q.id] = assessmentDataTable.grade(q.activity, given);
    } else if (q.kind === 'practical') {
      const observed = storedDraft && storedDraft.observationGrades && storedDraft.observationGrades[q.id];
      grades[q.id] = observed
        ? { ...observed, source: 'teacher' }
        : { marksAwarded: 0, verdict: 'pending', rationale: '', source: 'teacher-required' };
    } else {
      const cached = assignments.findConfirmedVerdict(a.id, q.id, given);
      if (cached) {
        grades[q.id] = { marksAwarded: cached.marksAwarded, verdict: cached.verdict, rationale: cached.rationale, source: 'ai-confirmed' };
      } else {
        const verdict = await gradeAnswer({ question: q.question, answerKey: q.answerKey, studentAnswer: given, maxMarks: q.marks, grade: a.grade });
        assignments.recordVerdict(a.id, q.id, { answerText: given, ...verdict, confirmed: false, source: 'ai' });
        grades[q.id] = { ...verdict, source: 'ai' };
      }
    }
    totalMarks += grades[q.id].marksAwarded;
  }
  const practicalTasks = a.content.questions.filter(q => ['codequest','data-table'].includes(q.kind));
  const practical = require('./assessment-practical-evidence');
  const process = practical.capture(storedDraft || {}, practicalTasks, answers);
  for (const task of practicalTasks) grades[task.id].processEvidence = practical.describe(task, process[task.id], grades[task.id]);
  return { studentId, name: name || studentId, answers, grades, totalMarks, maxMarks, submittedAt: new Date().toISOString() };
}

function notifyRecordedAssessmentSubmission(a, submission) {
  if (!a || !a.teacherMarked || !submission) return;
  setImmediate(() => webhooks.dispatch('result.created', {
    assessmentId: a.id,
    assessmentVersion: a.version || 1,
    rosterId: a.rosterId || null,
    lessonWorkspaceId: a.lessonWorkspaceId || null,
    unitId: a.unitId || null,
    unitName: a.unitName || null,
    studentId: submission.studentId,
    teacherMarked: true,
    learnerVisible: assignments.isReleased(a),
    at: submission.submittedAt || new Date().toISOString(),
  }).catch(() => {}));
}

// Student: submit answers — MCQ grades instantly; free-text checks the
// teacher-confirmed verdict cache first, only calling AI on a genuine miss.
app.post('/api/assignment/:id/submit', requireAssignmentAccess, async (req, res) => {
  declareFree('lessonscope.auto_grade');
  // requireAssignmentAccess also accepts a teacher's own login as a fallback for
  // read-only routes, WITHOUT setting req.gameSession — submitting needs a
  // real student session, so reject explicitly instead of crashing below.
  const a = assignments.getAssignment(req.params.id);
  if (!a) return res.status(404).json({ error: 'Assignment not found.' });
  if (rejectUnpublishedAssessment(req, res, a)) return;
  const session = assignmentStudentSession(req, res, a);
  if (!session) return res.status(401).json({ error: 'Your session could not be confirmed — rejoin using the Room Code or link, then try again.' });
  if (session.assignmentId !== a.id) return res.status(403).json({ error: 'Session is for a different assignment.' });
  if (assignments.assessmentIsFinalised(a)) return res.status(409).json({ code: 'assessment_finalised', error: 'This assessment is finalised.' });
  if (a.type === 'assessment' && assignments.getSubmission(a.id, session.studentId)) {
    return res.status(409).json({ code: 'assessment_already_submitted', error: 'This assessment has already been submitted.' });
  }
  if (!allowAssessmentLesson(req, res, a, session.studentId)) return;
  const makeup = assignments.makeupWindowFor(a, session.studentId);
  const delivery = makeup ? {mode: 'self-paced', phase: 'open'} : assignments.deliveryState(a);
  if (a.type === 'assessment' && delivery.mode === 'live' && delivery.phase !== 'marking') return res.status(409).json({ error: delivery.phase === 'closed' ? 'This assessment is closed.' : 'Wait for your teacher to finish all sections before submitting.' });
  const storedDraft = assignments.getDraft(a.id, session.studentId);
  const guidedTask = !makeup && assignments.currentLessonWindow(a)?.questionId;
  const browserAnswers = guidedTask
    ? assignments.sanitizeLearnerAnswers(guidedLessonQuestions(a, a.content.questions, guidedTask), req.body?.answers)
    : (req.body?.answers || {});
  const submittedAnswers = a.type === 'assessment' && delivery.mode === 'live'
    ? (storedDraft && storedDraft.answers || {})
    : { ...(storedDraft && storedDraft.answers || {}), ...browserAnswers };
  const answers = a.type === 'assessment'
    ? assignments.sanitizeLearnerAnswers(a.content.questions || [], submittedAnswers)
    : submittedAnswers;
  if (a.type === 'assessment') {
    const missing = incompletePracticalAnswers(a.content.questions || [], answers);
    if (missing.length) {
      return res.status(400).json({ code: 'assessment_incomplete', error: `Answer every question before submitting (${missing.length} remaining).`, missingQuestionIds: missing.map(question => question.id) });
    }
  }
  const studentId = session.studentId;
  const name = session.name || studentId;

  let submission;
  submittingAssignments.set(a.id, (submittingAssignments.get(a.id) || 0) + 1);
  try {
    submission = await buildAssessmentSubmission(a, { studentId, name, answers, storedDraft });
  } catch (err) {
    console.error('Grading failed:', err.message);
    return res.status(400).json({ error: 'Grading failed: ' + err.message });
  } finally {
    const remaining = submittingAssignments.get(a.id) - 1;
    if (remaining) submittingAssignments.set(a.id, remaining);
    else submittingAssignments.delete(a.id);
  }

  try {
    if (!allowAssessmentLesson(req, res, assignments.getAssignment(a.id), studentId)) return;
    assignments.saveNewSubmission(a.id, submission);
    notifyRecordedAssessmentSubmission(a, submission);
  } catch (error) {
    return res.status(error.status || 409).json({ code: error.code || 'assessment_submission_locked', error: error.message });
  }
  // Grading always runs (the teacher needs it ready to review), but the
  // student only sees marks/verdicts once released or the due date has
  // passed — their own answers are always visible, just not the scoring yet.
  const released = learnerResultsReleased(a);
  res.json(released ? { released, totalMarks: submission.totalMarks, maxMarks: submission.maxMarks, grades: submission.grades } : { released, totalMarks: null, maxMarks: submission.maxMarks, grades: null });
});

// Teacher: convert complete, saved learner drafts into final submissions.
// Incomplete attempts are never forced through and remain available to finish.
app.post('/api/assignment/:id/submit-completed-drafts', requireAuth, async (req, res) => {
  declareFree('lessonscope.auto_grade');
  const a = assignments.getAssignment(req.params.id);
  if (!a) return res.status(404).json({ error: 'Assessment not found.' });
  if (a.teacherId !== req.userId) return res.status(403).json({ error: 'Not your assessment.' });
  if (a.type !== 'assessment') return res.status(400).json({ error: 'Only tests and projects support teacher submission.' });
  if (assignments.assessmentIsFinalised(a)) return res.status(409).json({ code: 'assessment_finalised', error: 'Recall the learner results before submitting saved attempts.' });
  const delivery = assignments.deliveryState(a);
  if (delivery.mode === 'live' && delivery.phase !== 'marking') {
    return res.status(409).json({ error: 'Finish all assessment sections before submitting learner attempts.' });
  }
  if (assignments.deliveryState(a).mode === 'manual') {
    return res.status(409).json({ error: 'Record marks for this practical in the marking view.' });
  }
  const cohort = assignmentCohortStudents(a);
  const cohortMap = new Map(cohort.map(student => [roster.normalizeStudentId(student.id), student]));
  const requested = new Set(Array.isArray(req.body && req.body.studentIds)
    ? req.body.studentIds.map(roster.normalizeStudentId).filter(Boolean)
    : []);
  const drafts = assignments.loadDrafts(a.id);
  const submitted = [], incomplete = [], skipped = [], failed = [];
  for (const draft of drafts) {
    const studentId = roster.normalizeStudentId(draft.studentId);
    if (!studentId || (requested.size && !requested.has(studentId))) continue;
    if (assignments.isAbsent(a,studentId) || (a.rosterId && !cohortMap.has(studentId))) { skipped.push(studentId); continue; }
    if (assignments.getSubmission(a.id, studentId)) { skipped.push(studentId); continue; }
    const answers = assignments.sanitizeLearnerAnswers(a.content.questions || [], draft.answers || {});
    const missing = assignments.incompleteAssessmentAnswers(a.content.questions || [], answers);
    if (missing.length) { incomplete.push({ studentId, missing: missing.length }); continue; }
    try {
      const learner = cohortMap.get(studentId);
      const submission = await buildAssessmentSubmission(a, {
        studentId,
        name: learner && learner.name || draft.name || studentId,
        answers,
        storedDraft: draft,
      });
      assignments.saveNewSubmission(a.id, submission);
      notifyRecordedAssessmentSubmission(a, submission);
      submitted.push(studentId);
    } catch (error) {
      failed.push({ studentId, error: error.message });
    }
  }
  audit.log('assessment.teacher_submitted_drafts', {
    userId: req.userId, assessmentId: a.id, rosterId: a.rosterId || null,
    submitted: submitted.length, incomplete: incomplete.length, skipped: skipped.length, failed: failed.length, ip: req.ip,
  });
  res.json({ ok: failed.length === 0, submitted: submitted.length, submittedStudentIds: submitted, incomplete, skipped: skipped.length, failed });
});

// Teacher: release (or un-release) results to students for this assignment.
app.patch('/api/assignment/:id/release', requireAuth, (req, res) => {
  const a = assignments.getAssignment(req.params.id);
  if (!a) return res.status(404).json({ error: 'Assignment not found.' });
  if (a.teacherId !== req.userId) return res.status(403).json({ error: 'Not your assignment.' });
  const released = !!(req.body && req.body.released);
  const wasReleased = !!a.resultsReleased;
  if (released && a.type === 'assessment') {
    if (a.makeupWindow?.endsAt > Date.now()) return res.status(409).json({error:'End the makeup session before releasing results.'});
    const readiness = assignments.assessmentReleaseReadiness(a, assignmentCohortStudents(a).map(student => student.id));
    if (!readiness.ready) return res.status(400).json({ error: readiness.reason, ...readiness });
  }
  const updated = assignments.releaseResults(req.params.id, released);
  if (updated.type === 'assessment' && released && !wasReleased) {
    const at = updated.finalisedAt || new Date().toISOString();
    for (const submission of assignments.getSubmissions(updated.id)) {
      setImmediate(() => webhooks.dispatch('result.created', {
        assessmentId: updated.id,
        assessmentVersion: updated.version || 1,
        rosterId: updated.rosterId || null,
        lessonWorkspaceId: updated.lessonWorkspaceId || null,
        unitId: updated.unitId || null,
        unitName: updated.unitName || null,
        studentId: submission.studentId,
        at,
      }).catch(() => {}));
    }
  }
  res.json({ ok: true, resultsReleased: updated.resultsReleased });
});

// Student: their own past submission — answers always visible, marks/
// verdicts only once released or overdue. This is what a student hits when
// they return to an assignment they've already submitted.
app.get('/api/assignment/:id/my-results', requireAssignmentAccess, (req, res) => {
  const a = assignments.getAssignment(req.params.id);
  if (!a) return res.status(404).json({ error: 'Assignment not found.' });
  if (rejectUnpublishedAssessment(req, res, a)) return;
  const session = assignmentStudentSession(req, res, a);
  if (!session) return res.status(401).json({ error: 'Your session could not be confirmed — rejoin using the Room Code or link.' });
  if (session.assignmentId !== a.id) return res.status(403).json({ error: 'Session is for a different assignment.' });
  const sub = assignments.getSubmission(a.id, session.studentId);
  if (!sub) return res.status(404).json({ error: 'No submission found.' });
  const released = learnerResultsReleased(a);
  res.json({
    title: a.title,
    questions: a.content.questions.map(q => ({ id: q.id, question: q.question, kind: q.kind, options: q.options || null, marks: q.marks })),
    answers: sub.answers,
    submittedAt: sub.submittedAt,
    released,
    totalMarks: released ? sub.totalMarks : null,
    maxMarks: sub.maxMarks,
    grades: released ? sub.grades : null,
  });
});

// Teacher: results for one of their assignments (owner only) — per student,
// per question: their answer, the grade, the AI's rationale, and whether that
// grading has been teacher-confirmed yet.
function saveManualSubmission(assessment, student, grades, previous) {
  const submission = {
    studentId: student.id, name: student.name, answers: {}, grades,
    totalMarks: Object.values(grades).reduce((total, grade) => total + grade.marksAwarded, 0),
    maxMarks: assessment.totalMarks,
    submittedAt: previous?.submittedAt || new Date().toISOString()
  };
  assignments.saveSubmission(assessment.id, submission);
  return submission;
}

function saveManualQuestionGrade(assessment, student, questionId, grade, previous) {
  const prior = previous?.grades || assignments.getDraft(assessment.id, student.id)?.observationGrades;
  const grades = { ...prior, [questionId]: grade };
  if (assessment.content.questions.every(question => Number.isFinite(grades[question.id]?.marksAwarded))) {
    return { submission: saveManualSubmission(assessment, student, grades, previous) };
  }
  assignments.saveDraftGrade(assessment.id, { studentId: student.id, name: student.name, questionId, grade });
  return { draftOnly: true };
}

app.put('/api/assignment/:id/manual-marks', requireAuth, (req, res) => {
  const a = assignments.getAssignment(req.params.id);
  if (!a || a.teacherId !== req.userId || assignments.deliveryState(a).mode !== 'manual') {
    return res.status(404).json({ error: 'Teacher-marked assessment not found.' });
  }
  const student = assignmentStudentInCohort(a, req.body?.studentId);
  if (!student || assignments.isAbsent(a, student.id)) {
    return res.status(404).json({ error: 'This learner is not available for marking.' });
  }
  if (assignments.assessmentIsFinalised(a) || a.teacherMarked) {
    return res.status(409).json({ error: 'Reopen marking before changing these marks.' });
  }
  const marks = req.body?.marks;
  const questions = a.content.questions;
  if (!Array.isArray(marks) || marks.length !== questions.length ||
      marks.some((mark, index) => !Number.isFinite(mark) || mark < 0 || mark > questions[index].marks)) {
    return res.status(400).json({ error: 'Enter a mark within the maximum for every task for this learner.' });
  }

  const grades = Object.fromEntries(questions.map((question, index) => [question.id, {
    marksAwarded: marks[index],
    verdict: marks[index] === question.marks ? 'correct' : marks[index] === 0 ? 'incorrect' : 'partial',
    source: 'teacher'
  }]));
  const previous = assignments.getSubmission(a.id, student.id);
  res.json({ submission: saveManualSubmission(a, student, grades, previous) });
});

for (const method of ['get', 'patch']) {
  app[method]('/api/assignment/:id/teacherscope-tasks', requireAuth, (req, res) => {
    const record = assignments.getAssignment(req.params.id);
    if (record?.teacherId !== req.userId || record.type !== 'assessment') {
      return res.status(404).json({ error: 'Assessment not found.' });
    }
    if (method === 'patch') {
      try { assignments.setTeacherScopeTasks(record, req.body?.questionIds); }
      catch (error) { return res.status(400).json({ error: error.message }); }
    }
    const tasks = record.content.questions.map(({ id, question, marks }) => ({ id, question, marks }));
    res.json({ tasks, questionIds: record.teacherScopeQuestionIds ?? tasks.map(task => task.id), syncedQuestionIds: record.teacherScopeSyncedQuestionIds || [] });
  });
}

app.get('/api/assignment/:id/results', requireAuth, (req, res) => {
  const a = assignments.getAssignment(req.params.id);
  if (!a) return res.status(404).json({ error: 'Assignment not found.' });
  if (a.teacherId !== req.userId) return res.status(403).json({ error: 'Not your assignment.' });
  const cohort = a.rosterId ? assignmentCohortStudents(a).filter(s=>!assignments.isAbsent(a,s.id)) : [];
  const rosterMap = Object.fromEntries(cohort.map(s => [roster.normalizeStudentId(s.id), s.name]));
  const submissions = assignments.getSubmissions(a.id).filter(s=>!assignments.isAbsent(a,s.studentId)).map(s => ({ ...s, name: rosterMap[roster.normalizeStudentId(s.studentId)] || s.name }));
  const submittedCount = submissions.length;
  // During a live practical phase, show joined learners and the selected
  // roster before final submission so the teacher can mark observations while
  // circulating. Draft-only rows later merge into the real submission.
  if (a.type === 'assessment' && assignments.deliveryState(a).mode === 'live' && !a.resultsReleased) {
    const seen = new Set(submissions.map(submission => roster.normalizeStudentId(submission.studentId)));
    const drafts = assignments.loadDrafts(a.id);
    const draftMap = new Map(drafts.map(draft => [roster.normalizeStudentId(draft.studentId), draft]));
    const candidates = cohort.length ? cohort.map(student => ({ studentId: student.id, name: student.name }))
      : drafts.map(draft => ({ studentId: draft.studentId, name: draft.name }));
    for (const candidate of candidates) {
      const studentId = roster.normalizeStudentId(candidate.studentId);
      if (!studentId || seen.has(studentId)) continue;
      const draft = draftMap.get(studentId) || {};
      const grades = { ...(draft.observationGrades || {}) };
      const draftAnswers = assignments.sanitizeLearnerAnswers(a.content.questions || [], draft.answers || {});
      const missingAnswers = assignments.incompleteAssessmentAnswers(a.content.questions || [], draftAnswers);
      submissions.push({
        studentId, name: candidate.name || draft.name || studentId, answers: draftAnswers, grades,
        totalMarks: Object.values(grades).reduce((sum, grade) => sum + (Number(grade.marksAwarded) || 0), 0),
        maxMarks: a.totalMarks || (a.content.questions || []).reduce((sum, question) => sum + question.marks, 0),
        draftOnly: true, readyToSubmit: !!draft.studentId && missingAnswers.length === 0,
        missingAnswerCount: missingAnswers.length, submittedAt: null,
      });
      seen.add(studentId);
    }
  }
  const readiness = assignments.assessmentReleaseReadiness(a, cohort.map(student => student.id));
  const delivery = assignments.deliveryState(a);
  const liveProgress = a.type === 'assessment' ? assignments.draftProgress(a) : null;
  const rosterSize = a.rosterId ? cohort.length : null;
  const submittedIds = new Set(submissions.filter(submission => !submission.draftOnly).map(submission => roster.normalizeStudentId(submission.studentId)));
  const cohortIds = new Set(cohort.map(student => roster.normalizeStudentId(student.id)));
  const pendingDrafts = a.type === 'assessment' && delivery.mode !== 'manual' ? assignments.loadDrafts(a.id).filter(draft => {
    const studentId = roster.normalizeStudentId(draft.studentId);
    return studentId && !assignments.isAbsent(a,studentId) && !submittedIds.has(studentId) && (!a.rosterId || cohortIds.has(studentId));
  }) : [];
  const pendingDraftStatus = pendingDrafts.map(draft => {
    const answers = assignments.sanitizeLearnerAnswers(a.content.questions || [], draft.answers || {});
    return { hasAnswers: Object.keys(answers).length > 0, complete: assignments.incompleteAssessmentAnswers(a.content.questions || [], answers).length === 0 };
  });
  const completedDraftsCount = pendingDraftStatus.filter(status => status.complete).length;
  const incompleteDraftsCount = pendingDraftStatus.filter(status => status.hasAnswers && !status.complete).length;
  const manualDraftGrades = delivery.mode === 'manual'
    ? new Map(assignments.loadDrafts(a.id).map(draft => [draft.studentId, draft.observationGrades]))
    : null;
  const printStudent = submissions.find(s => String(s.studentId) === String(req.query.printStudent) && !s.draftOnly);
  const printFair = printStudent && isSchoolFairProject(a.content.questions);
  const paperQuestions = printStudent ? a.content.questions.map(q => q.kind === 'data-table'
    ? {...q, activity: assessmentDataTable.learnerView(q.activity, printFair ? studentHandle(a.id, printStudent.studentId) + ':' + q.id : null)}
    : q) : a.content.questions;
  const printSignature = printStudent && req.user.email?.trim().toLowerCase() === 'mphoeduc@gmail.com'
    ? process.env.CODEQUEST_PRINT_SIGNATURE
    : undefined;
  res.json({ printSignature, manualLearners: delivery.mode === 'manual' ? cohort.map(({id,name})=>({id:roster.normalizeStudentId(id),name,grades:manualDraftGrades.get(roster.normalizeStudentId(id))||{}})) : undefined, title:a.title,subject:a.subject,grade:a.grade,rosterName:(a.rosterId?roster.getRoster(req.userId,a.rosterId)?.name:'')||'', absentLearners: (a.rosterSnapshot||[]).filter(s=>assignments.isAbsent(a,s.id)).map(s=>({id:s.id,name:s.name})), instructions: a.content.instructions, questions: paperQuestions, sections: a.sections || null, objectives: a.objectives || null, assessmentType: a.assessmentType || null, totalMarks: a.totalMarks || null, delivery, liveProgress, rosterSize, submittedCount, submissions, completedDraftsCount, incompleteDraftsCount, resultsReleased: a.resultsReleased, teacherMarked: !!a.teacherMarked, teacherMarkedAt: a.teacherMarkedAt || null, cutoffAt: a.cutoffAt, effectivelyReleased: assignments.isReleased(a), releaseReady: readiness.ready, pendingGrades: readiness.pendingGrades, pendingAIGrades:assignments.pendingAIMarks(a,submissions).length, missingStudents: readiness.missingStudents || 0, releaseReason: readiness.reason || '' });
});

// Teacher: override a student's grade for one question. This both corrects
// that submission AND promotes/overwrites the verdict cache entry for that
// exact answer text — the only way an AI verdict becomes reusable.
// Feedback is reviewed separately from marks and never changes grade provenance.
for(const method of ['post','patch'])app[method]('/api/assignment/:id/feedback',requireAuth,async(req,res)=>{
  const a=assignments.getAssignment(req.params.id);
  if(!a||a.teacherId!==req.userId)return res.status(404).json({error:'Assessment not found.'});
  if(assignments.assessmentIsFinalised(a))return res.status(409).json({error:'Recall the results before changing feedback.'});
  const studentId=roster.normalizeStudentId(req.body?.studentId),s=studentId&&assignments.getSubmission(a.id,studentId);
  if(!s)return res.status(404).json({error:'Submitted exam not found.'});
  const feedback=require('./assessment-feedback');
  try{
    if(method==='post')return res.json(await feedback.generate(a,s));
    const next=feedback.apply(a,s,req.body);assignments.saveSubmission(a.id,next);res.json({ok:true,updated:req.body.suggestions.length});
  }catch(error){res.status(400).json({error:method==='post'?'Could not generate complete feedback. Please try again.':error.message});}
});

// Correct an answer field, or apply a reviewed mark to the same response
// across this teacher's matching tasks, including copies in other grades.
function markUndoPath(userId) {
  return path.join(DATA_DIR,'mark-undo',crypto.createHash('sha256').update(String(userId)).digest('hex')+'.json');
}
function markDigest(submission) {
  return crypto.createHash('sha256').update(JSON.stringify(submission)).digest('hex');
}
app.post('/api/assignment/:id/grade/undo',requireAuth,(req,res)=>{
  const filename=markUndoPath(req.userId);
  if (!fs.existsSync(filename)) return res.status(409).json({error:'There is no bulk change to undo.'});
  const batch=JSON.parse(fs.readFileSync(filename,'utf8'));
  if (batch.token!==req.body?.token || batch.assignment!==req.params.id) return res.status(409).json({error:'Only the latest bulk change can be undone.'});
  const restore=[];
  for (const item of batch.items) {
    const record=assignments.getAssignment(item.assignment);
    if (!record || record.teacherId!==req.userId || bulkMarkLock(record)) return res.status(409).json({error:'A matching assessment is locked. Check its results first.'});
    const current=assignments.getSubmission(record.id,item.before.studentId);
    if (current && markDigest(current)===markDigest(item.before)) continue;
    if (!current || markDigest(current)!==item.after) return res.status(409).json({error:'A learner’s work has changed since this update. Review the marks individually.'});
    restore.push(item);
  }
  for (const item of restore) assignments.saveSubmission(item.assignment,item.before);
  fs.unlinkSync(filename);
  res.json({updated:restore.length});
});
app.patch('/api/assignment/:id/grade/answer', requireAuth, (req, res) => {
  const source = assignments.getAssignment(req.params.id);
  if (!source || source.teacherId !== req.userId) return res.status(404).json({error:'Assessment not found.'});
  const lock = bulkMarkLock(source);
  if (lock) return res.status(409).json({error:lock});
  const {questionId, fieldIndex, marksAwarded, applyToAll} = req.body || {};
  const studentId = roster.normalizeStudentId(req.body?.studentId);
  const question = source.content.questions.find(item => item.id === questionId);
  const original = assignments.getSubmission(source.id, studentId);
  if (!question || !original) return res.status(404).json({error:'Submitted answer not found.'});
  const adjustment = require('./assessment-mark-adjustment');
  try {
    const updatedSource = adjustment.changeGrade(question, original, marksAwarded, fieldIndex);
    const key = adjustment.answerKey(adjustment.response(question, original, fieldIndex));
    if (applyToAll && key === null) return res.status(400).json({error:'Choose a submitted answer before applying its mark to other learners.'});
    const targets = new Map([[source.id + ':' + studentId, {record:source, submission:updatedSource}]]);
    let skipped = 0;
    const classes = new Set([source.rosterId || source.id]);
    if (applyToAll) {
      const expected = assignments.assessmentQuestionKey(question);
      for (const summary of assignments.listTeacherAssignments(req.userId)) {
        if (summary.status === 'draft') continue;
        const record = summary.id === source.id ? source : assignments.getAssignment(summary.id);
        if (!record || record.teacherId !== req.userId) continue;
        for (const candidate of record.content.questions.filter(item => assignments.assessmentQuestionKey(item) === expected)) {
          for (const submission of assignments.getSubmissions(record.id)) {
            if (adjustment.answerKey(adjustment.response(candidate, submission, fieldIndex)) !== key) continue;
            if (bulkMarkLock(record)) { skipped++; continue; }
            const targetKey = record.id + ':' + submission.studentId;
            const current = targets.get(targetKey)?.submission || submission;
            targets.set(targetKey, {record, submission:adjustment.changeGrade(candidate, current, marksAwarded, fieldIndex)});
            classes.add(record.rosterId || record.id);
          }
        }
      }
    }
    let token;
    if (applyToAll) {
      const items=[...targets.values()].map(({record,submission})=>({
        assignment:record.id,before:assignments.getSubmission(record.id,submission.studentId),after:markDigest(submission)
      }));
      const signature=markDigest(items.map(item=>[item.assignment,item.before.studentId,markDigest(item.before),item.after]));
      if(req.body.preview) return res.json({updated:items.length,classes:classes.size,skipped,signature,
        question:question.question,field:fieldIndex===undefined?'':question.activity.inputs[fieldIndex].label,
        answer:adjustment.response(question,original,fieldIndex),marks:marksAwarded});
      if(req.body.signature && req.body.signature!==signature)return res.status(409).json({error:'Matching results changed. Preview the marks again.'});
      token=crypto.randomUUID();
      writeJsonAtomic(markUndoPath(req.userId),{token,assignment:source.id,items});
    }
    for (const {record, submission} of targets.values()) assignments.saveSubmission(record.id, submission);
    res.json({ok:true, updated:targets.size, classes:classes.size, skipped, undoToken:token});
  } catch (error) {
    res.status(400).json({error:error.message});
  }
});

app.patch('/api/assignment/:id/grade', requireAuth, (req, res) => {
  const a = assignments.getAssignment(req.params.id);
  if (!a) return res.status(404).json({ error: 'Assignment not found.' });
  if (a.teacherId !== req.userId) return res.status(403).json({ error: 'Not your assignment.' });
  if (assignments.assessmentIsFinalised(a)) return res.status(409).json({ code: 'assessment_finalised', error: 'Unrelease the results before changing assessment marks.' });
  const { questionId, marksAwarded, verdict, rationale } = req.body || {};
  const studentId = roster.normalizeStudentId(req.body && req.body.studentId);
  if (!studentId) return res.status(400).json({ error: 'Student is required.' });
  const q = a.content.questions.find(q => q.id === questionId);
  if (!q) return res.status(404).json({ error: 'Question not found.' });
  const sub = assignments.getSubmission(a.id, studentId);
  if (assignments.deliveryState(a).mode === 'manual') {
    if (a.teacherMarked) return res.status(409).json({ error: 'Reopen marking before changing these marks.' });
    const student = assignmentStudentInCohort(a, studentId);
    if (!student || assignments.isAbsent(a, studentId)) return res.status(404).json({ error: 'This learner is not available for marking.' });
    if (!Number.isFinite(marksAwarded) || marksAwarded < 0 || marksAwarded > q.marks) {
      return res.status(400).json({ error: `Enter a mark from 0 to ${q.marks}.` });
    }
    const grade = { marksAwarded, verdict: marksAwarded === q.marks ? 'correct' : marksAwarded === 0 ? 'incorrect' : 'partial', source: 'teacher' };
    return res.json({ ok: true, ...saveManualQuestionGrade(a, student, questionId, grade, sub) });
  }
  const marks = Math.max(0, Math.min(q.marks, parseInt(marksAwarded, 10) || 0));
  const v = verdict || (marks === q.marks ? 'correct' : marks === 0 ? 'incorrect' : 'partial');
  if (!sub) {
    if (a.type !== 'assessment' || q.kind !== 'practical') return res.status(404).json({ error: 'Submission not found.' });
    const rosterStudent = a.rosterId ? assignmentStudentInCohort(a, studentId) : null;
    const existingDraft = assignments.getDraft(a.id, studentId);
    if (a.rosterId && !rosterStudent) return res.status(404).json({ error: 'Student is not in the selected class.' });
    const grade = { marksAwarded: marks, verdict: v, rationale: rationale || '', source: 'teacher' };
    const draft = assignments.saveDraftGrade(a.id, { studentId, name: rosterStudent && rosterStudent.name || existingDraft && existingDraft.name || studentId, questionId, grade });
    return res.json({ ok: true, draftOnly: true, draft });
  }
  const answerText = sub.answers[questionId];

  if (!['practical', 'codequest', 'data-table'].includes(q.kind)) assignments.recordVerdict(a.id, questionId, { answerText, marksAwarded: marks, verdict: v, rationale: rationale || (sub.grades[questionId] || {}).rationale || '', confirmed: true, source: 'teacher' });

  sub.grades[questionId] = { ...sub.grades[questionId], marksAwarded: marks, verdict: v, rationale: rationale || (sub.grades[questionId] || {}).rationale || '', source: 'teacher' };
  sub.totalMarks = Object.values(sub.grades).reduce((s, g) => s + g.marksAwarded, 0);
  assignments.saveSubmission(a.id, sub);
  res.json({ ok: true, submission: sub });
});

// Teacher: award one question mark to a selected set of learners. Validate the
// entire selection before writing anything so a bad learner ID cannot leave a
// partially applied classroom mark.
app.post('/api/assignment/:id/grades/accept-ai',requireAuth,(req,res)=>{
  const record=assignments.getAssignment(req.params.id);
  if(!record||record.teacherId!==req.userId)return res.status(404).json({error:'Assessment not found.'});
  try{const result=assignments.acceptAllAIMarks(record.id,req.userId);audit.log('assessment.ai_marks_accepted',{userId:req.userId,assignmentId:record.id,...result,ip:req.ip});res.json({ok:true,...result});}
  catch(error){res.status(error.status||400).json({error:error.message,code:error.code});}
});

function bulkMarkError(message, status = 400) {
  return Object.assign(new Error(message), { status });
}

function bulkMarkLock(record) {
  if (assignments.assessmentIsFinalised(record)) return 'Unrelease the results before changing assessment marks.';
  if (assignments.deliveryState(record).mode === 'manual' && record.teacherMarked) return 'Reopen marking before changing these marks.';
  return '';
}

function bulkMarkContext(record) {
  const manual = assignments.deliveryState(record).mode === 'manual';
  const cohort = record.rosterId ? assignmentCohortStudents(record).filter(student => !assignments.isAbsent(record, student.id)) : [];
  const cohortMap = new Map(cohort.map(student => [roster.normalizeStudentId(student.id), student]));
  const submissions = new Map(assignments.getSubmissions(record.id).map(sub => [roster.normalizeStudentId(sub.studentId), sub]));
  const drafts = new Map(assignments.loadDrafts(record.id).map(draft => [roster.normalizeStudentId(draft.studentId), draft]));
  return { manual, cohortMap, submissions, drafts };
}

function bulkMarkTarget(context, studentId) {
  return { studentId, submission: context.submissions.get(studentId), rosterStudent: context.cohortMap.get(studentId), draft: context.drafts.get(studentId) };
}

function bulkMarkEligible(record, context, question, target) {
  if (context.manual && !target.rosterStudent) return false;
  return Boolean(target.submission || record.type === 'assessment' && question.kind === 'practical' && (!record.rosterId || target.rosterStudent));
}

function bulkPreviousGrade(target, questionId) {
  return (target.submission ? target.submission.grades : target.draft?.observationGrades)?.[questionId] || {};
}

function validateBulkAmount(operation, amount, max) {
  if (!['set', 'add', 'remove'].includes(operation)) throw bulkMarkError('Choose Set, Add, or Remove.');
  if (!Number.isFinite(amount) || (operation === 'set' ? amount < 0 || amount > max : amount < 0.01)) {
    throw bulkMarkError(operation === 'set' ? `Enter a mark from 0 to ${max}.` : 'Enter a positive number of marks to adjust.');
  }
}

function applyBulkMarks(a, q, targets, operation, amount, rationale) {
  const questionId = q.id, max = Number(q.marks);
  const manual = assignments.deliveryState(a).mode === 'manual';
  const previousGrade = target => bulkPreviousGrade(target, questionId);
  let updated = 0;
  for (const target of targets) {
    const previous = previousGrade(target);
    const proposed = operation === 'set' ? amount : previous.marksAwarded + (operation === 'add' ? amount : -amount);
    const marks = Math.round(Math.max(0, Math.min(max, proposed)) * 100) / 100;
    if (operation !== 'set' && marks === previous.marksAwarded) continue;
    const verdict = marks === max ? 'correct' : marks === 0 ? 'incorrect' : 'partial';
    const grade = { marksAwarded: marks, verdict, rationale: String(rationale || '').trim() || previous.rationale || '', source: 'teacher' };
    updated++;
    if (manual) {
      saveManualQuestionGrade(a, target.rosterStudent, questionId, { ...previous, ...grade }, target.submission);
      continue;
    }
    if (!target.submission) {
      assignments.saveDraftGrade(a.id, {
        studentId: target.studentId,
        name: target.rosterStudent && target.rosterStudent.name || target.draft && target.draft.name || target.studentId,
        questionId,
        grade: { ...previous, ...grade },
      });
      continue;
    }
    if (operation === 'set' && !['practical', 'codequest', 'data-table'].includes(q.kind)) assignments.recordVerdict(a.id, questionId, {
      answerText: target.submission.answers[questionId], ...grade, confirmed: true,
    });
    target.submission.grades[questionId] = { ...previous, ...grade };
    target.submission.totalMarks = Object.values(target.submission.grades).reduce((sum, item) => sum + Number(item.marksAwarded || 0), 0);
    assignments.saveSubmission(a.id, target.submission);
  }
  return updated;
}

app.patch('/api/assignment/:id/grade/bulk', requireAuth, (req, res) => {
  const a = assignments.getAssignment(req.params.id);
  if (!a) return res.status(404).json({ error: 'Assignment not found.' });
  if (a.teacherId !== req.userId) return res.status(403).json({ error: 'Not your assignment.' });
  try {
    const lock = bulkMarkLock(a);
    if (lock) return res.status(409).json({ error: lock, ...(assignments.assessmentIsFinalised(a) ? { code: 'assessment_finalised' } : {}) });
    const { questionId, marksAwarded, marksToAdd, marksToRemove, rationale } = req.body || {};
    const q = a.content.questions.find(question => question.id === questionId);
    if (!q) throw bulkMarkError('Question not found.', 404);
    const context = bulkMarkContext(a);
    const rawIds = Array.isArray(req.body?.studentIds) ? req.body.studentIds : [];
    const ids = [...new Set(rawIds.map(roster.normalizeStudentId).filter(Boolean))].slice(0, 500);
    if (!ids.length) throw bulkMarkError('Select at least one learner.');
    const operations = [['set',marksAwarded],['add',marksToAdd],['remove',marksToRemove]].filter(([,value]) => value !== undefined);
    if (operations.length !== 1) throw bulkMarkError('Choose exactly one mark action.');
    const [operation, value] = operations[0];
    const amount = operation === 'set' && !context.manual ? Number(value) : value;
    validateBulkAmount(operation, amount, q.marks);
    const targets = ids.map(id => bulkMarkTarget(context, id));
    const invalid = targets.find(target => !bulkMarkEligible(a, context, q, target));
    if (invalid) throw bulkMarkError(`No markable response was found for ${invalid.studentId}.`, 404);
    if (operation !== 'set' && targets.some(target => !Number.isFinite(bulkPreviousGrade(target, questionId).marksAwarded))) {
      throw bulkMarkError(`Set a mark for every selected learner on this question before ${operation==='add'?'adding':'removing'} marks.`, 409);
    }
    const updated = applyBulkMarks(a, q, targets, operation, amount, rationale);
    res.json({ ok: true, updated, questionId, ...(operation === 'set' ? { marksAwarded: Math.round(amount * 100) / 100 }
      : operation === 'add' ? { alreadyAtFullMarks: targets.length - updated } : { alreadyAtZero: targets.length - updated }) });
  } catch (error) { res.status(error.status || 500).json({ error: error.status ? error.message : 'Could not save marks.' }); }
});

function matchingAssessmentClasses(source, teacherId) {
  const clean = value => String(value || '').normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
  const topic = record => clean(record.topic || record.title);
  const expected = assignments.assessmentQuestionSetKey(source);
  const records = new Map();
  for (const summary of [source, ...assignments.listTeacherAssignments(teacherId)]) {
    if (summary.type !== 'assessment' || !summary.rosterId || records.has(summary.rosterId) ||
        summary.status === 'draft' || topic(summary) !== topic(source) ||
        clean(summary.grade) !== clean(source.grade) || clean(summary.subject) !== clean(source.subject)) continue;
    if (summary.id !== source.id && summary.questionSetKey !== expected) continue;
    const candidate = summary.id === source.id ? source : assignments.getAssignment(summary.id);
    if (candidate?.teacherId === teacherId && assignments.assessmentQuestionSetKey(candidate) === expected) records.set(candidate.rosterId, candidate);
  }
  return [...records.values()];
}

function questionsInSourceOrder(sourceQuestions, questions) {
  const byKey = new Map();
  for (const question of questions) {
    const key = assignments.assessmentQuestionKey(question);
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push(question);
  }
  return sourceQuestions.map(question => byKey.get(assignments.assessmentQuestionKey(question)).shift());
}

function matchingClassTargets(record, context, question) {
  return [...context.cohortMap.keys()].map(id => bulkMarkTarget(context, id))
    .filter(target => bulkMarkEligible(record, context, question, target));
}

app.patch('/api/assignment/:id/grade/matching-classes/marked', requireAuth, (req, res) => {
  const source = assignments.getAssignment(req.params.id);
  if (!source || source.teacherId !== req.userId || source.type !== 'assessment' || source.status === 'draft') {
    return res.status(404).json({ error: 'Assessment not found.' });
  }
  const matches = matchingAssessmentClasses(source, req.userId);
  const ids = req.body?.classIds;
  if (!matches.length || !Array.isArray(ids) || matches.length !== ids.length || !matches.every(item => ids.includes(item.id))) {
    return res.status(409).json({ error: 'The matching classes have changed. Review the updated class list before ticking again.' });
  }
  const remaining = matches.filter(item => !item.teacherMarked);
  for (const record of remaining) {
    const issue = teacherMarkedIssue(record, true);
    if (issue) return res.status(409).json({ error: (roster.getRoster(req.userId, record.rosterId)?.name || 'Class') + ': ' + issue });
  }
  try {
    for (const record of remaining) recordTeacherReview(record, true, req);
    res.json({ ok: true, classes: matches.length });
  } catch (error) {
    res.status(500).json({ error: 'Could not finish recording every class. Check the updated class count and tick again to finish.' });
  }
});

for (const method of ['get', 'patch']) {
  app[method]('/api/assignment/:id/grade/matching-classes', requireAuth, (req, res) => {
    const source = assignments.getAssignment(req.params.id);
    if (!source || source.teacherId !== req.userId || source.type !== 'assessment' || source.status === 'draft') {
      return res.status(404).json({ error: 'Assessment not found.' });
    }
    const questions = source.content.questions;
    const matches = matchingAssessmentClasses(source, req.userId);
    const className = record => roster.getRoster(req.userId, record.rosterId)?.name || 'Saved class';
    if (method === 'get') {
      const index = req.query.questionId ? questions.findIndex(question => question.id === req.query.questionId) : 0;
      if (!questions[index]) return res.status(404).json({ error: 'Question not found.' });
      return res.json({
        title: source.title, grade: source.grade, questionId: questions[index].id,
        responseKind: questions[index].kind,
        responseFields: (questions[index].activity?.inputs || []).map(input => input.label),
        correctOption: questions[index].kind === 'mcq' ? questions[index].options?.[questions[index].correctIndex] : null,
        questions: questions.map(({ id, question, marks }) => ({ id, question, marks })),
        classes: matches.map(record => {
          const context = bulkMarkContext(record);
          const question = questionsInSourceOrder(questions, record.content.questions)[index];
          const learners = matchingClassTargets(record, context, question).map(target => {
            const grade = bulkPreviousGrade(target, question.id);
            const answer = target.submission?.answers?.[question.id];
            return {
              id: target.studentId, name: target.rosterStudent.name, mark: grade.marksAwarded ?? null,
              answer: question.kind === 'mcq' ? question.options?.[answer] ?? null : answer ?? null,
              observations: question.kind === 'practical' ? grade.processEvidence || [] : []
            };
          }).sort((a, b) => a.name.localeCompare(b.name));
          return { id: record.id, name: className(record), teacherMarked: !!record.teacherMarked, locked: Boolean(bulkMarkLock(record)), learners };
        })
      });
    }

    const { questionId, classIds, selections, operation, amount } = req.body || {};
    const index = questions.findIndex(question => question.id === questionId);
    const explicit = selections !== undefined;
    const ids = [...new Set(explicit && Array.isArray(selections) ? selections.map(item => item?.classId) :
      !explicit && Array.isArray(classIds) ? classIds : [])];
    const byId = new Map(matches.map(record => [record.id, record]));
    try {
      if (index < 0) throw bulkMarkError('Question not found.', 404);
      if (!Number.isSafeInteger(amount)) throw bulkMarkError('Enter a whole number of marks.');
      validateBulkAmount(operation, amount, questions[index].marks);
      if (!ids.length || ids.some(id => !byId.has(id))) throw bulkMarkError('Select matching classes again. The assessment list may have changed.', 409);
      const selectedLearners = new Map();
      if (explicit) {
        for (const item of selections) {
          if (!Array.isArray(item.studentIds) || !item.studentIds.length || selectedLearners.has(item.classId)) {
            throw bulkMarkError('Select at least one learner in each selected class.');
          }
          selectedLearners.set(item.classId, new Set(item.studentIds.map(roster.normalizeStudentId).filter(Boolean)));
        }
      }
      const plans = ids.map(id => {
        const record = byId.get(id);
        const lock = bulkMarkLock(record);
        if (lock) throw bulkMarkError(`${className(record)}: ${lock}`, 409);
        const question = questionsInSourceOrder(questions, record.content.questions)[index];
        const eligible = matchingClassTargets(record, bulkMarkContext(record), question);
        const selected = selectedLearners.get(id);
        const targets = eligible.filter(target => (!selected || selected.has(target.studentId)) &&
          (operation === 'set' || Number.isFinite(bulkPreviousGrade(target, question.id).marksAwarded)));
        if (selected && (!selected.size || selected.size !== targets.length)) {
          throw bulkMarkError(`${className(record)}: the selected learners or marks changed. Reopen this question and select again.`, 409);
        }
        return { record, question, targets };
      });
      if (!plans.some(plan => plan.targets.length)) throw bulkMarkError('No eligible learners were found for that action.');
      const classes = [];
      for (const { record, question, targets } of plans) {
        try {
          classes.push({ name: className(record), updated: applyBulkMarks(record, question, targets, operation, amount) });
        } catch (error) {
          return res.status(500).json({ error: `Could not finish saving ${className(record)}. Review the saved marks before applying this adjustment again.`, classes });
        }
      }
      res.json({ classes, updated: classes.reduce((total, item) => total + item.updated, 0) });
    } catch (error) { res.status(error.status || 500).json({ error: error.status ? error.message : 'Could not save marks.' }); }
  });
}

// Everything a generated (or uploaded) deck already knows about the lesson,
// laid out for the plan generator. A deck carries the whole lesson — titles,
// the points taught, worked examples, vocabulary with definitions and the
// teacher's speaker notes — so a plan written from it needs no second guess at
// what the lesson is about.
function deckAsPlanSource(deck) {
  const parts = [];
  for (const [i, s] of (deck.slides || []).entries()) {
    if (!s || s.type === 'video') continue;
    const bits = [];
    if (s.title) bits.push(String(s.title));
    if (Array.isArray(s.bullets) && s.bullets.length) bits.push(s.bullets.filter(Boolean).join('\n'));
    if (s.example) bits.push(`Example: ${s.example}`);
    if (Array.isArray(s.vocab) && s.vocab.length) {
      bits.push(`Vocabulary: ${s.vocab.map(v => (v && v.term ? `${v.term}${v.definition ? ` — ${v.definition}` : ''}` : '')).filter(Boolean).join('; ')}`);
    }
    if (s.worked && Array.isArray(s.worked.steps) && s.worked.steps.length) {
      bits.push(`Worked example: ${s.worked.task || ''} ${s.worked.steps.join(' ')}`.trim());
    }
    if (s.speakerNotes) bits.push(`Teacher notes: ${s.speakerNotes}`);
    if (bits.length) parts.push(`Slide ${i + 1} — ${bits.join('\n')}`);
  }
  return parts.join('\n\n');
}

// Rebuild the plan's sections so the teacher reviews their OWN workbook fields,
// in their own order and under their own labels.
//
// Objectives and success criteria come straight from the pacing guide and are
// marked readOnly: they are the school's words and must not be reworded, so the
// teacher sees them for context but cannot edit them into something else here.
// Metadata rows (Subject, Unit, Topic, Period) are omitted — they're already
// entered above — and Post lesson Reflection is omitted because it is written
// after teaching.
// Nothing is omitted: the review is the teacher's own form, so every row of
// their workbook appears, in order, under its own label. Rows the app fills
// from context (Subject, Unit, Topic, Period) are shown so they can see the
// whole plan; rows only they can write (Post lesson Reflection) appear empty
// and editable, in case they want to note something before printing.
const CONTEXT_FIELDS = { subject: 'subject', unit: 'unit', topic: 'topic', periodAndLength: 'period' };

function orderSectionsByOutline(generated, outline, verbatim = {}) {
  const list = Array.isArray(generated) ? generated : [];
  const norm = s => String(s || '').replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9\s]/gi, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  const taken = new Set();
  const findGenerated = (label) => {
    const want = norm(label);
    let i = list.findIndex((s, idx) => !taken.has(idx) && norm(s.heading) === want);
    if (i < 0) i = list.findIndex((s, idx) => !taken.has(idx) && (norm(s.heading).includes(want) || want.includes(norm(s.heading))));
    if (i < 0) return null;
    taken.add(i);
    return list[i];
  };

  const out = [];
  for (const field of outline) {
    // Rows the app already knows — echoed back so the teacher sees the whole
    // form, read-only because they are set higher up the page.
    if (field.key && CONTEXT_FIELDS[field.key]) {
      const value = String(verbatim[CONTEXT_FIELDS[field.key]] || '').trim();
      out.push({
        heading: field.label,
        content: value,
        stageId: 'launch',
        fieldKey: field.key,
        note: value ? 'From the lesson details you entered — edit if this lesson differs.' : 'Not set — type it here if your form needs it.',
      });
      continue;
    }

    // The teacher's own row — left for them to write after teaching.
    if (field.key === 'postLessonReflection') {
      out.push({
        heading: field.label,
        content: '',
        stageId: 'reflect',
        fieldKey: field.key,
        note: 'Left blank on purpose — yours to complete after you have taught. Anything you type here is kept.',
      });
      continue;
    }

    if (field.key === 'objectives' || field.key === 'successCriteria') {
      const value = field.key === 'objectives'
        ? String(verbatim.objectives || '').trim()
        : (Array.isArray(verbatim.successCriteria) ? verbatim.successCriteria : []).filter(Boolean).join('\n');
      out.push({
        heading: field.label,
        content: value,
        stageId: 'launch',
        fieldKey: field.key,
        note: value
          ? 'Your own words, copied exactly — never rewritten by the app.'
          : 'Not found in your pacing guide or slides — paste them here and they are kept word for word.',
      });
      continue;
    }

    const match = findGenerated(field.label);
    // A row the model wrote nothing for (commonly Phonics on a non-phonics
    // subject) still appears — it is part of the teacher's form, and an empty
    // box they can fill or ignore is more honest than quietly dropping a row
    // they expect to see.
    out.push({
      heading: field.label,
      content: (match && match.content) || '',
      stageId: (match && match.stageId) || 'teach',
      fieldKey: field.key || null,
      ...(match ? {} : { note: 'Not generated for this lesson — fill it in if your school needs it.' }),
    });
  }

  // Anything the model produced that didn't map to a row still gets shown, so
  // nothing it wrote is silently thrown away.
  list.forEach((s, idx) => { if (!taken.has(idx) && String(s.content || '').trim()) out.push(s); });
  return out.length ? out : list;
}

function orderSequenceSectionsByOutline(generated, outline, verbatim, sequence) {
  const groups = groupSectionsByLesson(generated, sequence);
  assertLessonFields(groups, outline);
  const { periodMinutes } = sequenceDetails(sequence);
  const sequenceVerbatim = {
    ...verbatim,
    period: String(verbatim && verbatim.period || '').trim() || `${periodMinutes} minutes`,
  };
  const orderedLessons = groups.map(group => orderSectionsByOutline(group, outline, sequenceVerbatim));
  return combineOrderedLessons(orderedLessons, outline, sequence);
}

// File a generated lesson into the teacher's week-by-week workbook, if they
// keep one. Returns a small status the UI can show, or null when there's no
// planner — never throws, because a bookkeeping failure must not fail a
// generation the teacher has already been charged for.
//
// The week comes from the pacing-guide flow the teacher already uses to choose
// what they're teaching; without one we don't guess, we just say so.
async function addLessonToWeekPlanner(req, { subject, topic, objectives, lessonPlan, slides, successCriteria, sequence }) {
  try {
    if (req.body && req.body.useWeekPlanner === false) return null;
    if (!weekPlanner.hasPlanner(req.userId)) return null;

    const body = req.body || {};
    const week = parseInt(body.weekNumber ?? body.selWeekNum ?? body.week, 10);
    if (!Number.isFinite(week) || week < 1) return { ok: false, reason: 'no_week' };

    // Learning objectives and success criteria are the SCHOOL'S words, taken
    // from the pacing guide. They are passed through untouched — never the
    // generated "Learning Objectives" section, which rephrases for prose.
    const derived = weekPlanner.lessonValuesFrom({
      subject,
      topic,
      unit: clip(body.unitName || body.unit, 200),
      period: clip(body.period, 120) || (body.lessonSettings ? `${lessonDesign.normalize(body.lessonSettings).durationMinutes} minutes` : ''),
      objectives,                                   // verbatim
      successCriteria: Array.isArray(successCriteria) && successCriteria.length
        ? successCriteria
        : (Array.isArray(body.successCriteria) ? body.successCriteria : []),
      guideResources: Array.isArray(body.resources) ? body.resources : [],
      planSections: (lessonPlan && Array.isArray(lessonPlan.sections)) ? lessonPlan.sections : [],
      vocab: (Array.isArray(slides) ? slides : []).flatMap(s => (Array.isArray(s.vocab) ? s.vocab : [])),
      redThread: clip(body.redThread, 500),
    });

    // Anything the teacher edited on the review screen wins over what the app
    // derived, including a row they deliberately cleared. Rows they never saw
    // keep their derived value.
    const edited = weekPlanner.reviewedValues((lessonPlan && lessonPlan.sections) || []);
    const values = { ...derived, ...edited };
    // Their own reflection is kept; the model's would still be refused.
    const allow = new Set(Object.keys(edited).filter(k => weekPlanner.NEVER_WRITE.has(k) && edited[k]));

    // Which lesson of the week — the teacher's call when their form holds
    // several; omitted means take the slot this lesson already has, else next free.
    const lessonNumber = parseInt(body.lessonNumber, 10);
    const slot = Number.isFinite(lessonNumber) ? lessonNumber : undefined;

    // A weekly sequence is several lessons written as one document, because
    // that is all a single-document template can hold. This workbook has a
    // column per lesson, so they go in one per column — stacked in the first
    // one they would waste the form and leave the teacher separating them by
    // hand. Only when the form is actually wide enough; a one-lesson-a-week
    // subject keeps the whole sequence together as before.
    const seq = sequence || body.sequence || body.lessonSequence || null;
    const meta = weekPlanner.readPlannerMeta(req.userId) || {};
    if (seq && seq.enabled && meta.shape === 'weekly-multi') {
      const perLesson = weekPlanner.splitSequence(values, seq.lessonCount);
      if (perLesson) {
        const filed = await weekPlanner.recordSequence(req.userId, week, perLesson, slot || 1, { allow });
        if (filed.ok) {
          audit.log('week_planner.sequence_added', {
            userId: req.userId, week, sheet: filed.sheetName, columns: filed.columns,
            filed: filed.lessonsFiled, requested: filed.requested, ip: req.ip,
          });
        }
        return filed;
      }
    }

    const result = await weekPlanner.recordLesson(req.userId, week, values, slot, { allow });
    if (result.ok) {
      audit.log('week_planner.lesson_added', {
        userId: req.userId, week, sheet: result.sheetName, column: result.column, ip: req.ip,
      });
    }
    return result;
  } catch (err) {
    console.error('Week planner update failed:', err.message);
    return { ok: false, reason: 'error' };
  }
}

const slideGenerationJobs = require('./slide-generation-jobs').createSlideGenerationJobs({ file: path.join(DATA_DIR, 'slide-generation-jobs.json') });

// The browser gets a receipt immediately; short polling requests survive the
// gateway's connection timeout while the same generator and billing run once.
app.post('/api/generate', requireAuth, generationLimiter, async (req, res, next) => {
  if (req.body.background !== true) {
    try { return await generateDeckRequest(req, res); } catch (error) { return next(error); }
  }
  try {
    const job = slideGenerationJobs.start(req.userId, req.body, async () => {
      let reply;
      const output = { code: 200, status(code) { this.code = code; return this; }, json(result) { reply = {httpStatus:this.code,result}; return this; } };
      await generateDeckRequest(req, output);
      return reply;
    });
    res.status(job.status === 'running' ? 202 : 200).json(job);
  } catch (error) {
    res.status(error.status || 500).json({ error: error.status ? error.message : 'Slide generation could not start. Your lesson plan is unchanged. Please try again.' });
  }
});
app.get('/api/generate/jobs/:id', requireAuth, (req, res) => {
  res.set('Cache-Control', 'no-store');
  const job = slideGenerationJobs.get(req.userId, req.params.id);
  if (!job) return res.status(404).json({ error: 'This slide request is no longer available. Your lesson plan is unchanged. Please create the slides again.' });
  res.json(job);
});

// Shared with the legacy synchronous API. Validation, assessment protections,
// credit reservation/capture, and week filing use the same path.
async function generateDeckRequest(req, res) {
  let lessonSettings;
  try { lessonSettings = validatedLessonSettings(req); } catch (err) { return res.status(400).json({ error: err.message }); }
  const { slideCount, grade, tone, lessonPlan, unitId, lessonIndex, regenerate, presetId } = req.body || {};
  const teachingModelId = normalizeTeachingModelId(req.body && req.body.teachingModelId);
  const lessonPurpose = normalizeLessonPurpose(req.body && req.body.lessonPurpose);
  const subject = clip(req.body.subject, LIMITS.subject);
  const topic = clip(req.body.topic, LIMITS.topic);
  const objectives = clip(req.body.objectives, LIMITS.objectives);
  const focus = clip(req.body.focus, LIMITS.focus);
  const lessonSequence = lessonSequenceFromBody(req.body);
  if (!subject || !topic) return res.status(400).json({ error: 'subject and topic are required' });
  let generationAssessment = {
    assessmentTotalMarks: req.body.assessmentTotalMarks,
    assessmentQuestionTypes: req.body.assessmentQuestionTypes,
    assessmentMcqCount: req.body.assessmentMcqCount,
    assessmentStructure: req.body.assessmentStructure,
    assessmentDeliveryMode: req.body.assessmentDeliveryMode,
    assessmentBrief: req.body.assessmentBrief,
    assessmentPhases: req.body.assessmentPhases || req.body.phaseRequirements,
    assessmentDraft: req.body.assessmentDraft || null,
    assessmentPublishedId: req.body.assessmentPublishedId || null,
  };
  if (lessonPurpose === 'project' || lessonPurpose === 'test') {
    try {
      const publishedAssessmentId = String(req.body.assessmentPublishedId || '').trim();
      const requestedWorkspaceId = String(req.body.lessonWorkspaceId || '').trim();
      // Preserve the domain helper's specific missing-publication/workspace
      // errors. Once both identifiers are present, also prove that the
      // workspace exists under this teacher before trusting the binding.
      if (publishedAssessmentId && requestedWorkspaceId
        && !lessonWorkspaces.get(req.userId, requestedWorkspaceId)) {
        return res.status(404).json({ code: 'assessment_workspace_not_found', error: 'The saved lesson workspace could not be found.' });
      }
      generationAssessment = assignments.publishedAssessmentGenerationContext({
        assessmentId: req.body.assessmentPublishedId,
        teacherId: req.userId,
        lessonPurpose,
        subject,
        grade,
        unitId: req.body.unitId,
        lessonWorkspaceId: req.body.lessonWorkspaceId,
      });
    } catch (err) {
      return res.status(err.status || 400).json({ error: err.message, code: err.code || 'assessment_invalid' });
    }
  }
  const { reservation, block } = await reserve(req, 'lessonscope.generate_slide_deck');
  if (block) return res.status(402).json(block);
  try {
    const u = unitId ? unit.getUnit(req.userId, unitId) : null;
    const unitBlock = u ? unit.buildUnitBlock(u, lessonIndex) : '';
    // If an accepted lesson plan (structured) or a raw plan/source text (from an
    // uploaded plan or slides) was passed, the slides follow it; unit context
    // falls back into lessonPlanText so it still reaches the content generator.
    const materialText = sourceMaterialText(req.body);
    const materialImages = sourceMaterialImages(req.body);
    const lessonPlanText = mergeSourceIntoPlanText(resolvePlanText(req.body) || (unitBlock || ''), materialText);
    const built = await buildDeck({ subject, topic, slideCount, grade, tone, focus, objectives, lessonPlanText, sourceMaterialText: materialText, sourceImages: materialImages, teachingModelId, extras: {
      regenerate: !!regenerate, lessonSequence, lessonPurpose, lessonSettings,
      teachingAnimations: require("./smart-routes").enabled(req),
      learningOutcome: lessonLearning.cleanOutcome(req.body.lessonPlan?.learningOutcome ?? req.body.learningOutcome),
      successCriteria: Array.isArray(req.body.lessonPlan?.successCriteria)&&req.body.lessonPlan.successCriteria.length?req.body.lessonPlan.successCriteria:(Array.isArray(req.body.successCriteria)?req.body.successCriteria:[]),
      ...generationAssessment,
    }, skipAssemble: true, presetId: presetId || null });
    const id = crypto.randomUUID();
    decks.set(id, {
      ownerId: req.userId,
      subject: String(subject).toLowerCase(), topic: String(topic).toLowerCase(),
      grade: grade || 'middle school', tone, focus, band: built.band,
      lessonSettings,
      requestedSlideCount: Number(slideCount) || 5,
      slides: built.slides, images: built.images, createdAt: Date.now(), touchedAt: Date.now(),
      objectives: objectives || '', lessonPlanText, sourceMaterialText: materialText, sourceMaterialImages: materialImages, // kept so follow-up resources are grounded in this lesson
      lessonSequence,
      lessonPurpose,
      assessmentOptions: normalizeAssessmentOptions(generationAssessment),
      assessmentDraft: generationAssessment.assessmentDraft,
      assessmentPublishedId: generationAssessment.assessmentPublishedId,
      teachingModelId,
      presetId: presetId || null,
      templateId: req.body.templateId || null,
      planningFrameworkId: req.body.planningFrameworkId || null,
      successCriteria: built.slides.filter(s=>s.modelStage==='success_criteria').flatMap(s=>s.bullets||[]).length?built.slides.filter(s=>s.modelStage==='success_criteria').flatMap(s=>s.bullets||[]):(Array.isArray(req.body.successCriteria)?req.body.successCriteria:[]),
      resources: Array.isArray(req.body.resources) ? req.body.resources : [],
      unitId: req.body.unitId || null,
      unitName: req.body.unitName || '',
      lessonIndex: req.body.lessonIndex == null ? null : req.body.lessonIndex,
      weekNumber: req.body.weekNumber == null ? null : req.body.weekNumber,
      useWeekPlanner: !!req.body.useWeekPlanner,
      weekPlannerId: req.body.weekPlannerId || null,
    });
    persistDecks();
    await capture(req, reservation, 'lessonscope.generate_slide_deck', id);   // 1 credit per lesson (no-op unless billing on)

    // If this teacher keeps a week-by-week workbook, file the lesson into it.
    // Never let a bookkeeping problem fail a generation the teacher has paid
    // for — the deck is returned either way, with a note about what happened.
    const weekPlannerResult = await addLessonToWeekPlanner(req, {
      subject, topic, objectives, lessonPlan: req.body && req.body.lessonPlan,
      slides: built.slides,
      sequence: lessonSequence,
    });

    const filename = `${subject}-${topic}.pptx`.replace(/[^a-z0-9.\-]/gi, '_');
    res.json({
      deckId: id, filename, presetId: presetId || 'ocean-classic', band: built.band, slideCount: built.slides.length, slideOverflow: require('./slide-overflow').summary(built.slides), teachingModelId, lessonPurpose, lessonSequence,
      weekPlanner: weekPlannerResult,
      slides: built.slides.map((s, i) => previewEntry(s, built.images[i], presetId)),
    });
  } catch (err) {
    await release(req, reservation, 'lessonscope.generate_slide_deck', err.message);
    console.error('Generate failed:', err.message);
    res.status(400).json({ error: err.message });
  }
}

function rejectProtectedAssessmentSlideMutation(res, deck, index) {
  const slide = deck && deck.slides && deck.slides[index];
  const sourceSlide = slide && slide.type === 'video' ? deck.slides[index - 1] : null;
  const locked = !!slide && (deck.lessonPurpose === 'test'
    || !!slide.assessmentProtected || !!slide.assessmentPhaseType
    || !!(sourceSlide && (sourceSlide.assessmentProtected || sourceSlide.assessmentPhaseType)));
  if (!locked) return false;
  res.status(400).json({ error: 'Required assessment administration and phase slides stay linked to the approved assessment.' });
  return true;
}

// Swap a slide's image for a different library image.
app.post('/api/slide/:id/swap-image', requireAuth, (req, res) => {
  const deck = decks.get(req.params.id);
  if (!deck) return res.status(404).json({ error: 'Deck expired — generate again.' });
  const i = Number(req.body.index);
  if (!Number.isInteger(i) || i < 0 || i >= deck.slides.length) return res.status(400).json({ error: 'bad index' });
  if (rejectProtectedAssessmentSlideMutation(res, deck, i)) return;

  const exclude = deck.images.map(im => im.relpath); // avoid every image already in the deck
  const alt = alternativeImage({ subject: deck.subject, topic: deck.topic, imageQuery: deck.slides[i].imageQuery, exclude });
  if (!alt) return res.status(409).json({ error: 'No other image available for this topic.' });
  deck.images[i] = alt;
  res.json({ image: '/' + alt.relpath, imageSource: alt.source || 'library' });
});

// Attach one teacher-approved YouTube video to a slide. This is free and
// stores only the validated video metadata, not a downloaded media file.
app.post('/api/slide/:id/youtube', requireAuth, async (req, res) => {
  const deck = decks.get(req.params.id);
  if (!deck) return res.status(404).json({ error: 'Deck expired — generate again.' });
  const i = Number(req.body.index);
  if (!Number.isInteger(i) || i < 0 || i >= deck.slides.length) return res.status(400).json({ error: 'bad index' });
  if (rejectProtectedAssessmentSlideMutation(res, deck, i)) return;
  if (deck.slides[i].type === 'video') return res.status(400).json({ error: 'Choose a lesson-content slide, then add the video after it.' });
  const video = normalizeVideo(req.body.url || req.body.videoId, {
    title: clip(req.body.title, 180),
    channelTitle: clip(req.body.channelTitle, 120),
    reason: clip(req.body.reason, 180),
    startSeconds: req.body.startSeconds,
  });
  if (!video) return res.status(400).json({ error: 'Enter a valid YouTube video link.' });
  try {
    video.thumbnailData = await thumbnailDataUrl(video);
  } catch (err) {
    console.log('YouTube thumbnail not embedded:', err.message);
  }
  const existingNext = deck.slides[i + 1];
  if (existingNext && existingNext.type === 'video' && existingNext.youtube) {
    deck.slides[i + 1] = makeVideoSlide(video, deck.slides[i]);
    deck.images[i + 1] = null;
  } else {
    deck.slides.splice(i + 1, 0, makeVideoSlide(video, deck.slides[i]));
    deck.images.splice(i + 1, 0, null);
  }
  delete deck.slides[i].youtube;
  persistDecks();
  res.json(deckPreviewPayload(req.params.id, deck));
});

app.delete('/api/slide/:id/youtube', requireAuth, (req, res) => {
  const deck = decks.get(req.params.id);
  if (!deck) return res.status(404).json({ error: 'Deck expired — generate again.' });
  const i = Number(req.body.index);
  if (!Number.isInteger(i) || i < 0 || i >= deck.slides.length) return res.status(400).json({ error: 'bad index' });
  if (rejectProtectedAssessmentSlideMutation(res, deck, i)) return;
  if (deck.slides[i].type === 'video') {
    deck.slides.splice(i, 1);
    deck.images.splice(i, 1);
  } else {
    delete deck.slides[i].youtube;
    if (deck.slides[i + 1] && deck.slides[i + 1].type === 'video' && deck.slides[i + 1].youtube) {
      deck.slides.splice(i + 1, 1);
      deck.images.splice(i + 1, 1);
    }
  }
  persistDecks();
  res.json(deckPreviewPayload(req.params.id, deck));
});

// Remaining AI-visual budget for this month (for the UI to show + gate buttons).
app.get('/api/quota', requireAuth, (req, res) => res.json(quota.status(req.userId, req.user.role === 'admin')));

// Stock-first image search: look through the curated library.
app.get('/api/images/search', requireAuth, (req, res) => {
  const { q, subject, topic } = req.query || {};
  res.json({ images: searchLibrary({ q, subject, topic, limit: 24 }) });
});

const { rewriteImageQuery } = require('./query-rewrite');

// Fallback: fetch fresh images from Unsplash for a query (free; captioned +
// added to the library so they're reusable). Not an AI visual — not capped.
app.post('/api/images/fetch', requireAuth, async (req, res) => {
  declareFree('lessonscope.image_search');
  const { q, subject, topic, grade } = req.body || {};
  if (!q || !String(q).trim()) return res.status(400).json({ error: 'Type what you are looking for.' });
  try {
    const searchQ = await rewriteImageQuery(String(q).trim(), { grade: grade || '' });
    const sub = subject || 'search', top = topic || 'general';
    // Fetch from Unsplash + Wikimedia Commons simultaneously
    const [unsplash, wikimedia] = await Promise.all([
      addImages({ subject: sub, topic: top, count: 6, query: searchQ }).catch(e => { console.error('Unsplash:', e.message); return []; }),
      fetchWikimediaImages({ subject: sub, topic: top, count: 6, query: searchQ }).catch(e => { console.error('Wikimedia:', e.message); return []; }),
    ]);
    // Interleave so both sources appear together in the grid
    const combined = [];
    for (let i = 0; i < Math.max(unsplash.length, wikimedia.length); i++) {
      if (i < unsplash.length)  combined.push(unsplash[i]);
      if (i < wikimedia.length) combined.push(wikimedia[i]);
    }
    if (!combined.length) return res.status(400).json({ error: 'No images found — try different search terms.' });
    addLibraryImages(combined);
    res.json({ images: combined.map(e => ({ relpath: e.relpath, image: '/' + e.relpath, caption: e.caption || '', source: e.source || 'unsplash' })) });
  } catch (err) {
    console.error('Image fetch failed:', err.message);
    res.status(400).json({ error: err.message });
  }
});

// Subject and topic become folder names under the media volume, so they get
// the same slug treatment the deck builder gives them.
const slugForMedia = v => String(v || '').toLowerCase().trim()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);

// ── GIFs ───────────────────────────────────────────────────────────────────
// Search returns candidates only — nothing is downloaded until the teacher
// picks one, because downloading twelve GIFs so they can look at them would
// fill the volume with animations nobody chose.
app.get('/api/gifs/search', requireAuth, async (req, res) => {
  // A GIF is a picture for a deck they have already paid for, so it is the
  // same free action as any other image search rather than a new price.
  declareFree('lessonscope.image_search');
  if (!giphyConfigured()) return res.json({ gifs: [], configured: false });
  const q = String((req.query && req.query.q) || '').trim();
  if (!q) return res.json({ gifs: [], configured: true });
  const { gifs, status } = await searchGifs({ query: q, limit: 12 });
  res.json({ gifs, configured: true, status });
});

// Download the chosen GIF into the media library. It comes back as a library
// entry like any other image, so the existing set-image call places it.
app.post('/api/gifs/pick', requireAuth, async (req, res) => {
  declareFree('lessonscope.image_search');
  if (!giphyConfigured()) return res.status(400).json({ error: 'GIF search is not configured.' });
  const body = req.body || {};
  if (!body.url) return res.status(400).json({ error: 'That GIF is missing its address.' });
  try {
    const entry = await saveGif({
      gif: {
        id: clip(body.id, 80),
        title: clip(body.title, 120),
        url: String(body.url),
        credit: body.credit && typeof body.credit === 'object'
          ? { name: clip(body.credit.name, 80), link: clip(body.credit.link, 300) }
          : undefined,
      },
      query: clip(body.q, 120),
      subject: slugForMedia(body.subject) || 'search',
      topic: slugForMedia(body.topic) || 'gifs',
      publicDir: mediaWriteDir(),
    });
    if (!entry) return res.status(400).json({ error: 'That GIF could not be downloaded. Try another.' });
    addLibraryImages([entry]);
    res.json({ relpath: entry.relpath, image: '/' + entry.relpath, caption: entry.caption || '', source: 'giphy' });
  } catch (err) {
    console.error('GIF pick failed:', err.message);
    res.status(400).json({ error: 'That GIF could not be saved. Try another.' });
  }
});

// Set a chosen library image onto a slide (from the picker).
app.post('/api/slide/:id/set-image', requireAuth, (req, res) => {
  const deck = decks.get(req.params.id);
  if (!deck || (deck.ownerId && deck.ownerId !== req.userId)) return res.status(404).json({ error: 'Deck expired — generate again.' });
  const i = Number(req.body.index);
  if (!Number.isInteger(i) || i < 0 || i >= deck.slides.length) return res.status(400).json({ error: 'bad index' });
  if (rejectProtectedAssessmentSlideMutation(res, deck, i)) return;
  const entry = getLibraryImage(String(req.body.relpath || ''));
  if (!entry) return res.status(404).json({ error: 'Image not found.' });
  deck.images[i] = entry;
  deck.slides[i].pictureMode = 'show';
  if (deck.slides[i].visual) deck.slides[i].visual = { type: 'none', items: [] };
  persistDecks();
  res.json({ image: '/' + entry.relpath, imageSource: entry.source || 'library' });
});

// Generate an accurate AI illustration for a slide's example/task.
app.post('/api/slide/:id/ai-image', requireAuth, async (req, res) => {
  const deck = decks.get(req.params.id);
  if (!deck || (deck.ownerId && deck.ownerId !== req.userId)) return res.status(404).json({ error: 'Deck expired — generate again.' });
  const i = Number(req.body.index);
  if (!Number.isInteger(i) || i < 0 || i >= deck.slides.length) return res.status(400).json({ error: 'bad index' });
  if (rejectProtectedAssessmentSlideMutation(res, deck, i)) return;
  const slide = deck.slides[i];
  const concept = (slide.example || slide.imageQuery || slide.title || '').trim();
  let reservation = null;
  try {
    // Reuse a previously AI-generated image for this concept instead of paying
    // to regenerate it (unless it's the one already on this slide). Reuse is
    // free — no AI call, so no credits.
    const reuse = findReusableImage({
      subject: deck.subject, topic: deck.topic, query: concept,
      minScore: 3, source: 'ai-generated',
      illustrationStyle: require('./slide-presets').getPreset(deck.presetId).design === 'primary' ? deck.presetId : null,
      exclude: [deck.images[i] && deck.images[i].relpath].filter(Boolean),
    });
    if (reuse) {
      deck.images[i] = reuse;
      slide.pictureMode = 'show';
      slide.visual = { type: 'none', items: [] };
      persistDecks();
      return res.json({ image: '/' + reuse.relpath, imageSource: 'ai-generated', reused: true });
    }
    // Paid generation — enforce the monthly AI-visual cap (abuse guard, admins
    // exempt) AND reserve credits (2). NOTE: Wikimedia is NOT tried here — the
    // teacher clicked "AI image" and expects a generated illustration.
    const isAdmin = req.user.role === 'admin';
    const q = quota.status(req.userId, isAdmin);
    if (!q.unlimited && q.remaining <= 0) {
      return res.status(403).json({ error: `You've used all ${q.limit} AI visuals this month — search the stock library instead, or they reset next month.`, limitReached: true, remaining: 0, limit: q.limit });
    }
    const r = await reserve(req, 'lessonscope.generate_ai_image');
    if (r.block) return res.status(402).json(r.block);
    reservation = r.reservation;
    const entry = await generateImage({ subject: deck.subject, topic: deck.topic, concept, grade: deck.grade, presetId: deck.presetId });
    addLibraryImages([entry]);   // cache for reuse + matching
    deck.images[i] = entry;
    slide.pictureMode = 'show';
    slide.visual = { type: 'none', items: [] };
    persistDecks();
    quota.consume(req.userId);
    await capture(req, reservation, 'lessonscope.generate_ai_image', entry.relpath);
    const after = quota.status(req.userId, isAdmin);
    res.json({ image: '/' + entry.relpath, imageSource: 'ai-generated', reused: false, remaining: after.remaining, limit: after.limit });
  } catch (err) {
    await release(req, reservation, 'lessonscope.generate_ai_image', err.message);
    console.error('AI image failed:', err.message);
    res.status(400).json({ error: err.message });
  }
});

// Force a labelled diagram onto a slide (curated if one fits, else generated).
app.post('/api/slide/:id/diagram', requireAuth, async (req, res) => {
  const deck = decks.get(req.params.id);
  if (!deck) return res.status(404).json({ error: 'Deck expired — generate again.' });
  const i = Number(req.body.index);
  if (!Number.isInteger(i) || i < 0 || i >= deck.slides.length) return res.status(400).json({ error: 'bad index' });
  if (rejectProtectedAssessmentSlideMutation(res, deck, i)) return;
  const slide = deck.slides[i];
  let reservation = null;
  try {
    // Curated diagram available for this topic? Render the animated vector one
    // (local, free — no AI, no credits).
    const curated = detectLabelledDiagram(`${slide.title} ${slide.imageQuery || ''} ${slide.example || ''}`);
    if (curated) {
      slide.visual = { type: 'none', items: [] }; // let the title-based curated detection drive it
      return res.json({ labelled: curated });
    }
    const concept = `${slide.title}${slide.imageQuery ? ' — ' + slide.imageQuery : ''}`.trim();
    const reuse = findReusableImage({ subject: deck.subject, topic: deck.topic, query: concept, minScore: 3, source: 'svg-diagram', exclude: deck.images.map(im => im.relpath) });
    let entry = reuse, remaining, limit;
    if (!entry) {
      // Generating a new diagram is a paid AI visual — enforce the cap (abuse
      // guard) AND reserve credits (1).
      const isAdmin = req.user.role === 'admin';
      const q = quota.status(req.userId, isAdmin);
      if (!q.unlimited && q.remaining <= 0) {
        return res.status(403).json({ error: `You've used all ${q.limit} AI visuals this month — search the stock library instead, or they reset next month.`, limitReached: true, remaining: 0, limit: q.limit });
      }
      const r = await reserve(req, 'lessonscope.generate_diagram');
      if (r.block) return res.status(402).json(r.block);
      reservation = r.reservation;
      entry = await generateDiagram({ subject: deck.subject, topic: deck.topic, concept });
      addLibraryImages([entry]);
      quota.consume(req.userId);
      await capture(req, reservation, 'lessonscope.generate_diagram', entry.relpath);
      const after = quota.status(req.userId, isAdmin);
      remaining = after.remaining; limit = after.limit;
    }
    slide.visual = { type: 'diagram', items: [concept] };
    deck.images[i] = entry;
    const src = entry.source === 'wikimedia' ? 'wikimedia' : 'svg-diagram';
    res.json({ image: '/' + entry.relpath, imageSource: src, remaining, limit });
  } catch (err) {
    await release(req, reservation, 'lessonscope.generate_diagram', err.message);
    console.error('Diagram failed:', err.message);
    res.status(400).json({ error: err.message });
  }
});

// Regenerate a single content slide's text (and refresh its image).
app.post('/api/slide/:id/regenerate', requireAuth, async (req, res) => {
  const deck = decks.get(req.params.id);
  if (!deck) return res.status(404).json({ error: 'Deck expired — generate again.' });
  const i = Number(req.body.index);
  if (!Number.isInteger(i) || i < 0 || i >= deck.slides.length) return res.status(400).json({ error: 'bad index' });
  if (deck.slides[i].type !== 'content') return res.status(400).json({ error: 'Only content slides can be regenerated.' });
  if (rejectProtectedAssessmentSlideMutation(res, deck, i)) return;

  // Fair-use: the first FREE_REGENS regenerations of a lesson are free; after
  // that another small batch costs REGEN_BATCH_COST. The counter is per-deck.
  const used = deck.regenCount || 0;
  const cost = used < prices.FREE_REGENS ? 0 : prices.REGEN_BATCH_COST;
  const { reservation, block } = await reserve(req, 'lessonscope.regenerate_slide', { credits: cost, idemSeed: `${req.params.id}:${i}:${used}` });
  if (block) return res.status(402).json(block);
  try {
    const avoidTitles = deck.slides.filter((s, j) => s.type === 'content' && j !== i).map(s => s.title);
    const preset = require('./slide-presets').getPreset(deck.presetId);
    const presentationStyle = require('./primary-slide-design').lessonPresentationStyle(preset, deck.grade, deck.lessonPurpose);
    const fresh = await generateOneSlide({
      subject: deck.subject,
      topic: deck.topic,
      grade: deck.grade,
      tone: deck.tone,
      focus: deck.focus,
      teachingModelId: deck.teachingModelId,
      lessonPurpose: deck.lessonPurpose,
      lessonPlanText: deck.lessonPlanText,
      assessmentDraft: deck.assessmentDraft,
      presentationStyle,
      preferredStage: deck.slides[i].modelStage,
      alignment: deck.slides[i].alignment,
      lessonSettings: deck.lessonSettings,
      avoidTitles,
    });
    fresh.side = deck.slides[i].side; // keep the image side for layout rhythm
    const alt = presentationStyle === 'primary'
      ? (await require('./generate').selectImages([fresh],deck.subject,deck.topic,[],preset,{grade:deck.grade,lessonPurpose:deck.lessonPurpose}))[0]
      : alternativeImage({ subject: deck.subject, topic: deck.topic, imageQuery: fresh.imageQuery, exclude: deck.images.map(im => im.relpath) });
    // Commit the replacement only after its illustration has succeeded.
    deck.slides[i] = fresh;
    if (alt) deck.images[i] = alt;
    deck.regenCount = used + 1;
    await capture(req, reservation, 'lessonscope.regenerate_slide', `${req.params.id}:${i}`);
    res.json({ slide: previewEntry(deck.slides[i], deck.images[i], deck.presetId), regensUsed: deck.regenCount, freeRegens: prices.FREE_REGENS, charged: cost });
  } catch (err) {
    await release(req, reservation, 'lessonscope.regenerate_slide', err.message);
    console.error('Regenerate failed:', err.message);
    res.status(400).json({ error: err.message });
  }
});

function editedLessonTable(current, edit) {
  if (!Array.isArray(edit.headers) || !Array.isArray(edit.rows) || edit.headers.length !== current.headers.length || edit.rows.length !== current.rows.length || !edit.rows.every(row => Array.isArray(row) && row.length === edit.headers.length) || ![edit.headers, ...edit.rows].flat().every(cell => typeof cell === 'string' && cell.length <= 60)) throw new Error('Keep the teaching table dimensions unchanged and each cell within 60 characters.');
  return { ...current, headers: edit.headers.slice(), rows: edit.rows.map(row => row.slice()), ...(edit.focus !== undefined || current.focus !== undefined ? {focus: require('./primary-slide-design').normalizeFocus(edit.focus === undefined ? current.focus : edit.focus, current)} : {}) };
}

function applyDeckEdits(deck, edits) {
  for (const edit of (edits || [])) {
    const s = deck.slides[edit.index];
    if (!s) continue;
    // Required phase slides are derived from the accepted assessment. Ignore
    // stale or forged browser edits so item counts, marks and safe wording
    // cannot drift between preview and export.
    if (deck.lessonPurpose === 'test' || s.assessmentProtected || s.assessmentPhaseType) continue;
    const before = JSON.stringify({ title:s.title, bullets:s.bullets, example:s.example, subtitle:s.subtitle, table:s.table, reveal:s.reveal });
    if (s.table?.rows?.length && edit.table) s.table = editedLessonTable(s.table, edit.table);
    if (typeof edit.title === 'string') s.title = edit.title;
    if (Array.isArray(edit.bullets)) s.bullets = edit.bullets.filter(b => b.trim());
    if (typeof edit.example === 'string') s.example = edit.example;
    if (typeof edit.subtitle === 'string') s.subtitle = edit.subtitle;
    if (Array.isArray(edit.reveal)) s.reveal = require('./classroom-visuals').revealText({reveal:edit.reveal});
    if (s.alignment && before !== JSON.stringify({ title:s.title, bullets:s.bullets, example:s.example, subtitle:s.subtitle, table:s.table, reveal:s.reveal })) s.alignment.teacherEdited = true;
  }
}

async function deckPptxBuffer(deck, edits, review = null) {
  const candidate = cloneWorkspaceValue(deck);
  applyDeckEdits(candidate, edits);
  const requireReview = slides => {
    if (!review) return;
    const pages = require('./generate').paginateSlides(slides, require('./grade').gradeProfile(candidate.grade).theme, require('./slide-presets').getPreset(candidate.presetId));
    const needed = require('./slide-overflow').reviewForExport(deck.slides, pages, review.approvedSlideCount);
    if (needed) {
      const err = new Error('Review and accept the extra slides before exporting.');
      err.slideOverflow = needed;
      throw err;
    }
  };
  requireReview(candidate.slides);
  const pptx = rebuildDeck({ slides: candidate.slides, images: candidate.images, grade: candidate.grade, presetId: candidate.presetId || null });
  let buffer = safeAnimate(await pptx.write({ outputType: 'nodebuffer' }), candidate.band);
  try { require('./lesson-deck-export').validateAlignedExport(buffer, candidate); }
  catch(err) {
    if (err.code !== 'slide_teaching_content_missing') throw err;
    const recovered = await require('./generate').validatedDeck(candidate,async pptx=>safeAnimate(await pptx.write({outputType:'nodebuffer'}),candidate.band));
    requireReview(recovered.slides);
    buffer = recovered.buffer;
  }
  // Keep edit indices stable for the saved preview. A recovered export can
  // add cards, but only the teacher-approved edits are committed here.
  deck.slides = candidate.slides;
  return buffer;
}

function deckFilename(deck) {
  return `${deck.subject}-${deck.topic}.pptx`.replace(/[^a-z0-9.\-]/gi, '_');
}

require('./teaching-library').register(app,requireAuth);
require('./teaching-classroom').register(app,requireAuth,{assignments,gradebook,roster});
const smartTeaching = require('./smart-routes').register(app, { requireAuth, decks, applyDeckEdits, deckPptxBuffer, deckFilename, standardDownload });

// Download — merges any text edits from the client, rebuilds, streams the file.
async function standardDownload(req, res) {
  const deck = decks.get(req.params.id);
  if (!deck) return res.status(404).json({ error: 'Deck not found or expired — generate it again.' });
  try {
    const buffer = await deckPptxBuffer(deck, req.body.edits, {approvedSlideCount:req.body.approvedSlideCount});
    const filename = deckFilename(deck);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  } catch (err) {
    if (err.slideOverflow) return res.status(409).json({error:err.message,slideOverflow:err.slideOverflow});
    console.error('Download/rebuild failed:', err.message);
    res.status(400).json({ error: err.message });
  }
}

app.post('/api/deck/:id/design', requireAuth, async (req, res) => {
  const deck = decks.get(req.params.id);
  if (!deck || (deck.ownerId && deck.ownerId !== req.userId)) return res.status(404).json({ error: 'Deck not found.' });
  const preset = require('./slide-presets').PRESETS.find(p => p.id === req.body.presetId);
  if (!preset) return res.status(400).json({ error: 'Choose an available slide design.' });
  try {
    const candidate = cloneWorkspaceValue(deck);
    candidate.presetId = preset.id;
    applyDeckEdits(candidate, req.body.edits);
    candidate.slides.forEach(s => { delete s._layout; });
    const pages = require('./generate').paginateSlides(candidate.slides, require('./grade').gradeProfile(candidate.grade).theme, preset);
    candidate.images = pages.map(s => candidate.images[s._sourceIndex] || null);
    candidate.slides = pages.map(({_sourceIndex, ...s}) => s);
    await deckPptxBuffer(candidate);
    candidate.touchedAt = Date.now();
    decks.set(req.params.id, candidate);
    persistDecks();
    res.json(deckPreviewPayload(req.params.id, candidate));
  } catch (err) { res.status(400).json({ error: err.message }); }
});

app.post('/api/slide/:id/picture-mode', requireAuth, (req, res) => {
  const deck = decks.get(req.params.id), i = Number(req.body.index);
  if (!deck || (deck.ownerId && deck.ownerId !== req.userId)) return res.status(404).json({ error: 'Deck not found.' });
  if (!Number.isInteger(i) || !deck.slides[i] || !['auto','hide','show'].includes(req.body.mode)) return res.status(400).json({ error: 'Choose a valid slide and picture option.' });
  if (rejectProtectedAssessmentSlideMutation(res, deck, i)) return;
  deck.slides[i].pictureMode = req.body.mode;
  persistDecks();
  res.json({ slide: previewEntry(deck.slides[i], deck.images[i], deck.presetId) });
});

app.get('/api/deck/:id', requireAuth, (req, res) => {
  const deck = decks.get(req.params.id);
  if (!deck || (deck.ownerId && deck.ownerId !== req.userId)) return res.status(404).json({ error: 'Deck not found or expired — generate it again.' });
  res.json(deckPreviewPayload(req.params.id, deck));
});

// ── Persistent lesson workspaces ─────────────────────────────────────────
// A deck is still kept in the fast in-memory editing map while the teacher is
// working. A workspace also snapshots it on disk, alongside the approved plan
// and generated resources, so returning tomorrow does not require regeneration.
function cloneWorkspaceValue(value) {
  return JSON.parse(JSON.stringify(value));
}

function applyWorkspaceDeckEdits(deck, edits) {
  const byIndex = new Map((Array.isArray(edits) ? edits : []).slice(0, 100).map(edit => [Number(edit.index), edit]));
  deck.slides = (deck.slides || []).map((slide, index) => {
    const edit = byIndex.get(index);
    if (!edit) return slide;
    const updated = { ...slide };
    if (deck.lessonPurpose === 'test' || slide.assessmentProtected || slide.assessmentPhaseType) return slide;
    if (slide.table?.rows?.length && edit.table) updated.table = editedLessonTable(slide.table, edit.table);
    if (edit.title !== undefined) updated.title = clip(edit.title, 500);
    if (edit.subtitle !== undefined) updated.subtitle = clip(edit.subtitle, 1000);
    if (edit.example !== undefined) updated.example = clip(edit.example, 2000);
    if (Array.isArray(edit.reveal)) updated.reveal = require('./classroom-visuals').revealText({reveal:edit.reveal});
    if (Array.isArray(edit.bullets)) updated.bullets = edit.bullets.slice(0, 20).map(item => clip(item, 1000));
    if (slide.alignment && JSON.stringify(updated) !== JSON.stringify(slide)) updated.alignment = { ...slide.alignment, teacherEdited: true };
    return updated;
  });
  return deck;
}

function workspaceDeckSnapshots(req, existing) {
  const refs = req.body && req.body.deckRefs;
  if (!Array.isArray(refs)) return undefined;
  const previous = new Map(((existing && existing.deckSnapshots) || []).map(item => [item.deckId, item]));
  return refs.slice(0, 12).map(ref => {
    const deckId = clip(ref && ref.deckId, 120);
    if (!deckId) return null;
    const liveDeck = decks.get(deckId);
    if (!liveDeck) return previous.get(deckId) || null;
    if (liveDeck.ownerId && liveDeck.ownerId !== req.userId) return null;
    liveDeck.ownerId = req.userId;
    liveDeck.touchedAt = Date.now();
    const snapshot = applyWorkspaceDeckEdits(cloneWorkspaceValue(liveDeck), ref.edits);
    return { deckId, deck: snapshot };
  }).filter(Boolean);
}

function workspaceUpdateFrom(req, existing) {
  const body = req.body || {};
  const update = {
    requestKey: body.requestKey,
    title: body.title,
    subject: body.subject,
    topic: body.topic,
    grade: body.grade,
    stage: body.stage,
    context: body.context,
    plan: body.plan,
    newsletter: body.newsletter,
    sequencePlans: body.sequencePlans,
    activeSequencePlanIndex: body.activeSequencePlanIndex,
    activeDeckId: body.activeDeckId,
    packs: body.packs,
    activePackType: body.activePackType,
    assignmentIds: body.assignmentIds,
    gameIds: body.gameIds,
    archived: body.archived,
  };
  const snapshots = workspaceDeckSnapshots(req, existing);
  if (snapshots !== undefined) update.deckSnapshots = snapshots;
  return update;
}

app.get('/api/lesson-workspaces', requireAuth, (req, res) => {
  res.json({ lessons: lessonWorkspaces.list(req.userId) });
});

app.post('/api/lesson-workspaces/:id/newsletter', requireAuth, generationLimiter, async (req, res) => {
  if (req.user.role === 'student') return res.status(403).json({ error: 'Teacher account required.' });
  const saved = lessonWorkspaces.get(req.userId, req.params.id);
  if (!saved) return res.status(404).json({ error: 'Lesson workspace not found.' });
  try {
    const source = newsletterSource(saved);
    declareFree('lessonscope.generate_newsletter');
    const newsletter = await generateNewsletter(source, req.body.timing);
    const latest = lessonWorkspaces.get(req.userId, req.params.id);
    if (!latest || JSON.stringify(newsletterSource(latest)) !== JSON.stringify(source) || JSON.stringify(latest.newsletter) !== JSON.stringify(saved.newsletter)) {
      return res.status(409).json({ error: 'The lesson or newsletter changed while generating. Your edits were kept. Try again when ready.' });
    }
    lessonWorkspaces.update(req.userId, req.params.id, { newsletter });
    res.json({ newsletter });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Could not create the newsletter. Your lesson is saved.' });
  }
});

app.post('/api/lesson-workspaces', requireAuth, (req, res) => {
  if (req.user.role === 'student') return res.status(403).json({ error: 'Teacher account required.' });
  try {
    const update = workspaceUpdateFrom(req, null);
    if (update.context?.slideImportKey === update.requestKey && update.requestKey && !update.deckSnapshots?.some(item => item.deckId === update.activeDeckId)) {
      const saved = lessonWorkspaces.get(req.userId, update.requestKey);
      if (saved?.activeDeckId === update.activeDeckId && saved.deckSnapshots?.some(item => item.deckId === saved.activeDeckId)) {
        return res.status(201).json({ workspace: lessonWorkspaces.withoutDeckSnapshots(saved) });
      }
      return res.status(409).json({
        code: 'imported_deck_missing',
        error: 'The imported slides are no longer available to save. Retry this file to upload it again.',
      });
    }
    const record = lessonWorkspaces.create(req.userId, update);
    persistDecks();
    audit.log('lesson_workspace.created', { userId: req.userId, workspaceId: record.id, stage: record.stage });
    res.status(201).json({ workspace: lessonWorkspaces.withoutDeckSnapshots(record) });
  } catch (err) {
    console.error('Lesson workspace create failed:', err.message);
    res.status(400).json({ error: 'Could not save this lesson. Try again.' });
  }
});

app.patch('/api/lesson-workspaces/:id', requireAuth, (req, res) => {
  if (req.user.role === 'student') return res.status(403).json({ error: 'Teacher account required.' });
  const existing = lessonWorkspaces.get(req.userId, req.params.id);
  if (!existing) return res.status(404).json({ error: 'Lesson workspace not found.' });
  const { expectedVersion, saveKey } = req.body || {};
  if (saveKey && saveKey === existing.lastSaveKey) return res.json({ workspace: lessonWorkspaces.withoutDeckSnapshots(existing) });
  if (expectedVersion !== undefined && expectedVersion !== existing.version) {
    return res.status(409).json({ error: 'This lesson was saved elsewhere. Your unsaved changes need review.' });
  }
  try {
    const record = lessonWorkspaces.update(req.userId, req.params.id, { ...workspaceUpdateFrom(req, existing), saveKey });
    persistDecks();
    audit.log('lesson_workspace.updated', { userId: req.userId, workspaceId: record.id, stage: record.stage, archived: record.archived });
    res.json({ workspace: lessonWorkspaces.withoutDeckSnapshots(record) });
  } catch (err) {
    console.error('Lesson workspace update failed:', err.message);
    res.status(400).json({ error: 'Could not save this lesson. Try again.' });
  }
});

require('./live-lesson').register(app, requireAuth, lessonWorkspaces, previewEntry);
app.post('/api/decks/:id/live-steps', requireAuth, require('./live-lesson').liveSteps(decks, applyDeckEdits));
app.get('/api/lesson-workspaces/:id/resume', requireAuth, (req, res) => {
  const record = lessonWorkspaces.get(req.userId, req.params.id);
  if (!record) return res.status(404).json({ error: 'Lesson workspace not found.' });
  const restoredDecks = [];
  for (const item of record.deckSnapshots || []) {
    if (!item || !item.deckId || !item.deck || !Array.isArray(item.deck.slides)) continue;
    const deck = cloneWorkspaceValue(item.deck);
    deck.ownerId = req.userId;
    deck.touchedAt = Date.now();
    decks.set(item.deckId, deck);
    restoredDecks.push(deckPreviewPayload(item.deckId, deck));
  }
  if (restoredDecks.length) persistDecks();
  res.json({ workspace: lessonWorkspaces.withoutDeckSnapshots(record), decks: restoredDecks });
});

async function exportDeckToGoogle(req, res, { convertToSlides = false } = {}) {
  const deck = decks.get(req.params.id);
  if (!deck) return res.status(404).json({ error: 'Deck not found or expired — generate it again.' });
  if (!googleDrive.configured()) {
    return res.status(501).json({
      error: 'Google export is not configured yet.',
      setupRequired: true,
    });
  }
  if (!googleDrive.connected(req.userId)) {
    return res.status(409).json({
      error: 'Connect Google Drive before exporting.',
      needsConnection: true,
      connectUrl: '/integrations/google-drive/connect',
    });
  }
  const save = async ({ filename, buffer, animated, staged }) => {
    try {
      const file = await googleDrive.uploadPptx(req.userId, { filename, buffer, convertToSlides });
      audit.log(convertToSlides ? 'google_slides.export' : 'google_drive.export', { userId: req.userId, deckId: req.params.id, fileId: file.id, filename, ip: req.ip });
      res.json({
        ok: true,
        kind: convertToSlides ? 'slides' : 'pptx',
        ...(typeof animated === 'boolean' ? { teachingResult: staged ? 'pages' : animated ? 'animated' : 'standard' } : {}),
        file: {
          id: file.id,
          name: file.name || filename,
          mimeType: file.mimeType,
          webViewLink: file.webViewLink,
          webContentLink: file.webContentLink,
        },
      });
    } catch (err) {
      observability.recordFailure('export', { requestId: req.requestId, operation: convertToSlides ? 'google_slides' : 'google_drive', error: err.message });
      return res.status(400).json({ error: err.message });
    }
  };
  if (req.body.teaching) return smartTeaching.exportGoogleSlides(req, res, save);
  try {
    const buffer = await deckPptxBuffer(deck, req.body.edits, {approvedSlideCount:req.body.approvedSlideCount});
    return await save({ filename: deckFilename(deck), buffer });
  } catch (err) {
    if (err.slideOverflow) return res.status(409).json({error:err.message,slideOverflow:err.slideOverflow});
    observability.recordFailure('export', { requestId: req.requestId, operation: convertToSlides ? 'google_slides' : 'google_drive', error: err.message });
    res.status(400).json({ error: err.message });
  }
}

// Google Drive export — same rebuilt .pptx, uploaded to the teacher's Drive.
app.post('/api/google-drive/export/:id', requireAuth, async (req, res) => {
  return exportDeckToGoogle(req, res, { convertToSlides: false });
});

// Google Slides export — uploads the rebuilt .pptx and converts it into a
// native Google Slides presentation in the teacher's Drive.
app.post('/api/google-slides/export/:id', requireAuth, async (req, res) => {
  return exportDeckToGoogle(req, res, { convertToSlides: true });
});

// ── Student game: create from a deck, play, store results ──────────────────
const tomatoTag = require('./tomato-tag').register({app,games,roster,requireGameAccess,gameSessionCanAccess});
const fishQuestLive = createFishQuestLive({ app, games, roster, requireAuth, requireGameAccess, gameSessionCanAccess, jwtSecret: JWT_SECRET, canEditQuestions: id => !colonyQuestMultiplayer.getMatch(id) || colonyQuestMultiplayer.getMatch(id).state.phase === 'ended' });
const colonyQuestMultiplayer = createColonyQuestMultiplayer({ app, games, roster, requireAuth, requireGameAccess, gameSessionCanAccess, jwtSecret: JWT_SECRET });

function requestedGameMode(body) {
  if (body && body.mode === 'fishquest') return 'fishquest';
  if (body && body.mode === 'colonyquest') return 'colonyquest';
  return 'arcade';
}

function requestedGameRosterIds(body = {}) {
  let value = body.rosterIds;
  if (typeof value === 'string') {
    try { value = JSON.parse(value); }
    catch { value = value.split(','); }
  }
  return games.normalizeRosterIds(value, body.rosterId);
}

function ownedGameRosterIds(teacherId, body) {
  const rosterIds = requestedGameRosterIds(body);
  for (const rosterId of rosterIds) {
    if (!roster.getRoster(teacherId, rosterId)) {
      const err = new Error('One of the selected classes could not be found. Refresh and try again.');
      err.code = 'roster_not_found';
      throw err;
    }
  }
  return rosterIds;
}

function gameLaunchPath(game) {
  return game.mode === 'colonyquest' ? `/colonyquest/${game.id}` : `/play/${game.id}`;
}

// Teacher: turn the current deck into a shareable, persistent student game.
app.post('/api/game', requireAuth, generationLimiter, async (req, res) => {
  if (req.user.role === 'student') return res.status(403).json({ error: 'Teachers only.' });
  const deck = decks.get(req.body && req.body.deckId);
  if (!deck) return res.status(404).json({ error: 'Deck expired — regenerate the deck, then create the game.' });
  const questionCount = Math.min(20, Math.max(4, parseInt(req.body && req.body.questionCount, 10) || 6));
  let rosterIds;
  try { rosterIds = ownedGameRosterIds(req.userId, req.body || {}); }
  catch (err) { return res.status(404).json({ error: err.message, code: err.code }); }
  const { reservation, block } = await reserve(req, 'lessonscope.generate_game');
  if (block) return res.status(402).json(block);
  try {
    const game = await generateGame({ subject: deck.subject, topic: deck.topic, grade: deck.grade, tone: deck.tone, objectives: deck.objectives || '', lessonPlanText: deck.lessonPlanText || '', questionCount });
    const lessonTitle = (deck.slides.find(s => s.type === 'title') || {}).title || deck.topic;
    const cutoffAt = (req.body && req.body.cutoffAt) || null;
    const mode = requestedGameMode(req.body);
    const rec = games.createGame({ teacherId: req.userId, teacherName: req.user.name, lessonTitle, subject: deck.subject, topic: deck.topic, grade: deck.grade, game, rosterIds, cutoffAt, mode });
    await capture(req, reservation, 'lessonscope.generate_game', rec.id);
    res.json({ gameId: rec.id, path: gameLaunchPath(rec), questionCount: rec.questions.length, roomCode: rec.roomCode, mode: rec.mode, rosterIds: rec.rosterIds });
  } catch (err) {
    await release(req, reservation, 'lessonscope.generate_game', err.message);
    console.error('Game creation failed:', err.message);
    res.status(400).json({ error: err.message });
  }
});

// Create a game from the teacher's own uploaded PowerPoint (no deck generation needed).
app.post('/api/game/from-pptx', requireAuth, generationLimiter, presentationUpload.single('file'), requirePresentationUpload('game'), async (req, res) => {
  if (req.user.role === 'student') return res.status(403).json({ error: 'Teachers only.' });
  if (!req.file) return res.status(400).json({ error: 'No file uploaded.' });
  const subject = String(req.body && req.body.subject || '').trim().toLowerCase();
  const topic   = String(req.body && req.body.topic   || '').trim().toLowerCase();
  const grade   = String(req.body && req.body.grade   || 'Grade 5').trim();
  if (!subject || !topic) return res.status(400).json({ error: 'Subject and topic are required.' });
  const questionCount = Math.min(20, Math.max(4, parseInt(req.body && req.body.questionCount, 10) || 6));
  let rosterIds;
  try { rosterIds = ownedGameRosterIds(req.userId, req.body || {}); }
  catch (err) { return res.status(404).json({ error: err.message, code: err.code }); }
  const cutoffAt = (req.body && req.body.cutoffAt) || null;
  const { reservation, block } = await reserve(req, 'lessonscope.generate_game');
  if (block) return res.status(402).json(block);
  try {
    const lessonPlanText = await extractText(req.file.buffer, req.file.originalname);
    if (!String(lessonPlanText || '').trim()) throw new Error('No readable text was found. Please upload a lesson with selectable text.');
    const game = await generateGame({ subject, topic, grade, objectives: '', lessonPlanText, questionCount });
    const mode = requestedGameMode(req.body);
    const rec = games.createGame({ teacherId: req.userId, teacherName: req.user.name, lessonTitle: topic, subject, topic, grade, game, rosterIds, cutoffAt, mode });
    await capture(req, reservation, 'lessonscope.generate_game', rec.id);
    res.json({ gameId: rec.id, path: gameLaunchPath(rec), questionCount: rec.questions.length, roomCode: rec.roomCode, mode: rec.mode, rosterIds: rec.rosterIds });
  } catch (err) {
    await release(req, reservation, 'lessonscope.generate_game', err.message);
    console.error('Game from pptx failed:', err.message);
    res.status(400).json({ error: err.message });
  }
});

// Teacher: update the cutoff date for a game they own.
app.patch('/api/game/:id/cutoff', requireAuth, (req, res) => {
  const g = games.getGame(req.params.id);
  if (!g) return res.status(404).json({ error: 'Game not found.' });
  if (g.teacherId !== req.userId) return res.status(403).json({ error: 'Not your game.' });
  const cutoffAt = (req.body && req.body.cutoffAt) || null;
  const updated = games.updateGameCutoff(req.params.id, cutoffAt);
  res.json({ ok: true, cutoffAt: updated.cutoffAt });
});

// Teachers can change the classes attached to a published game without
// regenerating its questions or losing results already collected.
app.patch('/api/game/:id/classes', requireAuth, (req, res) => {
  const game = games.getGame(req.params.id);
  if (!game) return res.status(404).json({ error: 'Game not found.' });
  if (game.teacherId !== req.userId) return res.status(403).json({ error: 'Not your game.' });
  let rosterIds;
  try { rosterIds = ownedGameRosterIds(req.userId, req.body || {}); }
  catch (err) { return res.status(404).json({ error: err.message, code: err.code }); }
  const updated = games.updateGameRosters(game.id, rosterIds);
  res.json({ ok: true, rosterId: updated.rosterId, rosterIds: updated.rosterIds });
});

function gameParticipants(game) {
  const rows = new Map();
  for (const r of gameRosterRecords(game, true)) for (const st of r.students || [])
    rows.set(games.normalizeStudentId(st.id), { studentId: st.id, name: st.name, className: r.name });
  const match = fishQuestLive.getMatch(game.id);
  for (const st of [...games.getResults(game.id), ...(match?.state.players || []), ...(game.removedStudents || []), ...(game.participants || [])]) {
    const key = games.normalizeStudentId(st.studentId);
    if (key && !st.npc && !key.startsWith('__TEACHER_') && !rows.has(key)) rows.set(key, { studentId: key, name: st.name || key });
  }
  return [...rows.values()].map(st => ({ ...st, removed: games.isStudentRemoved(game, st.studentId) }));
}
app.get('/api/game/:id/participants', requireAuth, (req, res) => {
  const g = games.getGame(req.params.id);
  if (!g || g.teacherId !== req.userId) return res.status(404).json({ error: 'Game not found.' });
  res.set('Cache-Control', 'no-store').json({ title: g.lessonTitle, students: gameParticipants(g) });
});
app.patch('/api/game/:id/participants', requireAuth, (req, res) => {
  const g = games.getGame(req.params.id);
  if (!g || g.teacherId !== req.userId) return res.status(404).json({ error: 'Game not found.' });
  const st = gameParticipants(g).find(st => games.normalizeStudentId(st.studentId) === games.normalizeStudentId(req.body.studentId));
  if (!st || typeof req.body.removed !== 'boolean') return res.status(400).json({ error: 'Choose a learner in this game.' });
  const updated = games.setStudentRemoved(g.id, st.studentId, st.name, req.body.removed);
  if (req.body.removed) { fishQuestLive.removeStudent(g.id, st.studentId); colonyQuestMultiplayer.removeStudent(g.id, st.studentId); }
  res.json({ title: updated.lessonTitle, students: gameParticipants(updated) });
});

app.get('/api/game/:id/questions', requireAuth, (req, res) => {
  const game = games.getGame(req.params.id);
  if (!game) return res.status(404).json({ error: 'Game not found.' });
  if (game.teacherId !== req.userId) return res.status(403).json({ error: 'Not your game.' });
  res.json({
    game: {
      id: game.id,
      lessonTitle: game.lessonTitle,
      mode: game.mode || 'arcade',
      questions: game.questions || [],
      fishquest: game.fishquest || null,
      colonyquest: game.colonyquest || null,
    },
  });
});

app.patch('/api/game/:id/questions', requireAuth, (req, res) => {
  const game = games.getGame(req.params.id);
  if (!game) return res.status(404).json({ error: 'Game not found.' });
  if (game.teacherId !== req.userId) return res.status(403).json({ error: 'Not your game.' });
  const multiplayer = colonyQuestMultiplayer.getMatch(game.id);
  if (multiplayer && multiplayer.state.phase !== 'ended') return res.status(409).json({ error: 'End the ColonyQuest multiplayer room before changing its questions.' });
  if ((game.mode || 'arcade') !== 'arcade') {
    return res.status(409).json({ error: 'Open the game control room to save questions for this live game format.' });
  }
  try {
    const updated = games.updateGameQuestions(game.id, req.body && req.body.questions);
    res.json({ ok: true, questions: updated.questions });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Could not save game questions.' });
  }
});

function ownedColonyQuest(req, res) {
  const game = games.getGame(req.params.id);
  if (!game) {
    res.status(404).json({ error: 'ColonyQuest game not found.' });
    return null;
  }
  if (game.teacherId !== req.userId) {
    res.status(403).json({ error: 'Not your game.' });
    return null;
  }
  if (game.colonyquest) return game;
  if (req.method === 'GET' && req.query.test === '1') return { ...game, colonyquest: colonyQuestCore.normalizeConfig({}) };
  try {
    return games.updateColonyQuest(game.id, {});
  } catch (err) {
    res.status(409).json({ error: err.message || 'This lesson cannot start ColonyQuest yet.' });
    return null;
  }
}

// ColonyQuest is operated entirely from the teacher's authenticated screen.
// These endpoints persist configuration and turn snapshots; animation and the
// continuous ant simulation stay on the classroom computer.
app.get('/api/game/:id/colonyquest', requireAuth, (req, res) => {
  const game = ownedColonyQuest(req, res);
  if (!game) return;
  const classRoster = combinedGameRoster(game, true);
  res.json({
    game: {
      id: game.id,
      lessonTitle: game.lessonTitle,
      subject: game.subject,
      topic: game.topic,
      grade: game.grade,
      questions: game.questions,
      colonyquest: game.colonyquest,
    },
    roster: classRoster ? {
      id: classRoster.id,
      name: classRoster.name,
      students: classRoster.students.map(student => ({ id: student.id, name: student.name, gender: student.gender })),
    } : null,
    session: games.getColonyQuestSession(game.id),
  });
});

app.patch('/api/game/:id/colonyquest', requireAuth, (req, res) => {
  const game = ownedColonyQuest(req, res);
  if (!game) return;
  const multiplayer = colonyQuestMultiplayer.getMatch(game.id);
  if (Array.isArray(req.body?.questions) && multiplayer && multiplayer.state.phase !== 'ended') return res.status(409).json({ error: 'End the ColonyQuest multiplayer room before changing its questions.' });
  const session = games.getColonyQuestSession(game.id);
  if (session && !['setup', 'ended'].includes(session.phase)) {
    return res.status(409).json({ error: 'End or reset the current match before changing its setup.' });
  }
  try {
    const updated = games.updateColonyQuest(game.id, req.body || {});
    res.json({ ok: true, colonyquest: updated.colonyquest, questions: updated.questions });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Could not save ColonyQuest settings.' });
  }
});

app.put('/api/game/:id/colonyquest/session', requireAuth, (req, res) => {
  const game = ownedColonyQuest(req, res);
  if (!game) return;
  try {
    const session = games.saveColonyQuestSession(game.id, req.body && req.body.session);
    res.json({ ok: true, updatedAt: session.updatedAt, summary: session.summary });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Could not save this ColonyQuest match.' });
  }
});

app.delete('/api/game/:id/colonyquest/session', requireAuth, (req, res) => {
  const game = ownedColonyQuest(req, res);
  if (!game) return;
  games.clearColonyQuestSession(game.id);
  res.json({ ok: true });
});

// Student: enter a game with their Student ID — issues a short-lived game session.
// If the game has an attached roster, the studentId is verified against it.
// If no roster, any non-empty string is accepted as a free-form name.
app.post('/api/game/:id/enter', async (req, res) => {
  const g = games.getGame(req.params.id);
  if (!g) return res.status(404).json({ error: 'Game not found.' });
  // The join screen sends a handle, not the school's own ID — see studentHandle.
  // A typed entry (no roster, or a child not on the list) still arrives as text.
  const assignedRosterIds = games.getRosterIds(g);
  const fromList = assignedRosterIds.length ? studentFromGameHandle(g, req.body && req.body.handle) : null;
  const pinFreeJoin = !!fromList && gameJoinPolicy.enabled(g.teacherId);
  const studentId = fromList
    ? roster.normalizeStudentId(fromList.student.id)
    : roster.normalizeStudentId(req.body && req.body.studentId);
  if (!studentId) return res.status(400).json({ error: 'Enter your Student ID.' });
  if (games.isStudentRemoved(g, studentId)) return res.status(403).json({ error: 'Your teacher has removed you from this game.' });
  const pin = req.body && req.body.pin ? String(req.body.pin).trim() : '';
  let displayName = roster.displayNameFrom(req.body && req.body.name, studentId);
  let matchedRosterId = null;
  if (assignedRosterIds.length) {
    const teacher = getUserById(g.teacherId);
    const match = teacher ? (fromList || studentInGameRosters(g, studentId)) : null;
    if (!match) return res.status(403).json({ error: 'Student ID not found in a class assigned to this game. Check with your teacher.' });
    displayName = match.student.name;
    matchedRosterId = match.rosterId;
    const pinState = studentAccount.getAccountState(studentId);
    if (pinFreeJoin || optionalStudentSession(req)?.studentId === studentId) {
      // Already authenticated as this roster learner; no second PIN challenge.
    } else if (pinState === 'unset') {
      if (!pin) return res.status(428).json({ needsPinSetup: true, error: 'Set up a 4-digit PIN to continue.' });
      if (!/^\d{4}$/.test(pin)) return res.status(400).json({ error: 'PIN must be exactly 4 digits.' });
      if (!studentAccount.setPin(studentId, pin)) return res.status(409).json({ error: pinSetupConflict(studentId, pin, 'A PIN was just set for this ID — enter it instead.') });
    } else {
      if (!pin) return res.status(428).json({ needsPin: true, error: 'Enter your PIN to continue.' });
      if (!studentAccount.verifyPin(studentId, pin)) return res.status(403).json({ error: 'Incorrect PIN.' });
    }
  } else {
    // No roster: the name is a claim, so the first person to use it in this
    // game sets its PIN and anyone using it afterwards has to know it. It stops
    // a classmate typing your name; it cannot stop one who watched you type.
    const key = pinKeyFor(g.id, studentId, false);
    const pinState = studentAccount.getAccountState(key);
    if (pinState === 'unset') {
      if (!pin) return res.status(428).json({ needsPinSetup: true, error: 'Choose a 4-digit PIN. You will need it to come back.' });
      if (!/^\d{4}$/.test(pin)) return res.status(400).json({ error: 'PIN must be exactly 4 digits.' });
      if (!studentAccount.setPin(key, pin)) return res.status(409).json({ error: pinSetupConflict(key, pin, 'That name was just taken — pick another, or ask your teacher.') });
    } else {
      if (!pin) return res.status(428).json({ needsPin: true, error: 'Enter your PIN to continue.' });
      if (!studentAccount.verifyPin(key, pin)) return res.status(403).json({ error: 'Incorrect PIN. Ask your teacher if you have forgotten it.' });
    }
  }
  games.recordParticipant(g.id, studentId, displayName);
  const token = issueGameToken({ gameId: g.id, studentId, name: displayName, rosterId: matchedRosterId });
  res.cookie(GAME_COOKIE, token, cookieOptions(30 * 24 * 60 * 60 * 1000));
  if (!pinFreeJoin) res.cookie(STUDENT_COOKIE, issueStudentToken(studentId, displayName), cookieOptions(30 * 24 * 60 * 60 * 1000));
  res.json({ name: displayName });
});

// Student: forgot their PIN — flags it for the teacher; does NOT unlock
// anything by itself.
app.post('/api/game/:id/pin/reset-request', (req, res) => {
  const g = games.getGame(req.params.id);
  if (!g || !games.getRosterIds(g).length) return res.status(404).json({ error: 'Game not found.' });
  const fromList = studentFromGameHandle(g, req.body && req.body.handle);
  const suppliedId = roster.normalizeStudentId(req.body && req.body.studentId);
  const matched = fromList || studentInGameRosters(g, suppliedId);
  if (!matched) return res.status(403).json({ error: 'Student is not in a class assigned to this game.' });
  const studentId = roster.normalizeStudentId(matched.student.id);
  const ok = studentAccount.requestPinReset(studentId);
  if (!ok) return res.status(404).json({ error: 'No account found for this ID yet.' });
  res.json({ ok: true });
});

// Student: lesson summary + meta (NO correct answers).
app.get('/api/game/:id', requireGameAccess, (req, res) => {
  const g = games.getGame(req.params.id);
  if (!g) return res.status(404).json({ error: 'Game not found.' });
  // Students must hold a session for THIS game.
  if (req.gameSession && req.gameSession.gameId !== g.id) return res.status(403).json({ error: 'Session is for a different game.' });
  if (!gameSessionCanAccess(g, req.gameSession)) return res.status(403).json({ error: 'This game is no longer assigned to your class.' });
  const hasRoster = games.getRosterIds(g).length > 0;
  res.json({ id: g.id, lessonTitle: g.lessonTitle, subject: g.subject, topic: g.topic, grade: g.grade, mode: g.mode || 'arcade', summary: g.summary, questionCount: (g.questions || []).length, teacherName: g.teacherName, hasRoster, students: hasRoster ? classListForGame(g) : [], highScores: games.getHighScores(g.id), tomatoActive: tomatoTag.active(g,req.gameSession), canManageColonyQuest: !!req.userId && g.teacherId === req.userId });
});

// Student: the questions, WITHOUT the correct answers.
app.get('/api/game/:id/play', requireGameAccess, (req, res) => {
  const g = games.getGame(req.params.id);
  if (!g) return res.status(404).json({ error: 'Game not found.' });
  if (req.gameSession && req.gameSession.gameId !== g.id) return res.status(403).json({ error: 'Session is for a different game.' });
  if (!gameSessionCanAccess(g, req.gameSession)) return res.status(403).json({ error: 'This game is no longer assigned to your class.' });
  res.json({ questions: g.questions.map((q, i) => ({ i, question: q.question, options: q.options })) });
});

// Student: check one answer (instant feedback).
app.post('/api/game/:id/answer', requireGameAccess, (req, res) => {
  const g = games.getGame(req.params.id);
  if (!g) return res.status(404).json({ error: 'Game not found.' });
  if (req.gameSession && req.gameSession.gameId !== g.id) return res.status(403).json({ error: 'Session is for a different game.' });
  if (!gameSessionCanAccess(g, req.gameSession)) return res.status(403).json({ error: 'This game is no longer assigned to your class.' });
  if (req.gameSession && colonyQuestMultiplayer.isPlaying(g.id, req.gameSession.studentId)) return res.status(409).json({ error: 'Answer in your live ColonyQuest room. Answers are revealed together.' });
  const q = g.questions[Number(req.body.questionIndex)];
  if (!q) return res.status(400).json({ error: 'bad question' });
  res.json({ correct: Number(req.body.choice) === q.correctIndex, correctIndex: q.correctIndex, explanation: q.explanation });
});

// Student: finish — server re-scores authoritatively + stores the attempt.
app.post('/api/game/:id/finish', requireGameAccess, (req, res) => {
  const g = games.getGame(req.params.id);
  if (!g) return res.status(404).json({ error: 'Game not found.' });
  if (req.gameSession && req.gameSession.gameId !== g.id) return res.status(403).json({ error: 'Session is for a different game.' });
  if (!gameSessionCanAccess(g, req.gameSession)) return res.status(403).json({ error: 'This game is no longer assigned to your class.' });
  const answers = Array.isArray(req.body.answers) ? req.body.answers : [];
  let score = 0;
  g.questions.forEach((q, i) => { if (Number(answers[i]) === q.correctIndex) score++; });
  // Use student session identity (ID + display name); teacher fallback for legacy.
  const studentId = (req.gameSession && req.gameSession.studentId) || req.userId || 'unknown';
  const name = (req.gameSession && req.gameSession.name) || (req.user && (req.user.name || req.user.email)) || studentId;
  const arcadeScore = Math.max(0, parseInt(req.body.arcadeScore, 10) || 0);
  const gameType = ['car', 'space', 'runner', 'balloon', 'target'].includes(req.body.gameType) ? req.body.gameType : null;
  const prevHigh = gameType ? games.getHighScores(g.id)[gameType] : 0;
  // Teacher play-throughs never become learner evidence or leaderboard entries.
  if (req.userId && !req.gameSession) {
    if (g.teacherId !== req.userId) return res.status(403).json({ error: 'Not your game.' });
    return res.json({ score, total: g.questions.length, arcadeScore, gameType, highScores: games.getHighScores(g.id), isNewHigh: false, preview: true });
  }
  const matchedRoster = (req.gameSession && req.gameSession.rosterId) || (studentInGameRosters(g, studentId) || {}).rosterId || null;
  games.recordResult(g.id, { studentId, name, score, total: g.questions.length, answers, arcadeScore, gameType, rosterId: matchedRoster });
  if (matchedRoster) {
    setImmediate(() => webhooks.dispatch('result.created', { gameId: g.id, rosterId: matchedRoster, studentId, score, total: g.questions.length, at: new Date().toISOString() }).catch(() => {}));
  }
  const newHighScores = games.getHighScores(g.id);
  const isNewHigh = gameType && arcadeScore > 0 && arcadeScore > prevHigh;
  res.json({ score, total: g.questions.length, arcadeScore, gameType, highScores: newHighScores, isNewHigh });
});

// Teacher: results for one of their games (owner only).
// If the game has a roster, join real names from it.
app.get('/api/game/:id/results', requireAuth, (req, res) => {
  const g = games.getGame(req.params.id, { includeDeleted: true });
  if (!g) return res.status(404).json({ error: 'Game not found.' });
  if (g.teacherId !== req.userId) return res.status(403).json({ error: 'Not your game.' });
  const rosterRecords = gameRosterRecords(g);
  const rosterData = combinedGameRoster(g);
  const rosterNames = Object.fromEntries(rosterRecords.map(classRoster => [classRoster.id, classRoster.name]));
  if (g.mode === 'colonyquest') {
    const session = games.getColonyQuestSession(g.id);
    const answers = session && Array.isArray(session.answers) ? session.answers : [];
    const summary = session ? (session.summary || colonyQuestCore.sessionSummary(session)) : null;
    const questionStats = g.questions.map((q, index) => {
      const attempts = answers.filter(answer => answer.questionIndex === index);
      return {
        index,
        question: q.question,
        correct: attempts.filter(answer => answer.correct).length,
        answered: attempts.length,
        correctIndex: q.correctIndex,
        options: q.options || null,
        needsReview: attempts.filter(answer=>!answer.correct).map(answer=>({name: (rosterData?.students||[]).find(s=>roster.normalizeStudentId(s.id)===roster.normalizeStudentId(answer.studentId))?.name || 'Unidentified team turn'})),
      };
    });
    const participated = new Set(answers.map(answer => roster.normalizeStudentId(answer.studentId)).filter(Boolean));
    const notPlayed = rosterData
      ? rosterData.students.filter(student => !participated.has(roster.normalizeStudentId(student.id))).map(student => ({ studentId: student.id, name: student.name, rosterId: student.rosterId, className: student.rosterName }))
      : [];
    return res.json({
      mode: 'colonyquest',
      lessonTitle: g.lessonTitle,
      questionCount: g.questions.length,
      results: [],
      questionStats,
      notPlayed,
      rosterCount: rosterData ? rosterData.students.length : null,
      colonyquest: summary,
    });
  }
  const rosterMap = rosterData ? Object.fromEntries(rosterData.students.map(s => [roster.normalizeStudentId(s.id), s.name])) : {};
  const classNamesByStudent = {};
  for (const classRoster of rosterRecords) {
    for (const student of classRoster.students || []) {
      const id = roster.normalizeStudentId(student.id);
      (classNamesByStudent[id] ||= []).push(classRoster.name);
    }
  }
  const raw = games.getResults(g.id);
  const results = raw
    .map(r => ({
      studentId: r.studentId,
      name: rosterMap[roster.normalizeStudentId(r.studentId)] || r.name,
      rosterId: r.rosterId || null,
      className: r.rosterId ? rosterNames[r.rosterId] || '' : (classNamesByStudent[roster.normalizeStudentId(r.studentId)] || []).join(', '),
      score: r.score, total: r.total, at: r.at, attempts: r.attempts, arcadeScore: r.arcadeScores && r.arcadeScores.fishquest, fishquest: r.fishquest || null,
    }))
    .sort((a, b) => b.score - a.score || (a.at < b.at ? -1 : 1));
  // Per-question breakdown: how many players got each question right (games
  // carry real quiz questions, so surface what students missed — not just the
  // leaderboard). A player's answers[i] is their chosen option index.
  const questionStats = g.questions.map((q, i) => {
    let correct = 0, answered = 0;
    for (const r of raw) {
      const a = (r.answers || [])[i];
      if (a == null || a === -1) continue;
      answered++;
      if (a === q.correctIndex) correct++;
    }
    return { index: i, question: q.question, correct, answered, correctIndex: q.correctIndex, options: q.options || null, needsReview: raw.filter(r=>{const answer=(r.answers||[])[i];return answer!=null&&answer!==-1&&answer!==q.correctIndex;}).map(r=>({name:rosterMap[roster.normalizeStudentId(r.studentId)]||r.name})) };
  });
  // Who's on the roster but hasn't played yet, so the teacher can chase them.
  const played = new Set(raw.map(r => `${r.rosterId || '*'}:${roster.normalizeStudentId(r.studentId)}`));
  const notPlayed = rosterData ? rosterData.students.filter(s => {
    const studentId = roster.normalizeStudentId(s.id);
    return !played.has(`${s.rosterId}:${studentId}`) && !played.has(`*:${studentId}`);
  }).map(s => ({ studentId: s.id, name: s.name, rosterId: s.rosterId, className: s.rosterName })) : [];
  res.json({ lessonTitle: g.lessonTitle, questionCount: g.questions.length, roomCode: g.roomCode, results, questionStats, notPlayed, rosterCount: rosterData ? rosterData.students.length : null });
});

// ── Gradebook: all a class's marks in one place (assignments + games) ───────
app.get('/api/gradebook', requireAuth, (req, res) => {
  if (req.user.role === 'student') return res.status(403).json({ error: 'Teachers only.' });
  res.json({ classes: gradebook.listClasses(req.userId) });
});

app.get('/api/gradebook/:rosterId', requireAuth, (req, res) => {
  if (req.user.role === 'student') return res.status(403).json({ error: 'Teachers only.' });
  const gb = gradebook.buildGradebook(req.userId, req.params.rosterId);
  if (!gb) return res.status(404).json({ error: 'Class not found.' });
  res.json(gb);
});

app.patch('/api/gradebook/:rosterId/manual-mark', requireAuth, (req, res) => {
  if (req.user.role === 'student') return res.status(403).json({ error: 'Teachers only.' });
  const { assessmentId, studentId, mark, note = '', expectedVersion = null } = req.body || {};
  if (typeof assessmentId !== 'string' || typeof studentId !== 'string') {
    return res.status(400).json({ error: 'Choose an assessment and learner.' });
  }
  const id = roster.normalizeStudentId(studentId);
  const sheet = gradebook.buildGradebook(req.userId, req.params.rosterId);
  const assessment = sheet?.assessments.find(item => item.id === assessmentId && item.manualMaximum);
  const record = assessment && assignments.getAssignment(assessmentId);
  const assignmentRoster = record && roster.getRoster(req.userId, record.rosterId);
  if (!assignmentRoster?.students.some(student => roster.normalizeStudentId(student.id) === id)) {
    return res.status(404).json({ error: 'This learner does not belong to the assessment’s class.' });
  }
  const cell = sheet.rows.find(row => row.studentId === id)?.cells[assessmentId];
  if (cell && !cell.manual) return res.status(409).json({ error: 'A marked submission is now available. Refresh and use the assessment adjustment instead.' });
  if ((cell?.manual?.version ?? null) !== expectedVersion) {
    return res.status(409).json({ error: 'This mark changed in another tab. Reopen Marks before trying again.' });
  }
  if (mark !== null && (!Number.isSafeInteger(mark) || mark < 0 || mark > assessment.manualMaximum)) {
    return res.status(400).json({ error: `Enter a whole mark from 0 to ${assessment.manualMaximum}.` });
  }
  if (typeof note !== 'string' || note.length > 500) {
    return res.status(400).json({ error: 'Keep the evidence note within 500 characters.' });
  }
  const manual = mark === null ? null : {
    mark, max: assessment.manualMaximum, note: note.trim(),
    updatedAt: new Date().toISOString(), version: crypto.randomUUID()
  };
  if (!roster.setGradebookManualMark(req.userId, record.rosterId, assessmentId, id, manual)) {
    return res.status(404).json({ error: 'Class not found.' });
  }
  res.json({ ok: true });
});

app.patch('/api/gradebook/:rosterId/adjustment', requireAuth, (req, res) => {
  if (req.user.role === 'student') return res.status(403).json({ error: 'Teachers only.' });
  const { assessmentId, studentId, adjustment, preview, confirmedChanges } = req.body || {};
  const sheet = gradebook.buildGradebook(req.userId, req.params.rosterId);
  const assessment = sheet?.assessments.find(item => item.id === assessmentId && item.kind === 'assignment');
  const cell = assessment && sheet.rows.find(row => row.studentId === studentId)?.cells[assessmentId];
  if (!cell || cell.manual) return res.status(404).json({ error: 'Recorded assessment mark not found.' });
  const earnedMark = cell.earnedMark ?? cell.mark;
  if (!Number.isSafeInteger(adjustment) || earnedMark + adjustment < 0 || earnedMark + adjustment > cell.max) {
    return res.status(400).json({ error: 'Use a whole-point adjustment that keeps the mark in range.' });
  }
  const record = assignments.getAssignment(assessmentId);
  const submission = assignments.getSubmission(assessmentId, studentId);
  const changes = gradebook.distributeAssessmentAdjustment(gradebook.questionEvidenceForSubmission(record, submission), adjustment);
  if (!changes) return res.status(409).json({ error: 'There is not enough partial credit to add these points. Review the question marks or choose a smaller adjustment.' });
  if (preview === true) return res.json({ changes, mark: earnedMark + adjustment, max: cell.max });
  if (JSON.stringify(confirmedChanges) !== JSON.stringify(changes)) {
    return res.status(409).json({ error: 'Preview the current question changes before saving.' });
  }
  if (!roster.setGradebookAdjustment(req.userId, record.rosterId, assessmentId, studentId, adjustment)) {
    return res.status(404).json({ error: 'Class not found.' });
  }
  notifyRecordedAssessmentSubmission(record, submission);
  res.json({ ok: true });
});

app.patch('/api/gradebook/:rosterId/exclusions', requireAuth, (req, res) => {
  if (req.user.role === 'student') return res.status(403).json({ error: 'Teachers only.' });
  const excludedIds = roster.setGradebookExcludedIds(req.userId, req.params.rosterId, req.body && req.body.excludedIds);
  if (!excludedIds) return res.status(404).json({ error: 'Class not found.' });
  res.json({ ok: true, excludedIds });
});

app.patch('/api/gradebook/:rosterId/weights', requireAuth, (req, res) => {
  if (req.user.role === 'student') return res.status(403).json({ error: 'Teachers only.' });
  const weights = roster.setGradebookWeights(req.userId, req.params.rosterId, req.body && req.body.weights);
  if (!weights) return res.status(404).json({ error: 'Class not found.' });
  res.json({ ok: true, weights, excludedIds: Object.keys(weights).filter(id => weights[id] === 0) });
});

app.get('/api/gradebook/:rosterId/export', requireAuth, (req, res) => {
  if (req.user.role === 'student') return res.status(403).json({ error: 'Teachers only.' });
  const gb = gradebook.buildGradebook(req.userId, req.params.rosterId);
  if (!gb) return res.status(404).json({ error: 'Class not found.' });
  const buf = gradebook.toWorkbook(gb);
  const base = String(gb.name || 'marks').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'marks';
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${base}-marks.xlsx"`);
  res.send(buf);
});

app.post('/api/gradebook/:rosterId/export-template', requireAuth, upload.single('file'), requireUploads('template'), async (req, res) => {
  try {
    if (req.user.role === 'student') return res.status(403).json({ error: 'Teachers only.' });
    if (!req.file) return res.status(400).json({ error: 'Upload the school Excel template first.' });
    if (!/\.xlsx$/i.test(req.file.originalname || '')) return res.status(400).json({ error: 'Upload the original school .xlsx template.' });
    const gb = gradebook.buildGradebook(req.userId, req.params.rosterId);
    if (!gb) return res.status(404).json({ error: 'Class not found.' });
    const result = await gradebook.fillSchoolTemplate(gb, req.file.buffer, { assessmentId: req.body.assessmentId, maximum: req.body.maximum });
    const base = String(req.file.originalname || gb.name || 'school-marks').replace(/\.[^.]+$/, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'school-marks';
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${base}-filled.xlsx"`);
    res.setHeader('X-LessonScope-Filled', String(result.filled));
    res.setHeader('X-LessonScope-Unmatched', String(result.unmatched.length));
    res.setHeader('X-LessonScope-Skipped-No-Mark', String(result.skippedNoMark));
    res.send(result.buffer);
  } catch (error) {
    res.status(400).json({ error: error.message || 'Could not fill this school template.' });
  }
});

app.delete('/api/game/:id', requireAuth, (req, res) => {
  if (!games.deleteGame(req.userId, req.params.id)) return res.status(404).json({ error: 'Game not found.' });
  res.json({ ok: true });
});

// Teacher: list my games.
app.get('/api/games', requireAuth, (req, res) => res.json({ games: games.listTeacherGames(req.userId) }));

// ── Class rosters ──────────────────────────────────────────────────────────────


app.get('/api/roster/template', requireAuth, (req, res) => {
  if (req.user.role === 'student') return res.status(403).json({ error: 'Teachers only.' });
  const buf = roster.buildRosterTemplateWorkbook();
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="lessonscope-roster-template.xlsx"');
  res.send(buf);
});

// Parse a file (CSV, Excel) and return headers + preview rows for UI verification.
// Does NOT save anything — the teacher must confirm the column mapping first.
app.post('/api/roster/preview', requireAuth, upload.single('file'), requireUploads('roster'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded.' });
  try {
    const result = roster.parseRosterFile(req.file.buffer, req.file.originalname);
    res.json({
      headers: result.headers,
      preview: result.rows.slice(0, 12),
      totalRows: result.totalRows,
      detectedIdCol: result.detectedIdCol,
      detectedNameCol: result.detectedNameCol,
      detectedGenderCol: result.detectedGenderCol,
      allRows: result.rows,          // sent back by client on confirm
    });
  } catch (err) { res.status(400).json({ error: err.message }); }
});

// Save a roster. Accepts two body formats:
//   • JSON  { name, rows:[{col:val}], idCol, nameCol }  — from verified file upload
//   • plain text CSV  (legacy path — still works for backwards compat)
app.post('/api/roster', requireAuth, (req, res, next) => {
  const ct = (req.headers['content-type'] || '').toLowerCase();
  if (ct.includes('application/json')) return express.json({ limit: '2mb' })(req, res, next);
  return express.text({ type: '*/*', limit: '500kb' })(req, res, next);
}, (req, res) => {
  const name = String(req.query.name || req.headers['x-roster-name'] || (req.body && req.body.name) || 'Class roster').slice(0, 60).trim();
  try {
    let r;
    if (req.body && typeof req.body === 'object' && req.body.rows) {
      // Verified file-upload path
      const { rows, idCol, nameCol, genderCol, schoolIdCol } = req.body;
      if (!idCol) return res.status(400).json({ error: 'idCol is required.' });
      const students = roster.buildStudentsFromMapping(rows, idCol, nameCol, genderCol, schoolIdCol);
      if (!students.length) return res.status(400).json({ error: 'No valid students found in the selected columns.' });
      r = roster.importRoster(req.userId, { name, students, organizationId: req.user.organizationId });
    } else {
      // Legacy CSV text path
      const csvText = String(req.body || '').trim();
      if (!csvText) return res.status(400).json({ error: 'CSV is empty.' });
      r = roster.importRoster(req.userId, { name, csvText, organizationId: req.user.organizationId });
    }
    setImmediate(() => webhooks.dispatch('roster.updated', { rosterId: r.id, teacherId: req.userId, studentCount: r.students.length, action: 'created' }).catch(() => {}));
    res.json({ id: r.id, name: r.name, count: r.students.length });
  } catch (err) { res.status(400).json({ error: err.message }); }
});

const rosterSharing=require('./roster-sharing').createSharing({roster});
function rosterShareRoute(fn){return (req,res)=>{if(req.user.role==='student')return res.status(403).json({error:'Teacher account required.'});try{res.set('Cache-Control','no-store');res.json(fn(req));}catch(err){res.status(400).json({error:err.code==='ENOENT'?'Invitation or roster not found.':err.message});}};}
app.get('/api/roster-sharing',requireAuth,rosterShareRoute(req=>({invitations:rosterSharing.visible(req.user)})));
app.post('/api/roster-sharing',requireAuth,rosterShareRoute(req=>({id:rosterSharing.create(req.user,req.body||{}).id})));
app.post('/api/roster-sharing/:id/accept',requireAuth,rosterShareRoute(req=>rosterSharing.accept(req.user,req.params.id)));
app.delete('/api/roster-sharing/:id',requireAuth,rosterShareRoute(req=>{rosterSharing.revoke(req.user,req.params.id);return {ok:true};}));

require('./class-cup').register(app,requireAuth,roster,checkpointLimiter);
app.get('/api/rosters', requireAuth, (req, res) => res.json({ rosters: roster.listRosters(req.userId) }));

// Teacher: full roster detail with per-student PIN status (never the hash
// itself) — powers the roster panel's per-student PIN column.
app.get('/api/roster/:id', requireAuth, (req, res) => {
  const r = roster.getRoster(req.userId, req.params.id);
  if (!r) return res.status(404).json({ error: 'Roster not found.' });
  res.json({
    id: r.id, name: r.name, createdAt: r.createdAt,
    // PIN state now lives in a global per-Student-ID account (student-account.js),
    // not per-roster — a student's PIN is the same across every class they're in.
    // `pin` is present only for a PIN THIS teacher issued. One the student
    // chose is hash-only and comes back null — resettable, never readable.
    students: r.students.map(s => ({
      id: s.id, name: s.name, gender: s.gender || '', schoolStudentId: s.schoolStudentId || '',
      pinState: studentAccount.getAccountState(s.id),
      pin: studentAccount.revealPin(s.id),
      temporaryPin: studentAccount.getTemporaryPinInfo(s.id),
      pinResetRequested: studentAccount.getResetRequest(s.id),
      identities: studentAccount.identitySummary(s.id),
    })),
  });
});

// Teacher: issue PINs for a whole class in one go.
//
// The teacher is the authority here: they generate the codes, keep the list,
// and hand them out. `all=true` re-issues everyone (start of term, or a list
// that went missing); the default only fills in students who have none, so
// running it twice does not lock out a class that is already using theirs.
app.post('/api/roster/:rosterId/pins', requireAuth, (req, res) => {
  const r = roster.getRoster(req.userId, req.params.rosterId);
  if (!r) return res.status(404).json({ error: 'Roster not found.' });
  const all = !!(req.body && req.body.all);
  const sharedPin = req.body && req.body.sharedPin != null ? String(req.body.sharedPin).trim() : null;
  if (sharedPin !== null && !/^\d{4}$/.test(sharedPin)) {
    return res.status(400).json({ error: 'Class PIN must be exactly 4 digits.' });
  }
  if (sharedPin !== null && !all) {
    return res.status(400).json({ error: 'A shared class PIN must replace every learner PIN in the class.' });
  }
  const issued = [];
  for (const student of r.students || []) {
    // The normal bulk action fills genuinely missing PINs and never surprises
    // learners by replacing codes they already use. "Replace all" is explicit
    // and is useful when a class list has been lost or compromised.
    const readable = studentAccount.revealPin(student.id);
    const pinState = studentAccount.getAccountState(student.id);
    if (pinState === 'set' && !all) {
      issued.push({ id: student.id, name: student.name, pin: readable, changed: false });
      continue;
    }
    if (sharedPin !== null) {
      const temporary = studentAccount.issueTemporaryClassPin(student.id, sharedPin);
      issued.push({ id: student.id, name: student.name, pin: temporary.pin, changed: true, temporary: true, expiresAt: temporary.expiresAt });
    } else {
      issued.push({ id: student.id, name: student.name, pin: studentAccount.issuePin(student.id), changed: true });
    }
  }
  audit.log('roster.pins_issued', { userId: req.userId, rosterId: r.id, count: issued.filter(i => i.changed).length, all, shared: sharedPin !== null, temporary: sharedPin !== null, ip: req.ip });
  res.json({ students: issued, shared: sharedPin !== null, temporary: sharedPin !== null, expiresAt: sharedPin !== null ? issued.find(item => item.expiresAt)?.expiresAt || null : null });
});

// Teacher: give one student a new PIN and show it. This IS the reset — a
// teacher standing in front of a class should not need a two-step approval
// to help a child who has forgotten theirs back into the lesson.
app.post('/api/roster/:rosterId/student/:studentId/pin', requireAuth, (req, res) => {
  const studentId = roster.normalizeStudentId(req.params.studentId);
  const student = roster.findStudentInRoster(req.userId, req.params.rosterId, studentId);
  if (!student) return res.status(404).json({ error: 'Student not found in this roster.' });
  const requestedPin = req.body && req.body.pin != null ? String(req.body.pin).trim() : undefined;
  if (requestedPin !== undefined && !/^\d{4}$/.test(requestedPin)) return res.status(400).json({ error: 'PIN must be exactly 4 digits.' });
  const pin = studentAccount.issuePin(studentId, requestedPin);
  if (!pin) return res.status(500).json({ error: 'Could not set a PIN. Try again.' });
  audit.log('roster.pin_reset', { userId: req.userId, rosterId: req.params.rosterId, studentId, ip: req.ip });
  res.json({ id: studentId, name: student.name, pin });
});

// A teacher can revoke Google access for a child in their own roster without
// touching the PIN or deleting any learning history.
app.delete('/api/roster/:rosterId/student/:studentId/google', requireAuth, (req, res) => {
  const studentId = roster.normalizeStudentId(req.params.studentId);
  const student = roster.findStudentInRoster(req.userId, req.params.rosterId, studentId);
  if (!student) return res.status(404).json({ error: 'Student not found in this roster.' });
  const removed = studentAccount.unlinkProvider(studentId, 'google');
  if (!removed) return res.status(404).json({ error: 'No Google account is connected.' });
  audit.log('student.social_unlink', { userId: req.userId, rosterId: req.params.rosterId, studentId, provider: 'google', ip: req.ip });
  res.json({ ok: true });
});

// Teacher: approve a student's PIN reset request — clears the PIN so their
// next join attempt falls back into the setup flow. Ownership check: the
// student must actually be in one of THIS teacher's rosters (even though the
// account itself is global, a teacher can only act on students they teach).
app.patch('/api/roster/:rosterId/student/:studentId/pin-reset', requireAuth, (req, res) => {
  const studentId = roster.normalizeStudentId(req.params.studentId);
  const s = roster.findStudentInRoster(req.userId, req.params.rosterId, studentId);
  if (!s) return res.status(404).json({ error: 'Student not found in this roster.' });
  studentAccount.approvePinReset(studentId);
  res.json({ ok: true });
});

app.patch('/api/roster/:rosterId/gender', requireAuth, (req, res) => {
  try {
    const updated = roster.setStudentGenders(req.userId, req.params.rosterId, req.body?.studentIds, req.body?.gender);
    if (updated === null) return res.status(404).json({ error: 'Class not found.' });
    audit.log('roster.gender_updated', { userId: req.userId, rosterId: req.params.rosterId, updated, ip: req.ip });
    setImmediate(() => webhooks.dispatch('roster.updated', { rosterId: req.params.rosterId, teacherId: req.userId, action: 'gender_updated' }).catch(() => {}));
    res.json({ ok: true, updated });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.post('/api/roster/:rosterId/students', requireAuth, (req, res, next) => {
  const rosterId = req.params.rosterId;
  try {
    const student = roster.addStudent(req.userId, rosterId, req.body || {});
    if (!student) return res.status(404).json({ error: 'Roster not found.' });
    audit.log('roster.student_added', { userId: req.userId, rosterId, studentId: student.id, ip: req.ip });
    setImmediate(() => webhooks.dispatch('roster.updated', { rosterId, teacherId: req.userId, studentId: student.id, action: 'student_added' }).catch(() => {}));
    res.status(201).json({ id: student.id, name: student.name });
  } catch (error) {
    if (error.code) return next(error);
    res.status(error.status || 400).json({ error: error.message });
  }
});

app.delete('/api/roster/:rosterId/student/:studentId', requireAuth, (req,res)=>{
  try{
    const student=roster.removeStudent(req.userId,req.params.rosterId,req.params.studentId);
    audit.log('roster.student_removed',{userId:req.userId,rosterId:req.params.rosterId,studentId:student.id,ip:req.ip});
    res.json({ok:true,student});
  }catch(error){res.status(400).json({error:error.message});}
});

app.get('/api/roster-transfers',requireAuth,(req,res)=>{
  try{res.json({transfers:roster.transferHistory(req.userId).slice().reverse()});}
  catch{res.status(500).json({error:'Could not load transfer history.'});}
});

app.post('/api/roster/:rosterId/student/:studentId/move', requireAuth, (req, res) => {
  try {
    const result = roster.moveStudent(req.userId, req.params.rosterId, req.params.studentId, req.body?.targetRosterId, req.user?.name || req.user?.email || req.userId);
    audit.log('roster.student_moved', { userId: req.userId, rosterId: req.params.rosterId,
      targetRosterId: req.body.targetRosterId, studentId: result.student.id, ip: req.ip });
    res.json({ ok: true, ...result });
  } catch (error) { res.status(400).json({ error: error.message }); }
});

app.patch('/api/roster/:rosterId/student/:studentId/school-id', requireAuth, (req, res) => {
  if (req.user.role === 'student') return res.status(403).json({ error: 'Teachers only.' });
  try {
    const result = roster.setSchoolStudentId(req.userId, req.params.rosterId, req.params.studentId, req.body?.schoolStudentId);
    if (!result) return res.status(404).json({ error: 'Learner not found in this class.' });
    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// Correct an imported learner name while preserving the Student ID that owns
// their PIN, Google link, submissions, marks and TeacherScope evidence.
app.patch('/api/roster/:rosterId/student/:studentId', requireAuth, (req, res) => {
  const name = String((req.body && req.body.name) || '').replace(/\s+/g, ' ').trim();
  if (!name) return res.status(400).json({ error: 'Enter the learner’s name.' });
  const gender = req.body && Object.prototype.hasOwnProperty.call(req.body, 'gender') ? req.body.gender : undefined;
  const student = roster.renameStudent(req.userId, req.params.rosterId, req.params.studentId, name, gender);
  if (!student) return res.status(404).json({ error: 'Learner not found in this class.' });
  const assessmentSnapshotsUpdated = assignments.renameAssessmentStudent(
    req.userId, req.params.rosterId, student.id, student.name);
  audit.log('roster.student_renamed', {
    userId: req.userId, rosterId: req.params.rosterId, studentId: student.id,
    assessmentSnapshotsUpdated, ip: req.ip,
  });
  setImmediate(() => webhooks.dispatch('roster.updated', {
    rosterId: req.params.rosterId, teacherId: req.userId, studentId: student.id,
    action: 'student_renamed',
  }).catch(() => {}));
  res.json({ id: student.id, name: student.name });
});

// Rename a class. Deliberately not a re-upload: the students, their PINs and
// every result already recorded against this roster stay exactly as they are.
app.patch('/api/roster/:id', requireAuth, (req, res) => {
  const name = String((req.body && req.body.name) || '').trim();
  if (!name) return res.status(400).json({ error: 'Give the class a name.' });
  let updated;
  try { updated = roster.renameRoster(req.userId, req.params.id, name); }
  catch (error) { if (error.code === 'ROSTER_EXISTS') return res.status(409).json({error:error.message}); throw error; }
  if (!updated) return res.status(404).json({ error: 'Roster not found.' });
  audit.log('roster.renamed', { userId: req.userId, rosterId: req.params.id, name, ip: req.ip });
  res.json({ id: updated.id, name: updated.name, count: (updated.students || []).length });
});

app.delete('/api/roster/:id', requireAuth, async (req, res) => {
  const r = roster.getRoster(req.userId, req.params.id);
  if (!r) return res.status(404).json({ error: 'Roster not found.' });
  const { password } = req.body || {};
  if (!password) return res.status(400).json({ error: 'Password required to delete a roster.' });
  const ok = await verifyPassword(req.userId, password);
  if (!ok) return res.status(403).json({ error: 'Incorrect password.' });
  roster.deleteRoster(req.userId, req.params.id);
  setImmediate(() => webhooks.dispatch('roster.updated', { rosterId: req.params.id, teacherId: req.userId, action: 'deleted' }).catch(() => {}));
  res.json({ ok: true });
});

// Student progress: one teacher-facing timeline for every roster-linked game,
// assignment, test/project and completed practice activity. A submitted formal
// assessment may appear before learner release, but unfinished marking is
// labelled pending and never contributes a provisional percentage.
const studentProfiles = require('./student-profiles').createProfiles({ roster, assignments, games, gradebook, practice });
app.get('/api/student-profiles', requireAuth, (req, res) => res.json({ students: studentProfiles.directory(req.userId) }));
app.get('/api/student-profiles/:id/preview/:part', requireAuth, (req, res) => {
  const student = studentProfiles.directory(req.userId).find(s => s.id === roster.normalizeStudentId(req.params.id) && s.classes.length);
  if (!student) return res.status(404).json({ error: 'Student not found in your current classes.' });
  res.set('Cache-Control', 'no-store');
  if (req.params.part === 'me') return res.json({ studentId: student.id, name: student.name });
  if (req.params.part === 'my-work') return res.json({ name: student.name, work: gatherWork(student.id, false, req.userId).work });
  if (req.params.part === 'result') {
    if(req.query.kind === 'game') { const g=games.getGame(req.query.id);if(!g||g.teacherId!==req.userId||!student.classes.some(c=>games.hasRoster(g,c.id)))return res.status(404).json({error:'Activity not found.'});const r=games.getResults(g.id).find(r=>roster.normalizeStudentId(r.studentId)===student.id);if(!r)return res.status(404).json({error:'No result found.'});return res.json({title:g.lessonTitle+' · '+r.score+' / '+r.total,released:true,questions:[]}); }
    const a=assignments.getAssignment(req.query.id);
    if(!a||a.teacherId!==req.userId||!student.classes.some(c=>c.id===a.rosterId))return res.status(404).json({error:'Activity not found.'});
    const sub=assignments.getSubmission(a.id,student.id);if(!sub)return res.status(404).json({error:'No submission found.'});
    return res.json({title:a.title,released:assignments.isReleased(a),questions:a.content.questions.map(q=>({id:q.id,question:q.question})),answers:sub.answers});
  }
  if (req.params.part === 'activities') return res.json(require('./student-activities').discover(student.id, {
    roster: { ...roster, findStudentAcrossAllTeachers: id => roster.findStudentAcrossAllTeachers(id).filter(m => m.teacherId === req.userId) },
    games, assignments, moonquest: moonquestStore, fish: fishQuestLive, colony: colonyQuestMultiplayer,
  }));
  return res.status(404).json({ error: 'Unknown preview.' });
});

app.get('/api/student-profiles/:id', requireAuth, (req, res) => {
  const profile = studentProfiles.profile(req.userId, req.params.id);
  if (!profile) return res.status(404).json({ error: 'Student not found.' });
  res.json(profile);
});

app.get('/api/roster/:id/progress', requireAuth, (req, res) => {
  const r = roster.getRoster(req.userId, req.params.id);
  if (!r) return res.status(404).json({ error: 'Roster not found.' });

  const rosterMap = new Map(r.students.map(s => [roster.normalizeStudentId(s.id), s.name]));
  const allGames  = games.listTeacherGames(req.userId, { includeDeleted: true });

  // Collect results keyed by studentId.
  const byStudent = new Map();
  for (const g of allGames) {
    if (!games.hasRoster(g, r.id)) continue;
    for (const result of games.getResults(g.id)) {
      if (result.rosterId && result.rosterId !== r.id) continue;
      const studentId = roster.normalizeStudentId(result.studentId);
      if (!rosterMap.has(studentId)) continue;
      if (!byStudent.has(studentId)) byStudent.set(studentId, []);
      byStudent.get(studentId).push({
        kind: 'game', status: 'marked',
        gameId: g.id,
        lessonTitle: g.lessonTitle || g.topic,
        topic: g.topic,
        subject: g.subject,
        score: result.score,
        total: result.total,
        pct: result.total > 0 ? Math.round((result.score / result.total) * 100) : 0,
        at: result.at,
        attempts: result.attempts || 1,
      });
    }
  }

  for (const result of assignments.filterAssignmentEvidenceForRoster(
    gradebook.assignmentProgressRows(req.userId, { includePending: true }), r.id
  )) {
    const studentId = roster.normalizeStudentId(result.studentId);
    if (!rosterMap.has(studentId)) continue;
    if (!byStudent.has(studentId)) byStudent.set(studentId, []);
    byStudent.get(studentId).push({
      kind: 'assignment', status: result.status, provisional: false, learnerVisible: !!result.learnerVisible,
      assignmentId: result.assignmentId, lessonTitle: result.title, title: result.title,
      topic: result.topic, subject: result.subject,
      score: result.score, total: result.total, pct: result.percentage,
      at: result.at, attempts: 1, assessmentType: result.assessmentType || null,
      teacherMarked: !!result.teacherMarked, officialRecordedAt: result.officialRecordedAt || null,
    });
  }

  const practiceCatalog = new Map(practice.listActivities().map(activity => [activity.id, activity]));
  for (const result of practice.teacherResults(r.students.map(student => student.id))) {
    if (result.status !== 'completed') continue;
    const studentId = roster.normalizeStudentId(result.studentId);
    if (!rosterMap.has(studentId)) continue;
    const activity = practiceCatalog.get(result.activityId);
    if (!byStudent.has(studentId)) byStudent.set(studentId, []);
    byStudent.get(studentId).push({
      kind: 'practice', status: 'marked', activityId: result.activityId,
      lessonTitle: activity && activity.title || result.activityId,
      topic: activity && activity.description || result.activityId, subject: 'ICT',
      score: result.score, total: result.baseScore || result.score || 1,
      pct: Number.isFinite(Number(result.accuracyPercent)) ? Number(result.accuracyPercent) : null,
      at: result.completedAt || result.updatedAt, attempts: 1,
    });
  }

  const students = r.students.map(s => {
    const results = (byStudent.get(roster.normalizeStudentId(s.id)) || []).sort((a, b) => (b.at || '').localeCompare(a.at || ''));
    const scored = results.filter(result => Number.isFinite(Number(result.pct)));
    const gamesPlayed = results.length;
    const avgPct = scored.length ? Math.round(scored.reduce((sum, result) => sum + Number(result.pct), 0) / scored.length) : null;
    const lastAt = results.length ? results[0].at : null;
    // Subject with highest average score.
    const subjTotals = {};
    for (const r of scored) {
      if (!subjTotals[r.subject]) subjTotals[r.subject] = { sum: 0, n: 0 };
      subjTotals[r.subject].sum += Number(r.pct); subjTotals[r.subject].n++;
    }
    const bestSubject = Object.entries(subjTotals)
      .sort((a, b) => (b[1].sum / b[1].n) - (a[1].sum / a[1].n))[0]?.[0] || null;

    return { id: s.id, name: s.name, gamesPlayed, avgPct, lastAt, bestSubject, results };
  });

  res.json({ roster: { id: r.id, name: r.name }, students });
});

// Teacher: printable QR card sheet for every class attached to a game.
app.get('/api/game/:id/qr-sheet', requireAuth, async (req, res) => {
  const g = games.getGame(req.params.id);
  if (!g) return res.status(404).json({ error: 'Game not found.' });
  if (g.teacherId !== req.userId) return res.status(403).json({ error: 'Not your game.' });
  const classRosters = gameRosterRecords(g);
  if (!classRosters.length) return res.status(400).json({ error: 'This game has no classes attached.' });
  const qrcode = require('qrcode');
  const baseUrl = `${req.protocol}://${req.get('host')}/join`;
  const cards = [];
  for (const classRoster of classRosters) {
    for (const s of classRoster.students || []) {
      const url = `${baseUrl}?sid=${encodeURIComponent(s.id)}`;
      const svg = await qrcode.toString(url, { type: 'svg', margin: 1, width: 150 });
      cards.push(`<div class="card"><div class="qr">${svg}</div><div class="sid">${esc(s.id)}</div><div class="sname">${esc(s.name)}</div><div class="class-name">${esc(classRoster.name)}</div></div>`);
    }
  }
  function esc(s) { return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>QR Cards — ${esc(g.lessonTitle)}</title>
<style>body{font-family:sans-serif;margin:0;padding:20px;background:#fff}
.header{text-align:center;margin-bottom:20px;padding-bottom:16px;border-bottom:2px solid #333}
.header h1{margin:0;font-size:22px}.header .code{font-size:36px;font-weight:900;letter-spacing:4px;color:#1a56a0;background:#e8f0fb;display:inline-block;padding:8px 20px;border-radius:8px;margin-top:8px}
.grid{display:flex;flex-wrap:wrap;gap:12px;justify-content:flex-start}
.card{border:1px dashed #999;border-radius:8px;padding:10px;text-align:center;width:170px;break-inside:avoid}
.card .qr svg{width:140px;height:140px}.card .sid{font-size:11px;color:#666;margin:4px 0 2px;font-family:monospace}
.card .sname{font-size:13px;font-weight:600}.card .class-name{font-size:11px;color:#1a56a0;margin-top:3px;font-weight:700}
@media print{.no-print{display:none}body{padding:0}.header{margin-bottom:12px}}</style></head>
<body><div class="header no-print"><h1>${esc(g.lessonTitle)} — Student QR Cards</h1>
<p style="margin:4px 0">Lesson Room Code: <span class="code">${esc(g.roomCode || '')}</span></p>
<p style="color:#666;font-size:13px">Cut out each card and hand it to the matching student. They scan it to join any game — the Room Code is entered separately.</p>
<button onclick="window.print()" style="margin-top:10px;padding:8px 18px;font-size:14px;cursor:pointer">Print</button></div>
<div class="header" style="display:none" class="print-only"><h1>${esc(g.lessonTitle)}</h1><div class="code">${esc(g.roomCode || '')}</div></div>
<div class="grid">${cards.join('')}</div></body></html>`;
  res.setHeader('Content-Type', 'text/html');
  res.send(html);
});

// Student join page (Room Code entry).
app.get('/join', (req, res) => res.sendFile(path.join(__dirname, 'public', 'join.html')));

// Student "my work" page (Student ID lookup — no login).
app.get('/my-work', (req, res) => res.sendFile(path.join(__dirname, 'public', 'my-work.html')));

// The ONE link to hand students: Student ID -> PIN setup/verify -> browse
// past work + join new games/assignments by Room Code, all on one page.
app.get('/start', (req, res) => res.sendFile(path.join(__dirname, 'public', 'start.html')));

// Practical digital-skills player and teacher evidence view. The HTML lives
// outside public/ so the feature flag cannot be bypassed with a direct file URL.
app.get('/student/practice', requirePracticeEnabled, (req, res) => res.sendFile(path.join(__dirname, 'practice.html')));
app.get('/student/practice/guest', requirePracticeEnabled, (req, res) => res.sendFile(path.join(__dirname, 'practice.html')));
app.get('/student/practice/file-sizes', requirePracticeEnabled, (req, res) => res.sendFile(path.join(__dirname, 'file-types-sizes-practice.html')));
app.get('/practice/preview', requirePracticeEnabled, requireAuth, (req, res) => {
  if (req.user && req.user.role === 'student') return res.status(403).send('Teacher account required.');
  res.sendFile(path.join(__dirname, 'practice.html'));
});
app.get('/practice', requirePracticeEnabled, (req, res) => res.sendFile(path.join(__dirname, 'practice-teacher.html')));
// The File Lab activity is public; teacher session controls remain authenticated.
// Accept the preview URL when a teacher shares it with learners too.
app.get('/practice/file-sizes', requirePracticeEnabled, (req, res) => {
  const query = req.originalUrl.includes('?') ? req.originalUrl.slice(req.originalUrl.indexOf('?')) : '';
  res.redirect(302, '/student/practice/file-sizes' + query);
});

// Student play page (the shareable link target).
app.get('/play/:id', (req, res) => res.sendFile(path.join(__dirname, 'public', 'play.html')));
app.get('/fishquest-play/:id', (req, res) => res.sendFile(path.join(__dirname, 'public', 'fishquest.html')));
require('./blockquest').register({app,games,roster,requireGameAccess,gameSessionCanAccess});
require('./blockquest-live').register({app,games,roster,requireGameAccess,gameSessionCanAccess});
require('./codequest').register({app,games,roster,requireGameAccess,gameSessionCanAccess});
app.get('/fishquest/:id', requireAuth, (req, res) => res.sendFile(path.join(__dirname, 'public', 'fishquest-teacher.html')));
const moonquestStore = require('./moonquest-routes').installMoonQuest(app, {
  requireAuth, sessionSecret, roster, studentAccount, learnerPickerEntries, studentHandle, optionalStudentSession,
  joinLimiter, generationLimiter, uploadLimiter, reserve, capture, release, declareFree, costOf,
});

app.get('/colonyquest-live/:id', colonyPages.live);
app.get('/colonyquest-live-play/:id', colonyPages.live);
app.get('/colonyquest/:id', colonyPages.board);

// Student assignment page (worksheet/exit-ticket/quiz online submission).
app.get('/assignment/:id', (req, res) => res.sendFile(path.join(__dirname, 'public', 'assignment.html')));
app.get('/assessment/:id/present', requireAuth, (req, res) => res.sendFile(path.join(__dirname, 'public', 'assessment-present.html')));

// ── Pagination helper ──────────────────────────────────────────────────────────────
function parsePagination(query) {
  const page  = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(200, Math.max(1, parseInt(query.limit, 10) || 50));
  return { page, limit, offset: (page - 1) * limit };
}

// ── Admin API Key Management ────────────────────────────────────────────────────────
// Only the admin can create / list / revoke API keys used by external apps.
app.post('/api/admin/apikeys', requireAdmin, (req, res) => {
  const label = String(req.body?.label || 'Admin API Key').slice(0, 50);
  try {
    const { key, hash, createdAt } = apikeys.createAdminKey(label);
    res.json({ key, hash, createdAt, label });
  } catch (err) { res.status(400).json({ error: err.message }); }
});

app.get('/api/admin/apikeys', requireAdmin, (req, res) => {
  const keys = apikeys.listAdminKeys();
  res.json({ keys: keys.map(k => ({ hash: k.hash, label: k.label, createdAt: k.createdAt, lastUsedAt: k.lastUsedAt })) });
});

app.delete('/api/admin/apikeys/:hash', requireAdmin, (req, res) => {
  apikeys.deleteAdminKey(req.params.hash);
  res.json({ ok: true });
});

// ── OAuth 2.0 endpoints ─────────────────────────────────────────────────────────────

// Serve the consent page (static HTML; client JS reads query params and calls /oauth/client-info).
app.get('/oauth/authorize', (req, res) => res.sendFile(path.join(__dirname, 'public', 'oauth-consent.html')));

// Client info: validate params and return safe display data for the consent page.
app.get('/oauth/client-info', (req, res) => {
  const { client_id, redirect_uri, scope } = req.query;
  const client = client_id && oauth.getClient(client_id);
  if (!client) return res.status(400).json({ error: 'Unknown client_id.' });
  if (!redirect_uri || !client.redirectUris.includes(redirect_uri)) {
    return res.status(400).json({ error: 'redirect_uri not registered for this client.' });
  }
  const requestedScopes = String(scope || '').split(/\s+/).filter(Boolean);
  const invalid = requestedScopes.filter(s => !client.allowedScopes.includes(s));
  if (invalid.length) return res.status(400).json({ error: `Scope not permitted: ${invalid.join(', ')}` });
  const scopes = requestedScopes.length ? requestedScopes : client.allowedScopes;
  audit.log('auth.consent_shown', { clientId: client.clientId, ip: req.ip });
  res.json({ clientName: client.name, scopes });
});

// Approve or deny: requires a live teacher session (lc_token cookie).
app.post('/oauth/authorize', requireAuth, (req, res) => {
  const { client_id, redirect_uri, scope, state, action } = req.body || {};
  const client = client_id && oauth.getClient(client_id);
  if (!client) return res.status(400).json({ error: 'Unknown client_id.' });
  if (!redirect_uri || !client.redirectUris.includes(redirect_uri)) {
    return res.status(400).json({ error: 'redirect_uri not registered.' });
  }

  if (action === 'deny') {
    audit.log('auth.denied', { clientId: client.clientId, teacherId: req.userId, ip: req.ip });
    const url = new URL(redirect_uri);
    url.searchParams.set('error', 'access_denied');
    if (state) url.searchParams.set('state', state);
    return res.json({ redirectTo: url.toString() });
  }

  if (action !== 'approve') return res.status(400).json({ error: 'action must be approve or deny.' });
  if (req.user.role === 'student') return res.status(403).json({ error: 'Teacher account required.' });

  const requestedScopes = String(scope || '').split(/\s+/).filter(s => client.allowedScopes.includes(s));
  const finalScopes = requestedScopes.length ? requestedScopes : client.allowedScopes;

  const code = oauth.createAuthCode({ clientId: client.clientId, teacherId: req.userId, scopes: finalScopes, redirectUri: redirect_uri });
  audit.log('auth.code_issued', { clientId: client.clientId, teacherId: req.userId, ip: req.ip });

  const url = new URL(redirect_uri);
  url.searchParams.set('code', code);
  if (state) url.searchParams.set('state', state);
  res.json({ redirectTo: url.toString() });
});

// Token endpoint: exchange an authorization code for an access token.
app.post('/oauth/token', express.urlencoded({ extended: false, limit: '20kb' }), async (req, res) => {
  const { grant_type, code, redirect_uri, client_id, client_secret } = req.body || {};
  if (grant_type !== 'authorization_code') return res.status(400).json({ error: 'unsupported_grant_type' });
  if (!client_id || !client_secret || !code || !redirect_uri) {
    return res.status(400).json({ error: 'missing_parameters' });
  }
  const client = oauth.getClient(client_id);
  if (!client) return res.status(401).json({ error: 'invalid_client' });
  const secretOk = await oauth.verifyClientSecret(client_id, client_secret);
  if (!secretOk) {
    audit.log('auth.bad_secret', { clientId: client_id, ip: req.ip });
    return res.status(401).json({ error: 'invalid_client' });
  }
  const entry = oauth.consumeAuthCode(code, client_id, redirect_uri);
  if (!entry) return res.status(400).json({ error: 'invalid_grant' });

  const tokenData = oauth.createAccessToken({ clientId: client_id, teacherId: entry.teacherId, scopes: entry.scopes });
  audit.log('token.issued', { clientId: client_id, teacherId: entry.teacherId, scopes: entry.scopes, ip: req.ip });
  res.json({ access_token: tokenData.accessToken, token_type: tokenData.tokenType, expires_in: tokenData.expiresIn, scope: tokenData.scope });
});

// Revoke endpoint: invalidate an access token.
app.post('/oauth/revoke', express.urlencoded({ extended: false, limit: '20kb' }), (req, res) => {
  const token = (req.body || {}).token;
  if (!token) return res.status(400).json({ error: 'token required' });
  const rec = oauth.verifyAccessToken(token);
  if (rec) {
    oauth.revokeAccessToken(token);
    audit.log('token.revoked', { clientId: rec.clientId, teacherId: rec.teacherId, ip: req.ip });
  }
  res.json({ ok: true }); // always 200 per OAuth spec
});

// Teacher: list + revoke their own OAuth connections.
app.get('/api/oauth/connections', requireAuth, (req, res) => {
  res.json({ connections: oauth.listConnectionsForTeacher(req.userId) });
});

app.delete('/api/oauth/connections/:clientId', requireAuth, (req, res) => {
  const n = oauth.revokeConnection(req.userId, req.params.clientId);
  audit.log('token.revoked_connection', { teacherId: req.userId, clientId: req.params.clientId, count: n });
  res.json({ ok: true, revoked: n });
});

// ── Admin: OAuth client management ──────────────────────────────────────────────────

app.post('/api/admin/oauth/clients', requireAdmin, async (req, res) => {
  const { name, redirectUris, allowedScopes } = req.body || {};
  if (!name) return res.status(400).json({ error: 'name is required.' });
  if (!Array.isArray(redirectUris) || !redirectUris.length) return res.status(400).json({ error: 'redirectUris must be a non-empty array.' });
  try {
    const result = await oauth.registerClient({ name, redirectUris, allowedScopes });
    audit.log('client.registered', { clientId: result.clientId, name, adminId: req.userId });
    res.json(result); // clientSecret shown once — never stored in plaintext
  } catch (err) { res.status(400).json({ error: err.message }); }
});

app.get('/api/admin/oauth/clients', requireAdmin, (req, res) => {
  res.json({ clients: oauth.listClients() });
});

app.patch('/api/admin/oauth/clients/:id', requireAdmin, (req, res) => {
  const { status } = req.body || {};
  if (!['active', 'suspended'].includes(status)) return res.status(400).json({ error: 'status must be active or suspended.' });
  const ok = oauth.setClientStatus(req.params.id, status);
  if (!ok) return res.status(404).json({ error: 'Client not found.' });
  audit.log('client.status_changed', { clientId: req.params.id, status, adminId: req.userId });
  res.json({ ok: true });
});

// ── Admin: Webhook management ────────────────────────────────────────────────────────

app.post('/api/admin/oauth/webhooks', requireAdmin, (req, res) => {
  const { clientId, url, secret, events } = req.body || {};
  if (!clientId) return res.status(400).json({ error: 'clientId required.' });
  if (!oauth.getClient(clientId)) return res.status(404).json({ error: 'Client not found.' });
  try {
    const w = webhooks.setWebhook(clientId, { url, secret, events });
    res.json(w);
  } catch (err) { res.status(400).json({ error: err.message }); }
});

app.get('/api/admin/oauth/webhooks', requireAdmin, (req, res) => {
  res.json({ webhooks: webhooks.listWebhooks() });
});

app.delete('/api/admin/oauth/webhooks/:clientId', requireAdmin, (req, res) => {
  webhooks.deleteWebhook(req.params.clientId);
  res.json({ ok: true });
});

// Admin: recent audit log.
app.get('/api/admin/oauth/audit', requireAdmin, (req, res) => {
  res.json({ entries: audit.recent(200) });
});

// ── External API (v1) ───────────────────────────────────────────────────────────────
// Authenticated by either:
//   • OAuth Bearer token  (lc_at_…) — teacher-scoped, requires the matching scope
//   • Admin API key        (lc_…)    — all-data access; legacy / developer use only

function requireApiAccess(req, res, next) {
  const auth = req.headers.authorization || '';
  const match = auth.match(/^Bearer\s+(\S+)$/);
  if (!match) return res.status(401).json({ error: 'Missing Authorization: Bearer header.' });
  const bearer = match[1];

  if (bearer.startsWith('lc_at_')) {
    const token = oauth.verifyAccessToken(bearer);
    if (!token) return res.status(401).json({ error: 'OAuth token invalid, expired, or revoked.' });
    req.oauthToken   = token;
    req.oauthTeacherId = token.teacherId;
    req.oauthScopes  = token.scopes;
    setImmediate(() => audit.log('token.used', { clientId: token.clientId, teacherId: token.teacherId, path: req.path }));
    return next();
  }

  const result = apikeys.verifyKey(bearer);
  if (!result) return res.status(401).json({ error: 'Invalid Bearer token.' });
  req.apiIsAdmin = result.isAdmin;
  next();
}

function requireScope(scope) {
  return (req, res, next) => {
    if (req.apiIsAdmin) return next();
    if (!req.oauthScopes || !req.oauthScopes.includes(scope)) {
      return res.status(403).json({ error: `Token missing scope: ${scope}` });
    }
    next();
  };
}

// TeacherScope may read a roster after it was first imported. Reconcile
// email-only learner labels against the organisation's canonical roster before
// returning that roster, without changing Student IDs or stored evidence.
function reconcileExternalRosterNames(req) {
  const teacherId = req.oauthTeacherId;
  if (!teacherId) return;
  const user = getUserById(teacherId);
  const organizationId = user && user.organizationId;
  if (!organizationId) return;
  const corrections = roster.reconcileOrganizationStudentNames(organizationId);
  corrections.forEach(item => assignments.renameAssessmentStudent(
    item.teacherId, item.rosterId, item.studentId, item.name));
}

// Teacher identity — OAuth only (admin keys have no single teacher identity).
app.get('/api/v1/me', requireApiAccess, requireScope('profile:read'), (req, res) => {
  if (!req.oauthTeacherId) return res.status(400).json({ error: 'Admin keys have no /me identity. Use an OAuth token.' });
  const user = getUserById(req.oauthTeacherId);
  if (!user) return res.status(404).json({ error: 'Teacher not found.' });
  res.json({ id: user.id, email: user.email, name: user.name });
});

// ── Shared credit wallet for TeacherScope ──────────────────────────────────
// The teacher is identified by the OAuth token; the wallet is keyed by their
// email so it's the same balance they see in LessonScope.
function oauthTeacherEmail(req) {
  const u = req.oauthTeacherId && getUserById(req.oauthTeacherId);
  return u ? u.email : null;
}
app.get('/api/v1/credits', requireApiAccess, requireScope('credits:read'), (req, res) => {
  const email = oauthTeacherEmail(req);
  if (!email) return res.status(400).json({ error: 'Use an OAuth token (admin keys have no teacher identity).' });
  credits.ensureFreeGrant(email);
  res.json({ balance: credits.getBalance(email), billingEnabled: process.env.BILLING_ENABLED === 'true' });
});
// TeacherScope deducts here when it generates for this teacher. When billing is
// off it succeeds without deducting, so TeacherScope needs no special-casing.
app.post('/api/v1/credits/consume', requireApiAccess, requireScope('credits:write'), (req, res) => {
  const email = oauthTeacherEmail(req);
  if (!email) return res.status(400).json({ error: 'Use an OAuth token (admin keys have no teacher identity).' });
  const amount = Math.max(1, Math.min(50, parseInt((req.body && req.body.amount), 10) || 1));
  const reason = (req.body && String(req.body.reason || 'teacherscope')).slice(0, 40);
  if (process.env.BILLING_ENABLED !== 'true') return res.json({ ok: true, charged: 0, balance: credits.getBalance(email), billingEnabled: false });
  credits.ensureFreeGrant(email);
  const result = credits.consume(email, amount, reason);
  if (!result.ok) return res.status(402).json({ ok: false, error: 'Insufficient credits.', balance: result.balance, needCredits: true });
  res.json({ ok: true, charged: amount, balance: result.balance, billingEnabled: true });
});

// Rosters: OAuth returns this teacher's only; admin key returns all.
app.get('/api/v1/rosters', requireApiAccess, requireScope('rosters:read'), (req, res) => {
  reconcileExternalRosterNames(req);
  const updatedSince = req.query.updated_since || null;
  const scoped = req.query.ownerEmail !== undefined;
  const ownerId = req.oauthTeacherId || (scoped && findByEmail(req.query.ownerEmail)?.id);
  const teacherIds = ownerId ? [ownerId] : scoped ? [] : listAllUserIds();
  const all = [];
  for (const tid of teacherIds) {
    for (const r of roster.listRosters(tid)) {
      if (updatedSince && r.createdAt < updatedSince) continue;
      all.push({ id: r.id, teacherId: tid, name: r.name, studentCount: r.count, createdAt: r.createdAt, updatedAt: r.createdAt });
    }
  }
  res.json({ rosters: all, ...(scoped ? { ownerId: ownerId || null } : {}) });
});

// Students in a specific roster — teacher-isolated.
app.get('/api/v1/roster/:id/students', requireApiAccess, requireScope('rosters:read'), (req, res) => {
  reconcileExternalRosterNames(req);
  let found = null, foundTeacherId = null;
  const teacherIds = req.oauthTeacherId ? [req.oauthTeacherId] : listAllUserIds();
  for (const tid of teacherIds) {
    const r = roster.getRosterOrMerged(tid, req.params.id);
    if (r) { found = r; foundTeacherId = tid; break; }
  }
  if (!found) return res.status(404).json({ error: 'Roster not found.' });
  res.json({
    roster: { id: found.id, name: found.name, teacherId: foundTeacherId, createdAt: found.createdAt },
    students: rosterSharing.studentsWithSharedGender(foundTeacherId, found).map(s => ({ id: s.id, name: s.name, ...(s.gender ? { gender: s.gender } : {}),
      ...(s.schoolStudentId ? { schoolStudentId: s.schoolStudentId } : {}),
      ...(s.previousClasses?.length ? { previousClassNames: s.previousClasses.map(item => item.name).filter(Boolean) } : {}) })),
  });
});

app.post('/api/v1/meeting-status', requireApiAccess, requireScope('results:read'), requireScope('rosters:read'), (req, res) => {
  const {teacherId, rosterId, studentId} = req.body || {};
  if (![teacherId, rosterId, studentId].every(x => typeof x === 'string' && /^[a-zA-Z0-9_.@-]{1,200}$/.test(x) && !x.includes('..')))
    return res.sendStatus(400);
  if (!req.apiIsAdmin && req.oauthTeacherId !== teacherId) return res.sendStatus(403);
  const result = require('./meeting-status')({roster, assignments}, teacherId, rosterId, studentId);
  if (!result) return res.sendStatus(404);
  res.set('Cache-Control','no-store').json(result);
});

// Student progress for a roster — teacher-isolated.
app.get('/api/v1/roster/:id/progress', requireApiAccess, requireScope('results:read'), (req, res) => {
  reconcileExternalRosterNames(req);
  let foundRoster = null, foundTeacherId = null;
  const teacherIds = req.oauthTeacherId ? [req.oauthTeacherId] : listAllUserIds();
  for (const tid of teacherIds) {
    const r = roster.getRoster(tid, req.params.id);
    if (r) { foundRoster = r; foundTeacherId = tid; break; }
  }
  if (!foundRoster) return res.status(404).json({ error: 'Roster not found.' });

  const includeExcludedAssessments = req.query.includeExcludedAssessments === '1';
  const inRoster = id => foundRoster.students.find(s => roster.normalizeStudentId(s.id) === roster.normalizeStudentId(id));
  const currentGradebook = gradebook.buildGradebook(foundTeacherId, foundRoster.id);
  const gradebookRows = new Map((currentGradebook?.rows || []).map(row => [row.studentId, row]));
  const activitySettings = new Map((currentGradebook && currentGradebook.assessments || []).map(activity => [String(activity.id), activity]));
  const settingFor = id => activitySettings.get(String(id)) || { weight: 1, excluded: false };
  const byStudent = new Map();
  const push = (studentId, row) => {
    const sid = roster.normalizeStudentId(studentId);
    if (!byStudent.has(sid)) byStudent.set(sid, []);
    byStudent.get(sid).push(row);
  };
  for (const summary of games.listTeacherGames(foundTeacherId, { includeDeleted: true })) {
    if (!games.hasRoster(summary, foundRoster.id)) continue;
    const g = games.getGame(summary.id, { includeDeleted: true }) || summary;
    const activitySetting = settingFor(g.id);
    if (activitySetting.excluded || Number(activitySetting.weight) <= 0) continue;
    for (const result of games.getResults(g.id)) {
      if (result.rosterId && result.rosterId !== foundRoster.id) continue;
      if (!inRoster(result.studentId)) continue;
      push(result.studentId, { kind: 'game', gameId: g.id, topic: g.topic, subject: g.subject,
        title: g.lessonTitle, mode: g.mode || 'arcade', activityId: `game:${g.id}`,
        activityVersion: g.updatedAt || g.createdAt || null,
        attemptCount: Math.max(1, Number(result.attempts) || 1), gameType: result.gameType || g.mode || 'arcade',
        score: result.score, total: result.total,
        percentage: result.total > 0 ? Math.round((result.score / result.total) * 100) : 0,
        activityWeight: Number(activitySetting.weight) || 1, excludedFromAverage: false,
        questionEvidence: gradebook.gameQuestionEvidence(g, result),
        at: result.at, updatedAt: result.at });
    }
  }
  for (const a of assignments.filterAssignmentEvidenceForRoster(gradebook.assignmentResultRows(foundTeacherId), foundRoster.id)) {
    // Fully marked tests/projects are official teacher evidence immediately.
    // Learner visibility is a separate flag and never removes the result from
    // LessonScope or TeacherScope analysis.
    if (!inRoster(a.studentId)) continue;
    const activitySetting = settingFor(a.assignmentId);
    if (activitySetting.excluded && !(includeExcludedAssessments && a.type === 'assessment')) continue;
    const cell = gradebookRows.get(roster.normalizeStudentId(a.studentId))?.cells[a.assignmentId];
    const changes = cell?.adjustment ? gradebook.distributeAssessmentAdjustment(a.questionEvidence || [], cell.mark - cell.earnedMark) : [];
    const reportedScores = new Map((changes || []).map(item => [item.itemId, item.reportedScore]));
    const questionEvidence = (a.questionEvidence || []).map(item => reportedScores.has(item.itemId)
      ? { ...item, reportedScore: reportedScores.get(item.itemId) } : item);
    const official = cell?.adjustment ? { officialScore: cell.mark, officialTotal: cell.max, adjustmentNeedsReview: changes === null } : {};
    push(a.studentId, { kind: 'assignment', type: a.type, assignmentId: a.assignmentId, topic: a.topic, subject: a.subject,
      title: a.title, mode: a.type === 'homework' ? 'homework' : 'classwork', activityId: `assignment:${a.assignmentId}`,
      score: a.score, total: a.total,
      percentage: official.officialTotal ? 100 * official.officialScore / official.officialTotal : a.percentage,
      ...official,
      activityWeight: activitySetting.weight, excludedFromAverage: activitySetting.excluded,
      assessmentType: a.assessmentType, version: a.version, finalisedAt: a.finalisedAt,
      teacherMarked: !!a.teacherMarked, officialRecordedAt: a.officialRecordedAt || null,
      provisional: false, learnerVisible: !!a.learnerVisible, status: a.status,
      lessonWorkspaceId: a.lessonWorkspaceId || null, unitId: a.unitId || null, unitName: a.unitName || null,
      teacherScopeQuestionIds: a.teacherScopeQuestionIds,
      objectiveEvidence: a.objectiveEvidence || [], questionEvidence, at: a.at, updatedAt: a.at });
  }
  for (const assessment of currentGradebook?.assessments || []) {
    if (!assessment.manualMaximum || (assessment.excluded && !(includeExcludedAssessments && assessment.type === 'assessment'))) continue;
    const record = assignments.getAssignment(assessment.id);
    if (!record) continue;
    for (const row of currentGradebook.rows) {
      const cell = row.cells[assessment.id];
      if (!cell?.manual || !inRoster(row.studentId)) continue;
      push(row.studentId, {
        kind: 'assignment', type: record.type, assignmentId: record.id, activityId: `assignment:${record.id}`,
        title: record.title, topic: record.topic, subject: record.subject, mode: 'classwork',
        assessmentType: record.assessmentType, version: record.version,
        lessonWorkspaceId: record.lessonWorkspaceId, unitId: record.unitId, unitName: record.unitName,
        officialScore: cell.mark, officialTotal: cell.max, markSource: 'classwork',
        percentage: cell.pct * 100, activityWeight: assessment.weight, excludedFromAverage: assessment.excluded,
        teacherMarked: true, learnerVisible: false, provisional: false, status: 'marked',
        objectiveEvidence: [], questionEvidence: [], at: cell.manual.updatedAt, updatedAt: cell.manual.updatedAt
      });
    }
  }
  const practiceCatalog = new Map(practice.listActivities().map(activity => [activity.id, activity]));
  const masteryPercentage = mastery => mastery === 'independent' ? 95 : mastery === 'developing_independence' ? 68 : 38;
  const checkpointPercentage = checkpoint => {
    if (checkpoint.mastery) return masteryPercentage(checkpoint.mastery);
    const correct = Math.max(0, Number(checkpoint.correctInputs) || 0);
    const mistakes = Math.max(0, Number(checkpoint.mistakes) || 0);
    return correct + mistakes > 0 ? Math.round((correct / (correct + mistakes)) * 100) : 0;
  };
  for (const result of practice.teacherResults(foundRoster.students.map(student => student.id))) {
    if (!inRoster(result.studentId) || result.status !== 'completed') continue;
    const activity = practiceCatalog.get(result.activityId);
    push(result.studentId, {
      kind: 'practice', activityId: `practice:${result.activityId}`, title: activity && activity.title || result.activityId,
      topic: activity && activity.description || result.activityId, subject: 'ICT', mode: 'independent',
      score: result.score, total: result.baseScore || result.score || 1, percentage: result.accuracyPercent,
      mistakes: result.mistakes || 0, activeSeconds: result.activeSeconds || 0, mastery: result.mastery || '',
      checkpoints: (result.checkpoints || []).map(checkpoint => ({ stepId: checkpoint.stepId, mastery: checkpoint.mastery, attempts: checkpoint.attempts, hintsUsed: checkpoint.hintsUsed })),
      at: result.completedAt || result.updatedAt, updatedAt: result.updatedAt || result.completedAt
    });
    const fullActivity = practice.getActivity(result.activityId, result.activityVersion) || practice.getActivity(result.activityId);
    for (const checkpoint of result.checkpoints || []) {
      const step = fullActivity && fullActivity.steps.find(item => item.id === checkpoint.stepId);
      push(result.studentId, {
        kind: 'practice_checkpoint', activityId: `practice:${result.activityId}:${checkpoint.stepId}`,
        title: step && step.title || checkpoint.stepId, topic: `${step && step.title || checkpoint.stepId} ${step && step.action || ''}`,
        subject: 'ICT', mode: 'independent', score: masteryPercentage(checkpoint.mastery), total: 100,
        percentage: masteryPercentage(checkpoint.mastery), mistakes: Math.max(0, (checkpoint.attempts || 1) - 1),
        activeSeconds: checkpoint.activeSeconds || 0, mastery: checkpoint.mastery || '',
        at: checkpoint.completedAt || result.completedAt || result.updatedAt, updatedAt: checkpoint.completedAt || result.updatedAt
      });
    }
  }
  for (const room of practiceLive.teacherRooms(foundTeacherId)) {
    if (!room.roster || room.roster.id !== foundRoster.id) continue;
    for (const participant of room.leaderboard || []) {
      if (!participant.studentId || !inRoster(participant.studentId) || participant.status !== 'completed') continue;
      push(participant.studentId, {
        kind: 'practice', activityId: `practice-room:${room.code}:${participant.activityId}`,
        title: participant.activityTitle || room.activity && room.activity.title || 'Practice activity',
        topic: participant.activityTitle || room.activity && room.activity.title || 'Practice activity',
        subject: 'ICT', mode: room.mode || 'classwork', score: participant.score,
        total: participant.baseScore || participant.score || 1, percentage: participant.accuracyPercent,
        mistakes: participant.mistakes || 0, activeSeconds: participant.activeSeconds || 0,
        missionsCompleted: participant.missionsCompleted || 0, missionCount: participant.missionCount || 0,
        at: participant.lastSeenAt || room.updatedAt, updatedAt: participant.lastSeenAt || room.updatedAt
      });
      const fullActivity = practice.getActivity(participant.activityId, participant.activityVersion) || practice.getActivity(participant.activityId);
      for (const checkpoint of participant.checkpoints || []) {
        const step = fullActivity && fullActivity.steps.find(item => item.id === checkpoint.stepId);
        push(participant.studentId, {
          kind: 'practice_checkpoint', activityId: `practice-room:${room.code}:${participant.activityId}:${checkpoint.stepId}`,
          title: step && step.title || checkpoint.stepId, topic: `${step && step.title || checkpoint.stepId} ${step && step.action || ''}`,
          subject: 'ICT', mode: room.mode || 'classwork', score: checkpointPercentage(checkpoint), total: 100,
          percentage: checkpointPercentage(checkpoint), mistakes: checkpoint.mistakes || Math.max(0, (checkpoint.attempts || 1) - 1),
          activeSeconds: checkpoint.activeSeconds || 0, mastery: checkpoint.mastery || '',
          at: checkpoint.completedAt || participant.lastSeenAt || room.updatedAt, updatedAt: checkpoint.completedAt || room.updatedAt
        });
      }
    }
  }

  const students = foundRoster.students.map(s => {
    const results = (byStudent.get(roster.normalizeStudentId(s.id)) || []).sort((a, b) => (b.at || '').localeCompare(a.at || ''));
    const counted = includeExcludedAssessments ? results.filter(r => !r.excludedFromAverage) : results;
    const avgPct = counted.length ? Math.round(counted.reduce((sum, r) => sum + r.percentage, 0) / counted.length) : null;
    const updatedAt = results.length ? results[0].at : foundRoster.createdAt;
    return { id: s.id, name: s.name, gender: s.gender || '',
      assessmentsCompleted: counted.length,
      gamesPlayed: counted.filter(r => r.kind === 'game').length,
      assignmentsCompleted: counted.filter(r => r.kind === 'assignment').length,
      averagePercentage: avgPct, updatedAt, results };
  });

  res.json({
    roster: { id: foundRoster.id, name: foundRoster.name, teacherId: foundTeacherId, createdAt: foundRoster.createdAt },
    students,
  });
});

// All activities (games) that used a specific roster.
app.post('/api/v1/teacherscope/task-receipts', requireApiAccess, requireScope('results:read'), (req, res) => {
  const clientId = process.env.TEACHERSCOPE_OAUTH_CLIENT_ID?.trim();
  if (!req.apiIsAdmin && (!clientId || req.oauthToken?.clientId !== clientId)) {
    return res.status(403).json({ error: 'TeacherScope connection required.' });
  }
  const { assessments } = req.body || {};
  if (!Array.isArray(assessments) || assessments.length > 100 || assessments.some(entry =>
    typeof entry?.assessmentId !== 'string' || !/^[a-f0-9]{8}$/i.test(entry.assessmentId) || !Array.isArray(entry.questionIds) ||
    entry.questionIds.length > 300 || entry.questionIds.some(id => typeof id !== 'string'))) {
    return res.status(400).json({ error: 'Invalid assessment task receipts.' });
  }
  let confirmed = 0;
  let unmatched = 0;
  for (const entry of assessments) {
    const requested = new Set(entry.questionIds);
    const record = assignments.getAssignment(entry.assessmentId);
    const allowed = req.apiIsAdmin
      ? typeof entry.rosterId === 'string' && Boolean(entry.rosterId) && record?.rosterId === entry.rosterId
      : record?.teacherId === req.oauthTeacherId;
    if (!allowed || record?.type !== 'assessment') {
      unmatched += requested.size;
      continue;
    }
    const matches = record.content.questions.filter(question => requested.has(question.id)).length;
    confirmed += matches;
    unmatched += requested.size - matches;
    assignments.acknowledgeTeacherScopeTasks(record, entry.questionIds);
  }
  res.json({ ok: true, confirmed, unmatched });
});

app.get('/api/v1/roster/:id/activities', requireApiAccess, requireScope('results:read'), (req, res) => {
  let foundRoster = null, foundTeacherId = null;
  const teacherIds = req.oauthTeacherId ? [req.oauthTeacherId] : listAllUserIds();
  for (const tid of teacherIds) {
    const r = roster.getRoster(tid, req.params.id);
    if (r) { foundRoster = r; foundTeacherId = tid; break; }
  }
  if (!foundRoster) return res.status(404).json({ error: 'Roster not found.' });

  const gameActivities = games.listTeacherGames(foundTeacherId)
    .filter(g => games.hasRoster(g, foundRoster.id))
    .map(g => ({ kind: 'game', id: g.id, title: g.lessonTitle, subject: g.subject, topic: g.topic, grade: g.grade, questionCount: (g.questions || []).length, createdAt: g.createdAt, roomCode: g.roomCode }));
  const assignmentActivities = assignments.listTeacherAssignments(foundTeacherId)
    .filter(a => a.rosterId === foundRoster.id)
    .map(a => ({
      kind: 'assignment', type: a.type, id: a.id, title: a.title, subject: a.subject, topic: a.topic, grade: a.grade,
      assessmentType: a.assessmentType || null, version: a.version || null, status: a.status || null,
      resultsReleased: !!a.resultsReleased, finalisedAt: a.finalisedAt || null,
      lessonWorkspaceId: a.lessonWorkspaceId || null, unitId: a.unitId || null, unitName: a.unitName || null,
      submissions: a.submissions, createdAt: a.createdAt, roomCode: a.roomCode,
    }));
  const activities = [...gameActivities, ...assignmentActivities].sort((x, y) => (y.createdAt || '').localeCompare(x.createdAt || ''));

  res.json({ roster: { id: foundRoster.id, name: foundRoster.name }, activities });
});

// Per-student performance summary across games + assignments — purpose-built
// for TeacherScope's report-comment generation: overall average plus per-
// subject strengths and weaknesses. OAuth scopes it to the token's teacher;
// admin keys summarize across all teachers.
app.get('/api/v1/student/:studentId/summary', requireApiAccess, requireScope('results:read'), (req, res) => {
  const teacherIds = req.oauthTeacherId ? [req.oauthTeacherId] : listAllUserIds();
  const studentId = roster.normalizeStudentId(req.params.studentId);
  const { name, rows } = gradebook.gatherStudentResults(teacherIds, studentId);
  if (!rows.length && !name) return res.status(404).json({ error: 'No data for that student.' });
  const summary = gradebook.summarizeStudent(rows);
  res.json({
    student: { id: studentId, name: name || null },
    overall: summary.overall,
    bySubject: summary.bySubject,
    recent: rows.slice(0, 10),
  });
});

// Incremental results sync with pagination — all game results for this teacher.
// ?updated_since=<ISO>  &page=1  &limit=50
app.get('/api/v1/results', requireApiAccess, requireScope('results:read'), (req, res) => {
  const updatedSince = req.query.updated_since || null;
  const { page, limit, offset } = parsePagination(req.query);
  const teacherIds = req.oauthTeacherId ? [req.oauthTeacherId] : listAllUserIds();

  const all = [];
  for (const tid of teacherIds) {
    for (const g of games.listTeacherGames(tid, { includeDeleted: true })) {
      for (const r of games.getResults(g.id)) {
        if (updatedSince && r.at < updatedSince) continue;
        all.push({
          id: `${g.id}_${r.studentId}_${r.at}`,
          kind: 'game', gameId: g.id, rosterId: r.rosterId || g.rosterId || null, rosterIds: g.rosterIds || [],
          studentId: r.studentId,
          subject: g.subject, topic: g.topic,
          score: r.score, total: r.total,
          percentage: r.total > 0 ? Math.round((r.score / r.total) * 100) : 0,
          at: r.at, updatedAt: r.at,
        });
      }
    }
    // Assignments (worksheets / exit tickets / quizzes) carry marks too — fold
    // them into the same results feed so TeacherScope sees the full picture.
    for (const a of gradebook.assignmentResultRows(tid)) {
      if (updatedSince && a.at < updatedSince) continue;
      const stableId = a.type === 'assessment'
        ? `${a.assignmentId}_v${a.version || 1}_${a.studentId}`
        : `${a.assignmentId}_${a.studentId}_${a.at}`;
      all.push({ id: stableId, updatedAt: a.at, ...a });
    }
  }

  all.sort((a, b) => (b.at || '').localeCompare(a.at || ''));
  const total = all.length;
  res.json({
    results: all.slice(offset, offset + limit),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
});

// Legacy: all students across all teachers (admin key only — existing behaviour).
app.get('/api/v1/students', requireApiAccess, requireScope('rosters:read'), (req, res) => {
  const filterRosterId = req.query.rosterId || null;
  const teacherIds = req.oauthTeacherId ? [req.oauthTeacherId] : listAllUserIds();
  const out = [];

  for (const tid of teacherIds) {
    const rosters = filterRosterId
      ? [roster.getRoster(tid, filterRosterId)].filter(Boolean)
      : roster.listRosters(tid).map(r => roster.getRoster(tid, r.id)).filter(Boolean);
    if (!rosters.length) continue;

    const byStudent = new Map();
    const push = (studentId, row) => {
      const sid = roster.normalizeStudentId(studentId);
      if (!byStudent.has(sid)) byStudent.set(sid, []);
      byStudent.get(sid).push(row);
    };
    for (const g of games.listTeacherGames(tid, { includeDeleted: true })) {
      for (const result of games.getResults(g.id)) {
        push(result.studentId, { kind: 'game', topic: g.topic, subject: g.subject,
          score: result.score, total: result.total,
          percentage: result.total > 0 ? Math.round((result.score / result.total) * 100) : 0, at: result.at });
      }
    }
    for (const a of gradebook.assignmentResultRows(tid)) {
      push(a.studentId, { kind: 'assignment', type: a.type, topic: a.topic, subject: a.subject,
        score: a.score, total: a.total, percentage: a.percentage, at: a.at });
    }

    for (const r of rosters) {
      for (const s of r.students) {
        out.push({ id: s.id, name: s.name, rosterId: r.id, rosterName: r.name, teacherId: tid, results: byStudent.get(roster.normalizeStudentId(s.id)) || [] });
      }
    }
  }

  res.json({ students: out });
});

app.use((err, req, res, next) => {
  if (!(err instanceof multer.MulterError)) {
    observability.recordFailure('other', { requestId: req.requestId, operation: 'unhandled_request', error: err.message || err.name || 'Unknown error' });
    return res.status(500).json({ error: 'Something went wrong. Try again.', requestId: req.requestId });
  }
  const tooLarge = err.code === 'LIMIT_FILE_SIZE' || err.code === 'LIMIT_FILE_COUNT';
  observability.recordFailure('upload', { requestId: req.requestId, operation: 'multer', error: err.code });
  res.status(tooLarge ? 413 : 400).json({
    error: tooLarge ? (['/api/import/slides', '/api/game/from-pptx'].includes(req.path) ? 'Upload one PowerPoint (.pptx) file up to 150 MB. For larger presentations, compress pictures or remove embedded videos in a copy before uploading. Other lesson files must be under 15 MB.' : 'The upload is too large. Use fewer or smaller files.') : 'The upload could not be accepted.',
    uploadError: err.code,
  });
});

const httpServer = app.listen(PORT, () => console.log(`LessonCope running at http://localhost:${PORT}`));
tomatoTag.attach(httpServer);
fishQuestLive.attach(httpServer);
colonyQuestMultiplayer.attach(httpServer);
