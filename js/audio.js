// Synthesized, spatialized sound: verb voices, impacts and ambience.
// ---------- audio
// Everything is synthesized. World sounds are placed in 3D (HRTF) and share a small generated reverb.
let actx = null,
  master = null,
  verbBus = null,
  noiseBuf = null,
  soundOn = true,
  lastThud = 0,
  birdT = 4;
function audio() {
  if (!actx) {
    try {
      actx = new (window.AudioContext || window.webkitAudioContext)();
      const sr = actx.sampleRate;
      master = actx.createGain();
      master.gain.value = soundOn ? 0.9 : 0;
      master.connect(actx.createDynamicsCompressor()).connect(actx.destination);
      const len = (sr * 1.8) | 0,
        ir = actx.createBuffer(2, len, sr);
      for (let ch = 0; ch < 2; ch++) {
        const d = ir.getChannelData(ch);
        for (let n = 0; n < len; n++) d[n] = (Math.random() * 2 - 1) * (1 - n / len) ** 2.6;
      }
      verbBus = actx.createConvolver();
      verbBus.buffer = ir;
      const wet = actx.createGain();
      wet.gain.value = 0.3;
      verbBus.connect(wet).connect(master);
      noiseBuf = actx.createBuffer(1, sr * 2, sr);
      const nd = noiseBuf.getChannelData(0);
      for (let n = 0; n < nd.length; n++) nd[n] = Math.random() * 2 - 1;
      // wind bed: filtered noise with a slow swell
      const w = actx.createBufferSource(),
        wf = actx.createBiquadFilter(),
        wg = actx.createGain(),
        lfo = actx.createOscillator(),
        lg = actx.createGain();
      w.buffer = noiseBuf;
      w.loop = true;
      wf.type = "lowpass";
      wf.frequency.value = 420;
      wg.gain.value = 0.035;
      lfo.frequency.value = 0.11;
      lg.gain.value = 0.02;
      lfo.connect(lg).connect(wg.gain);
      w.connect(wf).connect(wg).connect(master);
      w.start();
      lfo.start();
    } catch (e) {
      actx = null;
    }
  }
  if (actx && actx.state === "suspended") actx.resume().catch(() => {});
  return actx;
}
// output for one sound: optional 3D position, plus a reverb send
function sndOut(pos, send = 0.3) {
  const g = actx.createGain();
  let dst = g;
  if (pos) {
    const p = actx.createPanner();
    p.panningModel = "HRTF";
    p.distanceModel = "inverse";
    p.refDistance = 3;
    p.rolloffFactor = 0.8;
    if (p.positionX) {
      p.positionX.value = pos.x;
      p.positionY.value = pos.y;
      p.positionZ.value = pos.z;
    } else p.setPosition(pos.x, pos.y, pos.z);
    g.connect(p);
    dst = p;
  }
  dst.connect(master);
  const sg = actx.createGain();
  sg.gain.value = send;
  dst.connect(sg).connect(verbBus);
  return g;
}
function env(g, t, dur, vol) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.015, dur * 0.2));
  g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
}
function tone(f1, f2, dur, type = "sine", vol = 0.12, pos = null, delay = 0, send) {
  const a = actx;
  if (!a || !soundOn) return;
  try {
    const t = a.currentTime + delay,
      o = a.createOscillator(),
      g = a.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f1, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, f2), t + dur);
    env(g, t, dur, vol);
    o.connect(g).connect(sndOut(pos, send));
    o.start(t);
    o.stop(t + dur + 0.03);
  } catch (e) {}
}
function noise(dur, ftype, f1, f2, vol = 0.2, pos = null, delay = 0, q = 0.8, send) {
  const a = actx;
  if (!a || !soundOn) return;
  try {
    const t = a.currentTime + delay,
      src = a.createBufferSource(),
      f = a.createBiquadFilter(),
      g = a.createGain();
    src.buffer = noiseBuf;
    src.loop = true;
    f.type = ftype;
    f.Q.value = q;
    f.frequency.setValueAtTime(f1, t);
    f.frequency.exponentialRampToValueAtTime(f2, t + dur);
    env(g, t, dur, vol);
    src.connect(f).connect(g).connect(sndOut(pos, send));
    src.start(t, Math.random());
    src.stop(t + dur + 0.03);
  } catch (e) {}
}
const PENTA = [0, 3, 5, 7, 10, 12],
  note = (n) => 220 * 2 ** (n / 12);
