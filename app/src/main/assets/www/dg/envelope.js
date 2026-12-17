/* =====================================================================
   DETECTIVE GENIUS — SEALED ENVELOPE SCENE
   ---------------------------------------------------------------------
   The signature moment: a personalised, confidential envelope that is
   physically opened to reveal the player's assignment.

   Nine staged beats:
     1 arrival        4 seal break     7 role reveal
     2 identification 5 flap open     8 evidence hand-off
     3 interaction    6 extraction    9 confirmation

   IMPLEMENTATION NOTES
   * Geometry is layered CSS 3D, not WebGL: a WebView on a mid-range
     Android phone renders this on the GPU compositor with no shader
     compilation, no texture upload and no continuous render loop. It
     looks physical because of lighting and fold shadows, not polygons.
   * PRIVACY: this scene renders only the local player's own role. It
     never writes to shared state, never posts to the LAN server and
     never touches the game's synced payloads. Role secrecy is enforced
     upstream (the host already gates assignment); this file must not be
     the thing that leaks it.
   * It observes state and announces completion via callbacks. It never
     decides a role, an elimination or a win.
   ===================================================================== */
(function (global) {
    'use strict';

    var DG = global.DG = global.DG || {};
    var dom = null;   /* resolved lazily so load order cannot break us */

    var root = null;        /* overlay element */
    var scope = null;       /* AbortController for this scene */
    var active = null;      /* current scene descriptor */
    var stage = 0;

    function helpers() {
        if (!dom) dom = DG.dom;
        return dom;
    }

    /* -----------------------------------------------------------------
       Copy — bilingual, matching the game's existing Persian voice.
       ----------------------------------------------------------------- */
    function t(key) {
        var fa = helpers().lang() === 'fa';
        var dict = {
            confidential:   fa ? 'محرمانه' : 'CONFIDENTIAL',
            topSecret:      fa ? 'فوق محرمانه' : 'TOP SECRET',
            caseNo:         fa ? 'شماره پرونده' : 'CASE NO.',
            assignedTo:     fa ? 'صادر شده برای' : 'ASSIGNED TO',
            tapSeal:        fa ? 'برای شکستن مهر، پاکت را لمس کنید' : 'Tap the envelope to break the seal',
            detective:      fa ? 'کارآگاه' : 'DETECTIVE',
            joker:          fa ? 'جوکر' : 'THE JOKER',
            detTitle:       fa ? 'نقش شما: کارآگاه پرونده' : 'YOUR ASSIGNMENT: DETECTIVE',
            detBody:        fa ? 'شما یک کارآگاه هستید. پاکت مدارک خود را بررسی کنید، هویت‌ها را از میان حرف‌ها بیرون بکشید و پرونده را پیش از پایان دور سوم ببندید.'
                                  : 'You are a detective. Examine your evidence envelope, pull identities out of conversation, and close the case before the third round ends.',
            jokerTitle:     fa ? 'نقش شما: جوکر مخفی' : 'YOUR ASSIGNMENT: THE JOKER',
            jokerBody:      fa ? 'شما جوکر این پرونده هستید. پاسخ‌ها را در اختیار دارید و از حذف مصون هستید. کسی نباید هویت شما را بداند — نه با حرف، نه با رفتار.'
                                  : 'You are the Joker. You hold the answers and you are immune to elimination. No one may learn your identity — not from your words, not from your behaviour.',
            jokerWarn:      fa ? 'این صفحه فقط برای شماست. هرگز آن را با دیگران به اشتراک نگذارید.'
                                  : 'This screen is yours alone. Never share it.',
            openEvidence:   fa ? 'گشودن پاکت مدارک' : 'Open evidence envelope',
            confirm:        fa ? 'بررسی کردم، ادامه' : 'Reviewed — continue',
            skip:           fa ? 'رد کردن' : 'Skip',
            step:           fa ? 'مرحله' : 'Step'
        };
        return dict[key] || key;
    }

    /* -----------------------------------------------------------------
       Emblems — inline SVG so nothing is fetched at runtime.
       ----------------------------------------------------------------- */
    function detectiveEmblem() {
        return '' +
            '<svg viewBox="0 0 64 64" aria-hidden="true" class="dg-env__emblem-svg">' +
            '  <defs>' +
            '    <linearGradient id="dgGold" x1="0" y1="0" x2="0" y2="1">' +
            '      <stop offset="0" stop-color="#E7CE92"/><stop offset="0.55" stop-color="#C2A25A"/><stop offset="1" stop-color="#8A6F35"/>' +
            '    </linearGradient>' +
            '  </defs>' +
            '  <path d="M32 4l6.5 6.2 8.8-1.4 1.4 8.8L55 24l-4.9 7.4 2.6 8.6-8.3 3.3-3.3 8.3-8.6-2.6L25 54l-7.4-4.9-8.6 2.6-1.4-8.8L4 32l6.2-6.5-1.4-8.8 8.8-1.4L24 9z" fill="url(#dgGold)" opacity="0.28"/>' +
            '  <circle cx="32" cy="30" r="15" fill="none" stroke="url(#dgGold)" stroke-width="2"/>' +
            '  <circle cx="32" cy="30" r="10.5" fill="none" stroke="#C2A25A" stroke-width="1" opacity="0.7"/>' +
            '  <path d="M25 27c0-2.2 1.8-4 4-4s4 1.8 4 4-1.8 4-4 4-4-1.8-4-4z" fill="none" stroke="#E7CE92" stroke-width="1.8"/>' +
            '  <path d="M33 27c0-2.2 1.8-4 4-4s4 1.8 4 4-1.8 4-4 4-4-1.8-4-4z" fill="none" stroke="#E7CE92" stroke-width="1.8"/>' +
            '  <path d="M32 31v6" stroke="#E7CE92" stroke-width="1.8" stroke-linecap="round"/>' +
            '  <path d="M18 46h28" stroke="#C2A25A" stroke-width="1.6" stroke-linecap="round" opacity="0.85"/>' +
            '</svg>';
    }

    function jokerEmblem() {
        return '' +
            '<svg viewBox="0 0 64 64" aria-hidden="true" class="dg-env__emblem-svg">' +
            '  <defs>' +
            '    <linearGradient id="dgBlood" x1="0" y1="0" x2="0" y2="1">' +
            '      <stop offset="0" stop-color="#A33A45"/><stop offset="0.5" stop-color="#6E222B"/><stop offset="1" stop-color="#3A0E14"/>' +
            '    </linearGradient>' +
            '  </defs>' +
            '  <path d="M32 5l9 7 11-1 2 11 6 10-6 10-2 11-11-1-9 7-9-7-11 1-2-11-6-10 6-10 2-11 11 1z" fill="url(#dgBlood)" opacity="0.35"/>' +
            '  <path d="M20 26c0-1.6 1.3-3 3-3s3 1.4 3 3l-1.6 5.5c-.5 1.6-2.3 1.6-2.8 0z" fill="#C9B7A0" opacity="0.9"/>' +
            '  <path d="M38 26c0-1.6 1.3-3 3-3s3 1.4 3 3l-1.6 5.5c-.5 1.6-2.3 1.6-2.8 0z" fill="#C9B7A0" opacity="0.9"/>' +
            '  <path d="M14 36c4 2 8 1 10-1 2-2 4-2 8-2s6 0 8 2c2 2 6 3 10 1-2 8-10 13-18 13S16 44 14 36z" fill="url(#dgBlood)"/>' +
            '  <path d="M22 39c3 2.5 6 3.8 10 3.8S39 41.5 42 39c-1.5 4.2-5.4 6.8-10 6.8S23.5 43.2 22 39z" fill="#2A070C" opacity="0.75"/>' +
            '  <circle cx="32" cy="16" r="3" fill="#A33A45"/>' +
            '</svg>';
    }

    /* -----------------------------------------------------------------
       Scene construction
       ----------------------------------------------------------------- */
    function build(scene) {
        var h = helpers();
        var isJoker = scene.role === 'joker';

        root = h.el('div', 'dg-env-root' + (isJoker ? ' dg-env-root--joker' : ''));
        root.setAttribute('role', 'dialog');
        root.setAttribute('aria-modal', 'true');
        root.setAttribute('aria-label', t(isJoker ? 'jokerTitle' : 'detTitle'));

        var backdrop = h.el('div', 'dg-env-backdrop');

        var stageEl = h.el('div', 'dg-env-stage');

        /* ---- Envelope geometry ---- */
        var envelope = h.el('div', 'dg-env');
        envelope.id = 'dgEnvelope';

        /* Case metadata printed on the envelope face */
        var meta = h.el('div', 'dg-env__meta');
        meta.innerHTML =
            '<span class="dg-mono dg-env__case">' + t('caseNo') + ' ' + h.escape(scene.caseNumber || '—') + '</span>' +
            '<span class="dg-env__classify dg-stamp ' + (isJoker ? 'dg-stamp--joker' : '') + '">' +
                (isJoker ? t('topSecret') : t('confidential')) +
            '</span>';

        /* The document that comes out of the envelope */
        var doc = h.el('div', 'dg-env__document' + (isJoker ? ' dg-env__document--joker' : ''));
        doc.innerHTML =
            '<div class="dg-env__doc-crest">' + (isJoker ? jokerEmblem() : detectiveEmblem()) + '</div>' +
            '<div class="dg-env__doc-eyebrow dg-mono">' + h.escape(scene.caseNumber || '') + '</div>' +
            '<div class="dg-env__doc-role">' + (isJoker ? t('jokerTitle') : t('detTitle')) + '</div>' +
            '<div class="dg-env__doc-rule"></div>' +
            '<div class="dg-env__doc-body">' + (isJoker ? t('jokerBody') : t('detBody')) + '</div>' +
            '<div class="dg-env__doc-sign">' +
                '<span class="dg-mono">' + t('assignedTo') + '</span>' +
                '<span class="dg-env__doc-name">' + h.escape(scene.playerName || '') + '</span>' +
            '</div>' +
            (isJoker ? '<div class="dg-env__doc-warn">' + t('jokerWarn') + '</div>' : '');

        /* Envelope body: back panel, flap, pocket folds, wax seal */
        var flap = h.el('div', 'dg-env__flap');
        flap.appendChild(h.el('span', 'dg-env__flap-fold'));

        var pocket = h.el('div', 'dg-env__pocket');
        pocket.appendChild(h.el('span', 'dg-env__pocket-fold dg-env__pocket-fold--l'));
        pocket.appendChild(h.el('span', 'dg-env__pocket-fold dg-env__pocket-fold--r'));
        pocket.appendChild(h.el('span', 'dg-env__pocket-fold dg-env__pocket-fold--b'));

        var seal = h.el('div', 'dg-env__seal');
        /* Monogram, not an emoji: emoji glyph availability varies by device
           font, and a missing glyph in the seal would read as a defect. */
        seal.innerHTML = '<span class="dg-env__seal-print">' + (isJoker ? 'J' : 'DG') + '</span>';
        seal.setAttribute('aria-hidden', 'true');

        var nameplate = h.el('div', 'dg-env__nameplate');
        nameplate.innerHTML =
            '<span class="dg-eyebrow">' + t('assignedTo') + '</span>' +
            '<strong>' + h.escape(scene.playerName || '') + '</strong>';

        var hint = h.el('div', 'dg-env__hint');
        hint.textContent = t('tapSeal');

        envelope.appendChild(flap);
        envelope.appendChild(doc);
        envelope.appendChild(pocket);
        envelope.appendChild(meta);
        envelope.appendChild(nameplate);
        envelope.appendChild(seal);
        envelope.appendChild(hint);

        stageEl.appendChild(envelope);

        /* ---- Chrome: skip, step indicator, confirmation ---- */
        var chrome = h.el('div', 'dg-env-chrome');
        var skipBtn = h.el('button', 'dg-env-skip', t('skip'));
        skipBtn.type = 'button';

        var actions = h.el('div', 'dg-env-actions');
        var confirmBtn = h.el('button', 'btn dg-env-confirm', t('confirm'));
        confirmBtn.type = 'button';
        confirmBtn.style.display = 'none';

        var evidenceBtn = h.el('button', 'btn btn-secondary dg-env-evidence', t('openEvidence'));
        evidenceBtn.type = 'button';
        evidenceBtn.style.display = 'none';

        actions.appendChild(evidenceBtn);
        actions.appendChild(confirmBtn);

        chrome.appendChild(skipBtn);
        chrome.appendChild(actions);

        root.appendChild(backdrop);
        root.appendChild(stageEl);
        root.appendChild(chrome);
        document.body.appendChild(root);

        return {
            envelope: envelope,
            flap: flap,
            doc: doc,
            seal: seal,
            hint: hint,
            meta: meta,
            nameplate: nameplate,
            skipBtn: skipBtn,
            confirmBtn: confirmBtn,
            evidenceBtn: evidenceBtn,
            stageEl: stageEl,
            backdrop: backdrop
        };
    }

    /* -----------------------------------------------------------------
       Sequence
       ----------------------------------------------------------------- */

    /* Publish the step for screen readers without stealing focus. */
    function announce(text) {
        try {
            var live = root && root.querySelector('.dg-env-live');
            if (!live) {
                live = helpers().el('div', 'dg-env-live');
                live.setAttribute('aria-live', 'polite');
                live.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);';
                root.appendChild(live);
            }
            live.textContent = text;
        } catch (_) {}
    }

    function run(scene) {
        var m = DG.motion;
        var parts = scene.parts;
        var signal = scope;

        /* Reduced motion: present the finished state immediately. All the
           information is still delivered; only the travel is removed. */
        if (m.reduced() || m.tier() === 'low' && false) {
            root.classList.add('dg-env--static', 'dg-env--revealed');
            parts.seal.style.display = 'none';
            parts.hint.style.display = 'none';
            parts.doc.classList.add('is-out');
            parts.flap.classList.add('is-open');
            parts.confirmBtn.style.display = '';
            parts.evidenceBtn.style.display = '';
            announce(t(scene.role === 'joker' ? 'jokerTitle' : 'detTitle'));
            stage = 9;
            focus(parts.confirmBtn);
            return Promise.resolve();
        }

        /* -- 1. Arrival -- */
        announce(t('confidential'));
        return m.animate(parts.envelope, [
            { opacity: 0, transform: 'translate3d(0, 64px, 0) rotateX(38deg) rotateZ(-6deg) scale(0.86)' },
            { opacity: 1, transform: 'translate3d(0, 10px, 0) rotateX(10deg) rotateZ(-1.5deg) scale(1.015)', offset: 0.72 },
            { opacity: 1, transform: 'translate3d(0, 0, 0) rotateX(6deg) rotateZ(0deg) scale(1)' }
        ], { duration: m.dur('envelope'), easing: m.EASINGS.out, signal: signal })
            .then(function () {
                DG.audio.play('card_deal');
                /* -- 2. Identification -- */
                return Promise.all([
                    m.enter(parts.nameplate, { duration: m.dur('card'), signal: signal }),
                    m.enter(parts.meta, { duration: m.dur('card'), delay: 80, signal: signal })
                ]);
            })
            .then(function () {
                if (aborted()) return;
                stage = 3;
                /* -- 3. Interaction -- */
                parts.hint.classList.add('is-visible');
                announce(t('tapSeal'));
                attachSealInteraction(scene);
            });
    }

    function attachSealInteraction(scene) {
        var parts = scene.parts;
        var handler = function () {
            parts.envelope.removeEventListener('click', handler);
            parts.envelope.classList.add('dg-env--busy');
            parts.hint.classList.remove('is-visible');
            openSequence(scene);
        };
        parts.envelope.addEventListener('click', handler);
        scene.sealHandler = handler;

        parts.skipBtn.addEventListener('click', function () {
            skipToEnd(scene);
        });
    }

    /* Stages 4–8 */
    function openSequence(scene) {
        var m = DG.motion;
        var parts = scene.parts;
        var signal = scope;

        parts.envelope.classList.remove('dg-env--busy');

        /* -- 4. Seal break: two halves crack apart and fall away -- */
        stage = 4;
        DG.audio.play('envelope_rip');
        DG.audio.haptic(22);

        var sealPieces = makeSealPieces(parts.seal);
        var sealDone = Promise.all(sealPieces.map(function (piece, i) {
            return m.animate(piece, [
                { opacity: 1, transform: 'translate3d(0,0,0) rotate(0deg) scale(1)' },
                { opacity: 0.9, transform: 'translate3d(' + (i ? 14 : -14) + 'px, 26px, 0) rotate(' + (i ? 22 : -22) + 'deg) scale(0.92)', offset: 0.55 },
                { opacity: 0, transform: 'translate3d(' + (i ? 22 : -22) + 'px, 72px, 0) rotate(' + (i ? 38 : -38) + 'deg) scale(0.8)' }
            ], { duration: m.dur('card'), easing: m.EASINGS.inout, signal: signal });
        }));

        return sealDone
            .then(function () {
                parts.seal.style.display = 'none';
                if (aborted()) return null;
                /* -- 5. Flap opens on its hinge -- */
                stage = 5;
                return m.animate(parts.flap, [
                    { transform: 'rotateX(0deg)' },
                    { transform: 'rotateX(-14deg)', offset: 0.18 },
                    { transform: 'rotateX(-168deg)' }
                ], { duration: m.dur('envelope'), easing: m.EASINGS.paper, signal: signal });
            })
            .then(function () {
                if (aborted()) return null;
                parts.flap.classList.add('is-open');
                /* -- 6. Document extraction -- */
                stage = 6;
                return m.animate(parts.doc, [
                    { transform: 'translate3d(0, 0, 0) scale(0.97)', opacity: 0.98 },
                    { transform: 'translate3d(0, -52px, 18px) scale(1.01)', opacity: 1, offset: 0.55 },
                    { transform: 'translate3d(0, -132px, 40px) scale(1.035)', opacity: 1 }
                ], { duration: m.dur('doc'), easing: m.EASINGS.paper, signal: signal, settle: true });
            })
            .then(function () {
                if (aborted()) return null;
                parts.doc.classList.add('is-out');
                parts.envelope.classList.add('dg-env--open');
                /* The envelope's printed face (case number + stamp) belongs to
                   the closed object; once the document is out it only collides
                   with the text. Hidden inline because the entrance animation
                   would otherwise keep it visible. */
                hide(parts.meta);
                hide(parts.nameplate);
                /* -- 7. Role revelation -- */
                stage = 7;
                DG.audio.play(scene.role === 'joker' ? 'mistake_buzz' : 'clue_solve');
                return revealRole(scene);
            })
            .then(function () {
                if (aborted()) return null;
                /* -- 8. Evidence hand-off -- */
                stage = 8;
                announce(t(scene.role === 'joker' ? 'jokerTitle' : 'detTitle'));
                parts.evidenceBtn.style.display = '';
                parts.confirmBtn.style.display = '';
                return m.enter(parts.evidenceBtn, { duration: m.dur('card'), signal: signal });
            })
            .then(function () {
                if (aborted()) return null;
                /* -- 9. Confirmation is the user's, not the animation's -- */
                stage = 9;
                focus(parts.confirmBtn);
            });
    }

    /* Split the wax seal into two physical halves and hand back the
       elements, so the crack reads as broken wax rather than a fade. */
    function makeSealPieces(sealEl) {
        var h = helpers();
        sealEl.innerHTML = '';
        var left = h.el('span', 'dg-env__seal-half dg-env__seal-half--l');
        var right = h.el('span', 'dg-env__seal-half dg-env__seal-half--r');
        left.textContent = sealEl.getAttribute('data-print') || '';
        sealEl.appendChild(left);
        sealEl.appendChild(right);
        return [left, right];
    }

    function revealRole(scene) {
        var m = DG.motion;
        var parts = scene.parts;
        var signal = scope;

        parts.doc.classList.add('is-revealing');

        /* A single rake of light across the page — the "dramatic reveal"
           without a particle system or a render loop. */
        var sweep = helpers().el('span', 'dg-env__sweep');
        parts.doc.appendChild(sweep);

        return Promise.all([
            m.animate(sweep, [
                { opacity: 0, transform: 'translate3d(-120%, 0, 0) skewX(-14deg)' },
                { opacity: 0.85, offset: 0.35 },
                { opacity: 0, transform: 'translate3d(120%, 0, 0) skewX(-14deg)' }
            ], { duration: m.dur('role'), easing: m.EASINGS.inout, signal: signal }),
            m.enter(parts.doc.querySelector('.dg-env__doc-role'), {
                duration: m.dur('role'), distance: 14, signal: signal
            })
        ]).then(function () {
            try { sweep.remove(); } catch (_) {}
            parts.doc.classList.add('is-revealed');
        });
    }

    /* Skip: jump to the informative end state. Skipping must never skip
       the information itself — only the theatre. */
    function skipToEnd(scene) {
        var parts = scene.parts;
        DG.audio.play('click');
        try { if (scene.sealHandler) parts.envelope.removeEventListener('click', scene.sealHandler); } catch (_) {}

        parts.hint.classList.remove('is-visible');
        parts.seal.style.display = 'none';
        parts.hint.style.display = 'none';
        parts.flap.classList.add('is-open');
        parts.flap.style.transform = 'rotateX(-168deg)';
        hide(parts.meta);
        hide(parts.nameplate);
        parts.doc.classList.add('is-out', 'is-revealed', 'is-revealing');
        parts.doc.style.transform = 'translate3d(0,-132px,40px) scale(1.035)';
        parts.doc.style.opacity = '1';
        parts.evidenceBtn.style.display = '';
        parts.confirmBtn.style.display = '';
        root.classList.add('dg-env--open', 'dg-env--revealed');
        stage = 9;
        announce(t(scene.role === 'joker' ? 'jokerTitle' : 'detTitle'));
        focus(parts.confirmBtn);
    }

    /* Fade a layer out and take it out of the paint order entirely. */
    function hide(el) {
        if (!el) return;
        try {
            el.style.transition = 'opacity ' + DG.motion.dur('card') + 'ms ' + DG.motion.EASINGS.out;
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
        } catch (_) {}
    }

    function focus(el) {
        try { el.focus({ preventScroll: true }); } catch (_) { try { el.focus(); } catch (__) {} }
    }

    function aborted() {
        return !scope || scope.signal ? scope.signal.aborted : false;
    }

    /* -----------------------------------------------------------------
       Teardown — every animation, listener and node released
       ----------------------------------------------------------------- */
    function close(immediate) {
        var m = DG.motion;
        if (!root) return Promise.resolve();

        var scene = active;
        active = null;
        stage = 0;

        var finish = function () {
            try {
                if (root && root.parentNode) root.parentNode.removeChild(root);
            } catch (_) {}
            root = null;
            try { document.body.classList.remove('dg-locked'); } catch (_) {}
            if (scene) {
                try { if (scene.parts && scene.parts.envelope) scene.parts.envelope.removeEventListener('click', scene.sealHandler); } catch (_) {}
            }
            if (scope && scope.dispose) scope.dispose();
            scope = null;
            DG.audio.stopAll();
        };

        document.body.classList.remove('dg-locked');

        if (immediate || m.reduced() || !root) {
            finish();
            return Promise.resolve();
        }

        return m.exit(root, { duration: m.dur('card'), distance: 10 })
            .then(finish, finish);
    }

    /* -----------------------------------------------------------------
       Public API
       ----------------------------------------------------------------- */
    function open(options) {
        options = options || {};
        helpers();

        /* Only one envelope at a time. */
        if (root) close(true);

        scope = DG.motion.scope();

        var scene = {
            playerName: options.playerName || '',
            caseNumber: options.caseNumber || '',
            role: options.role === 'joker' ? 'joker' : 'detective',
            onComplete: options.onComplete,
            onOpenEvidence: options.onOpenEvidence
        };

        var parts = build(scene);
        scene.parts = parts;
        active = scene;

        document.body.classList.add('dg-locked');

        parts.confirmBtn.addEventListener('click', function () {
            DG.audio.play('click');
            close().then(function () {
                if (typeof scene.onComplete === 'function') scene.onComplete();
            });
        });

        parts.evidenceBtn.addEventListener('click', function () {
            DG.audio.play('click');
            if (typeof scene.onOpenEvidence === 'function') scene.onOpenEvidence();
        });

        /* Back/escape skips rather than trapping the player. */
        scene.keyHandler = function (event) {
            if (event.key === 'Escape') {
                if (stage >= 8) {
                    try { parts.confirmBtn.click(); } catch (_) {}
                } else {
                    skipToEnd(scene);
                }
            }
        };
        document.addEventListener('keydown', scene.keyHandler);

        announce(t('confidential'));
        return run(scene).then(function () {
            if (active) focus(parts.confirmBtn.style.display === 'none' ? parts.skipBtn : parts.confirmBtn);
        });
    }

    DG.envelope = {
        open: open,
        close: close,
        isOpen: function () { return !!root; },
        stage: function () { return stage; }
    };

})(window);
