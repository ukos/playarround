"use strict";
/* ALEA audio — loads the instrument bank and plays the events of alea-band.js.
   buildGraph() works on a normal AudioContext and on an OfflineAudioContext, so tests render exactly what users hear. */
(function(root){
const BASE = "assets/inst/", BANK = root.ALEA_BANK, SPRITES = new Map();   /* instrument -> decoded sprite + offset */
const LEVEL = { drum:1.0, bass:.47, chord:.40, pad:.30, arp:.95, lead:1.12, fx:.80, voice:.34 };
const SEND  = { drum:.10, bass:.02, chord:.20, pad:.34, arp:.26, lead:.28, fx:.30, voice:.60 };
const ROOM = { plate:[1.8,.9], studio:[1.1,.75], hall:[2.2,.9], cathedral:[3.6,1.25], chip:[.5,.12], dub:[1.6,.7] };      /* seconds, wet */
const RELEASE = { piano:.25, rhodes:.18, ep:.18, harp:.6, vibes:.5, crystal:.5, strings:.35, synstr:.35, warmpad:.6, choir:.5, ooh:.5, upright:.10, fretless:.15 };

/* ---------- bank ---------- */
const decode = (ctx, data) => new Promise((ok, ng) => { const p = ctx.decodeAudioData(data, ok, ng); if(p && p.then) p.then(ok, ng); });
async function loadInstrument(ctx, name, version){
  if(SPRITES.has(name)) return SPRITES.get(name);
  const job = (async () => {
    const res = await fetch(`${BASE}${name}.mp3?v=${version||""}`); if(!res.ok) throw new Error(`${name}: ${res.status}`);
    const buffer = await decode(ctx, await res.arrayBuffer());
    /* mp3 decoders add a different delay in each browser: find the sync click at the head of the file */
    const d = buffer.getChannelData(0), end = Math.floor(buffer.sampleRate*.3); let k = 0; for(let i=0;i<end;i++) if(Math.abs(d[i]) > Math.abs(d[k])) k = i;
    return { buffer, shift:k/buffer.sampleRate - BANK.click };
  })();
  SPRITES.set(name, job); job.catch(() => SPRITES.delete(name)); return job;
}
async function loadAll(ctx, names, version, onProgress){
  /* decoded audio is large (about 5 MB each): drop the longest-unused instruments beyond 16 */
  for(const n of names) if(SPRITES.has(n)){ const v = SPRITES.get(n); SPRITES.delete(n); SPRITES.set(n, v); }
  for(const n of [...SPRITES.keys()]) if(SPRITES.size > 16 && !names.includes(n)) SPRITES.delete(n);
  let done = 0; const out = {};
  await Promise.all(names.map(async n => { out[n] = await loadInstrument(ctx, n, version); done++; if(onProgress) onProgress(done, names.length); }));
  return out;
}

/* ---------- graph ---------- */
const curve = f => { const n = 2049, c = new Float32Array(n); for(let i=0;i<n;i++) c[i] = f(i/(n-1)*2-1); return c; };
function impulse(ctx, sec, seed){
  const rng = root.ALEA.mulberry32(seed), n = Math.floor(ctx.sampleRate*sec), buf = ctx.createBuffer(2, n, ctx.sampleRate), pre = Math.floor(ctx.sampleRate*.012);
  for(let c=0;c<2;c++){ const d = buf.getChannelData(c); let lp = 0; for(let i=pre;i<n;i++){ const t = (i-pre)/(n-pre); const k = .75 - .62*t; lp += k*((rng()*2-1) - lp); d[i] = lp*Math.pow(1-t, 2)*Math.exp(-4.2*t); } }
  return buf;   /* ConvolverNode normalises the level */
}
function buildGraph(ctx, dest, plan, dsp, grit){
  const G = v => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const F = (type, f, q, gain) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; if(q !== undefined) b.Q.value = q; if(gain) b.gain.value = gain; return b; };
  const chain = (...n) => { for(let i=0;i+1<n.length;i++) n[i].connect(n[i+1]); return n[n.length-1]; };
  const shaper = (f, over) => { const w = ctx.createWaveShaper(); w.curve = curve(f); w.oversample = over || "2x"; return w; };
  const lfos = [], lfo = (rate, depth, param) => { const o = ctx.createOscillator(), g = G(depth); o.frequency.value = rate; o.connect(g); g.connect(param); lfos.push(o); };
  const spb = 60/plan.bpm;
  /* CHIPTUNE: no processing at all, whatever GRIT and VOICE say */
  if(plan.clean){ dsp = {}; grit = 0; }

  /* output: glue compressor -> safety limiter -> soft ceiling. Nothing can pass 0.98 */
  const out = G(1), glue = ctx.createDynamicsCompressor(), lim = ctx.createDynamicsCompressor(), ceiling = shaper(x => { const a = Math.abs(x)*1.0; return Math.sign(x)*(a < .8 ? a : .8 + .18*Math.tanh((a-.8)/.18)); }, "none");
  glue.threshold.value = -16; glue.knee.value = 8; glue.ratio.value = 2.2; glue.attack.value = .012; glue.release.value = .16;
  lim.threshold.value = -4; lim.knee.value = 0; lim.ratio.value = 16; lim.attack.value = .002; lim.release.value = .09;
  const mix = G(.66*(plan.gain||1)); chain(mix, F("highpass",28,.7), F("peaking",330,.7,-1.5), F("highshelf",3200,undefined,3.5), glue, lim, ceiling, out); out.connect(dest);

  const [sec, wet] = ROOM[plan.room], rev = ctx.createConvolver(); rev.buffer = impulse(ctx, sec, 77); const revIn = G(1); chain(revIn, F("highpass",220,.7), rev, F("lowpass",7500,.5), G(wet), mix);

  /* GRIT rack: 8 effects, each amount = dsp_blend value. Used by the harmony bus and, lighter, by lead / drums / bass */
  const rack = (send, scale) => {
    const inp = G(1), outp = G(Math.pow(10, -5.5*grit*scale/20)), a = k => (dsp[k]||0)*scale;
    /* series: colour of the signal itself */
    const drive = (f, k, comp, over) => { const amt = a(k); return { f, amt, comp, over }; };
    let node = inp;
    for(const s of [ drive(x => Math.tanh(x*(1+5*a("saturation")))/Math.tanh(1+5*a("saturation"))*Math.pow(1+5*a("saturation"), -.62), "saturation", 1),
                     drive(x => Math.sin(x*(1+3.2*a("wavefolder"))*Math.PI/2)*.8, "wavefolder", .75),
                     drive(x => Math.tanh(x*14)*.30, "distortion", .55),
                     drive(x => Math.round(x*9)/9, "bitcrusher", .8, "none") ]){
      if(s.amt < .01) continue; const sum = G(1), wetAmt = Math.min(1, s.amt*1.15); const dry = G(1-wetAmt), w = G(wetAmt*s.comp);
      node.connect(dry); dry.connect(sum); chain(node, shaper(s.f, s.over), w, sum); node = sum;
    }
    const tone = chain(node, F("peaking", 900, .8, 5*grit*scale), F("lowpass", 17500*Math.pow(.26, grit*scale), .6)); tone.connect(outp);
    /* parallel: movement and space */
    if(a("chorus") > .01) [[-.8,.013,.31],[.8,.019,.43]].forEach(([p,t,rate]) => { const d = ctx.createDelay(.1); d.delayTime.value = t; lfo(rate, .0032, d.delayTime); const pan = ctx.createStereoPanner(); pan.pan.value = p; chain(tone, d, G(a("chorus")*1.1), pan, outp); });
    if(a("flanger") > .01){ const d = ctx.createDelay(.05), fb = G(.55); d.delayTime.value = .0042; lfo(.17, .0030, d.delayTime); tone.connect(d); d.connect(fb); fb.connect(d); chain(d, G(a("flanger")*1.6), outp); }
    if(a("phaser") > .01){ let p = tone; for(let i=0;i<4;i++){ const ap = F("allpass", 500+i*420, .7); lfo(.23, 260+i*170, ap.frequency); p.connect(ap); p = ap; } chain(p, G(a("phaser")*1.7), outp); }
    if(a("delay") > .01){ const d = ctx.createDelay(2), fb = G(.18+.35*a("delay")); d.delayTime.value = Math.min(1.9, spb*.75); chain(tone, G(a("delay")*.75), d, F("highpass",350,.5), F("lowpass",3800,.5)).connect(outp); d.connect(fb); fb.connect(d); if(send) send.push(d); }
    return { inp, outp };
  };
  const harm = rack(null, 1), leadRack = rack(null, .55), bus = {};
  /* drums and bass get saturation only, so the beat stays firm */
  const dirt = k => { const n = 1 + k*4*(dsp.saturation||0); return shaper(x => Math.tanh(x*n)/Math.tanh(n)*Math.pow(n, -.62)); };
  bus.drum = G(LEVEL.drum*(plan.drumGain||1)); chain(bus.drum, dirt(.8), F("lowpass", 18000*Math.pow(.45, grit), .5), mix);
  bus.bass = G(LEVEL.bass); chain(bus.bass, F("peaking", 90, .8, -2), F("peaking", 800, .8, 3), dirt(1.1), F("lowpass", 5200, .5), mix);
  /* sidechain feel: the harmony dips at each kick (generation 2, only where the genre asks for it) */
  const duck = plan.duck ? G(1) : null; if(duck) chain(harm.outp, duck, mix); else harm.outp.connect(mix);
  leadRack.outp.connect(mix);
  for(const k of ["chord","pad","arp"]){ bus[k] = G(LEVEL[k]); chain(bus[k], F("highpass", k === "pad" ? 240 : 130, .6), harm.inp); }
  { const d = ctx.createDelay(.05), pl = ctx.createStereoPanner(), pr2 = ctx.createStereoPanner(); d.delayTime.value = .014; pl.pan.value = -.75; pr2.pan.value = .75;
    for(const k of ["chord","pad"]){ chain(bus[k], F("highpass",300,.6), G(.38), pl, harm.inp); chain(bus[k], F("highpass",300,.6), d); } chain(d, G(.38), pr2, harm.inp); }   /* width */
  bus.lead = G(LEVEL.lead); chain(bus.lead, F("highpass",200,.6), F("peaking",2600,.8,2), leadRack.inp);
  { const d = ctx.createDelay(2), fb = G(.25); d.delayTime.value = Math.min(1.9, spb*.75); chain(bus.lead, G(.13), d, F("lowpass",3500,.5), mix); d.connect(fb); fb.connect(d); }   /* house echo, NONO BGM template */
  /* dub echo (REGGAE): notes marked echo are thrown into a long, darkening repeat */
  if(plan.echo){ const inp = bus.echo = G(plan.echo), d = ctx.createDelay(2), fb = G(.58); d.delayTime.value = Math.min(1.9, spb*.75); chain(inp, F("highpass",380,.5), d, F("lowpass",2300,.5), mix); chain(d, F("lowpass",2100,.4), fb, d); d.connect(revIn); }
  for(const k in plan.mix||{}) if(bus[k]) bus[k].gain.value *= plan.mix[k];
  bus.fx = G(LEVEL.fx); bus.fx.connect(mix);
  /* VOICE bus (spec 5.4): low cut + gentle high cut, then sends tied to GRIT and wet */
  const vw = plan.clean ? 0 : plan.voiceWet || 0; bus.voice = G(LEVEL.voice); const vEq = chain(bus.voice, F("highpass",300,.7), F("lowpass",6500,.5), F("peaking",2600,.9,-3)), vSat = shaper(x => Math.tanh(x*(1+4*grit))/Math.tanh(1+4*grit));
  vEq.connect(vSat); vSat.connect(mix);
  if(vw > 0){ const d = ctx.createDelay(2), fb = G(.2+.25*vw); d.delayTime.value = Math.min(1.9, spb*.75); chain(vSat, G((.15+.35*grit)*vw), d, mix); d.connect(fb); fb.connect(d);
    const c = ctx.createDelay(.1); c.delayTime.value = .017; lfo(.5, .003, c.delayTime); chain(vSat, c, G((.2+.4*grit)*vw), mix); }
  for(const k in bus){ if(k === "echo") continue; const s = G(k === "voice" ? SEND.voice*(.5+vw) : SEND[k]); bus[k].connect(s); s.connect(revIn); }
  lfos.forEach(o => o.start());
  return { bus, out, duck:duck && duck.gain, depth:plan.duck||0, stop(){ lfos.forEach(o => { try{ o.stop(); }catch(e){} }); out.disconnect(); } };
}

/* ---------- one note ---------- */
function playEvent(ctx, graph, sprites, e, when, spb){
  const sp = sprites[e.i], inst = BANK.inst[e.i]; let clip, rate = 1;
  if(inst.hits) clip = [0, ...inst.hits[e.n]];
  else { clip = inst.notes.reduce((a,b) => Math.abs(b[0]-e.n) < Math.abs(a[0]-e.n) ? b : a); rate = Math.pow(2, (e.n-clip[0])/12); }
  const max = clip[2]/rate, hold = inst.hits ? max : Math.min(max, e.d*spb), rel = inst.hits ? .01 : Math.min(RELEASE[e.i] || .08, Math.max(.02, max-hold+.02));
  const src = ctx.createBufferSource(), g = ctx.createGain(), pan = ctx.createStereoPanner(); src.buffer = sp.buffer; src.playbackRate.value = rate;
  /* singing: e.bend = [[second, cents] ...], e.vib = [cents, Hz, starts at second]. The speed of the sample follows one curve, which every browser can do */
  if(e.bend || e.vib){ const len = hold+rel, n = Math.max(8, Math.ceil(len*120)), c = new Float32Array(n), B = e.bend || [[0,0]], [vd,vr,vs] = e.vib || [0,1,0]; let j = 0;
    for(let i=0;i<n;i++){ const t = i/(n-1)*len; while(j < B.length-1 && t >= B[j+1][0]) j++; const p = B[j], q = B[j+1], x = !q || t < p[0] ? 0 : (t-p[0])/(q[0]-p[0]); let ct = p[1] + (q ? (q[1]-p[1])*x*x*(3-2*x) : 0);
      if(t > vs) ct += vd*Math.min(1, (t-vs)/.35)*Math.sin(2*Math.PI*vr*(t-vs)); c[i] = rate*Math.pow(2, ct/1200); }
    src.playbackRate.setValueCurveAtTime(c, when, len); }
  const peak = e.v*e.v*.45 + e.v*.55;
  let head = src;
  if(!e.raw && (e.tr === "lead" || e.tr === "bass" || e.tr === "chord")){ const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = (e.tr === "bass" ? 1500 : 3000) + 9000*e.v*e.v; f.Q.value = .4; src.connect(f); head = f; }   /* softer = darker */
  if(e.vt === "radio"){ const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 1500; f.Q.value = 1.8; head.connect(f); head = f; }
  if(e.vt === "call"){ src.detune && src.detune.setValueAtTime(-180, when); src.detune && src.detune.linearRampToValueAtTime(0, when+.14); }
  const boost = e.vt === "radio" ? 1.5 : 1;
  if(e.atk){ g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(peak*boost, when+Math.min(e.atk, hold*.6)); } else g.gain.setValueAtTime(peak*boost, when); g.gain.setValueAtTime(peak*boost, when+hold); g.gain.linearRampToValueAtTime(0, when+hold+rel);
  pan.pan.value = e.p; head.connect(g); g.connect(pan); pan.connect(graph.bus[e.tr]); if(e.echo && graph.bus.echo) pan.connect(graph.bus.echo);
  if(graph.duck && e.n === "kick"){ graph.duck.setTargetAtTime(1-graph.depth*e.v, when, .006); graph.duck.setTargetAtTime(1, when+.05, spb*.22); }
  src.start(when, clip[1]+sp.shift, Math.min(clip[2], (hold+rel+.02)*rate*(e.bend ? 1.03 : 1))); src.stop(when+hold+rel+.05);
}
const lengthOf = plan => plan.beats*60/plan.bpm;

/* ---------- live player ---------- */
function createPlayer(ctx, dest){
  let cur = null;
  function stop(){
    if(!cur) return; const c = cur; cur = null; clearInterval(c.timer);
    const t = ctx.currentTime; c.graph.out.gain.setValueAtTime(1, t); c.graph.out.gain.linearRampToValueAtTime(0, t+.08); setTimeout(() => c.graph.stop(), 200);
  }
  function play(plan, dsp, grit, sprites, { onVoice, onBar, onEnd } = {}){
    stop();
    const spb = 60/plan.bpm, graph = buildGraph(ctx, dest, plan, dsp, grit), t0 = ctx.currentTime + .18, end = t0 + lengthOf(plan), me = cur = { graph, timer:0 };
    let i = 0, bar = -1; const cues = plan.events.filter(e => e.tr === "voice" && (e.p <= 0)).map(e => ({ t:t0+e.b*spb, e }));
    const tick = () => {
      const now = ctx.currentTime, ahead = (typeof document !== "undefined" && document.hidden) ? 2.5 : .8;   /* background tabs are throttled */
      while(i < plan.events.length && t0 + plan.events[i].b*spb < now + ahead){ const e = plan.events[i++], w = t0 + e.b*spb; if(w > now - .05) playEvent(ctx, graph, sprites, e, Math.max(now, w), spb); }
      while(cues.length && cues[0].t <= now){ const c = cues.shift(); if(onVoice) onVoice(c.e); }
      const b = Math.floor((now-t0)/spb/4); if(b !== bar && b >= 0 && b < plan.beats/4){ bar = b; if(onBar) onBar(b); }
      if(now > end + 2.6 && cur === me){ stop(); if(onEnd) onEnd(); }
    };
    me.timer = setInterval(tick, 90); tick();
  }
  return { play, stop, get playing(){ return !!cur; } };
}
/* whole song to a buffer (tests, preview files) */
async function renderOffline(plan, dsp, grit, version, only){
  const sr = 44100, ctx = new OfflineAudioContext(2, Math.ceil((lengthOf(plan)+3)*sr), sr), sprites = await loadAll(ctx, plan.instruments, version);
  const graph = buildGraph(ctx, ctx.destination, plan, dsp, grit), spb = 60/plan.bpm;
  /* schedule in 1 s slices like the live player, otherwise thousands of waiting nodes slow the render down */
  const list = plan.events.filter(e => !only || only.includes(e.tr)); let i = 0;
  const feed = to => { while(i < list.length && list[i].b*spb < to){ playEvent(ctx, graph, sprites, list[i], .02 + list[i].b*spb, spb); i++; } };
  feed(1.5); for(let t=1; t<lengthOf(plan); t++) ctx.suspend(t).then(() => { feed(t+1.5); ctx.resume(); });
  return ctx.startRendering();
}
root.ALEA_AUDIO = { loadAll, createPlayer, renderOffline, lengthOf };
})(window);
