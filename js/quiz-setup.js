// Pre-game player setup. The caller owns applying the returned seats to the quiz.
(() => {
    const keys = [['A', 'S'], ['J', 'K'], ['Z', 'X'], ['V', 'B'], ['Q', 'W'], ['O', 'P']];
    const characterPath = 'images/quiz/characters';
    const avatars = ['Politician', 'Cosmic-Wanderer', 'The-Distorted', 'The-Distorted-White', 'The-Masked-Enigma', 'Doctor-Glass'];
    const doctorGlass = avatars.indexOf('Doctor-Glass');
    const characterName = id => avatars[id].replaceAll('-', ' ');
    const portraitUrl = id => `${characterPath}/thumbs/${avatars[id]}.${id === doctorGlass ? 'webp' : 'png'}?v=chars2`;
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
        const avatar = isIndex(initial.avatar, 0, avatars.length - 1) ? initial.avatar : i;
        const autoName = typeof initial.name !== 'string' || !initial.name.trim() || initial[generatedName] === true;
        return {
            name: autoName ? characterName(avatar) : initial.name,
            [generatedName]: autoName,
            avatar,
            left, right, leftLabel: label('left', left), rightLabel: label('right', right),
            buzzSound: isIndex(initial.buzzSound, 0, sounds.length) ? initial.buzzSound : i + 1
        };
    }

    window.createQuizSetup = function ({ screen = document.querySelector('.jeopardy-screen'), initial, onStart, onFocusChange,
        avatarUrl = portraitUrl } = {}) {
        if (!screen) throw new Error('Quizsetup kräver en .jeopardy-screen.');

        const doc = screen.ownerDocument;
        const draft = keys.map((_, i) => makeSeat(i, initial?.[i] ?? {}));
        let count = Array.isArray(initial) && initial.length ? Math.min(keys.length, initial.length) : 3;
        let step = 0, capture = null, previousFocus = null, disposed = false;
        let stopPreview = null, audioAttempt = 0;
        const blocked = new Set();
        const motion = doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)');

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
        const progress = node('p', 'qsetup-sr-only');
        progress.setAttribute('role', 'status');
        const stage = node('div', 'qsetup-stage');
        const status = node('p', 'qsetup-status');
        status.setAttribute('role', 'status');
        const audio = node('audio');
        audio.hidden = true;
        audio.preload = 'none';
        audio.volume = .55;
        panel.append(progress, stage);
        element.append(panel, audio);
        screen.appendChild(element);

        function setStatus(message = '', error = false) {
            status.textContent = message;
            status.classList.toggle('qsetup-error', error);
        }
        function stopAudio() {
            audioAttempt++;
            audio.pause();
        }
        function listen(id) {
            stopAudio();
            if (!id) return;
            const attempt = audioAttempt;
            audio.src = `images/quiz/buzz-sounds/${number(id)}.mp3`;
            audio.play().catch(() => {
                if (attempt === audioAttempt) setStatus('Det gick inte att spela upp buzzerljudet.', true);
            });
        }
        function seatName(i) {
            return draft[i].name.trim() || characterName(draft[i].avatar);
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
        function validate(i) {
            for (const [side, label] of bindings) {
                const seat = draft[i];
                if (reserved(seat[side], seat[side + 'Label'])) return `Spelare ${i + 1} (${label}): N och M är musikknappar.`;
                const owner = keyOwner(seat[side], i, side);
                if (owner) return `Tangenten ${seat[side + 'Label']} används också av spelare ${owner.i + 1} (${owner.label}). Välj olika tangenter.`;
            }
            return '';
        }
        function reportBindings() {
            const error = validate(step - 1);
            setStatus(error, !!error);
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
            const error = validate(i);
            setStatus(error || `Tangenten ${draft[i][side + 'Label']} är vald.`, !!error);
        }
        function heading(text) {
            const heading = node('h2', 'qsetup-title', text);
            heading.id = 'qsetup-title';
            heading.tabIndex = -1;
            return heading;
        }
        function renderCount() {
            const page = node('div', 'qsetup-count-step');
            const title = heading('Hur många spelar?');
            const choices = node('div', 'qsetup-count-choices');
            choices.setAttribute('role', 'group');
            choices.setAttribute('aria-labelledby', title.id);
            keys.forEach((_, i) => {
                const pick = button('qsetup-count-choice', String(i + 1), () => {
                    count = i + 1;
                    setSelection(choices, i);
                    progress.textContent = `Steg 1 av ${count + 1}.`;
                });
                pick.setAttribute('aria-pressed', String(count === i + 1));
                choices.append(pick);
            });
            page.append(title, choices, button('qsetup-action', 'Nästa', () => showStep(1)));
            return { page, title };
        }
        function setSelection(choices, index) {
            Array.from(choices.children).forEach((choice, id) => choice.setAttribute('aria-pressed', String(index === id)));
        }
        function portrait(id, className = '') {
            const picture = node('picture', className);
            if (id === doctorGlass) {
                const still = node('source');
                still.media = '(prefers-reduced-motion: reduce)';
                still.srcset = `${characterPath}/thumbs/Doctor-Glass.png?v=chars2`;
                picture.append(still);
            }
            const img = node('img');
            img.src = avatarUrl(id);
            img.alt = '';
            img.draggable = false;
            picture.append(img);
            return picture;
        }
        function characterStage(scene, id) {
            stopPreview?.();
            stopPreview = null;
            const label = characterName(id);
            const image = portrait(id, 'qsetup-stage-portrait');
            const caption = node('div', 'qsetup-stage-caption');
            caption.append(node('span', 'qsetup-label', 'Vald karaktär'), node('span', 'qsetup-character-name', label));
            scene.replaceChildren(image, caption);
            if (id === doctorGlass) return;

            // Use one viewer for the current selection so late (unlabelled) errors
            // from a previous model cannot replace the new preview.
            const viewer = node('model-viewer', 'qsetup-model');
            const loading = node('span', 'qsetup-loading', 'Laddar 3D-modellen…');
            loading.setAttribute('role', 'status');
            viewer.inert = true;
            viewer.setAttribute('alt', label);
            viewer.setAttribute('loading', 'eager');
            viewer.setAttribute('environment-image', 'neutral');
            viewer.setAttribute('exposure', '1.1');
            viewer.setAttribute('shadow-intensity', '1.4');
            viewer.setAttribute('rotation-per-second', '24deg');
            viewer.setAttribute('auto-rotate-delay', '0');
            const syncMotion = () => viewer.toggleAttribute('auto-rotate', !motion?.matches);
            syncMotion();
            motion?.addEventListener('change', syncMotion);

            const timeout = setTimeout(fallback, 45000);
            function cleanup() {
                clearTimeout(timeout);
                motion?.removeEventListener('change', syncMotion);
                viewer.removeEventListener('load', ready);
                viewer.removeEventListener('error', fallback);
                viewer.remove();
            }
            function ready() {
                clearTimeout(timeout);
                scene.classList.add('qsetup-model-ready');
                loading.hidden = true;
            }
            function fallback() {
                cleanup();
                stopPreview = null;
                scene.classList.remove('qsetup-model-ready');
                loading.hidden = false;
                loading.textContent = '3D inte tillgänglig · visar porträtt';
            }
            stopPreview = () => {
                cleanup();
                scene.classList.remove('qsetup-model-ready');
            };
            viewer.addEventListener('load', ready, { once: true });
            viewer.addEventListener('error', fallback);
            viewer.setAttribute('src', `${characterPath}/${avatars[id]}.glb`);
            scene.append(viewer, loading);
        }
        function renderPlayer(i) {
            const seat = draft[i];
            const page = node('div', 'qsetup-player-step');
            const title = heading(`Spelare ${i + 1} av ${count}`);
            const scene = node('div', 'qsetup-scene');
            const controls = node('div', 'qsetup-controls');
            const nameLabel = node('label', 'qsetup-name');
            const name = node('input', 'qsetup-field');
            name.type = 'text';
            name.maxLength = 24;
            name.autocomplete = 'off';
            name.value = seat.name;
            name.addEventListener('input', () => { seat.name = name.value; seat[generatedName] = false; });
            nameLabel.append(node('span', 'qsetup-label', 'Namn'), name);

            const roster = node('div', 'qsetup-roster');
            const rosterTitle = node('p', 'qsetup-label', 'Välj karaktär');
            const choices = node('div', 'qsetup-choices');
            rosterTitle.id = 'qsetup-roster-title';
            choices.setAttribute('role', 'group');
            choices.setAttribute('aria-labelledby', rosterTitle.id);
            roster.append(rosterTitle, choices);
            avatars.forEach((_, id) => {
                const label = characterName(id);
                const pick = button('qsetup-avatar', undefined, () => {
                    if (!name.value.trim() || seat[generatedName]) {
                        name.value = seat.name = label;
                        seat[generatedName] = true;
                    }
                    if (seat.avatar !== id) {
                        seat.avatar = id;
                        setSelection(choices, id);
                        characterStage(scene, id);
                    }
                });
                pick.setAttribute('aria-label', label);
                pick.setAttribute('aria-pressed', String(id === seat.avatar));
                pick.title = label;
                pick.append(portrait(id));
                choices.append(pick);
            });

            const keyRow = node('div', 'qsetup-bindings');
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
                keyRow.append(key);
            }

            const soundRow = node('div', 'qsetup-sound');
            const soundLabel = node('label');
            const select = node('select', 'qsetup-field');
            select.append(option(0, 'Tyst'), ...sounds.map((label, j) => option(j + 1, `${number(j + 1)} · ${label}`)));
            select.value = String(seat.buzzSound);
            const preview = button('qsetup-preview', '▶', () => listen(seat.buzzSound));
            preview.setAttribute('aria-label', 'Provlyssna på buzzerljudet');
            preview.title = 'Provlyssna';
            preview.disabled = !seat.buzzSound;
            select.addEventListener('change', () => {
                seat.buzzSound = Number(select.value);
                preview.disabled = !seat.buzzSound;
                stopAudio();
            });
            soundLabel.append(node('span', 'qsetup-label', 'Buzzerljud'), select);
            soundRow.append(soundLabel, preview);
            controls.append(roster, nameLabel, keyRow, soundRow, status);

            const footer = node('footer', 'qsetup-footer');
            footer.append(button('qsetup-back', 'Tillbaka', () => showStep(step - 1)),
                button('qsetup-action', 'Klar', confirmPlayer));
            characterStage(scene, seat.avatar);
            page.append(title, scene, controls, footer);
            return { page, title };
        }
        function showStep(next) {
            if (element.hidden) return;
            endCapture();
            stopAudio();
            stopPreview?.();
            stopPreview = null;
            step = next;
            const { page, title } = step ? renderPlayer(step - 1) : renderCount();
            stage.replaceChildren(page);
            progress.textContent = `Steg ${step + 1} av ${count + 1}.`;
            if (step) reportBindings();
            element.scrollTop = 0;
            title.focus({ preventScroll: true });
        }
        function confirmPlayer() {
            if (element.hidden) return;
            const error = validate(step - 1);
            if (error) {
                setStatus(error, true);
                return;
            }
            if (step < count) {
                showStep(step + 1);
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
            const gameScreen = screen.closest('.jeopardy-screen') || screen;
            for (let layer = element; layer !== gameScreen; layer = layer.parentElement) {
                for (const sibling of layer.parentElement.children) {
                    if (sibling === layer || sibling.classList.contains('jeopardy-music-hud') || sibling.inert) continue;
                    sibling.inert = true;
                    blocked.add(sibling);
                }
            }
            element.hidden = false;
            showStep(0);
            onFocusChange?.(true);
        }
        function close() {
            if (element.hidden) return;
            const restoreFocus = element.contains(doc.activeElement);
            endCapture();
            element.hidden = true;
            stopAudio();
            stopPreview?.();
            stopPreview = null;
            stage.replaceChildren();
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

        return { open, close, getSeats, dispose, element };
    };
})();
