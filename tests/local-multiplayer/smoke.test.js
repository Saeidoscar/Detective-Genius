/*
 * Detective Genius — application smoke suite.
 *
 * Guards the parts of the app the local-multiplayer repair touches
 * indirectly: boot, navigation, localisation, chat, the scenario replay,
 * the badge renderer and the shared-device handoff during question and
 * answer turns.
 *
 * Run:  node smoke.test.js      (inside tests/local-multiplayer)
 */

'use strict';

const assert = require('assert');
const { boot } = require('./harness');

const results = [];
const consoleErrors = [];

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
    const { page, json, win } = app;

    win.console.error = (...args) => consoleErrors.push(args.map(String).join(' '));
    win.console.warn = (...args) => consoleErrors.push('WARN ' + args.map(String).join(' '));

    page("setLanguage('en')");
    page(`
        window.__netLog = [];
        dgNetworkRequest = function (method, url, body) {
            window.__netLog.push({ method, url, body: body || null });
            return Promise.resolve({ status: 'ok' });
        };
    `);

    await test('Boot: every screen renders and the experience layer mounts', async () => {
        assert.strictEqual(json('document.querySelectorAll(".screen").length'), 15);
        assert.strictEqual(json("typeof DG.motion"), 'object');
        assert.strictEqual(json("typeof DG.dossier"), 'object');
        assert.strictEqual(json("typeof DG.envelope"), 'object');
        assert.strictEqual(json("typeof DG_GAME_INFO"), 'function');
    });

    await test('Navigation: each screen can be activated', async () => {
        const screens = [
            'home', 'join-room', 'create-room', 'lobby', 'question-creation',
            'answering', 'distribution', 'mystery-board', 'package-viewer',
            'chat', 'elimination', 'victory', 'store', 'profile', 'settings'
        ];
        for (const name of screens) {
            const exists = json(`!!document.getElementById('screen-${name}')`);
            if (!exists) continue;
            page(`goToScreen('${name}')`);
            const active = page("(document.querySelector('.screen.active') || {}).id");
            assert.strictEqual(active, `screen-${name}`, `${name} becomes active`);
        }
        page("goToScreen('home')");
    });

    await test('Localisation: toggling language keeps the page stable', async () => {
        const before = page("document.documentElement.getAttribute('lang')");
        page("setLanguage('fa')");
        page("setLanguage('en')");
        assert.strictEqual(json("typeof currentLang"), 'string');
        assert.strictEqual(json("document.querySelectorAll('.screen').length"), 15);
        assert.ok(before !== undefined);
    });

    await test('Chat: sending a message stores it', async () => {
        page(`
            document.getElementById('chatInput').value = 'smoke-test-message';
            sendChat();
        `);
        const texts = json('groupChatMessages.map(m => m.text)');
        assert.ok(texts.includes('smoke-test-message'));
    });

    await test('Chat: untrusted timestamp renders as text, not markup', async () => {
        const hostileTime = '<img src=x onerror="window.__chatInjected=true">';
        page(`
            window.__chatInjected = false;
            activeChatTab = 0;
            groupChatMessages = [{
                isMe: false,
                sender: '<script>window.__chatInjected=true</script>',
                text: '<img src=x onerror="window.__chatInjected=true">',
                time: ${JSON.stringify(hostileTime)}
            }];
            renderChatMessages();
        `);
        assert.strictEqual(json("document.querySelector('#chatMessageList img, #chatMessageList script')"), null);
        assert.strictEqual(json("document.querySelector('#chatMessageList .chat-time').textContent"), hostileTime);
        assert.strictEqual(json("window.__chatInjected"), false);
    });

    await test('Scenario replay: perspective player resolves and solves stay 1-based', async () => {
        page("loadMatchScenario('scenario_1_detective_win')");
        assert.strictEqual(json('resolveActiveViewingPlayerId()'), 'p1');
        const solved = json('Array.from(solvedMysteries)');
        assert.ok(solved.every(n => n >= 1 && n <= 4), `solved ids are 1..4, got ${solved}`);
    });

    await test('Badge renderer: ids 1..4 all render as solved', async () => {
        page(`
            solvedMysteries = new Set([1, 2, 3, 4]);
            renderSolvedBadges();
        `);
        const classes = json("[1,2,3,4].map(i => document.getElementById('badge-q'+i).className)");
        assert.deepStrictEqual(classes, Array(4).fill('badge badge-solved'));
    });

    await test('Roster: ids stay unique when a friend leaves and another joins', async () => {
        page(`__setupGame(['Alpha','Bravo','Charlie','Delta'], {jokerId:'p4'})`);
        page('removeFriendFromLobby(1)');
        page(`
            document.getElementById('addFriendNameInput').value = 'Echo';
            addFriendToLobby();
        `);
        const ids = json('realPlayers.map(p => p.id)');
        assert.strictEqual(new Set(ids).size, ids.length, `ids must be unique: ${ids}`);
        assert.strictEqual(ids.length, 4);
    });

    await test('Handoff gate: question turn is not revealed before the next player confirms', async () => {
        page(`__setupGame(['Alpha','Bravo','Charlie','Delta'], {jokerId:'p4'})`);
        page(`
            localFriendQcIndex = 0;
            confirmedDeviceHolderId = null;
            isHostMode = true;
            showLocalFriendQcScreen();
        `);
        const gated = page("document.getElementById('localHandoffModal').classList.contains('active')");
        assert.strictEqual(gated, true, 'handoff overlay appears');
        const hidden = page("document.getElementById('localFriendsQcSection').style.display");
        assert.notStrictEqual(hidden, 'flex', 'the friend form is not shown yet');

        const activeBefore = json('resolveActiveViewingPlayerId()');
        page('confirmHandoff()');
        assert.strictEqual(page("document.getElementById('localHandoffModal').classList.contains('active')"), false);
        assert.strictEqual(page("document.body.classList.contains('dg-privacy-sealed')"), false);
        assert.strictEqual(page("document.getElementById('localFriendsQcSection').style.display"), 'flex', 'form appears after confirmation');
        assert.strictEqual(json('resolveActiveViewingPlayerId()'), activeBefore, 'a reveal handoff does not switch the board context');
    });

    await test('Handoff gate: answering turn behaves the same way', async () => {
        page(`
            localFriendAnsIndex = 0;
            confirmedDeviceHolderId = null;
            showLocalFriendAnsScreen();
        `);
        assert.strictEqual(page("document.getElementById('localHandoffModal').classList.contains('active')"), true);
        page('confirmHandoff()');
        assert.strictEqual(page("document.getElementById('localFriendsAnsSection').style.display"), 'flex');
    });

    await test('No runtime errors were logged during the suite', async () => {
        const real = consoleErrors.filter(m => !/Not implemented/i.test(m));
        assert.deepStrictEqual(real, [], `unexpected console output: ${real.join(' | ')}`);
    });

    app.close();

    const failed = results.filter(r => !r.ok);
    for (const r of results) {
        console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}`);
        if (!r.ok) console.log(`      ${r.err.message}`);
    }
    console.log(`\n${results.length - failed.length}/${results.length} passed`);
    if (failed.length || app.errors.length) process.exitCode = 1;
})();
