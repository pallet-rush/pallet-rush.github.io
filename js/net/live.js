// Live-Verbindung zwischen zwei Spielern.
// Spieldaten laufen direkt von Gerät zu Gerät über einen WebRTC-Datenkanal.
// Zum Verbindungsaufbau (Angebot/Antwort/ICE) dient der öffentliche PeerJS-Server;
// er sieht nur die Verbindungsdaten, kein Spielgeschehen. Der Server prüft das
// PeerJS-Nachrichtenformat (type/connectionId/…), deshalb halten wir uns genau daran.
// Kommt keine direkte Verbindung zustande (verschiedene Netze, Mobilfunk – die Router lassen
// keinen direkten Weg zu), laufen die Spieldaten ab v0.9.5 ersatzweise über denselben Server:
// verpackt als ICE-Kandidat (sdpMid 'pr'), weil der Server nur solche Nachrichten weiterreicht.
// Erst wenn auch das scheitert, meldet onClose('p2p').

const SERVER = 'wss://0.peerjs.com:443/peerjs';
const PREFIX = 'pallet-rush-live-v1-';
const ICE = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  { urls: 'stun:stun.cloudflare.com:3478' },
];
const RECONNECT_MS = 90000; // so lange versucht der Gastgeber, seinen Raum wiederherzustellen
const P2P_WAIT = 6000;       // ms ohne direkten Datenkanal → über den Server weiterleiten
const RELAY_TIMEOUT = 10000; // ms ohne Antwort über den Server → aufgeben

export const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function newCode() {
  const a = new Uint32Array(4);
  crypto.getRandomValues(a);
  return Array.from(a, (v) => CODE_CHARS[v % CODE_CHARS.length]).join('');
}
export const validCode = (c) => typeof c === 'string' && /^[A-HJ-NP-Z2-9]{4}$/.test(c);

export class LiveLink {
  // hooks: onOpen(), onMessage(obj), onClose(reason)
  constructor(hooks) {
    this.hooks = hooks;
    this.ws = null;
    this.pc = null;
    this.ch = null;
    this.peer = null;
    this.cid = 'dc_' + Math.random().toString(36).slice(2, 12);
    this.connected = false;
    this.closed = false;
    this.cands = [];
    this.timers = [];
    this.relay = false; // true = Spieldaten laufen über den Server statt direkt
    this.outq = [];     // Weiterleitungs-Nachrichten, während die Server-Verbindung neu aufgebaut wird
  }

  // Raum öffnen und auf Gegner warten
  async host(code) {
    this.isHost = true;
    this.id = PREFIX + code;
    await this._open(this.id);
    this._watchVis();
  }

  // Zurück aus einer anderen App: war die App länger weg, kann die Server-Verbindung
  // still abgerissen sein → vorsorglich neu anmelden (Gastgeber ohne Gegner, oder
  // wenn die Spieldaten über den Server laufen).
  _watchVis() {
    this.onVis = () => {
      if (document.hidden) { this.hiddenAt = Date.now(); return; }
      if (this.closed || (this.connected && !this.relay) || !this.hiddenAt || Date.now() - this.hiddenAt < 3000) return;
      if (!this.isHost && !this.connected) return; // Beitretender ohne Verbindung: normaler Ablauf
      this.hiddenAt = 0;
      const old = this.ws;
      this.ws = null; // alter Socket darf beim Schließen nichts mehr auslösen
      try { old?.close(); } catch {}
      this._reconnect(this.connected);
    };
    document.addEventListener('visibilitychange', this.onVis);
  }

  // Raum beitreten
  async join(code) {
    this.id = PREFIX + code + '-' + Math.random().toString(36).slice(2, 8);
    await this._open(this.id);
    this.isHost = false;
    this._watchVis();
    this.peer = PREFIX + code;
    this._makePc();
    this._wire(this.pc.createDataChannel('game', { ordered: true }));
    const offer = await this.pc.createOffer();
    await this.pc.setLocalDescription(offer);
    this._ws({ type: 'OFFER', dst: this.peer, payload: {
      sdp: this._sdp(), type: 'data', connectionId: this.cid, label: this.cid,
      serialization: 'json', reliable: true, metadata: { kind: 'pr' }, browser: 'chrome',
    } });
    // Antwortet niemand, gibt es den Raum nicht
    this._later(10000, () => { if (!this.connected && !this.gotAnswer) this._fail('notfound'); });
    this._later(P2P_WAIT, () => this._goRelay());
  }

