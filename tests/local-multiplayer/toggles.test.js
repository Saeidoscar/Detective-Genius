/*
 * Detective Genius — settings switch suite.
 *
 * The sound and haptic switches in Settings were restyled into the
 * night/lamplight toggle (dg/controls.css). That is only safe while the
 * control keeps behaving like the checkbox the audio layer reads, so this
 * suite pins the behaviour rather than the pixels:
 *
 *   * both switches stay native checkboxes with their original ids;
 *   * tapping the row (the label) flips `.checked` and fires one event;
 *   * playSfx() still obeys the sound switch;
 *   * the choice is remembered across launches;
 *   * the Will checkbox is not dragged along for the ride.
 *
 * Run:  node toggles.test.js      (inside tests/local-multiplayer)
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

    const IDS = ['settingSfxToggle', 'settingHapticToggle'];

    await test('Settings: both switches are still native checkboxes', async () => {
        for (const id of IDS) {
            const info = json(`(() => {
                const el = document.getElementById('${id}');
                return el ? { tag: el.tagName, type: el.type, checked: el.checked } : null;
            })()`);
            assert.ok(info, `${id} must exist`);
            assert.strictEqual(info.tag, 'INPUT');
            assert.strictEqual(info.type, 'checkbox');
            assert.strictEqual(info.checked, true, `${id} defaults to on`);
        }
    });

    await test('Settings: each switch is labelled and drawn by the toggle component', async () => {
        for (const id of IDS) {
            const info = json(`(() => {
                const el = document.getElementById('${id}');
                const row = el.closest('.dg-setting-row');
                const track = el.parentElement.querySelector('.dg-switch__track');
                const knob = track ? track.querySelector('.dg-switch__knob') : null;
                return {
                    hasRow: !!row,
                    rowTag: row ? row.tagName : null,
                    labelFor: row ? row.getAttribute('for') : null,
                    hasTrack: !!track,
                    hasKnob: !!knob,
                    hasStars: !!(track && track.querySelector('.dg-switch__stars')),
                    rowText: row ? row.textContent.trim().length : 0
                };
            })()`);
            assert.ok(info.hasRow, `${id} sits in a .dg-setting-row`);
            assert.strictEqual(info.rowTag, 'LABEL', 'the row itself toggles the switch');
            assert.strictEqual(info.labelFor, id, 'the label points at its own input');
            assert.ok(info.hasTrack && info.hasKnob && info.hasStars, 'the switch is fully drawn');
            assert.ok(info.rowText > 0, 'the row keeps its translated label');
        }
    });

    await test('Settings: the component stylesheet is loaded after the base layers', async () => {
        const order = json(`[...document.querySelectorAll('link[rel="stylesheet"]')].map(l => l.getAttribute('href'))`);
        const idx = order.indexOf('dg/controls.css');
        assert.notStrictEqual(idx, -1, 'dg/controls.css is linked');
        assert.ok(idx > order.indexOf('dg/noir.css'), 'it loads after the control layer');
    });

    await test('Settings: tapping the row flips the switch and fires one change', async () => {
        for (const id of IDS) {
            const out = json(`(() => {
                const el = document.getElementById('${id}');
                const row = el.closest('.dg-setting-row');
                const before = el.checked;
                let changes = 0;
                const on = () => changes++;
                el.addEventListener('change', on);
                row.click();
                el.removeEventListener('change', on);
                return { before, after: el.checked, changes };
            })()`);
            assert.strictEqual(out.after, !out.before, `${id} flipped`);
            assert.strictEqual(out.changes, 1, 'exactly one change event per tap');
        }
    });

    await test('Settings: playSfx still obeys the sound switch', async () => {
        const out = json(`(() => {
            const realAudio = window.Audio;
            const created = [];
            window.Audio = function (src) { created.push(src); return new realAudio(src); };
            const toggle = document.getElementById('settingSfxToggle');
            const original = toggle.checked;

            toggle.checked = false;
            playSfx('probe_muted');

            toggle.checked = true;
            playSfx('probe_live');
            playSfx('probe_live');          // served from the SFX cache

            window.Audio = realAudio;
            toggle.checked = original;
            return { created, muted: created.filter(s => s.indexOf('probe_muted') !== -1).length };
        })()`);
        assert.strictEqual(out.muted, 0, 'a muted switch creates no audio');
        assert.strictEqual(out.created.filter(s => s.indexOf('probe_live') !== -1).length, 1, 'an enabled switch plays');
    });

    await test('Settings: the choice survives a relaunch', async () => {
        page(`
            document.getElementById('settingSfxToggle').checked = false;
            document.getElementById('settingSfxToggle').dispatchEvent(new Event('change', { bubbles: true }));
            document.getElementById('settingHapticToggle').checked = false;
            document.getElementById('settingHapticToggle').dispatchEvent(new Event('change', { bubbles: true }));
        `);
        assert.strictEqual(page("localStorage.getItem('dg_sfx_enabled')"), '0');
        assert.strictEqual(page("localStorage.getItem('dg_haptic_enabled')"), '0');

        // Simulate the next launch: markup back to `checked`, storage reloaded.
        page(`
            document.getElementById('settingSfxToggle').checked = true;
            document.getElementById('settingHapticToggle').checked = true;
            initSettingToggles();
        `);
        assert.strictEqual(page("document.getElementById('settingSfxToggle').checked"), false, 'sound stays off');
        assert.strictEqual(page("document.getElementById('settingHapticToggle').checked"), false, 'haptics stay off');

        // And back on again.
        page(`
            document.getElementById('settingSfxToggle').click();
            document.getElementById('settingHapticToggle').click();
        `);
        assert.strictEqual(page("localStorage.getItem('dg_sfx_enabled')"), '1');
        assert.strictEqual(page("localStorage.getItem('dg_haptic_enabled')"), '1');
    });

    await test('Settings: a restored choice is broadcast to listeners', async () => {
        const out = json(`(() => {
            localStorage.setItem('dg_sfx_enabled', '0');
            const t = document.getElementById('settingSfxToggle');
            t.checked = true;
            DG.audio.setEnabled(true);
            let changes = 0;
            t.addEventListener('change', () => changes++);
            initSettingToggles();
            const result = { checked: t.checked, changes, audio: DG.audio.state().enabled };
            localStorage.setItem('dg_sfx_enabled', '1');
            t.checked = true;
            initSettingToggles();
            DG.audio.setEnabled(true);
            return result;
        })()`);
        assert.strictEqual(out.checked, false, 'the stored choice wins over the default');
        assert.strictEqual(out.changes, 1, 'the restore is announced once');
        assert.strictEqual(out.audio, false, 'a controller that booted earlier catches up');
    });

    await test('Settings: an unknown stored value leaves the default alone', async () => {
        page(`
            localStorage.setItem('dg_sfx_enabled', 'maybe');
            document.getElementById('settingSfxToggle').checked = true;
            initSettingToggles();
        `);
        assert.strictEqual(page("document.getElementById('settingSfxToggle').checked"), true);
    });

    await test('Settings: one sound switch drives the master audio controller', async () => {
        const out = json(`(() => {
            const t = document.getElementById('settingSfxToggle');
            const range = document.getElementById('dgVolumeRange');
            const before = t.checked;
            t.click();
            const off = { checked: t.checked, audio: DG.audio.state().enabled, rangeDisabled: !!range && range.disabled };
            t.click();
            const on = { checked: t.checked, audio: DG.audio.state().enabled, rangeDisabled: !!range && range.disabled };
            return {
                before,
                off,
                on,
                hasPanel: !!document.getElementById('dgSoundPanel'),
                hasRange: !!range,
                duplicateSwitch: !!document.getElementById('dgSoundToggle')
            };
        })()`);
        assert.strictEqual(out.duplicateSwitch, false, 'settings must not carry a second sound switch');
        assert.strictEqual(out.hasPanel, true, 'the volume panel is mounted');
        assert.strictEqual(out.hasRange, true);
        assert.strictEqual(out.off.audio, false, 'master audio follows the switch off');
        assert.strictEqual(out.on.audio, true, 'master audio follows the switch on');
        assert.strictEqual(out.off.rangeDisabled, true, 'volume is inert while muted');
        assert.strictEqual(out.on.rangeDisabled, false);
    });

    await test('Settings: the Will checkbox is untouched by the restyle', async () => {
        const out = json(`(() => {
            const el = document.getElementById('willIsInferenceCheck');
            if (!el) return null;
            return { type: el.type, cls: el.className, inRow: !!el.closest('.dg-setting-row') };
        })()`);
        assert.ok(out, 'the Will control still exists');
        assert.strictEqual(out.type, 'checkbox');
        assert.strictEqual(out.cls, '', 'it was not swept into the new component');
        assert.strictEqual(out.inRow, false);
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
