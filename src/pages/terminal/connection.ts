const defaultRetentionMs = 30 * 60_000;

export interface TerminalConnection {
  readonly readyState: number;
  send(data: string | Uint8Array): void;
  close(): void;
}

interface TerminalCallbacks {
  ready(): void;
  output(data: string | ArrayBuffer): void;
  reconnecting(): void;
  disconnected(): void;
}

export function connectTerminal(initialURL: string, callbacks: TerminalCallbacks): TerminalConnection {
  let retentionMs = defaultRetentionMs;
  const customMinutes = Number(new URLSearchParams(window.location.search).get("retention_minutes"));
  if (Number.isInteger(customMinutes) && customMinutes >= 1 && customMinutes <= 1440) { const url = new URL(initialURL); url.searchParams.set("retention_seconds", String(customMinutes * 60)); initialURL = url.toString(); retentionMs = customMinutes * 60_000; }
  let socket: WebSocket | null = null;
  let requestID: string | undefined;
  let waiting = false;
  let closed = false;
  let retryUntil = 0;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let heartbeat: ReturnType<typeof setInterval> | undefined;

  function stop() {
    closed = true;
    clearTimeout(retryTimer);
    clearInterval(heartbeat);
    if (socket?.readyState === WebSocket.OPEN || socket?.readyState === WebSocket.CONNECTING) {
      socket.close(1000);
    }
  }

  function finish() {
    if (!closed) {
      stop();
      callbacks.disconnected();
    }
  }

  function waitForResume() {
    if (!waiting) {
      waiting = true;
      retryUntil = Date.now() + retentionMs;
      callbacks.reconnecting();
    }
  }

  function open() {
    if (closed) return;
    if (waiting && Date.now() >= retryUntil) {
      finish();
      return;
    }

    const url = new URL(initialURL);
    if (requestID !== undefined) {
      url.pathname += "/resume";
      url.search = "";
      url.searchParams.set("request_id", requestID);
    } else {
      url.searchParams.set("resume", "1");
    }
    const connection = new WebSocket(url);
    connection.binaryType = "arraybuffer";
    socket = connection;
    let negotiated = false;
    let heartbeatSentAt: number | undefined;

    connection.onopen = () => {
      if (closed) return;
      if (!waiting) callbacks.ready();
      heartbeat = setInterval(() => {
        if (connection.readyState !== WebSocket.OPEN) return;
        if (negotiated && heartbeatSentAt !== undefined) {
          if (Date.now() - heartbeatSentAt >= 35_000) {
            connection.close(4000, "Terminal heartbeat timed out");
          }
          return;
        }
        heartbeatSentAt = Date.now();
        connection.send(JSON.stringify({ type: "heartbeat" }));
      }, 10_000);
    };

    connection.onmessage = (event: MessageEvent<string | ArrayBuffer>) => {
      if (closed) return;
      if (typeof event.data === "string") {
        const message = parseControl(event.data);
        if (message?.type === "assigned" && typeof message.request_id === "string") {
          requestID = message.request_id;
          if (typeof message.retention_seconds === "number" && message.retention_seconds >= 60 && message.retention_seconds <= 86400) retentionMs = message.retention_seconds * 1000;
          negotiated = true;
          return;
        }
        if (negotiated && message) {
          switch (message.type) {
            case "ready":
              waiting = false;
              callbacks.ready();
              break;
            case "abort":
              waitForResume();
              break;
            case "terminate":
              finish();
              break;
            case "heartbeat":
              heartbeatSentAt = undefined;
              break;
          }
          return;
        }
      }
      callbacks.output(event.data);
    };

    connection.onclose = () => {
      clearInterval(heartbeat);
      socket = null;
      if (closed) return;
      if (requestID === undefined) {
        finish();
        return;
      }
      waitForResume();
      retryTimer = setTimeout(open, 2_000);
    };
  }

  open();
  return {
    get readyState() {
      if (waiting && !closed) return WebSocket.CONNECTING;
      return socket?.readyState ?? WebSocket.CLOSED;
    },
    send(data) {
      if (!waiting && socket?.readyState === WebSocket.OPEN) socket.send(data);
    },
    close: stop,
  };
}

function parseControl(data: string): { type: string; request_id?: unknown; retention_seconds?: unknown } | undefined {
  try {
    const value = JSON.parse(data);
    if (value && typeof value.type === "string") return value;
  } catch {
    // Legacy informational text is displayed in the terminal.
  }
}
