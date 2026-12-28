// OBS recording/streaming status (obs-websocket 5) and read-only Twitch chat.
const crypto = require('crypto');
const sha = (s) => crypto.createHash('sha256').update(s).digest('base64');

function obs(port, password, onState) {
  let ws, timer, closed = false;
  const state = { connected: false, recording: false, live: false };
  const push = (patch) => { Object.assign(state, patch); onState({ ...state }); };
  const connect = () => {
    ws = new WebSocket(`ws://127.0.0.1:${Number(port) || 4455}`);
    ws.onmessage = (ev) => {
      const { op, d } = JSON.parse(ev.data);
      if (op === 0) {
        const authentication = d.authentication ? sha(sha(password + d.authentication.salt) + d.authentication.challenge) : undefined;
        ws.send(JSON.stringify({ op: 1, d: { rpcVersion: 1, authentication, eventSubscriptions: 64 } }));
      } else if (op === 2) {
        push({ connected: true });
        for (const t of ['GetRecordStatus', 'GetStreamStatus']) ws.send(JSON.stringify({ op: 6, d: { requestType: t, requestId: t } }));
      } else if (op === 7 && d.responseData) {
        push(d.requestType === 'GetRecordStatus' ? { recording: d.responseData.outputActive } : { live: d.responseData.outputActive });
      } else if (op === 5 && d.eventType === 'RecordStateChanged') push({ recording: d.eventData.outputActive });
      else if (op === 5 && d.eventType === 'StreamStateChanged') push({ live: d.eventData.outputActive });
    };
    ws.onerror = () => {};
    ws.onclose = () => { push({ connected: false, recording: false, live: false }); if (!closed) timer = setTimeout(connect, 5000); };
  };
  connect();
  return () => { closed = true; clearTimeout(timer); ws.close(); };
}

function twitch(channel, onMessage) {
  const name = String(channel).toLowerCase().replace(/[^a-z0-9_]/g, '');
  if (!name) return () => {};
  let ws, timer, closed = false;
  const connect = () => {
    ws = new WebSocket('wss://irc-ws.chat.twitch.tv:443');
    ws.onopen = () => { ws.send('NICK justinfan' + Math.floor(Math.random() * 1e5)); ws.send('JOIN #' + name); };
    ws.onmessage = (ev) => {
      for (const line of String(ev.data).split('\r\n')) {
        if (line.startsWith('PING')) ws.send('PONG :tmi.twitch.tv');
        const m = line.match(/^:(\w+)!\S+ PRIVMSG #\w+ :(.*)$/);
        if (m) onMessage({ user: m[1], text: m[2] });
      }
    };
    ws.onerror = () => {};
    ws.onclose = () => { if (!closed) timer = setTimeout(connect, 5000); };
  };
  connect();
  return () => { closed = true; clearTimeout(timer); ws.close(); };
}

module.exports = { obs, twitch };
