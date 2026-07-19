import type { GameEvent } from "@monopoly/shared";

/**
 * Synthesized sound effects (Web Audio, no asset files).
 * Every game event gets a voice; mute state persists in localStorage.
 */

let ctx: AudioContext | null = null;
let muted = localStorage.getItem("monopoly:muted") === "1";

export function isMuted(): boolean {
  return muted;
}

export function setMuted(value: boolean): void {
  muted = value;
  localStorage.setItem("monopoly:muted", value ? "1" : "0");
}

function ac(): AudioContext | null {
  if (muted) return null;
  try {
    if (!ctx) ctx = new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

interface ToneOpts {
  type?: OscillatorType;
  gain?: number;
  when?: number;
  slideTo?: number;
  attack?: number;
}

function tone(freq: number, dur: number, opts: ToneOpts = {}): void {
  const a = ac();
  if (!a) return;
  const { type = "sine", gain = 0.12, when = 0, slideTo, attack = 0.005 } = opts;
  const t0 = a.currentTime + when;
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
  osc.connect(g).connect(a.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur: number, opts: { gain?: number; when?: number; filter?: number } = {}): void {
  const a = ac();
  if (!a) return;
  const { gain = 0.1, when = 0, filter = 3000 } = opts;
  const t0 = a.currentTime + when;
  const len = Math.max(1, Math.floor(a.sampleRate * dur));
  const buf = a.createBuffer(1, len, a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = filter;
  const g = a.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
  src.connect(f).connect(g).connect(a.destination);
  src.start(t0);
}

// ---------------------------------------------------------------------------
// individual effects
// ---------------------------------------------------------------------------

export const sfx = {
  dice(): void {
    for (let i = 0; i < 4; i++) noise(0.05, { when: i * 0.07, gain: 0.09, filter: 5000 + i * 800 });
    tone(320, 0.1, { type: "triangle", when: 0.3, gain: 0.08 });
  },
  move(): void {
    [440, 550, 660].forEach((f, i) => tone(f, 0.08, { type: "triangle", when: i * 0.07, gain: 0.06 }));
  },
  buy(): void {
    // cash register ka-ching
    noise(0.06, { gain: 0.1, filter: 8000 });
    tone(1320, 0.28, { type: "triangle", when: 0.06, gain: 0.12 });
    tone(1760, 0.34, { type: "triangle", when: 0.12, gain: 0.12 });
  },
  coins(): void {
    tone(1900, 0.1, { type: "sine", gain: 0.08 });
    tone(2400, 0.14, { type: "sine", when: 0.07, gain: 0.08 });
    tone(2900, 0.18, { type: "sine", when: 0.13, gain: 0.06 });
  },
  payment(): void {
    tone(520, 0.14, { type: "sawtooth", gain: 0.05 });
    tone(392, 0.2, { type: "sawtooth", when: 0.1, gain: 0.05 });
  },
  card(): void {
    noise(0.22, { gain: 0.06, filter: 2200 });
    tone(880, 0.16, { type: "sine", when: 0.16, gain: 0.09 });
  },
  prison(): void {
    tone(196, 0.5, { type: "square", gain: 0.08, slideTo: 130 });
    noise(0.12, { gain: 0.12, filter: 900 });
  },
  build(): void {
    noise(0.05, { gain: 0.14, filter: 1200 });
    tone(220, 0.1, { type: "triangle", when: 0.03, gain: 0.1 });
    noise(0.05, { gain: 0.12, filter: 1400, when: 0.12 });
  },
  bid(): void {
    tone(700, 0.09, { type: "square", gain: 0.06, slideTo: 900 });
  },
  trade(): void {
    tone(660, 0.12, { type: "triangle", gain: 0.08 });
    tone(880, 0.16, { type: "triangle", when: 0.1, gain: 0.08 });
  },
  yourTurn(): void {
    tone(784, 0.14, { type: "sine", gain: 0.09 });
    tone(1175, 0.22, { type: "sine", when: 0.12, gain: 0.09 });
  },
  bankrupt(): void {
    tone(300, 0.7, { type: "sawtooth", gain: 0.07, slideTo: 90 });
  },
  win(): void {
    [523, 659, 784, 1047, 1319].forEach((f, i) =>
      tone(f, i === 4 ? 0.7 : 0.2, { type: "triangle", when: i * 0.14, gain: 0.12 })
    );
  },
  chat(): void {
    tone(1568, 0.1, { type: "sine", gain: 0.05 });
  },
};

// ---------------------------------------------------------------------------
// event → sound mapping
// ---------------------------------------------------------------------------

export function playEventSounds(events: GameEvent[], myId: string | null): void {
  if (muted || events.length === 0) return;
  let played = 0;
  const play = (fn: () => void) => {
    if (played < 3) {
      fn();
      played++;
    }
  };

  for (const e of events) {
    switch (e.type) {
      case "GAME_ENDED":
        play(sfx.win);
        return; // fanfare wins outright
      case "PLAYER_BANKRUPT":
        play(sfx.bankrupt);
        break;
      case "SENT_TO_PRISON":
        play(sfx.prison);
        break;
      case "DICE_ROLLED":
        play(sfx.dice);
        break;
      case "MOVED":
      case "TELEPORTED":
        play(sfx.move);
        break;
      case "PROPERTY_BOUGHT":
      case "AUCTION_WON":
        play(sfx.buy);
        break;
      case "RENT_PAID":
        play(e.ownerId === myId ? sfx.coins : sfx.payment);
        break;
      case "SALARY_COLLECTED":
      case "VACATION_CASH_COLLECTED":
        if (e.playerId === myId) play(sfx.coins);
        break;
      case "TAX_PAID":
        if (e.playerId === myId) play(sfx.payment);
        break;
      case "CARD_DRAWN":
        play(sfx.card);
        break;
      case "BUILT":
      case "SOLD_BUILDING":
        play(sfx.build);
        break;
      case "AUCTION_BID":
        play(sfx.bid);
        break;
      case "TRADE_ACCEPTED":
        play(sfx.trade);
        break;
      case "TRADE_PROPOSED":
        if (e.trade.toId === myId) play(sfx.trade);
        break;
      case "TURN_STARTED":
        if (e.playerId === myId) play(sfx.yourTurn);
        break;
      default:
        break;
    }
  }
}
