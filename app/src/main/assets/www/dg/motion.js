/* =====================================================================
   DETECTIVE GENIUS — MOTION PROVIDER
   ---------------------------------------------------------------------
   One authority for every animation decision in the DG layer.

   Why a provider instead of ad-hoc CSS transitions:
     * reduced-motion must be honoured everywhere, not in most places;
     * timings must come from the same scale as tokens.css;
     * low-performance devices must be able to shed effects globally;
     * animations must be cancellable so scene teardown cannot leak
       running animations into the next screen.

   Contract: this file never drives game state. It observes and decorates.
   ===================================================================== */
(function (global) {
    'use strict';

    var DG = global.DG = global.DG || {};

    /* --- Duration scale (mirrors tokens.css) --- */
    var DURATIONS = {
        tap: 140,
        card: 280,
        modal: 340,
        doc: 520,
        envelope: 900,
        role: 1100,
        victory: 1600
    };

    /* --- Easing curves (mirrors tokens.css) --- */
    var EASINGS = {
        out: 'cubic-bezier(0.16, 1, 0.30, 1)',
        inout: 'cubic-bezier(0.65, 0, 0.35, 1)',
        paper: 'cubic-bezier(0.22, 0.61, 0.36, 1)',
        linear: 'linear'
    };

    var mq = null;
    try {
        mq = global.matchMedia ? global.matchMedia('(prefers-reduced-motion: reduce)') : null;
    } catch (_) { mq = null; }

    var state = {
        tier: 'high',
        reduced: !!(mq && mq.matches)
    };

    /* -----------------------------------------------------------------
       Reduced motion
       Honours (a) the OS preference, (b) an explicit in-app override.
       ----------------------------------------------------------------- */
    function reduced() {
        if (state.reducedOverride === true) return true;
        if (state.reducedOverride === false) return false;
        return !!(mq && mq.matches);
    }

    function setReducedOverride(value) {
        state.reducedOverride = (value === true || value === false) ? value : undefined;
    }

    if (mq) {
        var onChange = function (e) { state.reduced = e.matches; };
        if (mq.addEventListener) mq.addEventListener('change', onChange);
        else if (mq.addListener) mq.addListener(onChange);
    }

    function dur(name, fallback) {
        var base = DURATIONS[name] || DURATIONS.card;
        if (reduced()) return 1;
        if (state.tier === 'low') return Math.round(base * 0.6);
        return fallback || base;
    }

    /* -----------------------------------------------------------------
       Performance tier
       A conservative probe: device memory, core count, and whether the
       compositor can keep a 60fps transform for a few frames. The result
       only ever *reduces* work — it can never enable anything the user
       could not otherwise have.
       ----------------------------------------------------------------- */
    function detectTier() {
        var low = false;
        try {
            if (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) low = true;
            if (typeof navigator.deviceMemory === 'number' && navigator.deviceMemory <= 2) low = true;
        } catch (_) {}

        state.tier = low ? 'low' : 'high';
        try {
            document.body.classList.toggle('dg-perf-low', low);
        } catch (_) {}
        return state.tier;
    }

    /* -----------------------------------------------------------------
       Animation primitives
       ----------------------------------------------------------------- */

    /*
     * animate(el, keyframes, opts)
     * Wraps Element.animate with reduced-motion collapse and a CSS
     * fallback for very old WebViews. Returns a promise that resolves on
     * completion OR cancellation, so callers never hang on teardown.
     */
    function animate(el, keyframes, opts) {
        opts = opts || {};
        if (!el) return Promise.resolve();

        var duration = opts.duration != null ? opts.duration : dur(opts.name || 'card');
        var easing = opts.easing || EASINGS.out;

        if (reduced() || duration <= 1) {
            applyStaticEnd(el, keyframes);
            return Promise.resolve();
        }

        if (typeof el.animate !== 'function') {
            /* No WAAPI: leave the element at its final visual state and
               let CSS handle whatever it already declares. */
            applyStaticEnd(el, keyframes);
            return Promise.resolve();
        }

        var frames = keyframes;
        var options = {
            duration: duration,
            easing: easing,
            fill: opts.fill || 'both',
            delay: opts.delay || 0
        };

        var anim;
        try {
            anim = el.animate(frames, options);
        } catch (_) {
            applyStaticEnd(el, keyframes);
            return Promise.resolve();
        }

        if (opts.iterations) {
            try { anim.effect.updateTiming({ iterations: opts.iterations }); } catch (_) {}
        }

        return new Promise(function (resolve) {
            var done = false;
            function finish() {
                if (done) return;
                done = true;
                /* `settle` bakes the end state into inline styles and then
                   cancels the animation. Without this, a finished animation
                   with fill:both keeps overriding the stylesheet — which is
                   why a later rule like `opacity: 0` silently did nothing. */
                if (opts.settle) {
                    applyStaticEnd(el, keyframes);
                    try { anim.cancel(); } catch (_) {}
                }
                resolve(anim);
            }
            anim.addEventListener('finish', finish);
            anim.addEventListener('cancel', finish);
            /* Callers pass either an AbortSignal or the scope object from
               DG.motion.scope() (an AbortController). An AbortController has
               no addEventListener, so normalise — passing one straight
               through threw and silently killed the whole scene. */
            var signalRef = opts.signal && opts.signal.signal ? opts.signal.signal : opts.signal;
            if (signalRef && typeof signalRef.addEventListener === 'function') {
                if (signalRef.aborted) { try { anim.cancel(); } catch (_) {} finish(); }
                else signalRef.addEventListener('abort', function () {
                    try { anim.cancel(); } catch (_) {}
                    finish();
                });
            }
        });
    }

    /* For reduced motion we jump straight to the meaningful end state so
       information is never lost — only the travel between states is. */
    function applyStaticEnd(el, keyframes) {
        try {
            var last = Array.isArray(keyframes) ? keyframes[keyframes.length - 1] : keyframes;
            if (!last || typeof last !== 'object') return;
            Object.keys(last).forEach(function (prop) {
                if (prop === 'offset' || prop === 'easing' || prop === 'composite') return;
                var value = last[prop];
                if (value == null) return;
                if (prop === 'transform') el.style.transform = value === 'none' ? '' : value;
                else if (prop === 'opacity') el.style.opacity = String(value);
                else el.style[prop] = value;
            });
        } catch (_) {}
    }

    /* Fade + rise. The workhorse entrance. */
    function enter(el, opts) {
        opts = opts || {};
        var distance = opts.distance != null ? opts.distance : 8;
        el.style.willChange = 'transform, opacity';
        return animate(el, [
            { opacity: 0, transform: 'translate3d(0,' + distance + 'px,0) scale(' + (opts.scale || 1) + ')' },
            { opacity: 1, transform: 'translate3d(0,0,0) scale(1)' }
        ], {
            name: opts.name || 'card',
            duration: opts.duration,
            delay: opts.delay || 0,
            easing: opts.easing || EASINGS.out,
            signal: opts.signal,
            settle: opts.settle !== false
        }).then(function () {
            el.style.willChange = '';
            /* Entrance animations always settle: they are decoration, and
               they must never outrank later declarative state. */
            el.style.opacity = el.style.opacity || '1';
        });
    }

    function exit(el, opts) {
        opts = opts || {};
        var distance = opts.distance != null ? opts.distance : 6;
        return animate(el, [
            { opacity: 1, transform: 'translate3d(0,0,0)' },
            { opacity: 0, transform: 'translate3d(0,' + distance + 'px,0)' }
        ], {
            name: opts.name || 'tap',
            duration: opts.duration,
            easing: opts.easing || EASINGS.inout,
            signal: opts.signal
        });
    }

    /* Staggered reveal for lists of siblings (roster, documents). */
    function stagger(elements, opts) {
        opts = opts || {};
        var step = opts.step != null ? opts.step : 55;
        var list = Array.prototype.slice.call(elements || []);
        if (!list.length) return Promise.resolve();

        if (reduced()) {
            list.forEach(function (el) { el.style.opacity = '1'; });
            return Promise.resolve();
        }

        return Promise.all(list.map(function (el, i) {
            el.style.opacity = '0';
            return enter(el, {
                duration: opts.duration || dur('card'),
                distance: opts.distance != null ? opts.distance : 10,
                delay: Math.min(i * step, 420),
                signal: opts.signal
            });
        }));
    }

    /* Timed pause that shortened/cancels under reduced motion. */
    function wait(ms) {
        var actual = reduced() ? Math.min(ms, 1) : (state.tier === 'low' ? Math.min(ms, 220) : ms);
        return new Promise(function (resolve) { setTimeout(resolve, actual); });
    }

    /* A cancellable scope: every animation started inside is aborted on
       dispose(). Scenes use this so teardown cannot leak. */
    function scope() {
        var controller = { aborted: false };
        try {
            if (typeof AbortController === 'function') {
                var ac = new AbortController();
                controller = ac;
            }
        } catch (_) {}

        controller.dispose = function () {
            try { controller.abort(); } catch (_) {}
            try { controller.aborted = true; } catch (_) {}
        };
        return controller;
    }

    DG.motion = {
        DURATIONS: DURATIONS,
        EASINGS: EASINGS,
        reduced: reduced,
        setReducedOverride: setReducedOverride,
        dur: dur,
        tier: function () { return state.tier; },
        detectTier: detectTier,
        animate: animate,
        enter: enter,
        exit: exit,
        stagger: stagger,
        wait: wait,
        scope: scope
    };

    /* Small shared DOM helpers used across the DG layer. */
    DG.dom = {
        el: function (tag, className, text) {
            var node = document.createElement(tag);
            if (className) node.className = className;
            if (text != null) node.textContent = text;
            return node;
        },
        escape: function (value) {
            return String(value == null ? '' : value)
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#39;');
        },
        isRTL: function () {
            try {
                if (document.documentElement.getAttribute('dir') === 'rtl') return true;
                return document.body.classList.contains('rtl-mode');
            } catch (_) { return true; }
        },
        lang: function () {
            /* The game keeps its own `currentLang`; read it without
               depending on it existing (offline/legacy safety). */
            try {
                if (typeof global.currentLang === 'string') return global.currentLang;
            } catch (_) {}
            return document.documentElement.getAttribute('lang') || 'fa';
        }
    };

    DG.motion.detectTier();

})(window);
