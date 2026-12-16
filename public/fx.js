'use strict';
/* Hiệu ứng & nhạc nền:
 *  - Nhạc nền kiểu Nhật TỔNG HỢP ngay trong trình duyệt (Web Audio), 2 bản soạn sẵn: ballad anime lo-fi
 *    và dân ca "Sakura Sakura". Không dùng file nhạc -> không lo bản quyền, không tốn băng thông.
 *  - Hoa anh đào rơi (canvas nhẹ, tự dừng khi ẩn tab, tắt được, tôn trọng "giảm chuyển động").
 *  - Nút 🎵 góc phải dưới: bật/tắt nhạc, âm lượng, bật/tắt hoa rơi. Lưu lựa chọn trong trình duyệt. */
(() => {
  const store = {
    get: (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch { return d; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
  };
  const reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ===================== NHẠC NỀN =====================
   * Hai bản nhạc được SOẠN sẵn (giai điệu + hoà âm cố định), nhạc cụ tổng hợp bằng Web Audio:
   *  - "anime":  ballad lo-fi kiểu nhạc anime, vòng hợp âm IV–V–iii–vi (Gmaj7 A6 F#m7 Bm7, giọng Rê trưởng),
   *              piano điện (FM), đàn koto (Karplus–Strong), dàn dây nền, bass, trống nhẹ. ~60 giây/vòng.
   *  - "sakura": dân ca "Sakura Sakura" (đã hết bản quyền) cho koto + sáo shakuhachi, đệm rải koto, taiko nhẹ. */
  const Music = (() => {
    let ctx = null, master = null, dry = null, wet = null;
    let timer = null, playing = false, loopStart = 0, idx = 0, song = null;
    let vol = Number(store.get('rv_vol', '0.6'));
    let trackId = store.get('rv_track', 'anime');

    const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
    const rnd = (a, b) => a + Math.random() * (b - a);

    function impulse(seconds, decay) {
      const len = Math.floor(ctx.sampleRate * seconds);
      const buf = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let c = 0; c < 2; c++) {
        const d = buf.getChannelData(c);
        let lp = 0;
        for (let i = 0; i < len; i++) { lp = lp * 0.6 + (Math.random() * 2 - 1) * 0.4; d[i] = lp * Math.pow(1 - i / len, decay); }
      }
      return buf;
    }
    function init() {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = 0;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16; comp.ratio.value = 2.5; comp.attack.value = 0.01; comp.release.value = 0.3;
      const warm = ctx.createBiquadFilter(); warm.type = 'lowpass'; warm.frequency.value = 9500;
      master.connect(warm).connect(comp).connect(ctx.destination);
      dry = ctx.createGain(); dry.gain.value = 0.8; dry.connect(master);
      const rev = ctx.createConvolver(); rev.buffer = impulse(3.2, 3);
      wet = ctx.createGain(); wet.gain.value = 0.42; wet.connect(rev).connect(master);
    }
    const out = (node, send = 0.35, pan = 0) => {
      let n = node;
      if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; node.connect(p); n = p; }
      n.connect(dry); const s = ctx.createGain(); s.gain.value = send; n.connect(s).connect(wet);
    };
    const env = (t, a, peak, d) => { const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); return g; };

    /* ---------- Nhạc cụ ---------- */
    // Đàn koto: thuật toán Karplus–Strong (dây gảy thật), kèm lược vị trí gảy cho tiếng "tưng" đặc trưng
    const ksCache = new Map();
    function ksBuffer(midi) {
      if (ksCache.has(midi)) return ksCache.get(midi);
      const sr = ctx.sampleRate, f = mtof(midi), N = Math.max(2, Math.round(sr / f));
      const T60 = midi > 72 ? 2.2 : 3.2;
      const g = Math.pow(10, -3 / (sr * T60));
      const len = Math.floor(sr * T60 * 0.8);
      const buffer = ctx.createBuffer(1, len, sr);
      const outp = buffer.getChannelData(0);
      const line = new Float32Array(N);
      let prev = 0;
      for (let i = 0; i < N; i++) { const r = Math.random() * 2 - 1; prev = prev * 0.5 + r * 0.5; line[i] = prev; }
      const pick = Math.max(1, Math.round(N * 0.18));
      const exc = Float32Array.from(line, (v, i) => v - 0.8 * line[(i + pick) % N]);
      line.set(exc);
      let p = 0;
      for (let i = 0; i < len; i++) {
        const a = line[p], b = line[(p + 1) % N];
        outp[i] = a;
        line[p] = g * (0.5 * a + 0.5 * b);
        p = (p + 1) % N;
      }
      let mx = 0; for (let i = 0; i < 2000 && i < len; i++) mx = Math.max(mx, Math.abs(outp[i]));
      if (mx > 0) for (let i = 0; i < len; i++) outp[i] /= mx;
      ksCache.set(midi, buffer);
      return buffer;
    }
    function koto(t, midi, v = 0.3, pan = 0, send = 0.35) {
      const src = ctx.createBufferSource(); src.buffer = ksBuffer(midi);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.min(12000, mtof(midi) * 12);
      const g = ctx.createGain(); g.gain.value = v;
      src.connect(lp).connect(g); out(g, send, pan);
      src.start(t);
    }
    // Piano điện (FM): tiếng "chuông" mềm, ấm
    function ep(t, midi, v = 0.12, dur = 2.5, pan = 0) {
      const f = mtof(midi);
      const car = ctx.createOscillator(); car.frequency.value = f;
      const mod = ctx.createOscillator(); mod.frequency.value = f;
      const mg = ctx.createGain(); mg.gain.setValueAtTime(f * 1.6, t); mg.gain.exponentialRampToValueAtTime(f * 0.25, t + 0.8);
      const tine = ctx.createOscillator(); tine.frequency.value = f * 14;
      const tg = ctx.createGain(); tg.gain.setValueAtTime(f * 0.5, t); tg.gain.exponentialRampToValueAtTime(1, t + 0.08);
      mod.connect(mg).connect(car.frequency); tine.connect(tg).connect(car.frequency);
      const a = env(t, 0.004, v, dur);
      car.connect(a); out(a, 0.3, pan);
      const end = t + dur + 0.1;
      [car, mod, tine].forEach((o) => { o.start(t); o.stop(end); });
    }
    // Dàn dây nền: 2 sóng răng cưa lệch nhau, lọc ấm, lên xuống chậm
    function pad(t, midis, dur, v = 0.028) {
      midis.forEach((m, i) => {
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.9);
        g.gain.setValueAtTime(v, t + dur - 0.2); g.gain.linearRampToValueAtTime(0.0001, t + dur + 1.2);
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1100; lp.Q.value = 0.3;
        [-7, 7].forEach((c) => {
          const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = c + rnd(-2, 2);
          o.connect(lp); o.start(t); o.stop(t + dur + 1.3);
        });
        lp.connect(g); out(g, 0.6, (i % 2 ? 0.25 : -0.25));
      });
    }
    function bass(t, midi, dur, v = 0.2) {
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = mtof(midi);
      const s = ctx.createOscillator(); s.type = 'sine'; s.frequency.value = mtof(midi);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.02);
      g.gain.exponentialRampToValueAtTime(v * 0.5, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.2);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500;
      o.connect(lp); s.connect(lp); lp.connect(g); out(g, 0.05);
      [o, s].forEach((x) => { x.start(t); x.stop(t + dur + 0.3); });
    }
    let noiseBuf = null;
    const noise = () => {
      if (!noiseBuf) { noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
      const n = ctx.createBufferSource(); n.buffer = noiseBuf; return n;
    };
    function kick(t, v = 0.5) {
      const o = ctx.createOscillator(); o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
      const g = env(t, 0.003, v, 0.38); o.connect(g); out(g, 0.03); o.start(t); o.stop(t + 0.45);
    }
    function snare(t, v = 0.14) {
      const n = noise(); const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1900; bp.Q.value = 0.8;
      const g = env(t, 0.002, v, 0.2); n.connect(bp).connect(g); out(g, 0.25); n.start(t); n.stop(t + 0.25);
      const o = ctx.createOscillator(); o.frequency.value = 190; const og = env(t, 0.002, v * 0.6, 0.08); o.connect(og); out(og, 0.1); o.start(t); o.stop(t + 0.12);
    }
    function hat(t, v = 0.03) {
      const n = noise(); const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7500;
      const g = env(t, 0.001, v, 0.045); n.connect(hp).connect(g); out(g, 0.1, 0.3); n.start(t); n.stop(t + 0.06);
    }
    function taiko(t, v = 0.32) {
      const o = ctx.createOscillator(); o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.4);
      const g = env(t, 0.006, v, 0.9); o.connect(g); out(g, 0.3); o.start(t); o.stop(t + 1);
    }
    // Sáo shakuhachi: sin + hơi thở + rung giọng, vào nốt hơi luyến
    function flute(t, midi, dur, v = 0.07) {
      const f = mtof(midi);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.12);
      g.gain.setValueAtTime(v, t + Math.max(0.13, dur - 0.08)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.35);
      const o = ctx.createOscillator(); o.frequency.setValueAtTime(f * 0.97, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.1);
      const o2 = ctx.createOscillator(); o2.frequency.value = f * 2; const g2 = ctx.createGain(); g2.gain.value = 0.12; o2.connect(g2).connect(g);
      const vib = ctx.createOscillator(); vib.frequency.value = 5;
      const vg = ctx.createGain(); vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f * 0.008, t + Math.max(0.3, dur));
      vib.connect(vg).connect(o.frequency);
      const n = noise(); n.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * 1.5; bp.Q.value = 3;
      const ng = ctx.createGain(); ng.gain.value = 0.22;
      o.connect(g); n.connect(bp).connect(ng).connect(g); out(g, 0.55, 0.15);
      const end = t + dur + 0.5;
      [o, o2, vib, n].forEach((x) => { x.start(t); x.stop(end); });
    }

    /* ---------- Bản nhạc: danh sách sự kiện [phách, hàm(t, giây/phách)] ---------- */
    function songAnime() {
      const ev = []; const at = (b, fn) => ev.push([b, fn]);
      const CH = [ // Gmaj7, A6, F#m7, Bm7 (giọng Rê trưởng)
        { root: 43, v: [55, 59, 62, 66] }, { root: 45, v: [57, 61, 64, 66] },
        { root: 42, v: [54, 57, 61, 64] }, { root: 47, v: [59, 62, 66, 69] },
      ];
      const _ = null;
      // Giai điệu 8 ô nhịp, mỗi ô 8 móc đơn
      const MEL = [
        [74, _, 71, _, 74, 76, _, 74], [73, _, 69, _, 76, _, 74, 73],
        [78, _, 76, _, 73, _, 69, _], [71, _, _, _, 74, 73, 71, _],
        [74, _, 71, _, 79, _, 78, 76], [76, _, 73, _, 81, _, 76, _],
        [78, _, 81, _, 78, 76, 73, _], [74, _, _, _, 71, _, _, _],
      ];
      const BARS = 20;
      for (let bar = 0; bar < BARS; bar++) {
        const b0 = bar * 4; const ch = CH[bar % 4];
        at(b0, (t, s) => pad(t, ch.v.map((m) => m + 12 * (bar >= 12 ? 0 : 0)), s * 4, bar < 4 ? 0.02 : 0.026));
        at(b0, (t, s) => ep(t, ch.v[0], 0.07, s * 3)); at(b0 + 0.02, (t, s) => ep(t, ch.v[1], 0.06, s * 3));
        at(b0 + 0.04, (t, s) => ep(t, ch.v[2], 0.06, s * 3)); at(b0 + 0.06, (t, s) => ep(t, ch.v[3], 0.05, s * 3));
        at(b0 + 2.5, (t, s) => { ep(t, ch.v[1] + 12, 0.035, s * 1.5, 0.2); ep(t, ch.v[3], 0.03, s * 1.5, -0.2); });
        if (bar >= 2) { at(b0, (t, s) => bass(t, ch.root, s * 1.8)); at(b0 + 2.5, (t, s) => bass(t, ch.root + (bar % 2 ? 7 : 12), s * 1.2, 0.14)); }
        if (bar >= 4 && bar < 19) {
          at(b0, (t) => kick(t)); at(b0 + 2.5, (t) => kick(t, 0.32)); if (bar % 2) at(b0 + 3.75, (t) => kick(t, 0.2));
          at(b0 + 1, (t) => snare(t)); at(b0 + 3, (t) => snare(t));
          for (let e = 0; e < 8; e++) at(b0 + e * 0.5 + (e % 2 ? 0.06 : 0), (t) => hat(t, e % 2 ? 0.018 : 0.03));
        }
        if (bar >= 4) {
          const row = MEL[(bar - 4) % 8];
          row.forEach((m, e) => {
            if (m == null) return;
            const b = b0 + e * 0.5;
            if (bar < 12) at(b, (t, s) => ep(t, m, 0.12, s * 1.6, 0.1));
            else { at(b, (t) => koto(t, m, 0.34, 0.1)); at(b, (t, s) => ep(t, m + 12, 0.035, s, -0.15)); }
          });
        }
        if (bar >= 12 && bar % 2 === 0) [0, 0.5, 1, 1.5].forEach((d, k) => at(b0 + 2 + d, (t) => koto(t, ch.v[k % 4] + 12, 0.12, -0.35, 0.5)));
      }
      at(BARS * 4 - 4, (t, s) => ep(t, 74, 0.08, s * 4));
      return { bpm: 80, beats: BARS * 4, ev: ev.sort((a, b) => a[0] - b[0]) };
    }

    function songSakura() {
      const ev = []; const at = (b, fn) => ev.push([b, fn]);
      const A = 69, B = 71, C = 72, E = 64, F = 65, c = 60, b3 = 59, b4 = 71;
      // [cao độ, số phách] – "Sakura Sakura" (dân ca Nhật, phạm vi công cộng)
      const L1 = [[A, 1], [A, 1], [B, 2], [A, 1], [A, 1], [B, 2]];
      const L2 = [[A, 1], [B, 1], [C, 1], [B, 1], [A, 1], [B, 0.5], [A, 0.5], [F, 2]];
      const L3 = [[E, 1], [c, 1], [E, 1], [F, 1], [E, 1], [E, 0.5], [c, 0.5], [b3, 2]];
      const L7 = [[E, 1], [F, 1], [b4, 0.5], [A, 0.5], [F, 1], [E, 4]];
      const MELODY = [...L1, ...L2, ...L3, ...L2, ...L3, ...L1, ...L7];
      // Hợp âm đệm cho từng ô nhịp (4 phách): rải koto
      const CH = ['A', 'A', 'A', 'F', 'A', 'E', 'A', 'F', 'A', 'E', 'A', 'A', 'F', 'E', 'E'];
      const ARP = { A: [45, 52, 57, 59, 60, 59, 57, 52], F: [41, 48, 53, 57, 60, 57, 53, 48], E: [40, 47, 52, 53, 59, 53, 52, 47] };
      const BARS = CH.length;                    // 15 ô nhịp
      for (let rep = 0; rep < 2; rep++) {
        const off = rep * BARS * 4;
        let b = off + 0;
        MELODY.forEach(([m, d]) => {
          const bb = b;
          at(bb, (t) => koto(t, m + 12 * rep, rep ? 0.22 : 0.36, rep ? -0.2 : 0.05));
          if (rep === 1) at(bb, (t, s) => flute(t, m + 12, d * s * 0.97));
          b += d;
        });
        CH.forEach((name, bar) => {
          const b0 = off + bar * 4;
          ARP[name].forEach((m, e) => at(b0 + e * 0.5, (t) => koto(t, m, e === 0 ? 0.2 : 0.11, -0.3, 0.45)));
          if (bar % 4 === 0) at(b0, (t) => taiko(t, rep ? 0.3 : 0.22));
          if (bar % 4 === 2 && rep) at(b0 + 3.5, (t) => taiko(t, 0.14));
          if (rep) at(b0, (t, s) => pad(t, ARP[name].slice(1, 4).map((x) => x + 12), s * 4, 0.012));
        });
      }
      return { bpm: 76, beats: BARS * 4 * 2, ev: ev.sort((a, b) => a[0] - b[0]) };
    }
    const SONGS = { anime: songAnime, sakura: songSakura };

    /* ---------- Bộ phát (lên lịch trước 0,3 giây) ---------- */
    function tick() {
      const spb = 60 / song.bpm;
      while (true) {
        if (idx >= song.ev.length) { idx = 0; loopStart += song.beats * spb; }
        const [beat, fn] = song.ev[idx];
        const t = loopStart + beat * spb;
        if (t > ctx.currentTime + 0.3) break;
        if (t >= ctx.currentTime - 0.05) { try { fn(t, spb); } catch {} }
        idx++;
      }
    }
    function begin() {
      song = (SONGS[trackId] || SONGS.anime)();
      loopStart = ctx.currentTime + 0.15; idx = 0;
      clearInterval(timer); timer = setInterval(tick, 50);
    }
    async function start() {
      if (playing) return;
      playing = true;
      if (!ctx) init();
      if (ctx.state === 'suspended') await ctx.resume();
      if (!playing) return;
      begin();
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
      master.gain.linearRampToValueAtTime(vol * 1.1, ctx.currentTime + 1.5);
    }
    function stop() {
      if (!ctx || !playing) return;
      playing = false;
      clearInterval(timer);
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
      setTimeout(() => { if (!playing) ctx.suspend(); }, 1500);
    }
    function setVolume(v) {
      vol = v; store.set('rv_vol', String(v));
      if (ctx && playing) master.gain.setTargetAtTime(vol * 1.1, ctx.currentTime, 0.1);
    }
    function setTrack(id) {
      trackId = SONGS[id] ? id : 'anime'; store.set('rv_track', trackId);
      if (playing) {
        master.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
        setTimeout(() => { if (!playing) return; begin(); master.gain.setTargetAtTime(vol * 1.1, ctx.currentTime, 0.4); }, 700);
      }
    }
    document.addEventListener('visibilitychange', () => {
      if (!ctx || !playing) return;
      if (document.hidden) { clearInterval(timer); ctx.suspend(); }
      else ctx.resume().then(() => { if (playing) begin(); });
    });
    return {
      start, stop, setVolume, setTrack,
      get playing() { return playing; }, get volume() { return vol; }, get track() { return trackId; },
      tracks: { anime: 'Anime ballad (lo-fi)', sakura: 'Sakura Sakura (koto & sáo)' },
    };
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
    <label class="fx-row"><span>Bản nhạc</span><select id="fx-track" class="fx-select">${Object.entries(Music.tracks).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
    <label class="fx-row fx-vol"><span>Âm lượng</span><input type="range" id="fx-vol" min="0" max="1" step="0.05"></label>
    <label class="fx-row"><span>Hoa anh đào rơi</span><input type="checkbox" id="fx-petals"></label>
    <div class="fx-note-small">Nhạc được tạo trực tiếp trong trình duyệt bằng đàn koto, piano, sáo shakuhachi.</div>`;

  function refreshUi() {
    btn.classList.toggle('on', Music.playing);
    panel.querySelector('#fx-music').checked = wantMusic();
    panel.querySelector('#fx-petals').checked = wantPetals();
    panel.querySelector('#fx-vol').value = Music.volume;
    panel.querySelector('#fx-track').value = Music.track;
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
    panel.querySelector('#fx-track').onchange = (e) => Music.setTrack(e.target.value);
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
