// Pre-game player setup. The caller owns applying the returned seats to the quiz.
(() => {
    const keys = [['A', 'S'], ['J', 'K'], ['Z', 'X'], ['V', 'B'], ['Q', 'W'], ['O', 'P']];
    const avatars = [['Politician', 'PO'], ['Cosmic-Wanderer', 'CW'], ['The-Distorted', 'TD'], ['The-Distorted-White', 'TW'], ['The-Masked-Enigma', 'ME'], ['Doctor-Glass', 'DG']];
    const generatedName = Symbol.for('eliasQuiz.generatedPlayerName');
    const sounds = ['Chimes', 'Chord', 'Ding', 'Notify', 'Recycle', 'Ring In', 'Ring Out', 'Start', 'Tada', 'Balloon', 'Battery Critical', 'Battery Low', 'Critical Stop', 'Default', 'Ding', 'Error', 'Exclamation', 'Hardware Fail', 'Hardware Insert', 'Hardware Remove', 'Information Bar', 'Logoff', 'Logon', 'Menu Command', 'Minimize', 'Notify', 'Pop-up Blocked', 'Print Complete', 'Recycle', 'Restore', 'Ring In', 'Ring Out', 'Shutdown', 'Startup'];
    const bindings = [['left', 'Buzz / ja'], ['right', 'Nej']];
    const number = value => String(value).padStart(2, '0');
    const upper = value => value.toLocaleUpperCase('sv-SE');
    const isIndex = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
    const reserved = (code, label) => /^(KeyN|KeyM)$/.test(code) || /^[NM]$/i.test(label);
    function makeSeat(i, initial = {}) {
        const binding = (side, fallback) => typeof initial[side] === 'string' && initial[side]
            ? initial[side] : `Key${fallback}`;
        const label = (side, code) => upper(typeof initial[side + 'Label'] === 'string' && initial[side + 'Label']
            ? initial[side + 'Label'] : code.replace(/^(Key|Digit)/, ''));
        const left = binding('left', keys[i][0]), right = binding('right', keys[i][1]);
        return {
            name: typeof initial.name === 'string' ? initial.name : `Spelare ${i + 1}`,
            [generatedName]: typeof initial.name !== 'string' || initial[generatedName] === true,
            avatar: isIndex(initial.avatar, 0, avatars.length - 1) ? initial.avatar : i % avatars.length,
            left, right, leftLabel: label('left', left), rightLabel: label('right', right),
            buzzSound: isIndex(initial.buzzSound, 0, sounds.length) ? initial.buzzSound : i + 1
        };
    }

    window.createQuizSetup = function ({ screen = document.querySelector('.jeopardy-screen'), initial, onStart, onFocusChange,
        avatarUrl = i => `images/quiz/characters/thumbs/${avatars[i][0]}.png?v=chars2` } = {}) {
        if (!screen) throw new Error('Quizsetup kräver en .jeopardy-screen.');

        const doc = screen.ownerDocument;
        const draft = keys.map((_, i) => makeSeat(i, initial?.[i] ?? {}));
        let count = Array.isArray(initial) && initial.length ? Math.min(keys.length, initial.length) : 3;
        let capture = null, previousFocus = null, disposed = false;
        const blocked = new Set();
        const help = 'Välj en avatar och två tangenter per spelare.';

        function node(tag, className = '', text) {
            const el = doc.createElement(tag);
            if (className) el.className = className;
            if (text !== undefined) el.textContent = text;
            return el;
        }
        function button(className, text, click) {
            const el = node('button', className, text);
            el.type = 'button';
            el.addEventListener('click', click);
            return el;
        }
        function option(value, text) {
            const el = node('option', '', text);
            el.value = String(value);
            return el;
        }

        const element = node('div', 'qsetup');
        element.id = 'quiz-setup';
        element.hidden = true;
        element.setAttribute('role', 'dialog');
        element.setAttribute('aria-labelledby', 'qsetup-title');

        const panel = node('div', 'qsetup-panel');
        const header = node('header', 'qsetup-header');
        const heading = node('div', 'qsetup-heading');
        const title = node('h2', 'qsetup-title', 'VEM SPELAR?');
        title.id = 'qsetup-title';
        title.tabIndex = -1;
        heading.append(node('p', 'qsetup-brand', 'ELIAS QUIZ'), title);
        const countLabel = node('label', 'qsetup-count');
        const countSelect = node('select', 'qsetup-field');
        countSelect.append(...keys.map((_, i) => option(i + 1, number(i + 1))));
        countSelect.value = String(count);
        countLabel.append(node('span', 'qsetup-label', 'Antal spelare'), countSelect);
        header.append(heading, countLabel);

        const scroll = node('div', 'qsetup-scroll');
        const cards = node('div', 'qsetup-cards');
        scroll.append(cards);
        const footer = node('footer', 'qsetup-footer');
        const status = node('p', 'qsetup-status', help);
        status.setAttribute('role', 'status');
        const start = button('qsetup-start', undefined, startQuiz);
        const arrow = node('span', 'qsetup-start-arrow');
        arrow.setAttribute('aria-hidden', 'true');
        start.append(arrow, node('span', 'qsetup-start-text', 'SPELA'));
        footer.append(status, start);
        const audio = node('audio');
        audio.hidden = true;
        audio.preload = 'none';
        audio.volume = .55;
        panel.append(header, scroll, footer);
        element.append(panel, audio);
        screen.appendChild(element);

        function setStatus(message = help, error = false) {
            status.textContent = message;
            status.classList.toggle('qsetup-error', error);
        }
        function listen(id) {
            audio.pause();
            if (!id) return;
            audio.src = `images/quiz/buzz-sounds/${number(id)}.mp3`;
            audio.play().catch(() => {
                if (!element.hidden && audio.getAttribute('src') === `images/quiz/buzz-sounds/${number(id)}.mp3`) {
                    setStatus('Det gick inte att spela upp buzzerljudet.', true);
                }
            });
        }
        function seatName(i) {
            return draft[i].name.trim() || `Spelare ${i + 1}`;
        }
        function getSeats() {
            return draft.slice(0, count).map((seat, i) => ({
                ...seat, name: seatName(i), [generatedName]: !seat.name.trim() || seat[generatedName]
            }));
        }
        function keyOwner(code, exceptIndex, exceptSide) {
            for (let i = 0; i < count; i++) {
                for (const [side, label] of bindings) {
                    if ((i !== exceptIndex || side !== exceptSide) && draft[i][side] === code) return { i, label };
                }
            }
            return null;
        }
        function validate() {
            for (let i = 0; i < count; i++) {
                for (const [side, label] of bindings) {
                    const seat = draft[i];
                    if (reserved(seat[side], seat[side + 'Label'])) return `Spelare ${i + 1} (${label}): N och M är musikknappar.`;
                    if (keyOwner(seat[side], i, side)) return `Tangenten ${seat[side + 'Label']} används flera gånger. Välj olika tangenter.`;
                }
            }
            return '';
        }
        function reportBindings() {
            const error = validate();
            setStatus(error || help, !!error);
        }
        function endCapture() {
            if (!capture) return;
            capture.button.classList.remove('qsetup-capturing');
            capture = null;
        }
        function handleKey(e) {
            // Focus stays on the active key button, so there is no document key listener.
            if (!capture || e.target !== capture.button) return;
            if (e.key === 'Tab') {
                endCapture();
                reportBindings();
                return;
            }
            e.preventDefault();
            e.stopPropagation();
            if (e.key === 'Escape') {
                endCapture();
                setStatus('Tangentvalet avbröts.');
                return;
            }
            if (e.repeat || e.isComposing) return;
            if (!e.code || e.code === 'Unidentified' || e.key.length !== 1 || e.key === ' ' || e.ctrlKey || e.altKey || e.metaKey) {
                setStatus('Välj en bokstav, siffra eller symbol. Esc avbryter.', true);
                return;
            }
            if (reserved(e.code, e.key)) {
                setStatus('N och M styr musiken. Välj en annan tangent.', true);
                return;
            }
            const { i, side, cap, sync } = capture;
            const owner = keyOwner(e.code, i, side);
            if (owner) {
                setStatus(`Tangenten används redan av spelare ${owner.i + 1} (${owner.label}). Välj en annan.`, true);
                return;
            }
            draft[i][side] = e.code;
            draft[i][side + 'Label'] = upper(e.key);
            cap.textContent = draft[i][side + 'Label'];
            sync();
            endCapture();
            const error = validate();
            setStatus(error || `Tangenten ${draft[i][side + 'Label']} är vald.`, !!error);
        }
        function renderCards() {
            cards.replaceChildren(...draft.slice(0, count).map((seat, i) => {
                const card = node('section', 'qsetup-card');
                const title = node('h3', 'qsetup-card-heading');
                title.id = `qsetup-player-${i + 1}`;
                title.append(node('span', 'qsetup-card-number', number(i + 1)), node('span', '', 'Spelare'));
                card.setAttribute('aria-labelledby', title.id);

                const nameLabel = node('label', 'qsetup-name');
                const name = node('input', 'qsetup-field');
                name.type = 'text';
                name.maxLength = 24;
                name.autocomplete = 'off';
                name.value = seat.name;
                name.setAttribute('aria-label', `Namn på spelare ${i + 1}`);
                name.addEventListener('input', () => { seat.name = name.value; seat[generatedName] = false; });
                nameLabel.append(node('span', 'qsetup-label', 'Namn'), name);

                const avatarGroup = node('div', 'qsetup-avatars');
                avatarGroup.setAttribute('role', 'group');
                avatarGroup.setAttribute('aria-label', `Avatar för spelare ${i + 1}`);
                const choices = node('div', 'qsetup-choices');
                avatarGroup.append(node('span', 'qsetup-label', 'Avatar'), choices);
                avatars.forEach(([slug, initials], id) => {
                    const label = slug.replaceAll('-', ' ');
                    const pick = button('qsetup-avatar', undefined, () => {
                        if (!name.value.trim() || seat[generatedName]) {
                            name.value = seat.name = label;
                            seat[generatedName] = true;
                        }
                        seat.avatar = id;
                        Array.from(choices.children).forEach((el, j) => el.setAttribute('aria-pressed', String(j === id)));
                    });
                    pick.setAttribute('aria-label', label);
                    pick.setAttribute('aria-pressed', String(id === seat.avatar));
                    pick.title = label;
                    const img = node('img');
                    img.src = avatarUrl(id);
                    img.alt = '';
                    img.draggable = false;
                    const fallback = node('span', 'qsetup-avatar-static', initials);
                    fallback.setAttribute('aria-hidden', 'true');
                    pick.append(img, fallback);
                    choices.append(pick);
                });

                const controls = node('div', 'qsetup-bindings');
                for (const [side, label] of bindings) {
                    const cap = node('kbd', '', seat[side + 'Label']);
                    const key = button('qsetup-key', undefined, () => {
                        endCapture();
                        key.focus();
                        capture = { i, side, button: key, cap, sync };
                        key.classList.add('qsetup-capturing');
                        setStatus(`Spelare ${i + 1} · ${label}: tryck på en tangent. Esc avbryter.`);
                    });
                    const sync = () => key.setAttribute('aria-label', `Spelare ${i + 1}, ${label}: ${seat[side + 'Label']}. Ändra tangent`);
                    key.append(node('span', 'qsetup-label', label), cap);
                    sync();
                    key.addEventListener('blur', () => {
                        if (capture?.button === key) {
                            endCapture();
                            reportBindings();
                        }
                    });
                    controls.append(key);
                }

                const soundRow = node('div', 'qsetup-sound');
                const soundLabel = node('label', 'qsetup-sound-label');
                const select = node('select', 'qsetup-field');
                select.setAttribute('aria-label', `Buzzerljud för spelare ${i + 1}`);
                select.append(option(0, 'Tyst'), ...sounds.map((label, j) => option(j + 1, `${number(j + 1)} · ${label}`)));
                select.value = String(seat.buzzSound);
                const preview = button('qsetup-preview', undefined, () => listen(seat.buzzSound));
                preview.setAttribute('aria-label', `Provlyssna på spelare ${i + 1}:s buzzerljud`);
                preview.title = 'Provlyssna';
                preview.disabled = !seat.buzzSound;
                const playIcon = node('span', 'qsetup-preview-icon', '▶');
                playIcon.setAttribute('aria-hidden', 'true');
                preview.append(playIcon);
                select.addEventListener('change', () => {
                    seat.buzzSound = Number(select.value);
                    preview.disabled = !seat.buzzSound;
                    audio.pause();
                });
                soundLabel.append(node('span', 'qsetup-label', 'Buzzerljud'), select);
                soundRow.append(soundLabel, preview);
                card.append(title, avatarGroup, nameLabel, controls, soundRow);
                return card;
            }));
        }
        function startQuiz() {
            if (element.hidden) return;
            const error = validate();
            if (error) {
                setStatus(error, true);
                return;
            }
            const seats = getSeats();
            close();
            onStart?.(seats);
        }
        function open() {
            if (disposed || !element.hidden) return;
            previousFocus = doc.activeElement;
            // Disable the board, menu and draggable tokens while leaving music usable.
            for (const sibling of screen.children) {
                if (sibling === element || sibling.classList.contains('jeopardy-music-hud') || sibling.inert) continue;
                sibling.inert = true;
                blocked.add(sibling);
            }
            element.hidden = false;
            scroll.scrollTop = 0;
            reportBindings();
            title.focus({ preventScroll: true });
            onFocusChange?.(true);
        }
        function close() {
            if (element.hidden) return;
            const restoreFocus = element.contains(doc.activeElement);
            endCapture();
            element.hidden = true;
            audio.pause();
            for (const sibling of blocked) sibling.inert = false;
            blocked.clear();
            if (restoreFocus && previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
            previousFocus = null;
            onFocusChange?.(false);
        }
        function dispose() {
            if (disposed) return;
            disposed = true;
            try {
                close();
            } finally {
                element.removeEventListener('keydown', handleKey);
                audio.removeAttribute('src');
                audio.load();
                element.remove();
            }
        }

        element.addEventListener('keydown', handleKey);
        countSelect.addEventListener('change', () => {
            endCapture();
            audio.pause();
            count = Number(countSelect.value);
            renderCards();
            reportBindings();
        });
        renderCards();
        return { open, close, getSeats, dispose, element };
    };
})();
