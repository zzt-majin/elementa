// world/sfx.js
// 工具與遊戲世界音效（2026-12-03 家長需求）：斧頭砍樹（chop／fell）、鏟子挖石頭（dig）、
// 魔法任意門傳送（portal）、大老二出牌（card）、PASS（pass）、獲勝（win）、失敗（lose）、
// 喝販賣機飲料的喇叭祝賀聲（fanfare）和煙火（firework）（2026-12-05）、
// 人體大砲發射（cannon）（2026-12-23）、聖誕老人笑「Ho Ho Ho」（hoho）（2026-12-25）、羊年小天使「咩咩咩」（baa）（2026-12-27）、十二生肖守護神的叫聲（zodiac-rat…，world/zodiac-sfx.js）、放遊戲籌碼（chip）、雲端快跑的撿星星（star）、跳（hop）、滑（whoosh）、撞到（bump）、拿道具（bubble）、泡泡破掉（pop）、彈珠台的彈跳台（ding）和擋板（flip）（2026-12-28）。
// 使用瀏覽器內建 Web Audio API 即時合成，不需要音檔、沒有版權問題；跟隨右上角靜音開關。

import { ZODIAC_CALLS, zodiacCall } from './zodiac-sfx.js';

export const SFX_TYPES = ['chop', 'fell', 'dig', 'portal', 'card', 'pass', 'win', 'lose', 'fanfare', 'firework', 'cannon', 'hoho', 'baa', 'chip', 'star', 'hop', 'whoosh', 'bump', 'bubble', 'pop', 'ding', 'flip', ...ZODIAC_CALLS.map((k) => 'zodiac-' + k)];

/**
 * volume：0～1（config/toys.json 的 harvest.sound.volume）；muted：回傳現在是否靜音。
 * 回傳 { play(kind, opts?) → 音效秒數（靜音或無法播放時回傳 0）, played（檢查用：播過幾次） }
 */
