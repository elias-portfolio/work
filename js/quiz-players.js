// Local seats for the shared-screen quiz. Scores live only for the current board.
window.createQuizPlayers = function ({ bar, votes, canConfigure }) {
    const defaults = [['A','S'], ['J','K'], ['Z','X'], ['V','B'], ['Q','W'], ['O','P']];
    const avatars = ['Politician', 'Cosmic-Wanderer', 'The-Distorted', 'The-Distorted-White', 'The-Masked-Enigma', 'Doctor-Glass'];
    // Doctor Glass är den animerade "jobbar nu"-valen (WebP), övriga är stillbilder.
    const avatarExt = { 'Doctor-Glass': 'webp' };
    const avatarUrl = id => `images/quiz/characters/thumbs/${avatars[id]}.${avatarExt[avatars[id]] || 'png'}?v=chars2`;
    // Keep name provenance through the seat handoff without adding a public string field.
    const generatedName = Symbol.for('eliasQuiz.generatedPlayerName');
    function avatarImage(id) {
        const img = document.createElement('img');
        img.src = avatarUrl(id);
        img.alt = ''; img.className = 'qp-avatar'; img.width = img.height = 32;
        return img;
    }
    const sounds = ['Chimes','Chord','Ding','Notify','Recycle','Ring In','Ring Out','Start','Tada','Balloon','Battery Critical','Battery Low','Critical Stop','Default','Ding','Error','Exclamation','Hardware Fail','Hardware Insert','Hardware Remove','Information Bar','Logoff','Logon','Menu Command','Minimize','Notify','Pop-up Blocked','Print Complete','Recycle','Restore','Ring In','Ring Out','Shutdown','Startup'];
    const sound = node('audio'); sound.hidden = true; sound.preload = 'none'; sound.volume = .55; bar.append(sound);
    function buzz(id) {
        sound.pause(); if (!id) return;
        sound.src = `images/quiz/buzz-sounds/${String(id).padStart(2,'0')}.mp3`;
        sound.play().catch(() => {});
    }
    const makeSeat = i => ({name: `Spelare ${i+1}`, [generatedName]: true, score: 0, buzzSound: i+1, avatar:i % avatars.length,
        left: `Key${defaults[i][0]}`, right: `Key${defaults[i][1]}`,
        leftLabel: defaults[i][0], rightLabel: defaults[i][1]});
    let seats = [makeSeat(0)], current = 0, draft = [], capture = null, editing = -1;
    function node(tag, text) {return Object.assign(document.createElement(tag), {textContent: text || ''});}
    const button = (text, click) => {
        const b = node('button', text); b.type = 'button'; b.addEventListener('click', click); return b;
    };
    const scoreList = node('div'); scoreList.className = 'qp-scores';
    const setup = button('Spelare', openSetup); setup.setAttribute('aria-haspopup', 'dialog');
    const dlg = node('dialog'); dlg.className = 'qp-dialog'; dlg.setAttribute('aria-label', 'Spelarinställningar');
    const title = node('h2','Vilka spelar?');
    const countLabel = node('label','Antal spelare '), count = node('select');
    for (let i=1;i<=6;i++) count.add(new Option(String(i),String(i)));
    countLabel.append(count);
    const rows = node('div'); rows.className='qp-rows';
    const message = node('p'); message.setAttribute('role','status');
    const help = node('p','Välj två olika tangenter per spelare. Första tangenten buzzrar. Båda används för att styra i Zatacka. Efter facit ger spelarnumret poäng.');
    const save = button('Klar', saveSetup), cancel = button('Avbryt', () => dlg.close());
    dlg.append(title, countLabel, help, rows, message, save, cancel);
    bar.append(setup, scoreList, dlg);
    count.addEventListener('change', () => { capture=null; message.textContent=''; renderRows(); });
    dlg.addEventListener('close', () => { capture=null; sound.pause(); });
    const layer = bar.closest('.jeopardy-shell').querySelector('.qp-float-layer');
    const tokens = [];
    let expanded = -1;
    function syncTokens() {
        while (tokens.length > seats.length) tokens.pop().wrap.remove();
        seats.forEach((seat,i) => {
            let t=tokens[i];
            if (!t) {
                const wrap=node('div'); wrap.className='qp-token';
                const anchor=button('', e => {
                    if (e.detail && t.dragged) {t.dragged=false;return;}
                    // Klick på gubben ger den spelaren ordet: ingen automatisk turordning.
                    current=i;
                    expanded=expanded===i?-1:i; refresh();
                });
                const info=node('span'); info.className='qp-token-info'; info.id=`qp-seat-info-${i}`;
                const img=avatarImage(seat.avatar); img.draggable=false;
                const number=node('small',String(i+1));anchor.append(img,number);anchor.setAttribute('aria-controls',info.id);
                wrap.append(anchor,info); layer.append(wrap);
                t={wrap,anchor,info,img,x:.012+i*.115,y:.979,dragged:false};tokens.push(t);
                let down=null;
                anchor.addEventListener('pointerdown', e=>{
                    if (!e.isPrimary || e.button!==0) return;
                    down={id:e.pointerId,x:e.clientX,y:e.clientY,px:t.x,py:t.y}; t.dragged=false;
                    anchor.setPointerCapture(e.pointerId);
                });
                anchor.addEventListener('pointermove', e=>{
                    if (!down || down.id!==e.pointerId) return;
                    const dx=e.clientX-down.x,dy=e.clientY-down.y;
                    if(!t.dragged && Math.hypot(dx,dy)<5) return;
                    t.dragged=true;expanded=-1;
                    const r=layer.getBoundingClientRect(),w=wrap.offsetWidth,h=wrap.offsetHeight;
                    t.x=Math.max(0,Math.min(1,down.px+dx/Math.max(1,r.width-w)));
                    t.y=Math.max(0,Math.min(1,down.py+dy/Math.max(1,r.height-h)));syncTokens();
                });
                anchor.addEventListener('lostpointercapture',()=>{down=null;});
            }
            t.wrap.style.left=`calc(${t.x*100}% - ${t.x} * var(--token-size))`;
            t.wrap.style.top=`calc(${t.y*100}% - ${t.y} * var(--token-size))`;
            t.wrap.classList.toggle('qp-near-right',t.x>.52);t.wrap.classList.toggle('qp-near-bottom',t.y>.5);
            t.wrap.classList.toggle('qp-selected',i===expanded);t.wrap.classList.toggle('qp-current',i===current);
            t.anchor.setAttribute('aria-expanded',String(i===expanded));t.anchor.setAttribute('aria-label',`Visa ${seat.name}, ${seat.score} poäng`);
            const path=avatarUrl(seat.avatar);if(t.img.getAttribute('src')!==path)t.img.src=path;
            t.info.textContent=`${i+1}. ${seat.name} · ${seat.score} poäng${i===current?' · Din tur':''}`;t.info.hidden=i!==expanded;
        });
    }
    function refresh() {
        setup.disabled = !canConfigure();
        renderScores();
        syncTokens();
    }
    // Poängen går att skriva in för hand: klicka siffran och skriv talet.
    function renderScores() {
        if (editing >= 0) return; // det öppna fältet behåller det man skriver
        scoreList.replaceChildren(...seats.map((s,i) => {
            const pill=button(`${i+1}. ${s.name}: ${s.score}`, () => editScore(i));
            pill.className='qp-score-pill';pill.title='Klicka för att skriva in poängen';
            if (i===current) pill.classList.add('qp-active');
            return pill;
        }));
    }
    function editScore(i) {
        if (!seats[i]) return;
        closeScoreEdit(true);                                  // avsluta ett öppet fält först
        const pill=scoreList.children[i]; if(!pill) return;
        editing=i;
        const input=node('input');
        input.type='number';input.step='1';input.inputMode='numeric';input.className='qp-score-input';
        input.value=String(seats[i].score);
        input.setAttribute('aria-label',`Poäng för ${seats[i].name}`);
        input.addEventListener('keydown', e => {
            e.stopPropagation();
            if (e.key==='Enter') {e.preventDefault();closeScoreEdit(true);}
            else if (e.key==='Escape') {e.preventDefault();closeScoreEdit(false);}
        });
        input.addEventListener('blur', () => closeScoreEdit(true));
        pill.replaceWith(input);
        input.focus();input.select();
    }
    function closeScoreEdit(save) {
        const input=editing>=0 ? scoreList.querySelector('.qp-score-input') : null;
        if (!input) {editing=-1;return;}
        const index=editing, raw=input.value.trim(), value=Number(raw);
        editing=-1;
        if (save && /^-?\d+$/.test(raw) && Number.isSafeInteger(value)) seats[index].score=value;
        refresh();
    }
    function openSetup() {
        if (!canConfigure()) return;
        draft = defaults.map((_,i) => ({...(seats[i] || makeSeat(i))}));
        count.value=String(seats.length); capture=null; message.textContent=''; renderRows(); dlg.showModal();
    }
    function renderRows() {
        rows.replaceChildren();
        draft.slice(0,Number(count.value)).forEach((s,i) => {
            const row=node('div'); row.className='qp-row';
            const name=node('input'); name.type='text'; name.maxLength=24; name.value=s.name; name.setAttribute('aria-label',`Namn på spelare ${i+1}`);
            name.addEventListener('input',()=>{s.name=name.value; s[generatedName]=false;});row.append(name);
            for (const [side,label] of [['left','Buzz / ja'],['right','Nej']]) {
                const b=button(`${label}: ${s[side+'Label']}`, () => {
                    capture={i,side,b,label};message.textContent=`Tryck på tangenten för ${s.name || 'spelaren'}: ${label}.`;
                });
                row.append(b);
            }
            const choices = node('div'); choices.className='qp-avatar-list'; choices.style.flexWrap='wrap'; choices.setAttribute('role','group'); choices.setAttribute('aria-label',`Avatar för spelare ${i+1}`);
            avatars.forEach((slug, id) => {
                const label = slug.replaceAll('-', ' ');
                const pick = button('', () => {
                    if (!name.value.trim() || s[generatedName]) {
                        name.value = s.name = label;
                        s[generatedName] = true;
                    }
                    s.avatar = id;
                    Array.from(choices.children).forEach((el,j)=>el.setAttribute('aria-pressed',String(j===id)));
                });
                pick.setAttribute('aria-label',label); pick.title=label;
                pick.setAttribute('aria-pressed',String(s.avatar===id)); pick.append(avatarImage(id)); choices.append(pick);
            });
            row.append(choices);
            const soundRow = node('div'); soundRow.className='qp-sound-row';
            const soundLabel = node('label', 'Buzzerljud '), select = node('select');
            select.setAttribute('aria-label', `Buzzerljud för spelare ${i+1}`);
            select.add(new Option('Tyst','0'));
            sounds.forEach((label,j) => select.add(new Option(`${String(j+1).padStart(2,'0')} · ${label}`,String(j+1))));
            select.value=String(s.buzzSound);
            select.addEventListener('change', () => { s.buzzSound=Number(select.value); buzz(s.buzzSound); });
            soundLabel.append(select); soundRow.append(soundLabel,button('Provlyssna',()=>buzz(s.buzzSound)));
            row.append(soundRow); rows.append(row);
        });
    }
    function handleKey(e) {
        if (!dlg.open) return false;
        // Setup-skärmen äger tangenterna när den har fokus; stäng en kvarglömd dialog i stället.
        if (e.target && e.target.closest && e.target.closest('#quiz-setup')) {
            if (!capture) dlg.close();
            return true;
        }
        // Let the dialog retain ordinary editing, focus traversal and Escape.
        if (!capture || e.key==='Escape' || e.key==='Tab') { if(e.key==='Tab') capture=null; return true; }
        e.preventDefault();
        if (e.repeat) return true;
        if (!e.code || e.key.length!==1 || e.key===' ' || e.altKey || e.ctrlKey || e.metaKey || e.isComposing) {
            message.textContent='Välj en bokstav, siffra eller symbol utan kortkommando.'; return true;
        }
        if(['KeyN','KeyM'].includes(e.code)) {message.textContent='N byter låt och M byter instrument. Välj en annan tangent.';return true;}
        const {i,side,b,label}=capture;
        if(draft.slice(0,Number(count.value)).some((s,j)=>['left','right'].some(k=>!(i===j && side===k) && s[k]===e.code))) {
            message.textContent='Tangenten används redan. Välj en annan.';return true;
        }
        draft[i][side]=e.code; draft[i][side+'Label']=e.key.toLocaleUpperCase('sv-SE');
        b.textContent=`${label}: ${draft[i][side+'Label']}`; message.textContent='Tangenten är vald.'; capture=null; return true;
    }
    function saveSetup() {
        const chosen=draft.slice(0,Number(count.value));
        const keys=chosen.flatMap(s=>[s.left,s.right]);
        if(new Set(keys).size!==keys.length) {message.textContent='Varje tangent får bara användas en gång.';return;}
        seats=chosen.map((s,i)=>{
            const name = s.name.trim();
            return {...s, name: name || `Spelare ${i+1}`, [generatedName]: !name || s[generatedName], score:0};
        });current=0;editing=-1;dlg.close();refresh();
    }
    // Quizvarianten "pick" startar från en egen setup-skärm: sätt spelarna direkt.
    function applySeats(list) {
        if (!Array.isArray(list) || !list.length || list.length > 6) return false;
        seats = list.slice(0, 6).map((s, i) => {
            const name = String((s && s.name) || '').trim().slice(0, 24);
            const code = v => (typeof v === 'string' && /^[\w]+$/.test(v) ? v : `Key${defaults[i][0]}`);
            const left = code(s && s.left), right = code(s && s.right);
            return {
                name: name || `Spelare ${i+1}`,
                [generatedName]: !name || s?.[generatedName] === true,
                score: 0,
                buzzSound: Number.isInteger(s && s.buzzSound) ? Math.max(0, s.buzzSound) : i + 1,
                avatar: Number.isInteger(s && s.avatar) ? ((s.avatar % avatars.length) + avatars.length) % avatars.length : i % avatars.length,
                left,
                right: right === left ? `Key${defaults[i][1]}` : right,
                leftLabel: String((s && s.leftLabel) || left.replace(/^Key/, '')).toUpperCase(),
                rightLabel: String((s && s.rightLabel) || right.replace(/^Key/, '')).toUpperCase()
            };
        });
        current = 0; editing = -1; refresh();
        return true;
    }
    votes.hidden=true;refresh();
    function addAt(index, delta) {
        if(seats[index] && Number.isSafeInteger(delta)) {seats[index].score+=delta; refresh();}
    }
    return {
        get count(){return seats.length;},get currentIndex(){return current;},get currentName(){return seats[current].name;},get currentScore(){return seats[current].score;},
        playBuzz(index){if(seats[index]) buzz(seats[index].buzzSound);},getSeats:()=>seats.map(s=>({...s})),addAt,add(delta){addAt(current,delta);},
        setScore(index,value){if(seats[index] && Number.isSafeInteger(value)){seats[index].score=value;refresh();}},
        setCurrent(index){if(seats[index]){current=index;refresh();}},
        openSetup,
        applySeats,
        rotate(){current=(current+1)%seats.length;refresh();},resetScores(){seats.forEach(s=>s.score=0);current=0;editing=-1;refresh();},
        finishRapid(perfect){perfect.forEach((yes,i)=>{if(yes)addAt(i,50);});},closeVote(){votes.hidden=true;},refresh,handleKey
    };
};
