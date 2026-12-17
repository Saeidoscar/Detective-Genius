/* =====================================================================
   DETECTIVE GENIUS — EVIDENCE DOSSIER
   ---------------------------------------------------------------------
   Presents the player's assigned evidence package as physical case
   documents instead of plain text cards.

   WHAT IT DOES NOT DO
   * It does not alter, reinterpret or generate evidence. It renders the
     exact q1/a1..q3/a3 values the game already produced.
   * It does not decide what is private. The caller declares the access
     mode ('private' | 'public'); the wording follows the game's own
     rules for when a package has been disclosed.
   ===================================================================== */
(function (global) {
    'use strict';

    var DG = global.DG = global.DG || {};
    var inspector = null;
    var inspectorScope = null;

    function h() { return DG.dom; }

    function copy(key, mode) {
        var fa = h().lang() === 'fa';
        var dict = {
            dossierTitle:  fa ? 'پرونده مدارک' : 'EVIDENCE DOSSIER',
            sheet:         fa ? 'برگ' : 'SHEET',
            exhibit:       fa ? 'مدرک' : 'EXHIBIT',
            question:      fa ? 'سوال' : 'QUESTION',
            answer:        fa ? 'پاسخ' : 'ANSWER',
            privateNote:   fa ? 'محرمانه — فقط برای چشم شما' : 'PRIVATE — your eyes only',
            publicNote:    fa ? 'افشا شده — در دسترس همه' : 'DISCLOSED — visible to all',
            sourceUnknown: fa ? 'منبع: ناشناس' : 'source: unknown',
            inspect:       fa ? 'بزرگ‌نمایی و بررسی' : 'Open & inspect',
            close:         fa ? 'بستن' : 'Close',
            hint:          fa ? 'برای بررسی، روی هر برگ ضربه بزنید' : 'Tap a sheet to inspect it',
            empty:         fa ? 'هنوز مدرکی تحویل نشده است.' : 'No evidence has been issued yet.'
        };
        if (key === 'accessNote') return mode === 'public' ? dict.publicNote : dict.privateNote;
        return dict[key] || key;
    }

    /* Which Q/A pairs exist in this package, in the game's fixed order. */
    function pairs(pkg) {
        if (!pkg) return [];
        var out = [];
        [1, 2, 3].forEach(function (i) {
            var q = pkg['q' + i];
            var a = pkg['a' + i];
            if ((q != null && String(q).trim() !== '') || (a != null && String(a).trim() !== '')) {
                out.push({ index: i, q: q || '', a: a || '' });
            }
        });
        return out;
    }

    /* -----------------------------------------------------------------
       Sheet — one document page
       ----------------------------------------------------------------- */
    function buildSheet(pair, opts, position) {
        var d = h();
        var sheet = d.el('article', 'dg-sheet dg-paper dg-paper--creased');
        sheet.setAttribute('tabindex', '0');
        sheet.setAttribute('role', 'button');
        sheet.setAttribute('aria-label', copy('exhibit') + ' ' + pair.index + ' — ' + copy('inspect'));

        /* Slight, deterministic stack rotation: physical, not random so
           the same document always sits the same way. */
        sheet.style.setProperty('--dg-sheet-rot', (position % 2 === 0 ? -0.55 : 0.65) + 'deg');

        sheet.innerHTML =
            '<div class="dg-sheet__id dg-mono">' + copy('exhibit') + ' ' +
                String(pair.index).padStart(2, '0') + '</div>' +
            '<div class="dg-doc-head">' +
                '<span>' + d.escape(opts.caseNumber || '') + '</span>' +
                '<span>' + copy('sheet') + ' ' + pair.index + '/3</span>' +
            '</div>' +
            '<div class="dg-sheet__q">' +
                '<span class="dg-sheet__label dg-mono">' + copy('question') + '</span>' +
                '<p class="dg-doc-title">' + d.escape(pair.q) + '</p>' +
            '</div>' +
            '<div class="dg-doc-answer">' +
                '<span class="dg-doc-answer__label">' + copy('answer') + '</span>' +
                d.escape(pair.a) +
            '</div>' +
            '<div class="dg-sheet__foot">' +
                '<span class="dg-hand">' + copy('sourceUnknown') + '</span>' +
                '<span class="dg-mono dg-sheet__access">' + copy('accessNote', opts.mode) + '</span>' +
            '</div>';

        /* Inspection is a real action, not decoration. */
        var open = function () { inspect(pair, opts); };
        sheet.addEventListener('click', open);
        sheet.addEventListener('keydown', function (event) {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                open();
            }
        });

        return sheet;
    }

    /* -----------------------------------------------------------------
       Mount — renders the dossier into an existing container
       ----------------------------------------------------------------- */
    function mount(container, options) {
        if (!container) return;
        options = options || {};

        var d = h();
        var list = pairs(options.pkg);

        container.innerHTML = '';
        container.classList.add('dg-dossier');
        /* Mark early: the caller uses this to avoid redundant rebuilds, and
           an empty dossier is still a mounted dossier. */
        container.setAttribute('data-dg-mounted', 'true');

        var head = d.el('div', 'dg-dossier__head');
        head.innerHTML =
            '<div>' +
                '<span class="dg-eyebrow">' + d.escape(options.caseNumber || '') + '</span>' +
                '<strong class="dg-dossier__title">' + copy('dossierTitle') + '</strong>' +
            '</div>' +
            '<span class="dg-stamp ' + (options.mode === 'public' ? 'dg-stamp--closed' : 'dg-stamp--gold') + '">' +
                (options.mode === 'public' ? copy('publicNote') : copy('privateNote')) +
            '</span>';
        container.appendChild(head);

        if (!list.length) {
            var empty = d.el('p', 'dg-dossier__empty', copy('empty'));
            container.appendChild(empty);
            return;
        }

        var stack = d.el('div', 'dg-dossier__stack');
        list.forEach(function (pair, i) {
            stack.appendChild(buildSheet(pair, options, i));
        });
        container.appendChild(stack);

        var hint = d.el('p', 'dg-dossier__hint', copy('hint'));
        container.appendChild(hint);

        /* Animate the sheets in as a stack being dealt. */
        DG.motion.stagger(stack.children, { duration: DG.motion.dur('doc'), distance: 14, step: 70 });
    }

    /* -----------------------------------------------------------------
       Inspector — full-page reading view
       Zooming to inspect matters: the point of the dossier is that you
       can actually read and study the document.
       ----------------------------------------------------------------- */
    function inspect(pair, opts) {
        var d = h();
        closeInspector(true);

        inspectorScope = DG.motion.scope();
        inspector = d.el('div', 'dg-inspector');
        inspector.setAttribute('role', 'dialog');
        inspector.setAttribute('aria-modal', 'true');
        inspector.setAttribute('aria-label', copy('exhibit') + ' ' + pair.index);

        var page = d.el('div', 'dg-inspector__page dg-paper dg-paper--creased dg-paper--perf');
        page.innerHTML =
            '<div class="dg-doc-head">' +
                '<span>' + copy('exhibit') + ' ' + String(pair.index).padStart(2, '0') + '</span>' +
                '<span>' + d.escape(opts.caseNumber || '') + '</span>' +
            '</div>' +
            '<div class="dg-sheet__q">' +
                '<span class="dg-sheet__label dg-mono">' + copy('question') + '</span>' +
                '<p class="dg-inspector__q">' + d.escape(pair.q) + '</p>' +
            '</div>' +
            '<hr class="dg-rule" />' +
            '<div class="dg-sheet__q">' +
                '<span class="dg-sheet__label dg-mono">' + copy('answer') + '</span>' +
                '<p class="dg-inspector__a">' + d.escape(pair.a) + '</p>' +
            '</div>' +
            '<div class="dg-inspector__foot">' +
                '<span class="dg-mono">' + copy('accessNote', opts.mode) + '</span>' +
            '</div>';

        var closeBtn = d.el('button', 'btn dg-inspector__close', copy('close'));
        closeBtn.type = 'button';

        inspector.appendChild(page);
        inspector.appendChild(closeBtn);
        document.body.appendChild(inspector);
        document.body.classList.add('dg-locked');

        closeBtn.addEventListener('click', function () { closeInspector(false); });
        inspector.addEventListener('click', function (event) {
            if (event.target === inspector) closeInspector(false);
        });

        var keyHandler = function (event) {
            if (event.key === 'Escape') closeInspector(false);
        };
        document.addEventListener('keydown', keyHandler);
        inspector._keyHandler = keyHandler;

        DG.audio.play('click');
        DG.motion.enter(page, { name: 'doc', distance: 18, scale: 0.985 });
        try { closeBtn.focus({ preventScroll: true }); } catch (_) {}
    }

    function closeInspector(immediate) {
        var el = inspector;
        if (!el) return;
        inspector = null;

        var teardown = function () {
            try { if (el._keyHandler) document.removeEventListener('keydown', el._keyHandler); } catch (_) {}
            try { if (el.parentNode) el.parentNode.removeChild(el); } catch (_) {}
            try { document.body.classList.remove('dg-locked'); } catch (_) {}
            if (inspectorScope && inspectorScope.dispose) inspectorScope.dispose();
            inspectorScope = null;
        };

        if (immediate || DG.motion.reduced()) { teardown(); return; }
        DG.motion.exit(el, { duration: DG.motion.dur('card') }).then(teardown, teardown);
    }

    DG.dossier = {
        mount: mount,
        inspect: inspect,
        close: closeInspector,
        pairs: pairs
    };

})(window);