// ring picks climb a pentatonic scale; each chained verb sits a fourth higher
const sndPick = (i, depth = 0) => {
  const f = note(PENTA[i % 6] + 12 + Math.max(0, depth) * 5);
  tone(f, f, 0.25, "triangle", 0.09, null, 0, 0.5);
  tone(f * 2, f * 2, 0.32, "sine", 0.035, null, 0, 0.5);
};
const sndOpen = () => noise(0.12, "bandpass", 900, 2600, 0.04, null, 0, 1.5);
// one voice per verb; combos layer them
const VSND = {
  Force: (p, d) => {
    tone(150, 42, 0.42, "sine", 0.5, p, d);
    noise(0.3, "lowpass", 2600, 300, 0.3, p, d);
  },
  Bind: (p, d) => {
    [660, 664, 990, 1320].forEach((f, k) => tone(f, f * 0.995, 0.9, "sine", 0.06, p, d + k * 0.03, 0.6));
    noise(0.5, "bandpass", 5000, 7000, 0.03, p, d, 6);
  },
  Shape: (p, d) => {
    noise(0.7, "lowpass", 160, 480, 0.55, p, d);
    tone(70, 48, 0.6, "triangle", 0.3, p, d);
    tone(300, 180, 0.12, "square", 0.04, p, d + 0.05);
  },
  Reveal: (p, d) => {
    [0, 7, 12, 19].forEach((n, k) =>
      tone(note(n + 12), note(n + 12), 0.8, "sine", 0.07, p, d + k * 0.07, 0.7),
    );
  },
  Create: (p, d) => {
    tone(330, 1320, 0.35, "sine", 0.1, p, d);
    [12, 16, 19, 24].forEach((n, k) =>
      tone(note(n + 12), note(n + 12), 0.25, "triangle", 0.05, p, d + 0.12 + k * 0.05, 0.6),
    );
  },
  Break: (p, d) => {
    noise(0.18, "highpass", 1800, 5000, 0.35, p, d);
    tone(420, 60, 0.3, "sawtooth", 0.12, p, d);
    noise(0.4, "bandpass", 900, 300, 0.15, p, d + 0.03, 2);
  },
};
function sndCast(verbs, pos) {
  noise(0.22, "bandpass", 600, 3200, 0.06, null, 0, 1.2);
  verbs.forEach((v, i) => VSND[twin.voice[v] || v](pos, 0.03 + i * 0.08));
}
const sndFizzle = () => {
  tone(320, 70, 0.45, "square", 0.045);
  tone(331, 64, 0.45, "square", 0.045);
  noise(0.35, "bandpass", 2000, 300, 0.08, null, 0, 3);
};
const sndNew = () =>
  [0, 4, 7, 12, 16].forEach((n, k) =>
    tone(note(n + 12), note(n + 12), k === 4 ? 0.9 : 0.24, "sine", 0.09, null, 0.25 + k * 0.09, 0.7),
  );
function sndThud(p, v, kind) {
  if (clockT - lastThud < 0.05) return;
  lastThud = clockT;
  const vol = Math.min(0.5, v * 0.045) * (kind === "debris" ? 0.35 : 1);
  if (kind === "orb") {
    tone(520, 760, 0.12, "sine", vol * 0.5, p);
    return;
  }
  tone(kind === "debris" ? 220 : 110, 50, 0.16, "sine", vol, p);
  noise(0.1, "lowpass", kind === "debris" ? 2400 : 900, 200, vol * 0.8, p);
}
const sndShatter = (p) => {
  noise(0.25, "highpass", 1500, 4500, 0.4, p);
  tone(200, 60, 0.2, "triangle", 0.2, p);
  for (let k = 0; k < 4; k++) noise(0.05, "bandpass", rand(2500, 6000), 2000, 0.15, p, 0.04 + k * 0.05, 4);
};
const sndRise = (p) => {
  noise(0.45, "lowpass", 110, 380, 0.5, p);
  tone(55, 95, 0.35, "triangle", 0.2, p);
};
const sndConjure = (p) => {
  tone(440, 880, 0.35, "sine", 0.06, p, 0, 0.6);
  tone(660, 1320, 0.35, "sine", 0.04, p, 0.04, 0.6);
};
const sndHit = (p) => {
  noise(0.09, "bandpass", 1400, 500, 0.25, p, 0, 1.5);
  tone(240, 90, 0.1, "sine", 0.15, p);
};
const sndThrow = () => noise(0.28, "bandpass", 500, 2600, 0.14, null, 0, 1.4);
const sndZip = (dur) => {
  tone(220, 900, dur, "sawtooth", 0.04);
  noise(dur, "bandpass", 800, 4000, 0.1, null, 0, 2);
};
const sndMeteorFall = (p) => {
  tone(1500, 180, 0.9, "sawtooth", 0.05, p);
  noise(0.9, "bandpass", 3000, 400, 0.12, p, 0, 2);
};
const sndBoom = (p) => {
  tone(95, 26, 1.3, "sine", 0.9, p, 0, 0.6);
  noise(1.1, "lowpass", 2000, 70, 0.7, p, 0, 0.7, 0.6);
  noise(0.12, "highpass", 2000, 6000, 0.3, p);
};
const sndWell = (p) => {
  tone(58, 40, 4.5, "sawtooth", 0.1, p);
  tone(116, 119, 4.5, "sine", 0.08, p);
  noise(4.5, "bandpass", 300, 1200, 0.06, p, 0, 5);
};
function updateAudio(dt) {
  if (!actx) return;
  const l = actx.listener,
    p = camera.getWorldPosition(tv1),
    f = camera.getWorldDirection(tv2);
  if (l.positionX) {
    l.positionX.value = p.x;
    l.positionY.value = p.y;
    l.positionZ.value = p.z;
    l.forwardX.value = f.x;
    l.forwardY.value = f.y;
    l.forwardZ.value = f.z;
    l.upX.value = 0;
    l.upY.value = 1;
    l.upZ.value = 0;
  } else {
    l.setPosition(p.x, p.y, p.z);
    l.setOrientation(f.x, f.y, f.z, 0, 1, 0);
  }
  // a bird in the trees now and then
  birdT -= dt;
  if (birdT <= 0) {
    birdT = rand(4, 11);
    const a = rand(0, Math.PI * 2),
      bp = new V3(Math.cos(a) * rand(14, 26), rand(3, 6), Math.sin(a) * rand(14, 26)),
      f0 = rand(2400, 3800),
      n = 2 + ((Math.random() * 3) | 0);
    for (let k = 0; k < n; k++) tone(f0, f0 * rand(1.15, 1.5), 0.07, "sine", 0.12, bp, k * 0.13, 0.5);
  }
}
