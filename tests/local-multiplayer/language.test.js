/*
 * Detective Genius — language consistency suite.
 *
 * The interface must speak exactly one language at a time. This suite pins
 * that as a property rather than a spot check:
 *
 *   * the dictionary has the same keys in both languages, none empty;
 *   * every data-i18n / data-i18n-placeholder key used in the markup exists;
 *   * after setLanguage('en') no Persian character survives anywhere;
 *   * after setLanguage('fa') no Latin word survives outside a short
 *     allowlist of codes and platform terms (DET-8492, DG-4829, IP, VPN…);
 *   * script-built panels (radar, store, lobby, board) follow the switch;
 *   * the visual layer rebuilds its own panels when told the language moved.
 *
 * Run:  node language.test.js      (inside tests/local-multiplayer)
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

/* Codes, ids and platform terms that legitimately stay Latin/Persian. */
const ALLOWED_LATIN = [
    /DET-[\dX]+/g, /DG-\d+/g, /DG-REC-[\w-]+/g, /EN \/ FA/g, /\bEN\b/g, /\bFA\b/g,
    /\bIP\b/g, /\bVPN\b/g, /\bJSON\b/g, /UDP 8889/g, /\bHotspot\b/g,
    /Portable Hotspot/g, /\bUnlimited\b/g, /\bAdvanced\b/g, /\bAP\b/g,
    /Client Isolation/g, /ceil/g, /\bN\b/g, /Poco M5s/g, /\bSamsung\b/g,
    /Room ID/g, /Detective Genius/g, /v2\.0\.0/g, /DET-XXXX/g
];

/* Text that is data, not copy: badge ids, room ids, the recovery code. */
const ALLOWED_PERSIAN = [
    'کارآگاه' // a player may legitimately type a Persian nickname
];

const PERSIAN = /[\u0600-\u06FF]/;
const LATIN_WORD = /[A-Za-z]{2,}/;

function scan(win, { lang }) {
    const doc = win.document;
    const out = [];
    const walker = doc.createTreeWalker(doc.body, 4 /* SHOW_TEXT */);
    let node;
    while ((node = walker.nextNode())) {
        const text = node.textContent.trim();
        if (!text) continue;
        const parent = node.parentElement;
        if (!parent) continue;
        if (parent.closest('script, style, option')) continue;
        if (lang === 'en') {
            if (PERSIAN.test(text) && !ALLOWED_PERSIAN.some(a => text === a)) {
                out.push({ lang, text: text.slice(0, 80) });
            }
        } else {
            let stripped = text;
            ALLOWED_LATIN.forEach(re => { stripped = stripped.replace(re, ' '); });
            if (LATIN_WORD.test(stripped)) out.push({ lang, text: text.slice(0, 80) });
        }
    }
    /* Seeded field values are text as well (the pre-filled room name, the
       guest nickname) and are invisible to a text-node walk. */
    doc.querySelectorAll('input[type="text"], input[type="password"], input:not([type]), textarea').forEach(el => {
        const value = (el.value || '').trim();
        if (!value) return;
        if (lang === 'en' && PERSIAN.test(value)) out.push({ lang, text: `[value] ${value.slice(0, 60)}` });
        if (lang === 'fa') {
            let stripped = value;
            ALLOWED_LATIN.forEach(re => { stripped = stripped.replace(re, ' '); });
            if (LATIN_WORD.test(stripped)) out.push({ lang, text: `[value] ${value.slice(0, 60)}` });
        }
    });

    return out;
}

function report(rows) {
    return rows.map(r => `«${r.text}»`).join(' · ');
}