  send(obj) {
    if (this.closed) return;
    const s = JSON.stringify(obj);
    if (this.relay) this._rs('m:' + s);
    else if (this.ch && this.ch.readyState === 'open') { try { this.ch.send(s); } catch {} }
  }

  close() {
    if (this.closed) return;
    if (this.peer) this._ws({ type: 'LEAVE', dst: this.peer });
    this.closed = true;
    this._cleanup();
  }

  // ---------- intern ----------
  // keep = Gegner behalten (Spieldaten laufen über den Server weiter)
  async _reconnect(keep = false) {
    if (this.reconnecting || this.closed) return;
    this.reconnecting = true;
    if (!keep) {
      // halb aufgebauter Versuch eines Gegners ist mit der alten Verbindung verloren
      try { this.pc?.close(); } catch {}
      this.pc = null; this.ch = null; this.peer = null; this.cands = [];
    }
    const until = Date.now() + RECONNECT_MS;
    while (!this.closed) {
      if (document.hidden) { await new Promise((r) => document.addEventListener('visibilitychange', r, { once: true })); continue; }
      try { await this._open(this.id); break; }
      catch {
        if (Date.now() > until) { this.reconnecting = false; this._fail(this.connected ? 'left' : 'net'); return; }
        await new Promise((r) => setTimeout(r, 2500)); // z. B. ID noch belegt, bis der Server die alte Verbindung bemerkt
      }
    }
    this.reconnecting = false;
    const q = this.outq;
    this.outq = [];
    for (const m of q) this._ws(m);
  }

  // Direkter Weg klappt nicht → Spieldaten über den Server weiterleiten
  _goRelay() {
    if (this.connected || this.closed || this.relay || !this.peer) return;
    this._toRelay();
    this._rs('h');
    this._later(RELAY_TIMEOUT, () => { if (!this.connected) this._fail('p2p'); });
  }

  _toRelay() {
    this.relay = true;
    const ch = this.ch, pc = this.pc;
    this.ch = null; this.pc = null;
    if (ch) { ch.onopen = ch.onmessage = ch.onclose = null; try { ch.close(); } catch {} }
    if (pc) { pc.onicecandidate = pc.ondatachannel = pc.onconnectionstatechange = null; try { pc.close(); } catch {} }
  }

  // Nachricht über den Server: 'h' = Hallo, 'a' = Antwort, 'm:…' = Spieldaten
  _rs(pr) {
    this._ws({ type: 'CANDIDATE', dst: this.peer, payload: {
      type: 'data', connectionId: this.cid, candidate: { candidate: '', sdpMid: 'pr', sdpMLineIndex: 0, pr },
    } });
  }

  _relayIn(s) {
    if (s === 'h' || s === 'a') {
      if (!this.relay) this._toRelay();
      if (s === 'h') this._rs('a');
      this._up();
    } else if (s.startsWith('m:') && this.relay) this._msg(s.slice(2));
  }

  _later(ms, fn) { this.timers.push(setTimeout(fn, ms)); }

  _open(id) {
    return new Promise((resolve, reject) => {
      const token = Math.random().toString(36).slice(2, 12);
      let ws;
      try { ws = new WebSocket(`${SERVER}?key=peerjs&id=${encodeURIComponent(id)}&token=${token}&version=1.5.4`); }
      catch { reject(new Error('net')); return; }
      this.ws = ws;
      let opened = false;
      const to = setTimeout(() => { if (!opened) { reject(new Error('net')); try { ws.close(); } catch {} } }, 10000);
      ws.onmessage = (e) => {
        if (ws !== this.ws) return;
        let m;
        try { m = JSON.parse(e.data); } catch { return; }
        if (m.type === 'OPEN') { opened = true; clearTimeout(to); resolve(); return; }
        if (!opened && (m.type === 'ID-TAKEN' || m.type === 'ERROR')) { clearTimeout(to); reject(new Error(m.type === 'ID-TAKEN' ? 'taken' : 'net')); return; }
        this._signal(m).catch(() => {});
      };
      ws.onerror = () => { if (!opened) { clearTimeout(to); reject(new Error('net')); } };
      ws.onclose = () => {
        if (!opened || ws !== this.ws || this.closed) return;
        if (this.ch && this.ch.readyState === 'open') return; // direkter Kanal steht, Server nicht mehr nötig
        if (this.relay) { this._reconnect(true); return; } // Spieldaten laufen über den Server → neu anmelden
        // Handy-Apps verlieren die Server-Verbindung, sobald man kurz in eine andere App
        // wechselt (z. B. um den Code zu verschicken). Der Gastgeber meldet seinen Raum
        // dann einfach neu an, statt aufzugeben.
        if (this.isHost && !this.connected) this._reconnect();
        else this._fail(this.connected ? 'left' : 'net');
      };
      clearInterval(this.hb);
      this.hb = setInterval(() => this._ws({ type: 'HEARTBEAT' }), 5000);
    });
  }

