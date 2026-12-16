'use strict';
/* Hiệu ứng & nhạc nền:
 *  - Nhạc nền kiểu Nhật được TỔNG HỢP ngay trong trình duyệt (Web Audio): đàn koto gảy theo âm giai
 *    "In" (miyako-bushi), sáo shakuhachi, nền trầm, trống taiko nhẹ, chuông gió. Không dùng file nhạc
 *    -> không lo bản quyền, không tốn băng thông, mỗi lần nghe một khác.
 *  - Hoa anh đào rơi (canvas nhẹ, tự dừng khi ẩn tab, tắt được, tôn trọng "giảm chuyển động").
 *  - Nút 🎵 góc phải dưới: bật/tắt nhạc, âm lượng, bật/tắt hoa rơi. Lưu lựa chọn trong trình duyệt. */
(() => {
  const store = {
    get: (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch { return d; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
  };
  const reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ===================== NHẠC NỀN ===================== */
  const Music = (() => {
    const SCALE = [0, 1, 5, 7, 8];          // In scale: D Eb G A Bb
    const ROOT = 62;                         // D4
    const BPM = 66;
    const EIGHTH = 60 / BPM / 2;
    let ctx = null, master = null, dry = null, wet = null, droneNodes = [];
    let timer = null, nextTime = 0, step = 0, deg = 5, playing = false;
    let vol = Number(store.get('rv_vol', '0.6'));

    const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
    const note = (d) => ROOT + Math.floor(d / 5) * 12 + SCALE[((d % 5) + 5) % 5];
    const rnd = (a, b) => a + Math.random() * (b - a);
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

    function impulse(seconds, decay) {
      const len = Math.floor(ctx.sampleRate * seconds);
      const buf = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let c = 0; c < 2; c++) {
        const d = buf.getChannelData(c);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
      return buf;
    }
    function init() {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = 0;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18; comp.ratio.value = 3;
      master.connect(comp).connect(ctx.destination);
      dry = ctx.createGain(); dry.gain.value = 0.75; dry.connect(master);
      const rev = ctx.createConvolver(); rev.buffer = impulse(4, 2.6);
      wet = ctx.createGain(); wet.gain.value = 0.55;
      wet.connect(rev).connect(master);
    }
    const out = (node, send = 0.5) => { node.connect(dry); const s = ctx.createGain(); s.gain.value = send; node.connect(s).connect(wet); };

    /* Đàn koto: 2 dao động hơi lệch nhau + lọc thông thấp khép dần = tiếng gảy dây */
    function koto(t, midi, v = 0.22, len = 2.6) {
      const f = mtof(midi);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(v, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2;
      lp.frequency.setValueAtTime(Math.min(9000, f * 9), t);
      lp.frequency.exponentialRampToValueAtTime(Math.max(300, f * 1.4), t + 0.9);
      const a = ctx.createOscillator(); a.type = 'triangle'; a.frequency.value = f;
      const b = ctx.createOscillator(); b.type = 'sawtooth'; b.frequency.value = f * 1.004;
      const bg = ctx.createGain(); bg.gain.value = 0.35;
      // "trượt dây" nhẹ ở đầu nốt như ngón tay nhấn koto
      if (Math.random() < 0.18) { a.frequency.setValueAtTime(f * 0.94, t); a.frequency.exponentialRampToValueAtTime(f, t + 0.12); b.frequency.setValueAtTime(f * 0.94, t); b.frequency.exponentialRampToValueAtTime(f * 1.004, t + 0.12); }
      a.connect(lp); b.connect(bg).connect(lp); lp.connect(g); out(g, 0.45);
      a.start(t); b.start(t); a.stop(t + len + 0.05); b.stop(t + len + 0.05);
    }
    /* Sáo shakuhachi: sóng sin + hơi thở (nhiễu lọc dải) + rung giọng chậm */
    let noiseBuf = null;
    function flute(t, midi, dur, v = 0.09) {
      const f = mtof(midi);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(v, t + 0.35);
      g.gain.setValueAtTime(v, t + dur);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.9);
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(f * 0.985, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.25);
      const vib = ctx.createOscillator(); vib.frequency.value = 4.8;
      const vg = ctx.createGain(); vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f * 0.006, t + dur * 0.6);
      vib.connect(vg).connect(o.frequency);
      if (!noiseBuf) { noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
      const n = ctx.createBufferSource(); n.buffer = noiseBuf; n.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * 2; bp.Q.value = 6;
      const ng = ctx.createGain(); ng.gain.value = 0.35;
      o.connect(g); n.connect(bp).connect(ng).connect(g); out(g, 0.7);
      const end = t + dur + 1;
      o.start(t); vib.start(t); n.start(t); o.stop(end); vib.stop(end); n.stop(end);
    }
    /* Trống taiko nhẹ */
    function taiko(t, v = 0.35) {
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.45);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
      o.connect(g); out(g, 0.25); o.start(t); o.stop(t + 1);
    }
    /* Chuông gió (furin) */
    function chime(t) {
      const base = mtof(note(pick([12, 13, 14, 15])));
      [1, 2.76, 5.4].forEach((k, i) => {
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = base * k;
        const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.03 / (i + 1), t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 3.5 - i);
        o.connect(g); out(g, 0.9); o.start(t); o.stop(t + 4);
      });
    }
    /* Nền trầm (drone) D + A, thở chậm */
    function startDrone() {
      [[note(-5), 0.05], [note(-2), 0.03]].forEach(([m, v]) => {
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = mtof(m);
        const g = ctx.createGain(); g.gain.value = v;
        const lfo = ctx.createOscillator(); lfo.frequency.value = rnd(0.05, 0.11);
        const lg = ctx.createGain(); lg.gain.value = v * 0.6;
        lfo.connect(lg).connect(g.gain);
        o.connect(g); out(g, 0.6); o.start(); lfo.start();
        droneNodes.push(o, lfo);
      });
    }

    /* Bộ soạn nhạc: mỗi ô nhịp 8 móc đơn; giai điệu koto đi bước ngẫu nhiên trên âm giai */
    function scheduleStep(t) {
      const inBar = step % 8;
      const bar = Math.floor(step / 8);
      if (inBar === 0) {
        if (bar % 2 === 0) { koto(t, note(0), 0.16, 3.5); koto(t + 0.03, note(3), 0.12, 3.5); }
        if (bar % 4 === 0) taiko(t, 0.3);
        if (bar % 4 === 3 && Math.random() < 0.7) taiko(t + EIGHTH * 6, 0.18);
        if (bar % 4 === 1 && Math.random() < 0.65) {
          let d = pick([7, 8, 9, 10]); let tt = t;
          const n = 2 + Math.floor(Math.random() * 2);
          for (let i = 0; i < n; i++) { const dur = EIGHTH * pick([3, 4, 6]); flute(tt, note(d), dur); tt += dur + EIGHTH; d += pick([-1, -1, 1, -2]); }
        }
        if (Math.random() < 0.22) chime(t + EIGHTH * rnd(1, 6));
      }
      const play = inBar === 0 || inBar === 3 ? Math.random() < 0.9 : Math.random() < 0.42;
      if (play) {
        deg += pick([-2, -1, -1, 1, 1, 2, 0]);
        if (deg < 3) deg = 4; if (deg > 11) deg = 9;
        const swing = inBar % 2 ? EIGHTH * 0.08 : 0;
        koto(t + swing, note(deg), rnd(0.12, 0.2));
        if (Math.random() < 0.12) koto(t + swing + EIGHTH * 0.5, note(deg + pick([-1, 1])), 0.09);  // nốt láy
      }
      step++;
    }
    function tick() {
      while (nextTime < ctx.currentTime + 0.25) { scheduleStep(nextTime); nextTime += EIGHTH; }
    }

    async function start() {
      if (playing) return;
      playing = true;
      if (!ctx) init();
      if (ctx.state === 'suspended') await ctx.resume();
      if (!playing) return;
      if (!droneNodes.length) startDrone();
      nextTime = ctx.currentTime + 0.1;
      timer = setInterval(tick, 60);
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setTargetAtTime(vol * 1.0, ctx.currentTime, 0.8);
    }
    function stop() {
      if (!ctx || !playing) return;
      playing = false;
      clearInterval(timer);
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setTargetAtTime(0, ctx.currentTime, 0.3);
      setTimeout(() => { if (!playing) { droneNodes.forEach((n) => { try { n.stop(); } catch {} }); droneNodes = []; ctx.suspend(); } }, 1500);
    }
    function setVolume(v) {
      vol = v; store.set('rv_vol', String(v));
      if (ctx && playing) master.gain.setTargetAtTime(vol * 1.0, ctx.currentTime, 0.1);
    }
    document.addEventListener('visibilitychange', () => {
      if (!ctx || !playing) return;
      if (document.hidden) { clearInterval(timer); ctx.suspend(); }
      else { ctx.resume().then(() => { nextTime = ctx.currentTime + 0.1; clearInterval(timer); timer = setInterval(tick, 60); }); }
    });
    return { start, stop, setVolume, get playing() { return playing; }, get volume() { return vol; } };
  })();

  /* ===================== HOA ANH ĐÀO RƠI ===================== */
  const Petals = (() => {
    const cv = document.createElement('canvas');
    cv.className = 'petals';
    cv.setAttribute('aria-hidden', 'true');
    const g = cv.getContext('2d');
    let W = 0, H = 0, dpr = 1, list = [], raf = 0, on = false, last = 0;
    const COLORS = ['#ffd1dc', '#ffb7c5', '#fbcfe8', '#fda4af', '#ffe4ea'];
    function resize() {
      dpr = Math.min(1.5, window.devicePixelRatio || 1);
      W = innerWidth; H = innerHeight;
      cv.width = W * dpr; cv.height = H * dpr;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const want = Math.round(Math.min(34, Math.max(12, W / 45)));
      while (list.length < want) list.push(make(true));
      list.length = want;
    }
    function make(anywhere) {
      return {
        x: Math.random() * W, y: anywhere ? Math.random() * H : -20,
        s: 5 + Math.random() * 7, vy: 0.35 + Math.random() * 0.75, vx: -0.25 + Math.random() * 0.6,
        r: Math.random() * Math.PI * 2, vr: (Math.random() - 0.5) * 0.03,
        sway: Math.random() * Math.PI * 2, flip: Math.random() * Math.PI * 2,
        c: COLORS[Math.floor(Math.random() * COLORS.length)], a: 0.55 + Math.random() * 0.4,
      };
    }
    function draw(p) {
      g.save();
      g.translate(p.x, p.y); g.rotate(p.r);
      g.scale(1, Math.abs(Math.cos(p.flip)) * 0.8 + 0.2);   // lật cánh hoa 3D
      g.globalAlpha = p.a; g.fillStyle = p.c;
      g.beginPath();
      g.moveTo(0, -p.s);
      g.bezierCurveTo(p.s * 0.9, -p.s * 0.8, p.s * 0.8, p.s * 0.6, 0, p.s);
      g.bezierCurveTo(-p.s * 0.8, p.s * 0.6, -p.s * 0.9, -p.s * 0.8, -p.s * 0.15, -p.s * 0.85);
      g.lineTo(0, -p.s * 0.6);   // khía hình chữ V đặc trưng của cánh anh đào
      g.closePath(); g.fill();
      g.restore();
    }
    function frame(ts) {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(3, (ts - last) / 16.7 || 1); last = ts;
      g.clearRect(0, 0, W, H);
      for (const p of list) {
        p.sway += 0.02 * dt; p.flip += 0.04 * dt; p.r += p.vr * dt;
        p.y += p.vy * dt; p.x += (p.vx + Math.sin(p.sway) * 0.6) * dt;
        if (p.y > H + 20 || p.x < -30 || p.x > W + 30) Object.assign(p, make(false));
        draw(p);
      }
    }
    function start() {
      if (on) return; on = true;
      if (!cv.isConnected) document.body.prepend(cv);
      resize(); cv.hidden = false; last = performance.now(); raf = requestAnimationFrame(frame);
    }
    function stop() { on = false; cancelAnimationFrame(raf); cv.hidden = true; }
    addEventListener('resize', () => on && resize());
    document.addEventListener('visibilitychange', () => { if (!on) return; if (document.hidden) cancelAnimationFrame(raf); else { last = performance.now(); raf = requestAnimationFrame(frame); } });
    return { start, stop, get on() { return on; } };
  })();

  /* ===================== BẢNG ĐIỀU KHIỂN ===================== */
  const wantPetals = () => store.get('rv_petals', reduceMotion ? 'off' : 'on') === 'on';
  const wantMusic = () => store.get('rv_music', 'on') === 'on';
  let suppressPetals = false;   // trang đọc truyện: tắt hoa rơi để khỏi che ảnh

  function syncPetals() { if (wantPetals() && !suppressPetals) Petals.start(); else Petals.stop(); }

  const btn = document.createElement('button');
  btn.className = 'fx-btn'; btn.type = 'button'; btn.title = 'Nhạc nền & hiệu ứng'; btn.setAttribute('aria-label', 'Nhạc nền và hiệu ứng');
  btn.innerHTML = '<span class="fx-note">♪</span>';
  const panel = document.createElement('div');
  panel.className = 'fx-panel'; panel.hidden = true;
  panel.innerHTML = `<div class="fx-title">🌸 Nhạc nền & hiệu ứng</div>
    <label class="fx-row"><span>Nhạc nền Nhật Bản</span><input type="checkbox" id="fx-music"></label>
    <label class="fx-row fx-vol"><span>Âm lượng</span><input type="range" id="fx-vol" min="0" max="1" step="0.05"></label>
    <label class="fx-row"><span>Hoa anh đào rơi</span><input type="checkbox" id="fx-petals"></label>
    <div class="fx-note-small">Nhạc được tạo trực tiếp trong trình duyệt: đàn koto, sáo shakuhachi, trống taiko.</div>`;

  function refreshUi() {
    btn.classList.toggle('on', Music.playing);
    panel.querySelector('#fx-music').checked = wantMusic();
    panel.querySelector('#fx-petals').checked = wantPetals();
    panel.querySelector('#fx-vol').value = Music.volume;
  }
  function mount() {
    document.body.append(btn, panel);
    btn.onclick = (e) => { e.stopPropagation(); panel.hidden = !panel.hidden; refreshUi(); };
    panel.onclick = (e) => e.stopPropagation();
    document.addEventListener('click', () => { panel.hidden = true; });
    panel.querySelector('#fx-music').onchange = (e) => {
      store.set('rv_music', e.target.checked ? 'on' : 'off');
      if (e.target.checked) Music.start().then(refreshUi); else { Music.stop(); refreshUi(); }
    };
    panel.querySelector('#fx-vol').oninput = (e) => Music.setVolume(Number(e.target.value));
    panel.querySelector('#fx-petals').onchange = (e) => { store.set('rv_petals', e.target.checked ? 'on' : 'off'); syncPetals(); };
    // Trình duyệt chỉ cho phát âm thanh sau khi người dùng chạm/bấm lần đầu
    const kick = () => {
      removeEventListener('pointerdown', kick, true); removeEventListener('keydown', kick, true);
      if (wantMusic()) Music.start().then(refreshUi).catch(() => {});
    };
    addEventListener('pointerdown', kick, true); addEventListener('keydown', kick, true);
    syncPetals(); refreshUi();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();

  window.RVFX = {
    setReading(reading) { suppressPetals = !!reading; syncPetals(); },
  };
})();
