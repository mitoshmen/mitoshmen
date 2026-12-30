// Голосовой чат в той-холле. Звук идёт напрямую между игроками (WebRTC), сервер только знакомит их.
const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };

export function createVoice({ send, note, onChange }) {
  const peers = new Map(); // id -> { pc, audio, queue }
  let mic = null, myId = 0, only = 0; // only — разговор по телефону: слышен один собеседник

  function drop(id) {
    const p = peers.get(id);
    if (!p) return;
    p.pc.close();
    p.audio?.remove();
    peers.delete(id);
  }

  function peer(id) {
    let p = peers.get(id);
    if (p) return p;
    const pc = new RTCPeerConnection(ICE);
    p = { pc, audio: null, queue: [] };
    peers.set(id, p);
    for (const track of mic.getTracks()) pc.addTrack(track, mic);
    pc.onicecandidate = (e) => e.candidate && send({ t: 'rtc', to: id, data: { ice: e.candidate } });
    pc.ontrack = (e) => {
      p.audio ??= document.body.appendChild(Object.assign(document.createElement('audio'), { autoplay: true }));
      p.audio.srcObject = e.streams[0];
    };
    pc.onconnectionstatechange = () => ['failed', 'closed'].includes(pc.connectionState) && drop(id);
    return p;
  }

  async function handle({ from, data }) {
    if (!mic || (only && from !== only)) return;
    if (data.hello) {
      // звонит тот, у кого номер меньше, чтобы не звонили оба сразу
      if (myId < from) {
        const { pc } = peer(from);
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
    if (!mic) return;
    for (const id of [...peers.keys()]) {
      send({ t: 'rtc', to: id, data: { bye: true } });
      drop(id);
    }
    mic.getTracks().forEach((t) => t.stop());
    mic = null;
    only = 0;
    onChange(false);
  }

  async function start(id, others, one = 0) {
    if (mic) stop();
    myId = id;
    only = one;
    try {
      mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      return note('Микрофон не разрешён');
    }
    onChange(true);
    if (!one) note('Микрофон включён: вас слышат гости зала, у которых он тоже включён');
    for (const other of others) send({ t: 'rtc', to: other, data: { hello: 1 } });
  }

  return { start, stop, on: () => !!mic, handle: (m) => handle(m).catch(() => drop(m.from)) };
}
