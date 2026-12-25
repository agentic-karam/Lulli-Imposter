import type { GameState, GuestView } from "@/lib/game/types";
import { api, ApiError } from "./api";

export type GameView = { access: "guest"; game: GuestView } | { access: "member"; state: GameState };
export type Snapshot = {
  view: GameView | null;
  notFound: boolean;
  /** live: socket open. catching-up: polling instead. offline: the server can't be reached. */
  link: "live" | "catching-up" | "offline";
};

const POLL_WITH_SOCKET = 15_000;
const POLL_WITHOUT_SOCKET = 2_000;
const PING_EVERY = 10_000;
const SILENCE_LIMIT = 24_000;
const OPEN_TIMEOUT = 8_000;
const MAX_BACKOFF = 8_000;

/**
 * Keeps one phone in sync. The socket only says "something changed"; the data always comes
 * from an authorised fetch. So a dropped, duplicated or late socket message can't put a
 * phone in a wrong state, and polling covers for the socket whenever it is down.
 */
export class LiveGame {
  private snapshot: Snapshot = { view: null, notFound: false, link: "catching-up" };
  private listeners = new Set<() => void>();
  private running = false;
  private socket: WebSocket | null = null;
  private lastHeard = 0;
  private attempts = 0;
  private failures = 0;
  private fetching = false;
  private again = false;
  private pollTimer?: ReturnType<typeof setTimeout>;
  private reconnectTimer?: ReturnType<typeof setTimeout>;
  private openTimer?: ReturnType<typeof setTimeout>;
  private pingTimer?: ReturnType<typeof setInterval>;

  constructor(private code: string) {}

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    if (this.listeners.size === 1) this.start();
    return () => {
      this.listeners.delete(listener);
      if (!this.listeners.size) this.stop();
    };
  };
  getSnapshot = () => this.snapshot;

  private set(patch: Partial<Snapshot>) {
    const open = this.socket?.readyState === WebSocket.OPEN;
    const link = this.failures >= 2 ? "offline" : open ? "live" : "catching-up";
    this.snapshot = { ...this.snapshot, link, ...patch };
    this.listeners.forEach((l) => l());
  }

  private start() {
    this.running = true;
    document.addEventListener("visibilitychange", this.wake);
    window.addEventListener("online", this.wake);
    window.addEventListener("pageshow", this.wake);
    window.addEventListener("offline", this.lost);
    this.pingTimer = setInterval(this.ping, PING_EVERY);
    void this.refresh();
  }
  private stop() {
    this.running = false;
    document.removeEventListener("visibilitychange", this.wake);
    window.removeEventListener("online", this.wake);
    window.removeEventListener("pageshow", this.wake);
    window.removeEventListener("offline", this.lost);
    clearInterval(this.pingTimer);
    clearTimeout(this.pollTimer);
    this.dropSocket();
    clearTimeout(this.reconnectTimer);
  }

  /** Fetches the current state. Calls made while one is in flight collapse into one more fetch. */
  refresh = async (): Promise<void> => {
    if (this.fetching) {
      this.again = true;
      return;
    }
    this.fetching = true;
    clearTimeout(this.pollTimer);
    try {
      const view = await api<GameView>(`/api/games/${this.code}`);
      this.failures = 0;
      this.set({ view, notFound: false });
      if (view.access === "member") this.openSocket();
      else this.dropSocket();
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) this.set({ notFound: true });
      else {
        this.failures++;
        this.set({});
      }
    } finally {
      this.fetching = false;
      if (this.again && this.running) {
        this.again = false;
        void this.refresh();
      } else this.schedulePoll();
    }
  };

  private schedulePoll() {
    clearTimeout(this.pollTimer);
    if (!this.running || this.snapshot.notFound) return;
    const wait = this.socket?.readyState === WebSocket.OPEN ? POLL_WITH_SOCKET : POLL_WITHOUT_SOCKET;
    this.pollTimer = setTimeout(() => {
      if (document.hidden) this.schedulePoll();
      else void this.refresh();
    }, wait);
  }

  private openSocket() {
    if (!this.running || this.socket || this.reconnectTimer) return;
    const url = new URL(`/api/games/${this.code}/ws`, location.href);
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(url);
    this.socket = ws;
    this.openTimer = setTimeout(() => this.socket === ws && this.reconnect(), OPEN_TIMEOUT);
    ws.onopen = () => {
      if (this.socket !== ws) return ws.close();
      clearTimeout(this.openTimer);
      this.lastHeard = Date.now();
      this.set({});
      this.schedulePoll();
    };
    ws.onmessage = (event) => {
      if (this.socket !== ws) return;
      this.lastHeard = Date.now();
      this.attempts = 0; // Only a socket that really delivers resets the backoff.
      if (String(event.data).includes('"changed"')) void this.refresh();
    };
    ws.onclose = () => this.socket === ws && this.reconnect();
  }

  private dropSocket() {
    const ws = this.socket;
    this.socket = null;
    clearTimeout(this.openTimer);
    if (ws && ws.readyState <= WebSocket.OPEN) ws.close();
  }

  /** Waits a little longer each time, with jitter so twelve phones don't all return at once. */
  private reconnect(now = false) {
    this.dropSocket();
    clearTimeout(this.reconnectTimer);
    const wait = now ? 0 : Math.min(MAX_BACKOFF, 500 * 2 ** this.attempts++) * (0.5 + Math.random() / 2);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = undefined;
      if (this.snapshot.view?.access === "member") this.openSocket();
    }, wait);
    this.set({});
    this.schedulePoll();
  }

  /** A sleeping phone can keep a dead socket that still looks open, so silence counts as closed. */
  private ping = () => {
    if (this.socket?.readyState !== WebSocket.OPEN) return;
    if (Date.now() - this.lastHeard > SILENCE_LIMIT) this.reconnect(true);
    else this.socket.send("ping");
  };

  /** Screen unlocked, tab reopened, or signal back: don't wait for any timer. */
  private wake = () => {
    if (document.hidden) return;
    void this.refresh();
    if (this.snapshot.view?.access !== "member") return;
    const healthy = this.socket?.readyState === WebSocket.OPEN && Date.now() - this.lastHeard < PING_EVERY + 2000;
    if (!healthy) {
      this.attempts = 0;
      this.reconnect(true);
    }
  };

  private lost = () => {
    this.failures = Math.max(this.failures, 2);
    this.reconnect();
  };
}