export function createToolSfx({ volume = 0.55, muted = () => false } = {}) {
  const vol = Number(volume) > 0 && Number(volume) <= 1 ? Number(volume) : 0.55;
  let ctx = null;
  let master = null;
  let noiseBuf = null;
  let played = 0;

  function audio() {
    if (!ctx) {
      const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = vol;
      master.connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', () => { if (document.hidden && ctx) ctx.suspend(); });
      }
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  const jit = (v, r = 0.08) => v * (1 + (Math.random() * 2 - 1) * r);

  // 斧頭砍樹每一刀：厚實木頭撞擊（叩）＋清脆木裂聲（喀）
  function playChop(out0, t) {
    const c = ctx;
    // 1. 木幹低頻共鳴（triangle 快速降頻）
    const thud = c.createOscillator();
    const thudLp = c.createBiquadFilter();
    const thudG = c.createGain();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(jit(220), t);
    thud.frequency.exponentialRampToValueAtTime(jit(74), t + 0.09);
    thudLp.type = 'lowpass';
    thudLp.frequency.value = 780;
    thudG.gain.setValueAtTime(0.0001, t);
    thudG.gain.exponentialRampToValueAtTime(0.95, t + 0.006);
    thudG.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
    thud.connect(thudLp).connect(thudG).connect(out0);
    thud.start(t);
    thud.stop(t + 0.13);

    // 2. 硬木敲擊聲（短促 sine）
    const knock = c.createOscillator();
    const knockG = c.createGain();
    knock.type = 'sine';
    knock.frequency.setValueAtTime(jit(540), t);
    knock.frequency.exponentialRampToValueAtTime(jit(310), t + 0.055);
    knockG.gain.setValueAtTime(0.0001, t);
    knockG.gain.exponentialRampToValueAtTime(0.42, t + 0.004);
    knockG.gain.exponentialRampToValueAtTime(0.0001, t + 0.065);
    knock.connect(knockG).connect(out0);
    knock.start(t);
    knock.stop(t + 0.08);

    // 3. 木屑切開的清脆爆裂噪聲
    const n = c.createBufferSource();
    n.buffer = noiseBuf;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(jit(1450), t);
    bp.Q.value = 1.5;
    const ng = c.createGain();
    ng.gain.setValueAtTime(0.0001, t);
    ng.gain.exponentialRampToValueAtTime(0.55, t + 0.004);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);
    n.connect(bp).connect(ng).connect(out0);
    n.start(t, Math.random() * 0.4);
    n.stop(t + 0.09);

    return 0.16;
  }

  // 樹倒下：柔和樹葉沙沙聲＋落地悶響「咚！」
  function playFell(out0, t) {
    const c = ctx;
    // 1. 樹葉沙沙倒下
    const rustle = c.createBufferSource();
    rustle.buffer = noiseBuf;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(980, t);
    bp.frequency.exponentialRampToValueAtTime(360, t + 0.52);
    bp.Q.value = 1.1;
    const rg = c.createGain();
    rg.gain.setValueAtTime(0.0001, t);
    rg.gain.exponentialRampToValueAtTime(0.28, t + 0.12);
    rg.gain.exponentialRampToValueAtTime(0.0001, t + 0.56);
    rustle.connect(bp).connect(rg).connect(out0);
    rustle.start(t, Math.random() * 0.3);
    rustle.stop(t + 0.58);

    // 2. 落地悶響
    const landAt = t + 0.36;
    const boom = c.createOscillator();
    const bg = c.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(118, landAt);
    boom.frequency.exponentialRampToValueAtTime(42, landAt + 0.22);
    bg.gain.setValueAtTime(0.0001, landAt);
    bg.gain.exponentialRampToValueAtTime(0.75, landAt + 0.014);
    bg.gain.exponentialRampToValueAtTime(0.0001, landAt + 0.25);
    boom.connect(bg).connect(out0);
    boom.start(landAt);
    boom.stop(landAt + 0.28);

    return 0.65;
  }

  // 鏟子挖粉紅水晶石頭：砂土摩擦（沙咔）＋鐵鏟碰石（鏘）＋水晶微亮叮聲
  function playDig(out0, t) {
    const c = ctx;
    // 1. 鐵鏟插入砂石摩擦聲
    const n = c.createBufferSource();
    n.buffer = noiseBuf;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(jit(2500), t);
    bp.frequency.exponentialRampToValueAtTime(jit(1150), t + 0.16);
    bp.Q.value = 1.1;
    const ng = c.createGain();
    ng.gain.setValueAtTime(0.0001, t);
    ng.gain.exponentialRampToValueAtTime(0.58, t + 0.015);
    ng.gain.exponentialRampToValueAtTime(0.18, t + 0.09);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    n.connect(bp).connect(ng).connect(out0);
    n.start(t, Math.random() * 0.4);
    n.stop(t + 0.2);

    // 2. 鏟尖敲到石頭的短促硬響
    const clink = c.createOscillator();
    const cg = c.createGain();
    clink.type = 'triangle';
    clink.frequency.setValueAtTime(jit(960), t + 0.01);
    clink.frequency.exponentialRampToValueAtTime(jit(540), t + 0.075);
    cg.gain.setValueAtTime(0.0001, t + 0.01);
    cg.gain.exponentialRampToValueAtTime(0.45, t + 0.016);
    cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.085);
    clink.connect(cg).connect(out0);
    clink.start(t + 0.01);
    clink.stop(t + 0.1);

    // 3. 粉紅水晶清亮「叮～」泛音
    const chimeAt = t + 0.035;
    for (const [freq, amp, dur] of [[1568, 0.26, 0.26], [2349, 0.14, 0.2]]) {
      const osc = c.createOscillator();
      const og = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(jit(freq, 0.03), chimeAt);
      og.gain.setValueAtTime(0.0001, chimeAt);
      og.gain.exponentialRampToValueAtTime(amp, chimeAt + 0.008);
      og.gain.exponentialRampToValueAtTime(0.0001, chimeAt + dur);
      osc.connect(og).connect(out0);
      osc.start(chimeAt);
      osc.stop(chimeAt + dur + 0.03);
    }

    return 0.32;
  }

  // 魔法任意門傳送：夢幻星光上升和弦
  function playPortal(out0, t) {
    const c = ctx;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((f, i) => {
      const st = t + i * 0.06;
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, st);
      osc.frequency.exponentialRampToValueAtTime(f * 1.03, st + 0.32);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.exponentialRampToValueAtTime(0.24, st + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.36);
      osc.connect(g).connect(out0);
      osc.start(st);
      osc.stop(st + 0.38);
    });
    return 0.7;
  }

  // 撲克牌出牌：輕快紙牌拍桌聲
  function playCard(out0, t) {
    const c = ctx;
    const n = c.createBufferSource();
    n.buffer = noiseBuf;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(jit(1800, 0.06), t);
    bp.Q.value = 1.4;
    const ng = c.createGain();
    ng.gain.setValueAtTime(0.0001, t);
    ng.gain.exponentialRampToValueAtTime(0.42, t + 0.005);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.065);
    n.connect(bp).connect(ng).connect(out0);
    n.start(t, Math.random() * 0.4);
    n.stop(t + 0.08);
    return 0.1;
  }

  // 放遊戲籌碼：兩、三片圓片疊在一起，叩叩兩聲
  function playChip(out0, t) {
    [[2350, 0, 0.2], [3050, 0.055, 0.15], [2650, 0.1, 0.1]].forEach(([f, dt, vol]) => {
      const st = t + dt;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(jit(f, 0.04), st);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.exponentialRampToValueAtTime(vol, st + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.06);
      osc.connect(g).connect(out0);
      osc.start(st);
      osc.stop(st + 0.08);
    });
    return 0.2;
  }

  // 雲端快跑：一個音，從 f0 滑到 f1
  function tone(out0, t, f0, f1, dur, vol, type = 'sine') {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.8);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(out0);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }
  // 撿星星：叮叮（連續撿會越來越高，隔久了從頭）
  let starAt = 0;
  let starN = 0;
  function playStar(out0, t) {
    starN = t - starAt < 0.7 ? Math.min(7, starN + 1) : 0;
    starAt = t;
    const f = 1046.5 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16][starN] / 12);
    tone(out0, t, f, f, 0.16, 0.2, 'triangle');
    tone(out0, t + 0.05, f * 1.5, f * 1.5, 0.2, 0.13, 'triangle');
    return 0.3;
  }
  function playHop(out0, t) { tone(out0, t, 330, 700, 0.2, 0.3); return 0.25; }
  function playWhoosh(out0, t) {
    const n = ctx.createBufferSource();
    n.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 0.9;
    bp.frequency.setValueAtTime(500, t);
    bp.frequency.exponentialRampToValueAtTime(1700, t + 0.16);
    bp.frequency.exponentialRampToValueAtTime(600, t + 0.45);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.4, t + 0.1);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.48);
    n.connect(bp).connect(g).connect(out0);
    n.start(t, Math.random() * 0.4);
    n.stop(t + 0.5);
    return 0.5;
  }
  // 撞到：軟軟的「咚」，不嚇人
  function playBump(out0, t) { tone(out0, t, 210, 85, 0.24, 0.55, 'triangle'); tone(out0, t + 0.09, 520, 300, 0.16, 0.12); return 0.3; }
  function playBubble(out0, t) { [523, 784, 1175].forEach((f, i) => tone(out0, t + i * 0.07, f, f * 1.12, 0.18, 0.22)); return 0.35; }
  function playPop(out0, t) { tone(out0, t, 900, 240, 0.09, 0.4); tone(out0, t + 0.07, 640, 1200, 0.12, 0.16); return 0.22; }
  // 彈珠台：彈跳台「叮！」（每次高低不一樣）、擋板「喀」
  function playDing(out0, t) {
    const f = 880 * 2 ** ([0, 2, 4, 7, 9][Math.floor(Math.random() * 5)] / 12);
    tone(out0, t, f, f, 0.3, 0.26, 'triangle');
    tone(out0, t, f * 2.76, f * 2.76, 0.12, 0.08);
    tone(out0, t, 190, 90, 0.07, 0.3);
    return 0.33;
  }
  function playFlip(out0, t) { tone(out0, t, 260, 120, 0.05, 0.32, 'triangle'); tone(out0, t, 1900, 1200, 0.02, 0.07); return 0.07; }

  // PASS：柔和短短兩音滑落
  function playPass(out0, t) {
    const c = ctx;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(360, t);
    osc.frequency.exponentialRampToValueAtTime(240, t + 0.11);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.22, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    osc.connect(g).connect(out0);
    osc.start(t);
    osc.stop(t + 0.14);
    return 0.15;
  }

  // 大老二獲勝：歡樂慶祝小號旋律
  function playWin(out0, t) {
    const c = ctx;
    [[523.25, 0], [659.25, 0.1], [783.99, 0.2], [1046.5, 0.32]].forEach(([f, dt], i) => {
      const st = t + dt;
      const dur = i === 3 ? 0.45 : 0.15;
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, st);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.exponentialRampToValueAtTime(0.32, st + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, st + dur);
      osc.connect(g).connect(out0);
      osc.start(st);
      osc.stop(st + dur + 0.03);
    });
    return 0.85;
  }

  // 大老二失敗：溫柔鼓勵下降音
  function playLose(out0, t) {
    const c = ctx;
    [[440, 0], [392, 0.14], [329.63, 0.28]].forEach(([f, dt], i) => {
      const st = t + dt;
      const dur = i === 2 ? 0.36 : 0.15;
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, st);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.exponentialRampToValueAtTime(0.24, st + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, st + dur);
      osc.connect(g).connect(out0);
      osc.start(st);
      osc.stop(st + dur + 0.03);
    });
    return 0.7;
  }

  // 喝飲料：喇叭祝賀聲（自己寫的旋律：短短三聲「噠噠噠」再一個長音，兩把喇叭疊在一起）
  function playFanfare(out0, t) {
    const c = ctx;
    const notes = [[392, 0, 0.12], [392, 0.14, 0.12], [392, 0.28, 0.12], [523.25, 0.44, 0.3], [659.25, 0.78, 0.16], [783.99, 0.98, 0.7]];
    for (const [f, dt, dur] of notes) {
      const st = t + dt;
      for (const [mul, type, vol] of [[1, 'sawtooth', 0.16], [2, 'square', 0.05]]) {
        const osc = c.createOscillator();
        const lp = c.createBiquadFilter();
        const g = c.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(f * mul * 0.985, st);
        osc.frequency.linearRampToValueAtTime(f * mul, st + 0.04); // 喇叭吹進去時音會往上滑一點點
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(900, st);
        lp.frequency.linearRampToValueAtTime(2600, st + 0.05);
        g.gain.setValueAtTime(0.0001, st);
        g.gain.exponentialRampToValueAtTime(vol, st + 0.025);
        g.gain.setValueAtTime(vol, st + Math.max(0.03, dur - 0.05));
        g.gain.exponentialRampToValueAtTime(0.0001, st + dur + 0.08);
        osc.connect(lp).connect(g).connect(out0);
        osc.start(st);
        osc.stop(st + dur + 0.1);
      }
    }
    return 1.8;
  }

  // 煙火：「咻—砰」：往上滑的口哨聲＋沙沙的爆開聲
  function playFirework(out0, t) {
    const c = ctx;
    const osc = c.createOscillator();
    const og = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(jit(700), t);
    osc.frequency.exponentialRampToValueAtTime(jit(1800), t + 0.32);
    og.gain.setValueAtTime(0.0001, t);
    og.gain.exponentialRampToValueAtTime(0.07, t + 0.05);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
    osc.connect(og).connect(out0);
    osc.start(t);
    osc.stop(t + 0.36);
    const n = c.createBufferSource();
    n.buffer = noiseBuf;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(jit(2400), t + 0.34);
    lp.frequency.exponentialRampToValueAtTime(300, t + 1.0);
    const ng = c.createGain();
    ng.gain.setValueAtTime(0.0001, t + 0.33);
    ng.gain.exponentialRampToValueAtTime(0.5, t + 0.35);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 1.0);
    n.connect(lp).connect(ng).connect(out0);
    n.start(t + 0.33, Math.random() * 0.3);
    n.stop(t + 1.05);
    return 1.05;
  }

  // 人體大砲：低低的「砰！」＋彩帶拉炮「啪」＋飛出去的「咻——」＋亮晶晶的叮叮聲（不刺耳，不像真的爆炸）
  function playCannon(out0, t) {
    const c = ctx;
    const env = (g, at, peak, up, dur) => { g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(peak, at + up); g.gain.exponentialRampToValueAtTime(0.0001, at + dur); };
    const tone = (type, f0, f1, at, dur, peak, up = 0.006) => {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, at);
      o.frequency.exponentialRampToValueAtTime(f1, at + dur * 0.8);
      env(g, at, peak, up, dur);
      o.connect(g).connect(out0);
      o.start(at);
      o.stop(at + dur + 0.03);
    };
    const hiss = (type, f0, f1, q, at, dur, peak, up) => {
      const n = c.createBufferSource();
      n.buffer = noiseBuf;
      n.loop = true;
      const f = c.createBiquadFilter();
      f.type = type;
      f.frequency.setValueAtTime(f0, at);
      f.frequency.exponentialRampToValueAtTime(f1, at + dur);
      f.Q.value = q;
      const g = c.createGain();
      env(g, at, peak, up, dur);
      n.connect(f).connect(g).connect(out0);
      n.start(at, Math.random() * 0.4);
      n.stop(at + dur + 0.03);
    };
    tone('sine', jit(165), 42, t, 0.5, 0.85); // 砰（低音）
    tone('triangle', jit(300), 90, t, 0.16, 0.4); // 平板喇叭放不出低音，補一點中音
    hiss('lowpass', 1700, 180, 0.7, t, 0.45, 0.5, 0.005);
    hiss('bandpass', 3200, 2300, 1.2, t + 0.05, 0.09, 0.35, 0.004); // 拉炮的「啪」
    hiss('bandpass', 700, 2600, 2.2, t + 0.12, 1.4, 0.75, 0.3); // 咻——
    [1046.5, 1318.5, 1568, 2093, 1760, 2637].forEach((f, i) => tone('sine', f, f * 1.01, t + 0.2 + i * 0.09, 0.3, 0.1)); // 叮叮叮
    return 1.5;
  }

  // 聖誕老人「Ho、Ho、Ho～」：低沉的嗓音（鋸齒波＝聲帶）通過三個共鳴（＝嘴巴的「喔」形狀），每一聲前面有「ㄏ」的氣音
  function playHoho(out0, t) {
    const c = ctx;
    // [第幾秒開始, 多長, 音高從, 音高到, 大小]：短、短、長
    const laughs = [[0, 0.27, 138, 108, 0.9], [0.4, 0.27, 132, 102, 0.95], [0.82, 0.72, 128, 82, 1]];
    for (const [dt, dur, f0, f1, amp] of laughs) {
      const at = t + dt;
      const on = at + 0.07; // 氣音先出來，再有聲音
      const end = on + dur;
      // 嘴巴「喔」的形狀：把這幾段聲音變大（中心音高從、到、變大幾分貝、多窄），最後修掉太尖的；太低的小喇叭放不出來，也收一點
      const mouth = [['lowshelf', 230, 230, -7, 1], ['peaking', 500, 420, 15, 3.2], ['peaking', 860, 740, 17, 4], ['peaking', 2450, 2300, 13, 5], ['lowpass', 3400, 3000, 0, 0.5]].map(([type, a, b, gain, q]) => {
        const f = c.createBiquadFilter();
        f.type = type;
        f.Q.value = q;
        f.gain.value = gain;
        f.frequency.setValueAtTime(a, at);
        f.frequency.linearRampToValueAtTime(b, end);
        return f;
      });
      const g = c.createGain();
      g.gain.value = 0.34 * amp; // 前面放大很多，這裡收小
      [...mouth, g].reduce((x, y) => x.connect(y)).connect(out0);
      const voice = c.createGain();
      voice.gain.setValueAtTime(0.0001, on);
      voice.gain.exponentialRampToValueAtTime(0.5, on + 0.035);
      voice.gain.setValueAtTime(0.5, on + dur * 0.45);
      voice.gain.exponentialRampToValueAtTime(0.0001, end);
      voice.connect(mouth[0]);
      const shake = c.createOscillator(); // 肚子跟著抖
      const depth = c.createGain();
      shake.frequency.value = 6.5;
      depth.gain.value = 2.5;
      shake.connect(depth);
      for (const cents of [-6, 7]) {
        const o = c.createOscillator();
        o.type = 'sawtooth';
        o.detune.value = cents;
        o.frequency.setValueAtTime(f0, on);
        o.frequency.linearRampToValueAtTime(f0 * 1.05, on + 0.05);
        o.frequency.exponentialRampToValueAtTime(f1, end);
        depth.connect(o.frequency);
        o.connect(voice);
        o.start(on);
        o.stop(end + 0.03);
      }
      shake.start(on);
      shake.stop(end + 0.03);
      const n = c.createBufferSource();
      n.buffer = noiseBuf;
      n.loop = true;
      const air = c.createGain();
      air.gain.setValueAtTime(0.0001, at);
      air.gain.exponentialRampToValueAtTime(0.16, at + 0.04);
      air.gain.exponentialRampToValueAtTime(0.02, on + 0.05);
      air.gain.exponentialRampToValueAtTime(0.0001, end);
      n.connect(air).connect(mouth[0]);
      n.start(at, Math.random() * 0.4);
      n.stop(end + 0.03);
    }
    return 1.65;
  }

  // 羊年小天使「咩、咩、咩～」：小羊的聲音又高又會抖。先閉著嘴巴「ㄇ」（悶悶的），再打開變成「ㄝ」（三個共鳴），大小聲一直抖
  function playBaa(out0, t) {
    const c = ctx;
    // [第幾秒開始, 多長, 音高從, 音高到, 大小]：短、短、長
    const calls = [[0, 0.36, 430, 385, 0.85], [0.47, 0.36, 445, 390, 0.9], [0.95, 0.85, 455, 340, 1]];
    for (const [dt, dur, f0, f1, amp] of calls) {
      const on = t + dt;
      const open = on + 0.09; // 嘴巴打開
      const end = on + dur;
      const mouth = [['peaking', 300, 760, 12, 2.5], ['peaking', 1000, 1850, 15, 4], ['peaking', 2300, 2750, 11, 5], ['lowpass', 520, 4200, 0, 0.6]].map(([type, a, b, gain, q]) => {
        const f = c.createBiquadFilter();
        f.type = type;
        f.Q.value = q;
        f.gain.setValueAtTime(a > 400 ? 0 : gain, on); // 嘴巴閉著：只有低低的「ㄇ」
        f.gain.setValueAtTime(a > 400 ? 0 : gain, open - 0.02);
        f.gain.linearRampToValueAtTime(gain, open + 0.05);
        f.frequency.setValueAtTime(a, on);
        f.frequency.setValueAtTime(a, open - 0.02);
        f.frequency.exponentialRampToValueAtTime(b, open + 0.05);
        return f;
      });
      const g = c.createGain();
      g.gain.value = 0.3 * amp;
      [...mouth, g].reduce((x, y) => x.connect(y)).connect(out0);
      const voice = c.createGain();
      voice.gain.setValueAtTime(0.0001, on);
      voice.gain.exponentialRampToValueAtTime(0.4, on + 0.04);
      voice.gain.linearRampToValueAtTime(0.55, open + 0.06);
      voice.gain.setValueAtTime(0.55, on + dur * 0.6);
      voice.gain.exponentialRampToValueAtTime(0.0001, end);
      const trem = c.createGain(); // 抖抖的大小聲
      trem.gain.value = 0.68;
      voice.connect(trem).connect(mouth[0]);
      const shake = c.createOscillator();
      shake.frequency.value = 10.5;
      const loud = c.createGain();
      loud.gain.value = 0.32;
      const pitch = c.createGain();
      pitch.gain.value = 16;
      shake.connect(loud).connect(trem.gain);
      shake.connect(pitch);
      for (const cents of [-5, 6]) {
        const o = c.createOscillator();
        o.type = 'sawtooth';
        o.detune.value = cents;
        o.frequency.setValueAtTime(f0 * 0.9, on);
        o.frequency.linearRampToValueAtTime(f0, open);
        o.frequency.exponentialRampToValueAtTime(f1, end);
        pitch.connect(o.frequency);
        o.connect(voice);
        o.start(on);
        o.stop(end + 0.03);
      }
      shake.start(on);
      shake.stop(end + 0.03);
    }
    return 1.85;
  }

  const SOUNDS = { chop: playChop, fell: playFell, dig: playDig, portal: playPortal, card: playCard, pass: playPass, win: playWin, lose: playLose, fanfare: playFanfare, firework: playFirework, cannon: playCannon, hoho: playHoho, baa: playBaa, chip: playChip, star: playStar, hop: playHop, whoosh: playWhoosh, bump: playBump, bubble: playBubble, pop: playPop, ding: playDing, flip: playFlip };
  for (const k of ZODIAC_CALLS) SOUNDS['zodiac-' + k] = (out, t) => zodiacCall(k, ctx, out, t, noiseBuf);

  return {
    play(kind, { delay = 0, level = 1 } = {}) {
      const fn = SOUNDS[kind];
      if (!fn || muted() || !(level > 0)) return 0;
      try {
        const c = audio();
        if (!c) return 0;
        const out = c.createGain();
        out.gain.value = Math.min(1, level);
        out.connect(master);
        played += 1;
        const startAt = c.currentTime + Math.max(0.01, Number(delay) || 0);
        return fn(out, startAt);
      } catch {
        return 0;
      }
    },
    get played() { return played; },
  };
}
