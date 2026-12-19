/*
 * Harness for the Detective Genius local multiplayer engine.
 *
 * The shipped game is a single classic script inside
 * app/src/main/assets/www/index.html, so the suite boots that exact file in
 * jsdom — no copies, no re-implementations. The experience layer (dg/*.js) is
 * evaluated afterwards, in the same order the WebView loads it.
 *
 * Top-level `let` bindings in a classic script are not properties of window,
 * so the harness reaches engine state through indirect eval in the page's own
 * realm. Every helper returns JSON so values cross the realm boundary safely.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');

const WWW = path.resolve(__dirname, '..', '..', 'app', 'src', 'main', 'assets', 'www');
const DG_SCRIPTS = ['motion.js', 'audio.js', 'envelope.js', 'dossier.js', 'experience.js'];

async function boot() {
    let html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');

    // Detach the dg bundle; it is evaluated by hand once the DOM is ready so
    // ordering matches the WebView instead of racing resource loading.
    html = html.replace(/<script src="dg\/[^"]+"><\/script>/g, '');

    const errors = [];
    const virtualConsole = new VirtualConsole();
    virtualConsole.on('jsdomError', (e) => {
        if (!/Not implemented/i.test(e.message)) errors.push(e.message);
    });

    const dom = new JSDOM(html, {
        runScripts: 'dangerously',
        url: 'http://localhost/',
        pretendToBeVisual: true,
        virtualConsole,
        beforeParse(win) {
            // A shared device has no network peer in these tests.
            win.fetch = () => Promise.reject(new Error('offline test harness'));
            win.HTMLMediaElement.prototype.play = () => Promise.resolve();
            win.HTMLMediaElement.prototype.pause = () => {};
            win.HTMLMediaElement.prototype.load = () => {};
            if (!win.matchMedia) {
                win.matchMedia = (query) => ({
                    matches: false, media: query, onchange: null,
                    addListener() {}, removeListener() {},
                    addEventListener() {}, removeEventListener() {}, dispatchEvent() { return false; }
                });
            }
            if (!win.requestAnimationFrame) {
                win.requestAnimationFrame = (cb) => win.setTimeout(() => cb(Date.now()), 16);
                win.cancelAnimationFrame = (id) => win.clearTimeout(id);
            }
        }
    });

    const win = dom.window;
    await new Promise((resolve) => {
        if (win.document.readyState === 'complete') return resolve();
        win.addEventListener('load', resolve, { once: true });
        win.setTimeout(resolve, 1500);
    });

    for (const file of DG_SCRIPTS) {
        const code = fs.readFileSync(path.join(WWW, 'dg', file), 'utf8');
        try {
            win.eval(code);
        } catch (err) {
            errors.push(`dg/${file}: ${err.message}`);
        }
    }

    const page = (expr) => win.eval(expr);
    const json = (expr) => JSON.parse(page(`JSON.stringify(${expr})`));

    installGameHelpers(win, page);

    return { dom, win, page, json, errors, close: () => dom.window.close() };
}

function installGameHelpers(win, page) {
    /* Build a deterministic four-player shared-device match.
       Distribution runs through the real host code path
       (checkAndProceedToMysteryBoard), not a hand-built fixture. */
    page(`
    function __setupGame(names, options) {
        const opts = options || {};
        isHostMode = true;
        myPlayerId = 'p1';
        originalPlayerCount = names.length;
        currentRound = 1;
        currentRoundNumber = 1;

        realPlayers = names.map((name, i) => ({
            id: 'p' + (i + 1),
            nickname: name,
            avatar: AVATARS[i % AVATARS.length].id,
            isHost: i === 0,
            isLocalFriend: i > 0,
            isReady: true,
            badgeId: 'DET-20' + (i + 1),
            isEliminated: false
        }));

        jokerPlayerId = opts.jokerId || 'p4';
        jokerTarget = Math.ceil((2 * realPlayers.length) / 3);
        eligibleEliminationCount = 0;
        jokerStatus = 'ACTIVE';
        countedEliminations = new Set();
        publishedWills = [];
        publiclyRevealedPackages = [];

        serverGameState = {
            roomId: currentRoomId,
            phase: 'answering',
            realPlayers: realPlayers,
            submittedQuestions: {},
            submittedAnswers: {},
            assignedQuestions: {},
            playerPackages: {},
            playerSolutions: {},
            chats: [],
            publishedWills: [],
            jokerPlayerId: jokerPlayerId,
            jokerTarget: jokerTarget
        };
        realPlayers.forEach(p => {
            serverGameState.submittedQuestions[p.id] = ['Q1-' + p.id, 'Q2-' + p.id, 'Q3-' + p.id];
            serverGameState.submittedAnswers[p.id] = ['A1-' + p.id, 'A2-' + p.id, 'A3-' + p.id];
        });

        resetLocalPlayerStates();
        myAnswers = ['a1', 'a2', 'a3'];
        checkAndProceedToMysteryBoard();   // real distribution + board setup
        return true;
    }

    function __snapshot() {
        const ctx = getActiveLocalContext();
        const pkg = ctx.evidencePackage || {};
        const badges = [1, 2, 3, 4].map(i => {
            const el = document.getElementById('badge-q' + i);
            return el ? el.className : null;
        });
        return {
            ok: ctx.ok,
            activeId: ctx.playerId,
            name: ctx.player ? ctx.player.nickname : null,
            isJoker: ctx.isJoker,
            isEliminated: ctx.isEliminated,
            solved: ctx.solvedCount,
            mistakes: ctx.mistakes,
            maxMistakes: ctx.maxMistakes,
            guesses: ctx.guesses.length,
            pkg: {
                q1: pkg.q1 || '', a1: pkg.a1 || '',
                authorId: pkg.authorId || '', answererId: pkg.answererId || ''
            },
            domPackageText: (document.getElementById('pvSinglePackageContent') || {}).textContent || '',
            domScore: (document.getElementById('mbScoreValue') || {}).textContent || '',
            domMistake: (document.getElementById('mbMistakeText') || {}).textContent || '',
            domNameLabel: (document.getElementById('localMysteryActiveLabel') || {}).textContent || '',
            jokerBanner: (document.getElementById('jokerDossierBanner') || { style: {} }).style.display,
            accuseBanner: (document.getElementById('secretJokerAccuseBanner') || { style: {} }).style.display,
            badges: badges
        };
    }

    /* Play a real guess: open the deduction modal for the active player,
       pick a suspect, confirm. */
    function __guess(challengeNum, suspectId) {
        const ctx = getActiveLocalContext();
        if (!ctx.ok) throw new Error('cannot guess without a context');
        const chosen = suspectId || ctx.correctSuspects[challengeNum];
        openDeductionModal(challengeNum);
        modalSelectedSuspect = chosen;
        confirmDeduction();
        return true;
    }

    /* Wrong guess: pick a suspect id that the solution never uses. */
    function __wrongGuess(challengeNum) {
        return __guess(challengeNum, 'p_nobody');
    }

    function __record(playerId) {
        captureActivePlayerState();
        const st = localPlayerStates[playerId];
        if (!st) return null;
        return {
            playerId: playerId,
            mistakes: st.mistakes,
            maxMistakes: st.maxMistakes,
            solved: Array.from(st.solvedMysteries),
            guesses: st.guessLog.map(g => ({ n: g.challengeNum, ok: g.isCorrect, who: g.suspectId })),
            pkgQ1: st.package ? st.package.q1 : null
        };
    }

    function __playerIds() {
        return realPlayers.map(p => p.id);
    }
    `);
}

module.exports = { boot };