  _sdp() {
    const d = this.pc.localDescription;
    return { type: d.type, sdp: d.sdp };
  }

  _ws(m) {
    if (this.ws && this.ws.readyState === 1) {
      try { this.ws.send(JSON.stringify(m)); } catch {}
    } else if (this.relay && m.type === 'CANDIDATE' && this.outq.length < 500) this.outq.push(m);
  }

  _makePc() {
    const pc = new RTCPeerConnection({ iceServers: ICE });
    this.pc = pc;
    pc.onicecandidate = (e) => {
      if (e.candidate && this.peer) this._ws({ type: 'CANDIDATE', dst: this.peer, payload: { candidate: e.candidate.toJSON(), type: 'data', connectionId: this.cid } });
    };
    pc.ondatachannel = (e) => this._wire(e.channel);
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' && !this.connected) this._goRelay();
    };
  }

  _wire(ch) {
    this.ch = ch;
    ch.onopen = () => this._up();
    ch.onmessage = (e) => this._msg(e.data);
    ch.onclose = () => { if (!this.closed) this._fail('left'); };
  }

  _up() {
    if (this.connected || this.closed) return;
    this.connected = true;
    this.hooks.onOpen?.();
  }

  _msg(s) {
    let o;
    try { o = JSON.parse(s); } catch { return; }
    if (o && typeof o === 'object') this.hooks.onMessage?.(o);
  }

  async _signal(m) {
    if (this.closed) return;
    const p = m.payload || {};
    if (m.type === 'OFFER') {
      if (!this.isHost || p.metadata?.kind !== 'pr') return;
      if (this.peer && m.src !== this.peer) { this._ws({ type: 'LEAVE', dst: m.src }); return; } // Raum voll
      this.peer = m.src;
      this.cid = p.connectionId || this.cid;
      this._makePc();
      await this.pc.setRemoteDescription(p.sdp);
      await this._flush();
      const ans = await this.pc.createAnswer();
      await this.pc.setLocalDescription(ans);
      this._ws({ type: 'ANSWER', dst: this.peer, payload: { sdp: this._sdp(), type: 'data', connectionId: this.cid, browser: 'chrome' } });
      this._later(P2P_WAIT, () => this._goRelay());
    } else if (m.type === 'ANSWER') {
      if (m.src !== this.peer || !this.pc) return;
      this.gotAnswer = true;
      await this.pc.setRemoteDescription(p.sdp);
      await this._flush();
    } else if (m.type === 'CANDIDATE') {
      if (m.src !== this.peer) return;
      if (!p.candidate) return;
      if (p.candidate.sdpMid === 'pr') { this._relayIn(String(p.candidate.pr || '')); return; }
      if (this.pc && this.pc.remoteDescription) { try { await this.pc.addIceCandidate(p.candidate); } catch {} }
      else this.cands.push(p.candidate);
    } else if (m.type === 'LEAVE') {
      if (m.src === this.peer) this._fail('left');
    } else if (m.type === 'EXPIRE') {
      if (!this.connected) this._fail('notfound');
    }
  }

  async _flush() {
    const list = this.cands;
    this.cands = [];
    for (const c of list) { try { await this.pc.addIceCandidate(c); } catch {} }
  }

  _fail(reason) {
    if (this.closed) return;
    this.closed = true;
    this._cleanup();
    this.hooks.onClose?.(reason);
  }

  _cleanup() {
    clearInterval(this.hb);
    if (this.onVis) document.removeEventListener('visibilitychange', this.onVis);
    for (const t of this.timers) clearTimeout(t);
    this.timers = [];
    try { this.ch?.close(); } catch {}
    try { this.pc?.close(); } catch {}
    try { this.ws?.close(); } catch {}
  }
}
