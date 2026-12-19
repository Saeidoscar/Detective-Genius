/* =====================================================================
   DETECTIVE GENIUS — EXPERIENCE WIRING
   ---------------------------------------------------------------------
   Connects the DG presentation layer to the game that already exists.

   DESIGN RULE
   Every hook here is a WRAPPER: it calls the original game function
   first (or not at all), then decorates. No game function is replaced,
   no calculation is re-implemented, and no animation result feeds back
   into game state. If this entire file fails to load, the game plays
   exactly as it did before.
   ===================================================================== */
(function (global) {
    'use strict';

    var DG = global.DG = global.DG || {};
    var h = null;

    var state = {
        booted: false,
        envelopeShownFor: null,   /* assignment key the envelope was shown for */
        dossierSig: null,         /* signature of the package currently rendered */
        lastScreen: null,
        roundBannerShown: null
    };

    function dom() { h = h || DG.dom; return h; }

    /* Read the read-only bridge the game exposes (see index.html). */
    function info() {
        try {
            if (typeof global.DG_GAME_INFO === 'function') return global.DG_GAME_INFO();
        } catch (_) {}
        return null;
    }

    function isFa() {
        var snapshot = info();
        if (snapshot && snapshot.lang) return snapshot.lang === 'fa';
        return dom().lang() === 'fa';
    }

    /* =================================================================
       1. SCREEN TRANSITIONS
       ================================================================= */
    function wrapScreenTransitions() {
        if (typeof global.goToScreen !== 'function' || global.goToScreen.__dgWrapped) return;
        var original = global.goToScreen;

        var wrapped = function (screenName) {
            var result = original.apply(this, arguments);
            try { onScreenEntered(screenName); } catch (_) {}
            return result;
        };
        wrapped.__dgWrapped = true;
        global.goToScreen = wrapped;
    }

    function onScreenEntered(screenName) {
        var previous = state.lastScreen;
        state.lastScreen = screenName;

        var target = document.getElementById('screen-' + screenName);

        /* Directional sense: drilling in vs backing out. Pure decoration,
           and it runs after the screen is already visible and interactive. */
        if (target && previous !== screenName && !DG.motion.reduced()) {
            var backing = screenName === 'home' || screenName === 'mystery-board';
            DG.motion.enter(target, {
                duration: DG.motion.dur('card'),
                distance: backing ? 6 : 10
            });
        }

        if (screenName === 'distribution') {
            populateBriefing();
            /* Small delay so the screen paints before the scene covers it. */
            setTimeout(function () { maybeShowEnvelope(); }, 220);
        }

        if (screenName === 'package-viewer') {
            setTimeout(mountDossier, 60);
        }

        if (screenName === 'victory') {
            setTimeout(decorateVictory, 80);
        }
    }

    /* =================================================================
       2. SEALED ENVELOPE
       Opens once per assignment. Role colouring comes from the bridge,
       which resolves the local player's own role only.
       ================================================================= */
    function maybeShowEnvelope() {
        var snapshot = info();
        if (!snapshot) return;

        /* Do not intrude if the player is mid-interaction elsewhere. */
        var screen = document.getElementById('screen-distribution');
        if (!screen || !screen.classList.contains('active')) return;

        var key = [snapshot.caseNumber, snapshot.playerId, snapshot.round].join('|');
        if (state.envelopeShownFor === key) return;
        state.envelopeShownFor = key;

        var caseNumber = snapshot.caseNumber ||
            ('DG-' + String(snapshot.playerBadge || snapshot.playerId || '1842').replace(/[^A-Za-z0-9]/g, '').slice(-4).toUpperCase());

        DG.envelope.open({
            playerName: snapshot.playerName || '',
            caseNumber: caseNumber,
            role: snapshot.isJoker ? 'joker' : 'detective',
            onOpenEvidence: function () {
                /* Hand back to the game's own navigation. */
                if (typeof global.openEvidenceBriefcase === 'function') global.openEvidenceBriefcase();
            },
            onComplete: function () {
                /* Nothing authoritative: the player may sit on the briefing
                   screen or continue through the game's own button. */
            }
        });
    }

    /* The briefing screen prints the same facts the envelope scene showed:
       case number, round, and the player's own role. Nothing here is new
       information — it is the written copy of what was just revealed. */
    function populateBriefing() {
        var snapshot = info();
        if (!snapshot) return;

        var caseEl = document.getElementById('dgBriefCaseNo');
        if (caseEl) {
            var caseNo = snapshot.caseNumber ||
                ('DG-' + String(snapshot.playerBadge || snapshot.playerId || '1842')
                    .replace(/[^A-Za-z0-9]/g, '').slice(-4).toUpperCase());
            caseEl.textContent = (isFa() ? 'پرونده ' : 'CASE ') + caseNo;
        }

        var roundEl = document.getElementById('dgBriefRound');
        if (roundEl) {
            roundEl.textContent = (isFa() ? 'دور ' : 'ROUND ') + String(snapshot.round || 1).padStart(2, '0');
        }

        var roleEl = document.getElementById('dgBriefRole');
        if (roleEl) {
            roleEl.textContent = snapshot.isJoker
                ? (isFa() ? 'جوکر — محرمانه' : 'JOKER — CLASSIFIED')
                : (isFa() ? 'کارآگاه' : 'DETECTIVE');
        }

        var file = document.querySelector('.dg-briefing');
        if (file) file.classList.toggle('dg-briefing--joker', !!snapshot.isJoker);
    }

    /* Allow a deliberate re-read of the assignment without replaying the
       whole reveal: the dossier button on the briefing screen. */
    function replayEnvelope() {
        state.envelopeShownFor = null;
        maybeShowEnvelope();
    }

    /* =================================================================
       3. EVIDENCE DOSSIER
       Replaces the plain card list in the package viewer with documents.
       Content is passed through untouched.
       ================================================================= */
    function packageSignature(pkg) {
        if (!pkg) return '';
        // Identity is part of the signature: two detectives can legitimately
        // hold packages with identical wording, and the dossier must still be
        // rebuilt when the active player changes.
        return [pkg.authorId, pkg.answererId, pkg.q1, pkg.a1, pkg.q2, pkg.a2, pkg.q3, pkg.a3]
            .join('\u0001');
    }

    function mountDossier() {
        var container = document.getElementById('pvSinglePackageContent');
        if (!container) return;

        var snapshot = info();
        if (!snapshot || !snapshot.package) return;

        var sig = packageSignature(snapshot.package) + '#' + snapshot.lang;
        if (state.dossierSig === sig && container.getAttribute('data-dg-mounted') === 'true') return;
        state.dossierSig = sig;

        var viewingOther = snapshot.viewingPlayerId && snapshot.viewingPlayerId !== snapshot.playerId;

        DG.dossier.mount(container, {
            pkg: snapshot.package,
            caseNumber: snapshot.caseNumber || '',
            mode: viewingOther ? 'public' : 'private'
        });
    }

    /* The game re-renders this list on every state change; wrap rather
       than replace so its own behaviour (and any future change to it)
       still runs when the dossier cannot be built. */
    function wrapPackageRenderer() {
        if (typeof global.renderSinglePackageContent !== 'function' || global.renderSinglePackageContent.__dgWrapped) return;
        var original = global.renderSinglePackageContent;

        var wrapped = function () {
            try {
                var container = document.getElementById('pvSinglePackageContent');
                var snapshot = info();
                if (container && snapshot && snapshot.package) {
                    mountDossier();
                    return;
                }
            } catch (_) {}
            return original.apply(this, arguments);
        };
        wrapped.__dgWrapped = true;
        global.renderSinglePackageContent = wrapped;
    }

    /* =================================================================
       4. AUDIO
       Route the game's existing playSfx through the controller so volume,
       muting, debouncing and cleanup are uniform. Unknown names fall
       through to the original so nothing that used to make a sound goes
       silent.
       ================================================================= */
    function wrapAudio() {
        if (typeof global.playSfx !== 'function' || global.playSfx.__dgWrapped) return;
        var original = global.playSfx;

        var wrapped = function (name) {
            try {
                var known = DG.audio.KNOWN && DG.audio.KNOWN[name];
                if (known) {
                    if (DG.audio.play(name)) DG.audio.haptic(30);
                    return;
                }
            } catch (_) {}
            return original.apply(this, arguments);
        };
        wrapped.__dgWrapped = true;
        global.playSfx = wrapped;
    }

    /* =================================================================
       5. ELIMINATION
       A case file is stamped CLOSED. Non-blocking, self-dismissing, and
       entirely cosmetic — the game has already decided everything.
       ================================================================= */
    function wrapElimination() {
        if (typeof global.handlePlayerElimination !== 'function' || global.handlePlayerElimination.__dgWrapped) return;
        var original = global.handlePlayerElimination;

        var wrapped = function (playerId, reason) {
            var before = null;
            try {
                var snapshot = info();
                before = snapshot && snapshot.players
                    ? snapshot.players.filter(function (p) { return p.isEliminated; }).length
                    : null;
            } catch (_) {}

            var result = original.apply(this, arguments);

            try {
                var snapshot2 = info();
                var after = snapshot2 && snapshot2.players
                    ? snapshot2.players.filter(function (p) { return p.isEliminated; }).length
                    : null;
                /* Only celebrate an elimination that actually happened. */
                if (before != null && after != null && after > before) {
                    stampElimination(playerId);
                }
            } catch (_) {}

            return result;
        };
        wrapped.__dgWrapped = true;
        global.handlePlayerElimination = wrapped;
    }

    function stampElimination(playerId) {
        if (document.querySelector('.dg-elim-stamp')) return;

        var d = dom();
        var snapshot = info() || {};
        var player = (snapshot.players || []).filter(function (p) { return p.id === playerId; })[0];

        var overlay = d.el('div', 'dg-elim-stamp');
        overlay.setAttribute('aria-hidden', 'true');
        overlay.innerHTML =
            '<div class="dg-elim-stamp__doc dg-paper">' +
                '<div class="dg-elim-stamp__name">' + d.escape(player ? player.nickname : '') + '</div>' +
                '<div class="dg-elim-stamp__mark dg-stamp dg-stamp--closed">' +
                    (isFa() ? 'مختومه' : 'CLOSED') +
                '</div>' +
            '</div>';
        document.body.appendChild(overlay);

        DG.audio.play('mistake_buzz');
        DG.audio.haptic(40);

        var scope = DG.motion.scope();
        var doc = overlay.querySelector('.dg-elim-stamp__doc');
        var mark = overlay.querySelector('.dg-elim-stamp__mark');

        DG.motion.animate(doc, [
            { opacity: 0, transform: 'rotate(-6deg) scale(0.9)' },
            { opacity: 1, transform: 'rotate(-1.5deg) scale(1)' }
        ], { duration: DG.motion.dur('doc'), easing: DG.motion.EASINGS.out, signal: scope });

        DG.motion.animate(mark, [
            { opacity: 0, transform: 'rotate(-4deg) scale(2.4)' },
            { opacity: 0.9, transform: 'rotate(-4deg) scale(0.96)', offset: 0.7 },
            { opacity: 0.9, transform: 'rotate(-4deg) scale(1)' }
        ], { duration: DG.motion.dur('role'), delay: 180, easing: DG.motion.EASINGS.inout, signal: scope });

        var remove = function () {
            scope.dispose();
            DG.motion.exit(overlay, { duration: DG.motion.dur('card') }).then(function () {
                try { if (overlay.parentNode) overlay.parentNode.removeChild(overlay); } catch (_) {}
            }, function () {
                try { if (overlay.parentNode) overlay.parentNode.removeChild(overlay); } catch (_) {}
            });
        };

        setTimeout(remove, DG.motion.reduced() ? 900 : 2400);
    }

    /* =================================================================
       6. ROUND TRANSITIONS
       The game owns the modal and its content; this adds the sense of a
       file being closed and a new one opened on top of it.
       ================================================================= */
    function wrapRoundTransition() {
        if (typeof global.showRoundTransitionModal !== 'function' || global.showRoundTransitionModal.__dgWrapped) return;
        var original = global.showRoundTransitionModal;

        var wrapped = function (fromRound, toRound) {
            var result = original.apply(this, arguments);
            try { decorateRoundTransition(toRound); } catch (_) {}
            return result;
        };
        wrapped.__dgWrapped = true;
        global.showRoundTransitionModal = wrapped;
    }

    function decorateRoundTransition(toRound) {
        var modal = document.getElementById('roundTransitionModal');
        if (!modal) return;

        var sheet = modal.querySelector('.modal-sheet');
        if (!sheet) return;

        /* A round marker, only once per round. */
        var existing = sheet.querySelector('.dg-round-marker');
        if (existing) existing.remove();

        var d = dom();
        var marker = d.el('div', 'dg-round-marker');
        marker.innerHTML =
            '<span class="dg-eyebrow">' + (isFa() ? 'دور جدید پرونده' : 'NEW CASE ROUND') + '</span>' +
            '<span class="dg-round-marker__num dg-mono">' + String(toRound).padStart(2, '0') + '</span>';
        sheet.insertBefore(marker, sheet.firstChild);

        DG.audio.play('card_deal');
        DG.motion.enter(marker, { duration: DG.motion.dur('doc'), distance: 16 });
    }

    /* =================================================================
       7. VICTORY
       Detective closure and Joker unmasking are different emotional
       events and must read differently.
       ================================================================= */
    function wrapVictories() {
        ['triggerNormalVictory', 'triggerJokerVictory'].forEach(function (name) {
            if (typeof global[name] !== 'function' || global[name].__dgWrapped) return;
            var original = global[name];
            var wrapped = function () {
                var result = original.apply(this, arguments);
                try {
                    var jokerWon = name === 'triggerJokerVictory';
                    decorateVictory(jokerWon);
                } catch (_) {}
                return result;
            };
            wrapped.__dgWrapped = true;
            global[name] = wrapped;
        });
    }

    function decorateVictory(jokerWon) {
        var screen = document.getElementById('screen-victory');
        if (!screen) return;

        screen.classList.toggle('dg-victory--joker', !!jokerWon);

        if (!screen.querySelector('.dg-victory-mark')) {
            var d = dom();
            var mark = d.el('div', 'dg-victory-mark');
            mark.innerHTML =
                '<span class="dg-stamp ' + (jokerWon ? 'dg-stamp--joker' : 'dg-stamp--gold') + '">' +
                    (jokerWon
                        ? (isFa() ? 'پرونده به نفع جوکر بسته شد' : 'CASE CLOSED — JOKER')
                        : (isFa() ? 'پرونده مختومه شد' : 'CASE CLOSED')) +
                '</span>';
            screen.insertBefore(mark, screen.firstChild);

            DG.motion.stagger([mark], { duration: DG.motion.dur('doc') });
        }

        var scope = DG.motion.scope();
        var heading = document.getElementById('victoryTitleHeading');
        if (heading) {
            DG.motion.animate(heading, [
                { opacity: 0, transform: 'translate3d(0, 14px, 0) scale(0.98)' },
                { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' }
            ], { duration: DG.motion.dur('victory'), easing: DG.motion.EASINGS.out, signal: scope });
        }

        /* Joker reveal is the plot twist: give it its own light and sound. */
        var jokerCard = document.getElementById('jokerRevealCard');
        if (jokerCard && jokerCard.style.display !== 'none') {
            DG.motion.enter(jokerCard, { duration: DG.motion.dur('role'), distance: 20 });
            if (jokerWon) DG.audio.play('victory_fanfare');
        }
    }

    /* =================================================================
       8. ROSTER & TIMER OBSERVERS
       Both only read what the game has already rendered. Neither can
       change a player's status or the remaining time.
       ================================================================= */
    function wrapRoster() {
        if (typeof global.renderLobbyPlayers !== 'function' || global.renderLobbyPlayers.__dgWrapped) return;
        var original = global.renderLobbyPlayers;

        var wrapped = function () {
            var container = document.getElementById('lobbyPlayerList');
            var before = container ? container.childElementCount : 0;
            var result = original.apply(this, arguments);
            try { decorateRoster(before); } catch (_) {}
            return result;
        };
        wrapped.__dgWrapped = true;
        global.renderLobbyPlayers = wrapped;
    }

    function decorateRoster(previousCount) {
        var container = document.getElementById('lobbyPlayerList');
        if (!container) return;

        var rows = Array.prototype.slice.call(container.children);
        rows.forEach(function (row, index) {
            row.classList.add('dg-player-row');

            var text = row.textContent || '';
            /* The game marks the host and the local player with its own
               pills; we read those rather than re-deriving them. */
            var isHost = /میزبان|Host/.test(text);
            var isMe = /شما|\(You\)/.test(text);

            row.classList.toggle('dg-player-row--host', isHost);
            row.classList.toggle('dg-player-row--me', isMe);

            /* New arrivals animate in; sittings that were already there do not. */
            if (index >= previousCount && index >= 0) {
                DG.motion.enter(row, { duration: DG.motion.dur('card'), distance: 10 });
            }
        });
    }

    /* Persian/Arabic-Indic digits -> ASCII, so the clock can be read
       regardless of the active language. */
    function parseClock(text) {
        if (!text) return null;
        var ascii = String(text).replace(/[\u06F0-\u06F9]/g, function (ch) {
            return String(ch.charCodeAt(0) - 0x06F0);
        }).replace(/[\u0660-\u0669]/g, function (ch) {
            return String(ch.charCodeAt(0) - 0x0660);
        });
        var match = ascii.match(/(\d+)\s*:\s*(\d+)/);
        if (!match) return null;
        return parseInt(match[1], 10) * 60 + parseInt(match[2], 10);
    }

    function wrapTimer() {
        if (typeof global.updateRoomClock !== 'function' || global.updateRoomClock.__dgWrapped) return;
        var original = global.updateRoomClock;

        var wrapped = function () {
            var result = original.apply(this, arguments);
            try { markTimerUrgency(); } catch (_) {}
            return result;
        };
        wrapped.__dgWrapped = true;
        global.updateRoomClock = wrapped;
    }

    function markTimerUrgency() {
        var card = document.getElementById('roundTimerCard');
        var value = document.getElementById('mbTimerValue');
        if (!card || !value) return;

        var remaining = parseClock(value.textContent);
        if (remaining == null) return;

        card.classList.toggle('dg-timer--urgent', remaining <= 60);
    }

    /* =================================================================
       9. SOUND SETTINGS
       Settings owns exactly one sound switch (the night/lamplight toggle
       over #settingSfxToggle). An earlier version of this panel grew a
       second, independently-stored switch for the same thing, so the two
       could disagree — sound off in one place, on in the other. The panel
       now carries only the volume; that one switch drives the master
       audio controller as well as the legacy playSfx().
       ================================================================= */
    function mountSoundSettings() {
        var settings = document.getElementById('screen-settings');
        if (!settings || document.getElementById('dgSoundPanel')) return;

        var d = dom();
        var panel = d.el('div', 'card dg-sound-panel');
        panel.id = 'dgSoundPanel';
        panel.innerHTML =
            '<div>' +
                '<span class="dg-eyebrow">' + (isFa() ? 'صدا' : 'SOUND') + '</span>' +
                '<div style="font-size:13px;font-weight:700;margin-top:2px;">' +
                    (isFa() ? 'میزان صدای جلوه‌ها' : 'Effect volume') +
                '</div>' +
            '</div>' +
            '<label class="dg-volume">' +
                '<span class="dg-mono" style="font-size:9px;letter-spacing:.14em;">' +
                    (isFa() ? 'میزان صدا' : 'VOLUME') +
                '</span>' +
                '<input type="range" id="dgVolumeRange" min="0" max="100" step="5" value="' +
                    Math.round(DG.audio.state().volume * 100) + '" />' +
            '</label>';

        /* Place it above the legacy audio block if we can find it. */
        settings.appendChild(panel);

        /* The visible switch is the authority for "is sound on", so the
           master controller follows it instead of keeping its own copy. */
        var toggle = document.getElementById('settingSfxToggle');
        var range = document.getElementById('dgVolumeRange');
        var volumeRow = panel.querySelector('.dg-volume');

        var syncAudio = function () {
            var on = toggle ? toggle.checked : true;
            DG.audio.setEnabled(on);
            if (range) range.disabled = !on;
            if (volumeRow) volumeRow.classList.toggle('is-muted', !on);
        };
        if (toggle) toggle.addEventListener('change', syncAudio);
        syncAudio();

        if (range) {
            range.addEventListener('input', function () {
                DG.audio.setVolume(Number(range.value) / 100);
            });
            range.addEventListener('change', function () {
                DG.audio.play('click');
            });
        }
    }

    /* =================================================================
       10. HOME / BRIEFING CHROME
       Adds the case-file header the lobby and home lack, using data the
       game already renders.
       ================================================================= */
    function decorateHome() {
        /* Retired: the eyebrow collided with the legacy sticky app header
           and clipped against the safe area. Kept as a documented no-op
           rather than silently deleting the intent. */
        return;
        /* eslint-disable no-unreachable */
        var home = document.getElementById('screen-home');
        if (!home || home.querySelector('.dg-home-head')) return;

        var d = dom();
        var snapshot = info() || {};
        var head = d.el('div', 'dg-home-head');
        head.innerHTML =
            '<div class="dg-home-head__brand">' +
                '<span class="dg-eyebrow dg-mono">' +
                    (isFa() ? 'بایگانی پرونده‌های جنایی' : 'CRIMINAL ARCHIVE') +
                '</span>' +
                '<span class="dg-home-head__rule"></span>' +
            '</div>';
        home.insertBefore(head, home.firstChild);
    }

    /* =================================================================
       BOOT
       ================================================================= */
    function boot() {
        if (state.booted) return;
        state.booted = true;

        dom();
        DG.motion.detectTier();

        /* Order matters: wrap audio before anything triggers a sound. */
        wrapAudio();
        wrapScreenTransitions();
        wrapPackageRenderer();
        wrapElimination();
        wrapRoundTransition();
        wrapVictories();
        wrapRoster();
        wrapTimer();

        mountSoundSettings();

        /* The game may build the settings screen later; retry once the
           first interaction settles, without polling forever. */
        setTimeout(mountSoundSettings, 1200);

        /* If the game already opened a screen before we booted, reconcile. */
        try {
            var activeScreen = document.querySelector('.screen.active');
            if (activeScreen && activeScreen.id) {
                onScreenEntered(activeScreen.id.replace('screen-', ''));
            }
        } catch (_) {}

        document.body.classList.add('dg-ready');
    }

    DG.experience = {
        boot: boot,
        mountDossier: mountDossier,
        replayEnvelope: replayEnvelope,
        info: info,
        state: state,
        /* Observers exposed for automated verification and manual QA. */
        observers: {
            markTimerUrgency: markTimerUrgency,
            decorateRoster: decorateRoster,
            parseClock: parseClock
        }
    };

    /* The game's language switch rebuilds its own data-i18n markup; the
       panels this layer builds by hand have to be rebuilt too, or they stay
       frozen in the language they were born in. */
    function whenLanguageChanges(event) {
        try {
            var panel = document.getElementById('dgSoundPanel');
            if (panel && panel.parentNode) panel.parentNode.removeChild(panel);
            mountSoundSettings();
        } catch (_) {}

        ['dg-victory-mark', 'dg-elim-stamp', 'dg-briefing', 'dg-round-banner'].forEach(function (cls) {
            try {
                Array.prototype.forEach.call(document.querySelectorAll('.' + cls), function (node) {
                    if (node.parentNode) node.parentNode.removeChild(node);
                });
            } catch (_) {}
        });

        try {
            var active = document.querySelector('.screen.active');
            if (active && active.id) onScreenEntered(active.id.replace('screen-', ''));
        } catch (_) {}
    }
    try {
        global.addEventListener('dg:language', whenLanguageChanges);
    } catch (_) {}

    /* Boot after the game script has defined its globals. The DG files are
       loaded after the game script; this is simply the safe path. */
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
    /* One late pass for anything constructed asynchronously at startup. */
    setTimeout(boot, 400);

})(window);
