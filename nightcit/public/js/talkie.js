// Чат и рация за рулём. Слышно всех, кто сейчас ездит по этому городу; микрофон включают сами, а чужие голоса можно выключить.
const $ = (id) => document.getElementById(id), NEAR = 8; // со сколькими ближайшими держим связь
const KEY = 'nightcit-ears';

export function createTalkie({ voice, send, note, me, others, driving, busy, spot }) {
  let ears = true, mic = false, open = false, asked = 0, told = null, fresh = 0;
  try { ears = localStorage.getItem(KEY) !== 'off'; } catch { /* закрытый режим */ }
  const quiet = new Set(); // кого лично не слышу и не читаю
  const list = [];
  const at = (p) => (p.drive.f ? { x: p.drive.f[0], z: p.drive.f[1] } : p.drive);
  const near = () => {
    const here = spot();
    return others().filter((p) => p.drive && p.ears && (p.town ?? 'almaty') === (me().town ?? 'almaty') && !quiet.has(p.id))
      .sort((a, b) => Math.hypot(at(a).x - here.x, at(a).z - here.z) - Math.hypot(at(b).x - here.x, at(b).z - here.z)).slice(0, NEAR);
  };
  function show() {
    $('d-mic').ariaPressed = String(mic);
    $('d-mic').ariaLabel = mic ? 'Микрофон включён. Выключить' : 'Микрофон выключен. Включить';
    $('d-ears').dataset.on = ears;
    $('d-ears').lastElementChild.textContent = ears ? 'Слышу всех' : 'Тишина';
  }
  function tell() {
    const on = driving() && ears;
    if (told === on) return;
    told = on;
    send({ t: 'ears', on });
  }
  async function start() {
    asked = performance.now();
    await voice.start(me().id, near().map((p) => p.id), 0, { quiet: !mic, hello: 'Микрофон включён: вас слышат все, кто ездит по городу' });
    if (mic && !voice.on()) mic = false, show();
  }
  $('d-mic').onclick = () => {
    if (busy()) return note('Сначала закончите разговор по телефону');
    mic = !mic;
    if (mic && !ears) setEars(true);
    show();
    tell();
    start();
    if (!mic) note('Микрофон выключен', 1800);
  };
  function setEars(on) {
    ears = on;
    if (!on) {
      mic = false;
      if (!busy()) voice.stop();
    }
    try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* закрытый режим */ }
    show();
    tell();
  }
  $('d-ears').onclick = () => {
    setEars(!ears);
    note(ears ? 'Слышно голоса и чат игроков' : 'Тишина: голоса и чат игроков выключены', 2500);
  };

  // ---------- чат ----------
  const draw = () => {
    $('chat-fresh').textContent = fresh || '';
    if (!open) return;
    $('talk-list').replaceChildren(...(list.length ? list.map((m) => {
      const p = Object.assign(document.createElement('p'), { className: m.id === me().id ? 'mine' : '' });
      p.append(Object.assign(document.createElement('b'), { textContent: `${m.name}: ` }), m.text);
      return p;
    }) : [Object.assign(document.createElement('p'), { textContent: 'Пока тихо. Напишите первым: увидят все игроки.' })]));
    $('talk-list').scrollTop = 1e6;
  };
  const toggle = (on = !open) => {
    open = on;
    $('d-talk').hidden = !on;
    if (on) fresh = 0;
    else $('talk-msg').blur();
    draw();
  };
  const say = (text) => text.trim() && send({ t: 'chat', text: text.trim() });
  $('d-chat').onclick = () => toggle();
  $('talk-close').onclick = () => toggle(false);
  $('talk-form').onsubmit = (e) => {
    e.preventDefault();
    say($('talk-msg').value);
    $('talk-msg').value = '';
  };
  for (const b of $('talk-quick').children) b.onclick = () => (say(b.textContent), toggle(false));
  addEventListener('keydown', (e) => {
    if (!driving()) return;
    if (e.code === 'KeyY' && !/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName)) {
      e.preventDefault();
      toggle(true);
      $('talk-msg').focus();
    } else if (e.code === 'Escape' && open) toggle(false);
  });
  show();

  return {
    // пришло сообщение: false — показывать не надо
    heard(m) {
      if (m.id !== me()?.id && (quiet.has(m.id) || (driving() && !ears))) return false;
      list.push(m);
      if (list.length > 40) list.shift();
      if (!open && m.id !== me()?.id) fresh = Math.min(99, fresh + 1);
      draw();
      return true;
    },
    quiet: (id) => quiet.has(id),
    hush(id) {
      const on = !quiet.has(id);
      quiet[on ? 'add' : 'delete'](id);
      voice.mute(id, on);
      return on;
    },
    // раз в секунду: новые соседи, кто говорит
    frame() {
      tell();
      if (busy()) return;
      if (!driving() || !ears) return void (asked && (voice.stop(), asked = 0, mic = false, show()));
      const people = near();
      if (!voice.live()) {
        if (people.length && performance.now() - asked > 4000) start();
      } else for (const p of people) if (!voice.has(p.id) && me().id < p.id) voice.meet(p.id);
      const names = voice.talking().map((id) => others().find((p) => p.id === id)?.name).filter(Boolean);
      $('d-speak').replaceChildren(...names.map((n) => Object.assign(document.createElement('span'), { textContent: `🎙 ${n}` })));
    },
  };
}
