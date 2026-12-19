/*
 * Detective Genius — local multiplayer engine regression suite.
 *
 * Covers the ten scenarios required by the player-context brief, plus the
 * pass-the-phone handoff gate, role privacy and the "no first-player
 * fallback" invariant.
 *
 * Run:  npm install && npm test      (inside tests/local-multiplayer)
 */

'use strict';

const assert = require('assert');
const { boot } = require('./harness');

const NAMES = ['Alpha', 'Bravo', 'Charlie', 'Delta'];

const results = [];

async function test(name, fn) {
    try {
        await fn();
        results.push({ ok: true, name });
    } catch (err) {
        results.push({ ok: false, name, err });
    }
}

(async () => {
    const app = await boot();
    const { page, json } = app;

    if (app.errors.length) {
        console.error('Boot errors:', app.errors);
        process.exitCode = 1;
    }

    page("setLanguage('en')");

    /* Capture outbound network calls so attribution can be asserted. */
    page(`
        window.__netLog = [];
        dgNetworkRequest = function (method, url, body) {
            window.__netLog.push({ method: method, url: url, body: body || null });
            return Promise.resolve({ status: 'ok' });
        };
    `);

    const setup = (opts) => { page(`__setupGame(${JSON.stringify(NAMES)}, ${JSON.stringify(opts || {})})`); };
    const snap = () => json('__snapshot()');
    const record = (id) => json(`__record(${JSON.stringify(id)})`);
    const switchTo = (id) => {
        const ok = page(`setActiveLocalViewing(${JSON.stringify(id)})`);
        assert.strictEqual(ok, true, `switch to ${id} should succeed`);
        return snap();
    };

    /* ------------------------------------------------------------------ */
    /* Test 0 — full local initialization through the real UI functions   */
    /* ------------------------------------------------------------------ */
    await test('Test 0: initialization assigns every player their own package', async () => {
        page(`
            stopRoomClock();
            isHostMode = true;
            myPlayerId = 'p1';
            currentRound = 1;
            originalPlayerCount = 4;
            jokerPlayerId = 'p4';
            jokerTarget = 3;
            eligibleEliminationCount = 0;
            jokerStatus = 'ACTIVE';
            countedEliminations = new Set();
            shownJokerModalPlayerIds = new Set();

            realPlayers = [
                { id:'p1', nickname:'Alpha',   avatar:'detective', isHost:true,  isReady:true, badgeId:'DET-1' },
                { id:'p2', nickname:'Bravo',   avatar:'owl',       isHost:false, isLocalFriend:true, isReady:true, badgeId:'DET-2' },
                { id:'p3', nickname:'Charlie', avatar:'fox',       isHost:false, isLocalFriend:true, isReady:true, badgeId:'DET-3' },
                { id:'p4', nickname:'Delta',   avatar:'cat',       isHost:false, isLocalFriend:true, isReady:true, badgeId:'DET-4' }
            ];
            serverGameState = {
                roomId: 'DG-T', phase: 'lobby', realPlayers: realPlayers,
                submittedQuestions: {}, submittedAnswers: {}, assignedQuestions: {},
                playerPackages: {}, playerSolutions: {}, chats: [], publishedWills: []
            };
            resetLocalPlayerStates();
            beginQuestionPhase();
        `);

        // Host authors their questions through the real submit path.
        page(`
            document.getElementById('qInput1').value = 'Q1-p1';
            document.getElementById('qInput2').value = 'Q2-p1';
            document.getElementById('qInput3').value = 'Q3-p1';
            submitQuestions();
        `);

        // Each local friend takes the device: confirm handoff, then submit.
        for (const id of ['p2', 'p3', 'p4']) {
            assert.strictEqual(
                page("document.getElementById('localHandoffModal').classList.contains('active')"), true,
                `handoff required before ${id} sees their form`
            );
            page('confirmHandoff()');
            page(`
                document.getElementById('localQInput1').value = 'Q1-${id}';
                document.getElementById('localQInput2').value = 'Q2-${id}';
                document.getElementById('localQInput3').value = 'Q3-${id}';
                submitLocalFriendQuestions();
            `);
        }

        // Answering phase: host answers, then each friend takes the device.
        page(`
            document.getElementById('ansInput1').value = 'A1-p1';
            document.getElementById('ansInput2').value = 'A2-p1';
            document.getElementById('ansInput3').value = 'A3-p1';
            submitAnswers();
        `);
        for (const id of ['p2', 'p3', 'p4']) {
            assert.strictEqual(
                page("document.getElementById('localHandoffModal').classList.contains('active')"), true,
                `handoff required before ${id} answers`
            );
            page('confirmHandoff()');
            page(`
                document.getElementById('localAnsInput1').value = 'A1-${id}';
                document.getElementById('localAnsInput2').value = 'A2-${id}';
                document.getElementById('localAnsInput3').value = 'A3-${id}';
                submitLocalFriendAnswers();
            `);
        }

        // Distribution completed for all four, keyed by stable id.
        const packages = json('serverGameState.playerPackages');
        assert.deepStrictEqual(Object.keys(packages).sort(), ['p1', 'p2', 'p3', 'p4']);
        const q1s = Object.values(packages).map(p => p.q1);
        assert.strictEqual(new Set(q1s).size, 4, 'no two players share a package');

        // Ring formula: with N=4, player 1's package is authored by player 3.
        assert.strictEqual(packages.p1.q1, 'Q1-p3');
        assert.strictEqual(packages.p2.q1, 'Q1-p4');

        // The board opened on the host's own context.
        assert.strictEqual(json('resolveActiveViewingPlayerId()'), 'p1');
        assert.strictEqual(json('getActiveLocalContext().evidencePackage.q1'), 'Q1-p3');

        // Only the Joker ever saw the role reveal.
        assert.deepStrictEqual(json('Array.from(shownJokerModalPlayerIds)'), ['p4']);

        // Every local player has an independent record ready to switch to.
        for (const id of ['p1', 'p2', 'p3', 'p4']) {
            assert.ok(json(`!!localPlayerStates[${JSON.stringify(id)}]`), `${id} has a record`);
        }
        assert.strictEqual(switchTo('p2').pkg.q1, 'Q1-p4');
        assert.strictEqual(switchTo('p1').pkg.q1, 'Q1-p3');
    });

    /* ------------------------------------------------------------------ */
    /* Test 1 — basic switching A → B → C → D → A                         */
    /* ------------------------------------------------------------------ */
    await test('Test 1: A→B→C→D→A shows each player\'s own context', async () => {
        setup();
        const ids = json('__playerIds()');
        assert.strictEqual(ids.length, 4);

        const pkgOf = (id) => json(`serverGameState.playerPackages[${JSON.stringify(id)}]`);
        const first = [];
        for (const id of [ids[0], ids[1], ids[2], ids[3], ids[0]]) {
            const s = switchTo(id);
            assert.strictEqual(s.activeId, id, 'active id must switch');
            assert.strictEqual(s.ok, true);
            assert.strictEqual(s.name, NAMES[ids.indexOf(id)]);
            assert.strictEqual(s.pkg.q1, pkgOf(id).q1, `package must belong to ${id}`);
            assert.ok(s.domPackageText.includes(pkgOf(id).q1), 'rendered package must match the active player');
            if (first.length === 0) first.push(s);
            else if (id === ids[0]) assert.deepStrictEqual(s, first[0], 'returning to A restores A exactly');
        }

        // No two players may share a package.
        const q1s = ids.map(id => pkgOf(id).q1);
        assert.strictEqual(new Set(q1s).size, 4, 'every package is distinct');
    });

    /* ------------------------------------------------------------------ */
    /* Test 2 — random order C → A → D → B → C                            */
    /* ------------------------------------------------------------------ */
    await test('Test 2: non-sequential switching leaves no stale data', async () => {
        setup();
        const ids = json('__playerIds()');
        const order = [ids[2], ids[0], ids[3], ids[1], ids[2]];
        const pkgOf = (id) => json(`serverGameState.playerPackages[${JSON.stringify(id)}]`);

        for (const id of order) {
            const s = switchTo(id);
            assert.strictEqual(s.activeId, id);
            assert.strictEqual(s.pkg.q1, pkgOf(id).q1);
            assert.ok(s.domPackageText.includes(pkgOf(id).q1));
            assert.ok(s.domNameLabel.includes(NAMES[ids.indexOf(id)]), 'active label names the same player');
        }
    });

    /* ------------------------------------------------------------------ */
    /* Test 3 — independent guessing                                       */
    /* ------------------------------------------------------------------ */
    await test('Test 3: guesses, histories and attempts are per player', async () => {
        setup();
        page("setActiveLocalViewing('p1')");
        page('__guess(1)');                       // Alpha solves mystery 1
        page("setActiveLocalViewing('p2')");
        page('__wrongGuess(1)');                  // Bravo burns one attempt

        const a1 = switchTo('p1');
        assert.strictEqual(a1.solved, 1, 'Alpha keeps the solved mystery');
        assert.strictEqual(a1.mistakes, 0, 'Alpha did not inherit Bravo\'s mistake');
        assert.strictEqual(a1.guesses, 1);

        const b1 = switchTo('p2');
        assert.strictEqual(b1.solved, 0, 'Bravo did not inherit Alpha\'s solve');
        assert.strictEqual(b1.mistakes, 1, 'Bravo keeps their own mistake');
        assert.strictEqual(b1.guesses, 1);

        const c1 = switchTo('p3');
        assert.strictEqual(c1.solved, 0, 'untouched player stays clean');
        assert.strictEqual(c1.mistakes, 0);
        assert.strictEqual(c1.guesses, 0);

        // Back and forth again: still isolated.
        assert.strictEqual(switchTo('p1').solved, 1);
        assert.strictEqual(switchTo('p2').mistakes, 1);

        const recA = record('p1');
        const recB = record('p2');
        assert.deepStrictEqual(recA.solved, [1]);
        assert.deepStrictEqual(recB.solved, []);
        assert.strictEqual(recA.guesses[0].ok, true);
        assert.strictEqual(recB.guesses[0].ok, false);

        // The broadcast must name the detective who guessed, not the host.
        const updates = json("window.__netLog.filter(c => c.body && c.body.type === 'DEDUCTION_UPDATE').map(c => c.body.playerId)");
        assert.ok(updates.includes('p1') && updates.includes('p2'), 'both detectives broadcast as themselves');
        assert.ok(updates.every(id => id === 'p1' || id === 'p2'), 'never attributed to a third party');
    });

    /* ------------------------------------------------------------------ */
    /* Test 4 — independent mystery progress                              */
    /* ------------------------------------------------------------------ */
    await test('Test 4: mystery progress never leaks between players', async () => {
        setup();
        page("setActiveLocalViewing('p1')");
        page('__guess(1)');
        page('__guess(2)');
        assert.strictEqual(switchTo('p1').solved, 2);

        for (const id of ['p2', 'p3', 'p4']) {
            const s = switchTo(id);
            assert.strictEqual(s.solved, 0, `${id} must not inherit Alpha's progress`);
            assert.deepStrictEqual(record(id).solved, []);
        }
        assert.strictEqual(switchTo('p1').solved, 2, 'Alpha\'s progress survives the round trip');
    });

    /* ------------------------------------------------------------------ */
    /* Test 5 — evidence isolation                                        */
    /* ------------------------------------------------------------------ */
    await test('Test 5: detectives can only resolve their own package', async () => {
        setup();
        const ids = json('__playerIds()');
        const own = {};
        for (const id of ids) {
            own[id] = json(`resolvePackageForPlayer(${JSON.stringify(id)})`);
            assert.ok(own[id], `${id} has a package`);
        }
        for (const a of ids) {
            for (const b of ids) {
                if (a === b) continue;
                assert.notStrictEqual(own[a].q1, own[b].q1, `${a} and ${b} must not share evidence`);
            }
        }

        // Active context is what the UI renders, and it never mixes packages.
        for (const id of ids) {
            const s = switchTo(id);
            assert.strictEqual(s.pkg.q1, own[id].q1);
        }
    });

    /* ------------------------------------------------------------------ */
    /* Test 6 — Joker evidence access                                     */
    /* ------------------------------------------------------------------ */
    await test('Test 6: Joker sees every package, labelled with its owner', async () => {
        setup({ jokerId: 'p4' });
        const ids = json('__playerIds()');

        switchTo('p4');
        const rows = json('buildJokerArchive()');
        assert.ok(Array.isArray(rows), 'Joker gets an archive');
        assert.strictEqual(rows.length, ids.length, 'no player is missing');

        const seenIds = rows.map(r => r.playerId).sort();
        assert.deepStrictEqual(seenIds, ids.slice().sort(), 'every player appears exactly once');

        const pkgIds = rows.map(r => r.packageId);
        assert.strictEqual(new Set(pkgIds).size, rows.length, 'packages are not duplicated');

        for (const row of rows) {
            const expected = json(`serverGameState.playerPackages[${JSON.stringify(row.playerId)}]`);
            assert.strictEqual(row.qa.length, 3, 'each package carries 3 Q&A pairs');
            assert.strictEqual(row.qa[0].q, expected.q1, 'content matches the owner\'s real package');
            assert.strictEqual(row.authorNickname, expected.authorNickname);
            assert.ok(row.nickname, 'owner identity is present');
        }

        page('openJokerDatabaseModal()');
        const modalOpen = page("document.getElementById('jokerDatabaseModal').classList.contains('active')");
        assert.strictEqual(modalOpen, true);
        const entries = json("Array.from(document.querySelectorAll('#jokerDatabaseContainer .joker-archive-entry')).map(el => el.getAttribute('data-player-id'))");
        assert.deepStrictEqual(entries.slice().sort(), ids.slice().sort());

        // The Joker knows they are the Joker; detectives get the accusation UI.
        const jokerSnap = snap();
        assert.strictEqual(jokerSnap.isJoker, true);
        assert.strictEqual(jokerSnap.jokerBanner, 'block');
        assert.strictEqual(jokerSnap.accuseBanner, 'none');

        page("closeJokerDatabaseModal()");
        const detectiveSnap = switchTo('p1');
        assert.strictEqual(detectiveSnap.isJoker, false);
        assert.strictEqual(detectiveSnap.jokerBanner, 'none');
        assert.strictEqual(detectiveSnap.accuseBanner, 'block');
    });

    /* ------------------------------------------------------------------ */
    /* Test 6b — detectives cannot reach the archive                      */
    /* ------------------------------------------------------------------ */
    await test('Test 6b: ordinary detectives cannot open the Joker archive', async () => {
        setup({ jokerId: 'p4' });
        switchTo('p1');

        assert.strictEqual(json('buildJokerArchive()'), null, 'archive builder refuses non-Jokers');

        page("document.getElementById('jokerDatabaseModal').classList.remove('active')");
        page('openJokerDatabaseModal()');
        const open = page("document.getElementById('jokerDatabaseModal').classList.contains('active')");
        assert.strictEqual(open, false, 'modal must not open for a detective');

        // Switching to a detective after the Joker used the archive hides it again.
        switchTo('p4');
        page('openJokerDatabaseModal()');
        switchTo('p2');
        assert.strictEqual(json('buildJokerArchive()'), null);
    });

    /* ------------------------------------------------------------------ */
    /* Test 7 — round persistence                                         */
    /* ------------------------------------------------------------------ */
    await test('Test 7: all three rounds preserve per-player state', async () => {
        setup();
        page("setActiveLocalViewing('p1')");
        page('__guess(1)');
        page('__guess(2)');

        page('startRound(2, Date.now())');
        assert.strictEqual(switchTo('p1').solved, 2, 'round change keeps Alpha\'s progress');
        assert.strictEqual(switchTo('p2').solved, 0);

        page("setActiveLocalViewing('p3')");
        page('__guess(1)');
        page('startRound(3, Date.now())');

        assert.strictEqual(switchTo('p1').solved, 2);
        assert.strictEqual(switchTo('p3').solved, 1);
        assert.strictEqual(switchTo('p2').solved, 0);
        assert.strictEqual(switchTo('p1').mistakes, 0);

        page('stopRoomClock()');
    });

    /* ------------------------------------------------------------------ */
    /* Test 8 — elimination                                               */
    /* ------------------------------------------------------------------ */
    await test('Test 8: elimination reveals the right package and spares others', async () => {
        setup({ jokerId: 'p4' });
        page("setActiveLocalViewing('p1')");
        page('__guess(1)');

        switchTo('p2');
        const bravoPkg = json("serverGameState.playerPackages['p2']");
        page("handlePlayerElimination('p2', 'THREE_MISTAKES')");
        page('skipPlayerWill()'); // dismiss the 45s Will prompt in the test

        assert.strictEqual(json("realPlayers.find(p => p.id === 'p2').isEliminated"), true);
        assert.strictEqual(switchTo('p2').isEliminated, true);

        const revealed = json('publiclyRevealedPackages');
        assert.strictEqual(revealed.length, 1);
        assert.strictEqual(revealed[0].eliminatedPlayerId, 'p2');
        assert.strictEqual(revealed[0].q1, bravoPkg.q1, 'revealed package is Bravo\'s, not the viewer\'s');
        assert.strictEqual(revealed[0].authorNickname, bravoPkg.authorNickname);

        // Other detectives are unaffected.
        assert.strictEqual(switchTo('p1').solved, 1, 'Alpha keeps their own progress');
        assert.strictEqual(switchTo('p1').isEliminated, false);
        assert.strictEqual(switchTo('p3').isEliminated, false);

        // The Joker is immune.
        page("handlePlayerElimination('p4', 'THREE_MISTAKES')");
        assert.strictEqual(json("realPlayers.find(p => p.id === 'p4').isEliminated"), false);

        // Joker access still works after an elimination.
        switchTo('p4');
        const rows = json('buildJokerArchive()');
        assert.ok(rows && rows.length === 4, 'Joker archive intact after elimination');
    });

    /* ------------------------------------------------------------------ */
    /* Test 9 — game restart                                              */
    /* ------------------------------------------------------------------ */
    await test('Test 9: a new game inherits nothing from the previous one', async () => {
        setup();
        page("setActiveLocalViewing('p1')");
        page('__guess(1)');
        page("setActiveLocalViewing('p2')");
        page('__wrongGuess(1)');

        assert.strictEqual(switchTo('p1').solved, 1);

        page('resetGame()');
        // Records are dropped; a single empty buffer may be recreated for the
        // device owner by the next render, which is not inherited state.
        assert.strictEqual(
            json('Object.values(localPlayerStates).every(st => st.mistakes === 0 && st.solvedMysteries.size === 0)'),
            true, 'records are dropped or empty'
        );
        assert.strictEqual(json("getSolvedCountForPlayer('p1')"), 0, 'previous solves are gone');
        assert.strictEqual(json('activeLocalViewingPlayerId'), null, 'no stale active id');
        assert.strictEqual(json('resolveActiveViewingPlayerId()'), 'p1', 'resolution falls back to this device\'s own detective, not index 0');
        assert.strictEqual(json('realPlayers.every(p => !p.rightGuesses && !p.wrongGuesses)'), true);

        setup();
        for (const id of ['p1', 'p2', 'p3', 'p4']) {
            const s = switchTo(id);
            assert.strictEqual(s.solved, 0, `${id} starts clean`);
            assert.strictEqual(s.mistakes, 0, `${id} starts with no mistakes`);
            assert.strictEqual(s.guesses, 0, `${id} has no inherited history`);
        }

        // Starting the question phase is equally clean.
        page("setActiveLocalViewing('p1')");
        page('__guess(1)');
        page('beginQuestionPhase()');
        // The current player's record is recreated as an empty live buffer;
        // what matters is that no progress from the previous match survives.
        assert.strictEqual(
            json('Object.values(localPlayerStates).every(st => st.mistakes === 0 && st.solvedMysteries.size === 0)'),
            true, 'beginQuestionPhase leaves no progress behind'
        );
        assert.strictEqual(json("getSolvedCountForPlayer('p1')"), 0, 'previous solves are gone');
        assert.strictEqual(json('realPlayers.length'), 4);
    });

    /* ------------------------------------------------------------------ */
    /* Test 10 — UI consistency across every screen element               */
    /* ------------------------------------------------------------------ */
    await test('Test 10: every dependent pane re-renders with the context', async () => {
        setup({ jokerId: 'p4' });
        page("setActiveLocalViewing('p1')");
        page('__guess(1)');
        page("setActiveLocalViewing('p2')");
        page('__wrongGuess(1)');

        const ids = json('__playerIds()');
        for (const id of ids) {
            const s = switchTo(id);
            const rec = record(id);
            assert.ok(s.domPackageText.includes(s.pkg.q1), 'package pane matches');
            assert.ok(s.domScore.startsWith(String(rec.solved.length)), 'score pane matches');
            assert.ok(s.domMistake.includes(String(rec.mistakes)), 'mistake pane matches');
            assert.ok(s.domNameLabel.includes(NAMES[ids.indexOf(id)]), 'identity label matches');

            for (let i = 1; i <= 4; i++) {
                const solved = rec.solved.includes(i);
                const cls = s.badges[i - 1] || '';
                assert.strictEqual(
                    cls.includes('badge-solved'), solved,
                    `badge ${i} for ${id} reflects that player only`
                );
            }
        }
    });

    /* ------------------------------------------------------------------ */
    /* Handoff / privacy gate                                             */
    /* ------------------------------------------------------------------ */
    await test('Handoff: private panels are sealed until the next player confirms', async () => {
        setup();
        page("setActiveLocalViewing('p1')");

        page("requestPlayerSwitch('p2')");
        assert.strictEqual(page("document.getElementById('localHandoffModal').classList.contains('active')"), true);
        assert.strictEqual(page("document.body.classList.contains('dg-privacy-sealed')"), true);
        assert.strictEqual(json('resolveActiveViewingPlayerId()'), 'p1', 'context does not change before confirmation');
        assert.ok(page("document.getElementById('handoffPlayerName').textContent").includes('Bravo'));

        page('cancelHandoff()');
        assert.strictEqual(page("document.getElementById('localHandoffModal').classList.contains('active')"), false);
        assert.strictEqual(page("document.body.classList.contains('dg-privacy-sealed')"), false);
        assert.strictEqual(json('resolveActiveViewingPlayerId()'), 'p1', 'cancel keeps the current player');

        page("requestPlayerSwitch('p2')");
        page('confirmHandoff()');
        assert.strictEqual(json('resolveActiveViewingPlayerId()'), 'p2');
        assert.strictEqual(page("document.getElementById('localHandoffModal').classList.contains('active')"), false);
        assert.strictEqual(page("document.body.classList.contains('dg-privacy-sealed')"), false);
        assert.strictEqual(json('__snapshot().pkg.q1'), json("serverGameState.playerPackages['p2'].q1"));
    });

    await test('No fallback: an unknown player id never resolves to index zero', async () => {
        setup();
        page(`
            window.__savedMyId = myPlayerId;
            window.__savedActive = activeLocalViewingPlayerId;
            myPlayerId = 'ghost-id';
            activeLocalViewingPlayerId = null;
        `);
        assert.strictEqual(json('getLocalPlayer()'), null, 'getLocalPlayer does not fall back');
        assert.strictEqual(json('getActiveLocalContext().ok'), false, 'context reports an error');
        assert.strictEqual(json('getActiveLocalContext().player'), null);
        assert.strictEqual(
            page("setActiveLocalViewing('also-ghost')"), false,
            'switching to an unknown id is refused'
        );

        page(`myPlayerId = window.__savedMyId; activeLocalViewingPlayerId = window.__savedActive;`);
        assert.strictEqual(json('getActiveLocalContext().ok'), true);
    });

    await test('Resume: per-player progress survives save and restore', async () => {
        setup();
        page("setActiveLocalViewing('p1')");
        page('__guess(1)');
        page("setActiveLocalViewing('p2')");
        page('__wrongGuess(1)');
        page('saveActiveCaseState("mystery-board")');

        const activeBefore = json('resolveActiveViewingPlayerId()');
        assert.strictEqual(activeBefore, 'p2');

        page(`
            resetLocalPlayerStates();
            realPlayers = [];
            resumeActiveCase();
        `);

        assert.strictEqual(json('resolveActiveViewingPlayerId()'), 'p2', 'the active player is restored, not p1');
        assert.strictEqual(switchTo('p1').solved, 1, 'Alpha\'s solve survived');
        assert.strictEqual(switchTo('p2').mistakes, 1, 'Bravo\'s mistake survived');

        // Legacy save (no per-player map) migrates to the device owner.
        page(`
            const raw = JSON.parse(localStorage.getItem('dg_active_case'));
            delete raw.localPlayerStates;
            delete raw.activeLocalViewingPlayerId;
            raw.mistakes = 2;
            raw.solvedMysteries = [1];
            localStorage.setItem('dg_active_case', JSON.stringify(raw));
            resetLocalPlayerStates();
            resumeActiveCase();
        `);
        assert.strictEqual(json('resolveActiveViewingPlayerId()'), 'p1', 'legacy saves resume as the device owner');
        assert.strictEqual(switchTo('p1').mistakes, 2);
        assert.strictEqual(switchTo('p1').solved, 1);
    });

    /* ------------------------------------------------------------------ */
    app.close();

    const failed = results.filter(r => !r.ok);
    for (const r of results) {
        console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}`);
        if (!r.ok) console.log(`      ${r.err.message}`);
    }
    console.log(`\n${results.length - failed.length}/${results.length} passed`);
    if (failed.length || app.errors.length) process.exitCode = 1;
})();
