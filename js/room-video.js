// The camera of who turns it on, sent straight from browser to browser (WebRTC). The room's server
// only carries the few messages that set the link up: the picture never goes through it.
const ICE = { iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }] };

// me(): my number in the room. signal(to, data) sends to one player. shown(id, stream) hands over theirs.
export function createVideo({ me, signal, shown }) {
  const peers = new Map();                 // id -> { pc, sender, making, ignoring }

  function peer(id) {
    let p = peers.get(id);
    if (p) return p;
    const pc = new RTCPeerConnection(ICE);
    peers.set(id, p = { pc, sender: null, making: false, ignoring: false });
    pc.onnegotiationneeded = async () => {
      try { p.making = true; await pc.setLocalDescription(); signal(id, { description: pc.localDescription }); }
      catch (e) { console.warn('video', e); } finally { p.making = false; }
    };
    pc.onicecandidate = e => { if (e.candidate) signal(id, { candidate: e.candidate }); };
    pc.ontrack = e => shown(id, e.streams[0] || new MediaStream([e.track]));
    return p;
  }

  return {
    // What either side sent. When both offer at once, the later arrival gives way ("perfect negotiation").
    async receive(id, data) {
      const p = peer(id), { pc } = p;
      try {
        if (data?.description) {
          const clash = data.description.type === 'offer' && (p.making || pc.signalingState !== 'stable');
          p.ignoring = clash && me() < id;
          if (p.ignoring) return;
          await pc.setRemoteDescription(data.description);
          if (data.description.type === 'offer') { await pc.setLocalDescription(); signal(id, { description: pc.localDescription }); }
        } else if (data?.candidate) {
          await pc.addIceCandidate(data.candidate).catch(e => { if (!p.ignoring) throw e; });
        }
      } catch (e) { console.warn('video', e); }
    },
    // Give everyone my camera, or take it back (track null).
    send(ids, track) {
      for (const id of ids) {
        if (!track && !peers.get(id)?.sender) continue;
        const p = peer(id);
        if (!p.sender) {
          p.sender = p.pc.addTrack(track, new MediaStream([track]));
          const how = p.sender.getParameters();
          if (how.encodings?.length) { how.encodings[0].maxBitrate = 300000; p.sender.setParameters(how).catch(() => {}); }
        } else if (p.sender.track !== track) p.sender.replaceTrack(track).catch(e => console.warn('video', e));
      }
    },
    drop(id) { peers.get(id)?.pc.close(); peers.delete(id); },
  };
}
