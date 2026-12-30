// Голосовой чат: в той-холле, по телефону и по рации между машинами. Можно только слушать, без своего микрофона. Звук идёт напрямую между игроками (WebRTC), сервер только знакомит их.
const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };

export function createVoice({ send, note, onChange }) {
  const deaf = new Set(); // кого не слушаем
  const peers = new Map(); // id -> { pc, audio, queue }
  let mic = null, live = false, myId = 0, only = 0; // only — разговор по телефону: слышен один собеседник

  function drop(id) {
    const p = peers.get(id);
    if (!p) return;
    p.pc.close();
    p.audio?.remove();
    peers.delete(id);
  }

  function peer(id, offer = false) {
    let p = peers.get(id);
    if (p) return p;
    const pc = new RTCPeerConnection(ICE);
    p = { pc, audio: null, queue: [] };
    peers.set(id, p);
    if (mic) for (const track of mic.getTracks()) pc.addTrack(track, mic);
    else if (offer) pc.addTransceiver('audio', { direction: 'recvonly' });
    pc.onicecandidate = (e) => e.candidate && send({ t: 'rtc', to: id, data: { ice: e.candidate } });
    pc.ontrack = (e) => {
      p.audio ??= document.body.appendChild(Object.assign(document.createElement('audio'), { autoplay: true }));
      p.audio.srcObject = e.streams[0];
    };
    pc.onconnectionstatechange = () => ['failed', 'closed'].includes(pc.connectionState) && drop(id);
    return p;
  }

  async function handle({ from, data }) {
    if (!live || deaf.has(from) || (only && from !== only)) return;
    if (data.hello) {
      // звонит тот, у кого номер меньше, чтобы не звонили оба сразу
      if (myId < from) {
        drop(from); // собеседник включил или выключил микрофон: знакомимся заново
        const { pc } = peer(from, true);
        await pc.setLocalDescription();
        send({ t: 'rtc', to: from, data: { sdp: pc.localDescription } });
      } else if (data.hello === 1) send({ t: 'rtc', to: from, data: { hello: 2 } });
    } else if (data.bye) drop(from);
    else if (data.sdp) {
      const p = peer(from);
      await p.pc.setRemoteDescription(data.sdp);
      for (const c of p.queue.splice(0)) await p.pc.addIceCandidate(c);
      if (data.sdp.type === 'offer') {
        await p.pc.setLocalDescription();
        send({ t: 'rtc', to: from, data: { sdp: p.pc.localDescription } });
      }
    } else if (data.ice) {
      const p = peer(from);
      if (p.pc.remoteDescription) await p.pc.addIceCandidate(data.ice);
      else p.queue.push(data.ice);
    }
  }

  function stop() {
    if (!live) return;
    for (const id of [...peers.keys()]) {
      send({ t: 'rtc', to: id, data: { bye: true } });
      drop(id);
    }
    mic?.getTracks().forEach((t) => t.stop());
    mic = null;
    live = false;
    only = 0;
    onChange(false);
  }

  // quiet — только слушать
  async function start(id, others, one = 0, { quiet = false, hello = '' } = {}) {
    stop();
    myId = id;
    only = one;
    if (!quiet) try {
      mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      return note('Микрофон не разрешён');
    }
    live = true;
    onChange(!!mic);
    if (!one && mic) note(hello || 'Микрофон включён: вас слышат гости зала, у которых он тоже включён');
    for (const other of others) send({ t: 'rtc', to: other, data: { hello: 1 } });
  }

  // познакомиться с тем, кто подъехал позже
  const meet = (id) => live && !peers.has(id) && send({ t: 'rtc', to: id, data: { hello: 1 } });
  // кто сейчас говорит: смотрим громкость принятого звука
  const talking = () => [...peers].filter(([, p]) => p.pc.getReceivers?.().some((r) => (r.getSynchronizationSources?.()[0]?.audioLevel ?? 0) > 0.02)).map(([id]) => id);
  const mute = (id, on) => { deaf[on ? 'add' : 'delete'](id); if (on) drop(id); };

  return { start, stop, meet, mute, talking, muted: (id) => deaf.has(id), has: (id) => peers.has(id), live: () => live, on: () => !!mic, handle: (m) => handle(m).catch(() => drop(m.from)) };
}