(async () => {
    const app = await boot();
    const { page, json, win } = app;

    win.console.error = (...args) => consoleErrors.push(args.map(String).join(' '));
    win.console.warn = (...args) => consoleErrors.push('WARN ' + args.map(String).join(' '));

    await test('Dictionary: both languages carry the same keys, none empty', async () => {
        const info = json(`(() => {
            const fa = Object.keys(i18n.fa), en = Object.keys(i18n.en);
            const empty = fa.filter(k => !i18n.fa[k] || !String(i18n.fa[k]).trim() ||
                                         !i18n.en[k] || !String(i18n.en[k]).trim());
            return {
                fa: fa.length, en: en.length,
                missingEn: fa.filter(k => !en.includes(k)),
                missingFa: en.filter(k => !fa.includes(k)),
                empty
            };
        })()`);
        assert.deepStrictEqual(info.missingEn, [], 'keys present in fa but not en');
        assert.deepStrictEqual(info.missingFa, [], 'keys present in en but not fa');
        assert.deepStrictEqual(info.empty, [], 'keys with an empty translation');
        assert.ok(info.fa > 500, `expected a full dictionary, found ${info.fa}`);
    });

    await test('Dictionary: every key the markup asks for exists', async () => {
        const missing = json(`(() => {
            const keys = new Set();
            document.querySelectorAll('[data-i18n]').forEach(el => keys.add(el.getAttribute('data-i18n')));
            document.querySelectorAll('[data-i18n-placeholder]').forEach(el => keys.add(el.getAttribute('data-i18n-placeholder')));
            return [...keys].filter(k => !i18n.fa[k] || !i18n.en[k]);
        })()`);
        assert.deepStrictEqual(missing, [], 'markup references keys that do not exist');
    });

    await test('English mode: no Persian text survives on any screen', async () => {
        page("setLanguage('en')");
        const stray = json(`(() => {
            const screens = [...document.querySelectorAll('.screen')].map(s => s.id.replace('screen-',''));
            const out = [];
            screens.forEach(name => { try { goToScreen(name); } catch (e) {} });
            return window.__langScan ? window.__langScan('en') : null;
        })()`);
        // Scan from Node so the DOM walker logic lives in one place.
        const rows = scan(win, { lang: 'en' });
        assert.deepStrictEqual(rows.map(r => r.text), [], `Persian left in English mode: ${report(rows)}`);
        assert.strictEqual(stray, null);
    });

    await test('English mode: hidden modals are translated too', async () => {
        const rows = [];
        const modals = ['localHandoffModal', 'createRoomModal', 'roomPasswordModal', 'jokerAccusationModal',
            'goldenEnvelopeModal', 'jokerWarningModal', 'collectivePenaltyModal', 'revealedEvidenceModal',
            'jokerDatabaseModal', 'deductionModal', 'roundTransitionModal', 'networkFaqModal'];
        for (const id of modals) {
            page(`(() => { const el = document.getElementById('${id}'); if (el) { document.querySelectorAll('[data-i18n]').forEach(x => {}); } })()`);
            const found = json(`(() => {
                const doc = document.getElementById('${id}');
                if (!doc) return [];
                const out = [];
                const w = document.createTreeWalker(doc, 4);
                let n;
                while ((n = w.nextNode())) {
                    const t = n.textContent.trim();
                    if (!t || n.parentElement.closest('script,style')) continue;
                    if (/[\\u0600-\\u06FF]/.test(t)) out.push(t.slice(0, 70));
                }
                return out;
            })()`);
            found.forEach(t => rows.push({ text: t }));
        }
        assert.deepStrictEqual(rows.map(r => r.text), [], `Persian left in English modals: ${report(rows)}`);
    });

    await test('Persian mode: no Latin word survives outside the allowlist', async () => {
        page("setLanguage('fa')");
        const rows = scan(win, { lang: 'fa' });
        assert.deepStrictEqual(rows.map(r => r.text), [], `Latin left in Persian mode: ${report(rows)}`);
    });

    await test('Placeholders follow the language', async () => {
        const out = json(`(() => {
            setLanguage('en');
            const en = document.getElementById('chatInput').placeholder;
            setLanguage('fa');
            const fa = document.getElementById('chatInput').placeholder;
            return { en, fa };
        })()`);
        assert.ok(/[A-Za-z]/.test(out.en), `English placeholder expected, got «${out.en}»`);
        assert.ok(/[\u0600-\u06FF]/.test(out.fa), `Persian placeholder expected, got «${out.fa}»`);
        assert.notStrictEqual(out.en, out.fa);
    });

    await test('Script-built panels follow the switch', async () => {
        const out = json(`(() => {
            const check = (fn) => { try { fn(); } catch (e) { return 'threw: ' + e.message; } return null; };
            setLanguage('en');
            const errs = [];
            const rad = check(renderDiscoveredRooms); if (rad) errs.push('radar ' + rad);
            const store = check(() => renderV2StoreCatalog()); if (store) errs.push('store ' + store);
            const lobby = check(updateLobbyDisplays); if (lobby) errs.push('lobby ' + lobby);
            const board = check(() => { updateScoreboardDisplay(); updateMistakesDisplay(); }); if (board) errs.push('board ' + board);

            const suspects = [
                document.getElementById('radarStatusTitle'),
                document.getElementById('radarDiscoveredRoomsList'),
                document.getElementById('v2StoreCatalogGrid'),
                document.getElementById('lobbyRoomNameDisplay'),
                document.getElementById('mbScoreValue')
            ].filter(Boolean).map(el => el.textContent);

            setLanguage('fa');
            return { errs, suspects };
        })()`);
        assert.deepStrictEqual(out.errs, [], 'a renderer failed while switching language');
        const persian = out.suspects.filter(t => PERSIAN.test(t));
        assert.deepStrictEqual(persian, [], `script-built panels kept Persian in English mode: ${persian.join(' · ')}`);
    });

    await test('Store descriptions are translated, not the item name repeated', async () => {
        const out = json(`(() => {
            setLanguage('en');
            renderV2StoreCatalog();
            const grid = document.getElementById('v2StoreCatalogGrid');
            const first = grid && grid.querySelector('.v2-store-item');
            if (!first) return null;
            const name = first.querySelector('b').textContent.trim();
            const desc = first.querySelector('p').textContent.trim();
            setLanguage('fa');
            return { name, desc };
        })()`);
        assert.ok(out, 'the store grid rendered');
        assert.notStrictEqual(out.name, out.desc, 'the description must not be a copy of the name');
    });

    await test('The visual layer rebuilds its own panels on a language change', async () => {
        const out = json(`(() => {
            setLanguage('en');
            const panel = document.getElementById('dgSoundPanel');
            const before = panel ? panel.textContent : null;
            setLanguage('fa');   // fires dg:language
            const after = document.getElementById('dgSoundPanel');
            return { had: !!panel, after: after ? after.textContent : null, before };
        })()`);
        assert.ok(out.had, 'the sound panel exists after boot');
        assert.ok(out.after !== null, 'the panel survives the rebuild');
        assert.notStrictEqual(out.after, out.before, 'the panel text must change with the language');
        assert.ok(/[\u0600-\u06FF]/.test(out.after), 'Persian panel expected after switching back');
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
