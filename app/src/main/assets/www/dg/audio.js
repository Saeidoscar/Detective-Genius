/* =====================================================================
   DETECTIVE GENIUS — AUDIO CONTROLLER
   ---------------------------------------------------------------------
   Wraps the game's existing WAV library (audio/*.wav — already bundled
   in the APK) with the behaviour the experience needs:

     * one authoritative enable/volume state, persisted;
     * overlapping-playback protection (a burst of taps cannot create a
       wall of sound);
     * automatic release of decoded audio when the app is backgrounded
       or a case ends, so nothing keeps playing after leaving a game;
     * graceful, silent failure where audio is unavailable.

   The legacy playSfx() in index.html keeps working unchanged — this
   controller is additive and defers to the same settings toggles.
   ===================================================================== */
(function (global) {
    'use strict';

    var DG = global.DG = global.DG || {};

    var STORAGE_KEY = 'dg_audio_prefs_v1';

    /* The sounds that ship in the APK. Anything not listed falls back to
       attempting audio/<name>.wav, which is how legacy callers behave. */
    var KNOWN = {
        card_deal:      { volume: 0.55, minGap: 120 },
        click:          { volume: 0.32, minGap: 60 },
        clue_solve:     { volume: 0.60, minGap: 250 },
        envelope_rip:   { volume: 0.60, minGap: 350 },
        mistake_buzz:   { volume: 0.50, minGap: 400 },
        victory_fanfare:{ volume: 0.62, minGap: 1200 }
    };

    var prefs = {
        enabled: true,
        volume: 1.0,
        haptics: true
    };

    var pool = {};          /* name -> { audio, lastPlayed } */
    var active = [];        /* currently playing, for teardown */

    function loadPrefs() {
        try {
            var raw = global.localStorage && global.localStorage.getItem(STORAGE_KEY);
            if (raw) {
                var parsed = JSON.parse(raw);
                if (typeof parsed.enabled === 'boolean') prefs.enabled = parsed.enabled;
                if (typeof parsed.volume === 'number') prefs.volume = Math.max(0, Math.min(1, parsed.volume));
                if (typeof parsed.haptics === 'boolean') prefs.haptics = parsed.haptics;
            }
        } catch (_) {}
    }

    function savePrefs() {
        try {
            if (global.localStorage) {
                global.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
            }
        } catch (_) {}
    }

    /* The legacy settings screen owns its own toggles; if the user has
       turned sound off there, that is authoritative too. */
    function legacyAllowsSound() {
        try {
            var toggle = document.getElementById('settingSfxToggle');
            if (toggle && toggle.checked === false) return false;
        } catch (_) {}
        return true;
    }

    function enabled() {
        return prefs.enabled && legacyAllowsSound();
    }

    function getAudio(name) {
        var entry = pool[name];
        if (entry) return entry;

        var Ctor = global.Audio;
        if (typeof Ctor !== 'function') return null;

        try {
            var audio = new Ctor('audio/' + name + '.wav');
            audio.preload = 'auto';
            var spec = KNOWN[name] || {};
            audio.volume = Math.max(0, Math.min(1, (spec.volume != null ? spec.volume : 0.5) * prefs.volume));
            entry = { audio: audio, lastPlayed: 0, spec: spec };
            pool[name] = entry;
            return entry;
        } catch (_) {
            return null;
        }
    }

    /*
     * play(name) — fire a one-shot effect.
     * Returns true when audio was actually started.
     */
    function play(name) {
        if (!name || !enabled()) return false;

        var entry = getAudio(name);
        if (!entry) return false;

        var now = Date.now();
        var gap = entry.spec && entry.spec.minGap != null ? entry.spec.minGap : 80;
        if (now - entry.lastPlayed < gap) return false;   /* debounce bursts */
        entry.lastPlayed = now;

        try {
            entry.audio.currentTime = 0;
            entry.audio.volume = Math.max(0, Math.min(1,
                ((entry.spec && entry.spec.volume != null ? entry.spec.volume : 0.5) * prefs.volume)));
            var promise = entry.audio.play();
            if (promise && typeof promise.catch === 'function') promise.catch(function () {});
            return true;
        } catch (_) {
            return false;
        }
    }

    /* --- Haptics: bridge first, then the web API --- */
    function haptic(durationMs) {
        if (!prefs.haptics) return;
        var ms = typeof durationMs === 'number' ? durationMs : 20;
        try {
            if (global.DetectiveNative && typeof global.DetectiveNative.vibrate === 'function') {
                global.DetectiveNative.vibrate(ms);
                return;
            }
        } catch (_) {}
        try {
            if (navigator.vibrate) navigator.vibrate(ms);
        } catch (_) {}
    }

    /* --- Lifecycle: never keep playing after leaving --- */
    function stopAll() {
        active.forEach(function (audio) {
            try { audio.pause(); audio.currentTime = 0; } catch (_) {}
        });
        active = [];
        Object.keys(pool).forEach(function (key) {
            try { pool[key].audio.pause(); } catch (_) {}
        });
    }

    function releaseAll() {
        stopAll();
        Object.keys(pool).forEach(function (key) {
            try {
                var a = pool[key].audio;
                a.removeAttribute('src');
                if (typeof a.load === 'function') a.load();
            } catch (_) {}
        });
        pool = {};
    }

    function onHide() {
        /* Pages are frozen in the background on Android; pausing here is
           what prevents a sound from resuming out of context later. */
        try { stopAll(); } catch (_) {}
    }

    function onShow() {
        /* Nothing to resume: effects are one-shot by design. Music, if it
           is ever added, would restore here. */
    }

    /* --- Settings API --- */
    function setEnabled(value) {
        prefs.enabled = !!value;
        if (!prefs.enabled) stopAll();
        savePrefs();
        return prefs.enabled;
    }

    function setVolume(value) {
        prefs.volume = Math.max(0, Math.min(1, Number(value) || 0));
        Object.keys(pool).forEach(function (key) {
            var entry = pool[key];
            var base = entry.spec && entry.spec.volume != null ? entry.spec.volume : 0.5;
            try { entry.audio.volume = Math.max(0, Math.min(1, base * prefs.volume)); } catch (_) {}
        });
        savePrefs();
        return prefs.volume;
    }

    function setHaptics(value) {
        prefs.haptics = !!value;
        savePrefs();
        return prefs.haptics;
    }

    function state() {
        return { enabled: prefs.enabled, volume: prefs.volume, haptics: prefs.haptics };
    }

    loadPrefs();

    try {
        document.addEventListener('visibilitychange', function () {
            if (document.hidden) onHide(); else onShow();
        });
        global.addEventListener('pagehide', releaseAll);
    } catch (_) {}

    DG.audio = {
        play: play,
        haptic: haptic,
        stopAll: stopAll,
        releaseAll: releaseAll,
        enabled: enabled,
        setEnabled: setEnabled,
        setVolume: setVolume,
        setHaptics: setHaptics,
        state: state,
        KNOWN: KNOWN
    };

})(window);
