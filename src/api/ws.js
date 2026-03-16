/**
 * WebSocket client for Kidz Bingo. Connects to /ws (same origin or proxy).
 * Usage: createConnection() then send/listen.
 */
const WS_PATH = typeof window !== "undefined" && window.location.protocol === "https:" ? "wss:" : "ws:";
const WS_URL = `${WS_PATH}//${window.location.host}/ws`;

let ws = null;
const listeners = new Set();

export function createConnection() {
  if (ws && ws.readyState === WebSocket.OPEN) return ws;
  if (ws) {
    try { ws.close(); } catch (_) {}
    ws = null;
  }
  ws = new WebSocket(WS_URL);
  ws.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      listeners.forEach((fn) => fn(data));
    } catch (_) {}
  };
  return ws;
}

function getSocket() {
  if (ws && (ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING)) {
    ws = null;
  }
  return ws || createConnection();
}

export function send(msg) {
  const socket = getSocket();
  if (socket.readyState !== WebSocket.OPEN) {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        socket.removeEventListener("open", onOpen);
        socket.removeEventListener("error", onError);
        reject(new Error("Connection timeout"));
      }, 12000);
      function onOpen() {
        clearTimeout(timeout);
        socket.removeEventListener("error", onError);
        socket.send(JSON.stringify(msg));
        resolve();
      }
      function onError(e) {
        clearTimeout(timeout);
        socket.removeEventListener("open", onOpen);
        reject(e);
      }
      socket.addEventListener("open", onOpen, { once: true });
      socket.addEventListener("error", onError, { once: true });
    });
  }
  socket.send(JSON.stringify(msg));
  return Promise.resolve();
}

export function onMessage(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getReadyState() {
  return ws?.readyState ?? WebSocket.CLOSED;
}

export function close() {
  if (ws) {
    ws.close();
    ws = null;
  }
}
