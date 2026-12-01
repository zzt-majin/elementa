// world/bell.js
// 寵物鈴鐺（2026-11-29 家長決定）：拿在手上按 R（平板按右下角的 R）搖一搖，叮鈴鈴！
// 這裡管鈴鐺在手上的樣子、搖的動畫和聲音；寵物跑過來由 world/main.js 照 engine/toys.js 的 gatherSpots 排。
// 聲音是瀏覽器即時合成（Web Audio），沒有音檔、沒有版權問題；背景音樂關掉（muted()）時不出聲。
import { makeBell } from './toys3d.js';

/**
 * hand：小公主的右手（three.js 物件）；item：鈴鐺的資料（colors）；rules：engine/toys.js 的 toyRules()；
 * volume：0～1；muted()：是不是靜音。
 * 回傳 { setHeld(on), held, ringing, ring() → 有沒有搖, update(dt), played（檢查用：響過幾次） }
 */
export function createBell({ hand, item, rules, volume = 0.5, muted = () => false }) {
  const B = rules.bell;
  const bell = makeBell(item?.colors || {}, 0.3);
  let held = false;
  let ringT = 0; // 還要搖幾秒
  let played = 0;
  let ctx = null;

  function toHand() {
    bell.group.parent?.remove(bell.group);
    if (!held) return;
    hand.add(bell.group);
    if (hand.name === 'handR') bell.group.position.set(0, -0.03, 0.06);
    else bell.group.position.set(0, -0.42, 0.1);
    bell.group.rotation.set(0, 0, 0);
  }

  function audio() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      document.addEventListener('visibilitychange', () => { if (document.hidden && ctx) ctx.suspend(); });
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  // 一下「叮」：幾個不整數倍的泛音（像金屬小鈴），很快變小聲
  function ding(t, f, gain) {
    const c = ctx;
    const out = c.createGain();
    out.gain.value = gain * volume;
    out.connect(c.destination);
    for (const [k, g, dur] of [[1, 1, 0.9], [2.76, 0.5, 0.6], [5.4, 0.25, 0.35], [8.93, 0.12, 0.2]]) {
      const o = c.createOscillator();
      o.type = 'sine';
      o.frequency.value = f * k * (1 + (Math.random() - 0.5) * 0.01);
      const e = c.createGain();
      e.gain.setValueAtTime(0.0001, t);
      e.gain.exponentialRampToValueAtTime(g, t + 0.004);
      e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(e); e.connect(out);
      o.start(t); o.stop(t + dur + 0.05);
    }
  }
  function sound() {
    if (muted()) return;
    const c = audio();
    if (!c) return;
    const t0 = c.currentTime + 0.02;
    const n = Math.max(3, Math.round(B.ringSeconds / 0.14));
    for (let i = 0; i < n; i++) ding(t0 + i * 0.14 + Math.random() * 0.02, i % 2 ? 1568 : 1760, 0.32 * (1 - i / (n + 2)));
  }

  return {
    setHeld(on) { held = !!on; ringT = 0; toHand(); },
    get held() { return held; },
    get ringing() { return ringT > 0; },
    /** 搖鈴：要拿在手上，正在響的時候不重來 */
    ring() {
      if (!held || ringT > 0) return false;
      ringT = B.ringSeconds;
      played += 1;
      try { sound(); } catch (err) { console.error(err); }
      return true;
    },
    update(dt) {
      if (ringT > 0) {
        ringT = Math.max(0, ringT - dt);
        const k = ringT / B.ringSeconds;
        bell.swing.rotation.z = Math.sin((1 - k) * B.ringSeconds * 26) * 0.55 * k;
        bell.group.rotation.x = Math.sin((1 - k) * B.ringSeconds * 13) * 0.25 * k;
      } else {
        bell.swing.rotation.z = 0;
        bell.group.rotation.x = 0;
      }
    },
    get played() { return played; },
  };
}
