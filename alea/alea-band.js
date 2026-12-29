"use strict";
/* ALEA band — turns a finished song plan (alea-core.js makeSong) into the notes of a band.
   Deterministic: same song -> same notes. No audio here, only events:
   { b: start in beats, d: length in beats, tr: track, i: instrument, n: midi note | drum hit, v: velocity 0..1, p: pan }
   FROZEN since v0.3.0: arrange() here plays generation 1 songs (codes "A1_", older saves). New work goes into alea-band2.js.
   Key, chords, sections and motif cells come from the plan; this file only decides how the band plays them. */
(function(root){
const core = (typeof module !== "undefined" && module.exports) ? require("./alea-core.js") : root.ALEA;

/* ---------- genre books ----------
   Drum rows are 16 steps per bar: 9 = accent .. 1 = ghost, "." = rest. tiers: light / basic / full (picked by DENSITY x section energy) */
const BOOK = {
  SYNTHWAVE:{ kit:"kit_electronic", bass:"synbass1", comp:"poly", pad:"synstr", arp:"saw", leads:["saw","square"], hits:"synstr", bassStyle:"pulse8", compStyle:"stabs", arpStyle:"up16", room:"plate",
    drums:{
      light:{ kick:"9.......9.......", hat:"5...4...5...4..." },
      basic:{ kick:"9...8...9...8...", snare:"....9.......9...", hat:"6.4.6.4.6.4.6.4." },
      full: { kick:"9...8...9...8.5.", snare:"....9.......9...", clap:"....6.......6...", hat:"6342634263426342", open:"..5...5...5...5." } } },
  RETROWAVE:{ kit:"kit_808", gain:1.15, bass:"synbass2", comp:"ep", pad:"synstr", arp:"crystal", leads:["square","ep"], hits:"poly", bassStyle:"octave", compStyle:"push", arpStyle:"broken8", room:"plate",
    drums:{
      light:{ kick:"9.........7.....", hat:"4...4...4...4..." },
      basic:{ kick:"9......6..8.....", clap:"....8.......8...", hat:"5.4.5.4.5.4.5.4." },
      full: { kick:"9..5...6..8..5..", snare:"....7.......7...", clap:"....8.......8..3", hat:"5.435.435.435.43", open:"..............5.", tamb:"..4...4...4...4." } } },
  CITY_POP:{ kit:"kit_standard", bass:"slapbass", bassSoft:"fingerbass", comp:"rhodes", pad:"strings", arp:"mutegtr", leads:["altosax","trumpet"], hits:"brass", bassStyle:"groove16", compStyle:"city", arpStyle:"cutting", room:"studio",
    drums:{
      light:{ kick:"9.........6.....", rim:"....7.......7...", hat:"5.3.5.3.5.3.5.3." },
      basic:{ kick:"9......5..8.....", snare:"....9..2.2..9...", hat:"6.4.6.4.6.4.6.4." },
      full: { kick:"9..5...5..8..4..", snare:"....9..2.2..9..2", hat:"6343634363436343", open:"......5.......5.", tamb:"....5.......5..." } } },
  ANIME:{ kit:"kit_power", drumGain:.74, bass:"pickbass", comp:"piano", pad:"strings", arp:"distgtr", leads:["odgtr","trumpet"], hits:"brass", bassStyle:"drive8", compStyle:"piano8", arpStyle:"power8", room:"hall",
    drums:{
      light:{ kick:"9.......7.......", hat:"5...5...5...5..." },
      basic:{ kick:"9.....6.8.......", snare:"....9.......9...", hat:"7.5.7.5.7.5.7.5." },
      full: { kick:"9.6...6.8.6...5.", snare:"....9.......9..3", ride:"7.5.7.5.7.5.7.5.", open:"7...7...7...7..." } } },
  AMBIENT:{ kit:"kit_brush", gain:1.5, drumGain:.7, bass:"fretless", comp:"piano", pad:"warmpad", arp:"harp", leads:["flute","vibes"], hits:"crystal", bassStyle:"long", compStyle:"broken", arpStyle:"slow8", room:"cathedral",
    drums:{
      light:{ },
      basic:{ kick:"6...............", shaker:"3.2.3.2.3.2.3.2.", rim:"............3..." },
      full: { kick:"7.........4.....", rim:"....4.......4...", shaker:"4.3.4.3.4.3.4.3.", ride:"4...3...4...3..." } } },
  JAZZ_FUSION:{ kit:"kit_jazz", gain:1.25, bass:"upright", comp:"rhodes", pad:"strings", arp:"jazzgtr", leads:["tenorsax","vibes"], hits:"brass", bassStyle:"walk", compStyle:"jazz", arpStyle:"offbeat", room:"studio", swingBase:0.42,
    drums:{
      light:{ ride:"6...5...6...5...", pedal:"....5.......5..." },
      basic:{ ride:"7...6.4.7...6.4.", pedal:"....6.......6...", kick:"4.......3.......", snare:"..........2....." },
      full: { ride:"8...7.5.8...7.5.", pedal:"....7.......7...", kick:"6..3....4.....5.", snare:"......3...4....3" } } }
};
const DRUM_MIX = { kick:.92, snare:.80, rim:.40, clap:.42, hat:.36, pedal:.28, open:.32, crash:.44, ride:.36, bell:.25, tom1:.55, tom2:.58, tom3:.62, tamb:.20, shaker:.20 };
const DRUM_PAN = { hat:.28, open:.28, pedal:.28, ride:-.35, crash:-.3, tom1:.3, tom2:0, tom3:-.35, tamb:-.4, shaker:.45, clap:.08, rim:-.1 };
const ENERGY = { intro:.30, verse:.52, pre_chorus:.72, chorus:1, bridge:.42, outro:.34 };

/* ---------- small helpers ---------- */
const clamp = (x,a,b) => Math.min(b, Math.max(a, x));
const mod = (a,n) => ((a%n)+n)%n;
const pick = (rng, list) => list[Math.floor(rng()*list.length)];
const nearest = (pcs, target, lo, hi) => { let best = null, bd = 99; for(let n=lo;n<=hi;n++) if(pcs.includes(mod(n,12))){ const d = Math.abs(n-target); if(d < bd){ bd = d; best = n; } } return best; };

/* The 12 progressions are written around a major key, so the safe notes are that key.
   COLOR adds its flavour only where it does not rub against the chord. */
const FLAVOUR = { major:{}, minor:{}, dorian:{ 5:6 }, lydian:{ 5:6 }, mixolydian:{ 11:10 }, sus_add9:{} };
function scaleFor(chordPcs, keyPc, scaleId){
  const inKey = [0,2,4,5,7,9,11], has = pc => chordPcs.includes(mod(pc,12)), out = [];
  const borrowed = chordPcs.filter(c => !inKey.includes(mod(c-keyPc,12)));
  for(const deg of inKey){
    let pc = mod(keyPc+deg,12); const alt = FLAVOUR[scaleId][deg];
    if(alt !== undefined && !has(pc) && !has(keyPc+alt-1) && !has(keyPc+alt+1)) pc = mod(keyPc+alt,12);
    /* a borrowed chord tone (e.g. G# in E7) replaces its natural neighbour (G) */
    if(!has(pc) && borrowed.some(c => mod(c-pc,12) === 1 || mod(pc-c,12) === 1)) continue;
    out.push(pc);
  }
  for(const c of chordPcs) if(!out.includes(c)) out.push(c);
  return out;
}
function chordInfo(ch, keyPc, slots, jazzy){
  const root = mod(ch.rootMidi,12), third = ch.intervals[1], tension = slots.color.tension, iv = ch.intervals.slice();
  const inKey = n => [0,2,4,5,7,9,11].includes(mod(root+n-keyPc,12));
  if(iv.length === 3 && (jazzy || tension > .45)) iv.push(third === 3 ? 10 : inKey(11) ? 11 : 10);
  const add9 = (slots.color.scale_id === "sus_add9" || tension > (jazzy ? .3 : .72)) && inKey(14);
  const basic = ch.intervals.map(x => mod(root+x,12));
  const pcs = [...new Set([...iv, ...(add9 ? [14] : [])].map(x => mod(root+x,12)))];
  return { root, third, basic, pcs, fifth:mod(root+ch.intervals[2],12), sus:slots.color.scale_id === "sus_add9" && third === 4 && inKey(5) && ch.degree.startsWith("V") && !ch.degree.startsWith("VI") };
}
/* voicing: close to the previous one, no root doubling below, range 52..76 */
function voiceChord(info, prev, max){
  let pcs = info.pcs.slice(); if(pcs.length > max) pcs = pcs.filter(p => p !== info.fifth); if(pcs.length > max) pcs = pcs.filter(p => p !== info.root);
  const center = prev ? prev.reduce((a,b)=>a+b,0)/prev.length : 63.5; let best = null, score = 1e9;
  for(let base=52; base<=64; base++){
    if(!pcs.includes(mod(base,12))) continue;
    const v = [base]; const rest = pcs.filter(p => p !== mod(base,12)).map(p => base + mod(p-base,12)).sort((a,b)=>a-b); v.push(...rest);
    const mean = v.reduce((a,b)=>a+b,0)/v.length; let s = Math.abs(mean-center) + Math.abs(mean-63.5)*.5 + (v[1]-v[0] === 1 ? 6 : 0);
    if(prev) s += v.reduce((a,n)=>a+Math.min(...prev.map(q=>Math.abs(q-n))),0)*.4;
    if(s < score){ score = s; best = v; }
  }
  return best;
}

/* ---------- melody: theme = two one-bar cells [beat, length, contour step] ---------- */
const RHYTHM = {
  cell_stepwise:  [ [[0,1],[1,1],[2,1],[3,1]], [[0,1.5],[1.5,.5],[2,2]], [[0,1],[1,.5],[1.5,.5],[2,1.5],[3.5,.5]], [[.5,.5],[1,1],[2,1],[3,1]] ],
  cell_syncopated:[ [[0,.75],[.75,.75],[1.5,1],[2.5,1.5]], [[.5,1],[1.5,1],[2.5,.5],[3,1]], [[0,.5],[.75,.75],[1.5,.5],[2.5,.5],[3,.5],[3.5,.5]], [[0,1.5],[1.5,1],[2.5,.5],[3.5,.5]] ],
  cell_arpeggio:  [ [[0,.5],[.5,.5],[1,.5],[1.5,1.5],[3,1]], [[0,.5],[.5,.5],[1,1],[2,.5],[2.5,.5],[3,1]], [[0,1],[1,.5],[1.5,.5],[2,.5],[2.5,1.5]] ]
};
function makeCell(rng, motif, start){
  let at = start; const leap = motif === "cell_arpeggio" ? 2 : 1;
  return pick(rng, RHYTHM[motif]).map(([b,d],i) => {
    if(i) at += (rng() < .5 ? 1 : -1) * (rng() < .28 ? leap+1 : leap);
    if(at > 4) at -= 3; if(at < -4) at += 3; return [b,d,at];
  });
}
function makeTheme(rng, motif, lift){
  const a = makeCell(rng, motif, lift), b = makeCell(rng, motif, lift + pick(rng,[-1,0,1]));
  return { a, b, lift };
}
/* A': same rhythm family, contour turned over in the second half, one ornament */
function varyTheme(rng, th){
  const turn = cell => cell.map(([b,d,s],i) => [b, d, i > cell.length/2 ? 2*th.lift - s : s]);
  const orn = turn(th.a); const k = orn.findIndex(x => x[1] >= 1);
  if(k >= 0){ const [b,d,s] = orn[k]; orn.splice(k, 1, [b,d/2,s], [b+d/2,d/2,s + (rng()<.5?1:-1)]); }
  return { a:orn, b:turn(th.b), lift:th.lift };
}

/* ---------- arrange ---------- */
function arrange(song, made){
  const { timeline:tl, response:res } = made, S = song.slots, bk = BOOK[song.genre_id];
  const rng = core.mulberry32((song.seed ^ 0x5bd1e995) >>> 0), human = core.mulberry32((song.seed ^ 0x2545f491) >>> 0);
  const ev = [], act = res.track_activity, jazzy = song.genre_id === "JAZZ_FUSION" || song.genre_id === "CITY_POP";
  const M = S.motion, swing = clamp((bk.swingBase||0) + (M.style === "swing" ? .15 + M.amount*.45 : 0), 0, .66);
  const swing16 = song.genre_id === "CITY_POP";
  const loose = M.style === "tight" ? .003 : M.style === "swing" ? .008 : .010 + M.amount*.022;   /* seconds */
  const velVar = M.style === "tight" ? .04 : .08 + M.amount*.14, bps = tl.bpm/60;
  const warp = b => { const unit = swing16 ? .5 : 1, f = mod(b,unit)/unit; const k = .5 + swing/6; return Math.floor(b/unit+1e-9)*unit + unit*(f < .5 ? f/.5*k : k + (f-.5)/.5*(1-k)); };
  const add = (tr, i, n, b, d, v, p, tight) => {
    if(b >= tl.totalBars*4 - 1e-6 || n === null) return;
    const jit = tight ? 0 : (human()*2-1)*loose*bps, w = warp(b), end = warp(b+d);
    ev.push({ b:Math.max(0, w+jit), d:Math.max(.05, end-w), tr, i, n, v:clamp(v*(1+(human()*2-1)*velVar), .03, 1), p:p||0 });
  };
  const lead = pick(rng, bk.leads), leadLo = lead === "tenorsax" ? 55 : lead === "altosax" ? 60 : lead === "vibes" ? 62 : 64, leadHi = leadLo + 19;
  const verseMotif = tl.motifBySection[tl.sections.findIndex(s=>s.type==="verse")], chorusMotif = tl.motifBySection[tl.sections.findIndex(s=>s.type==="chorus")];
  const A = makeTheme(rng, verseMotif, 0), B = makeTheme(rng, chorusMotif, 2), A2 = varyTheme(rng, A);
  const seen = {}, layout = []; let voicing = null;
  const presence = (k, e) => act[k] * (.40 + .72*e);

  tl.sections.forEach((sec, si) => {
    const e = ENERGY[sec.type], again = seen[sec.type] = (seen[sec.type]||0) + 1, next = tl.sections[si+1], last = si === tl.sections.length-1;
    const pr = {}; for(const k in act) pr[k] = presence(k, e);
    const tier = pr.drum < .30 ? null : pr.drum < .50 ? "light" : pr.drum < .82 ? "basic" : "full";
    const on = { drum:!!tier, bass:pr.bass > .32, chord:true, pad:pr.pad > .34, arp:pr.chord > .56, hits:sec.type === "chorus" && pr.chord > .70, lead:sec.type !== "intro" && (pr.lead > .20 || sec.type === "chorus") };
    const theme = sec.type === "chorus" ? B : sec.type === "bridge" || (sec.type === "verse" && again > 1) ? A2 : A;
    layout.push({ type:sec.type, theme:sec.type === "intro" ? "-" : theme === B ? "B" : theme === A2 ? "A'" : "A", tier:tier||"none", layers:Object.keys(on).filter(k=>on[k]) });
    let prevLead = null;
    for(let k=0; k<sec.bars; k++){
      const bar = sec.startBar + k, b0 = bar*4, ch = chordInfo(sec.chords[k], tl.keyPc, S, jazzy);
      const nextCh = k+1 < sec.bars ? sec.chords[k+1] : next ? next.chords[0] : null, nextRoot = nextCh ? mod(nextCh.rootMidi,12) : ch.root;
      const lastBar = k === sec.bars-1, final = last && lastBar, scale = scaleFor(ch.pcs, tl.keyPc, S.color.scale_id);
      const dyn = (.52 + .48*e) * (.92 + .16*Math.sin(Math.PI*Math.min(1,(k+1)/sec.bars*1.35)/1.35*1.1));
      voicing = voiceChord(ch, voicing, jazzy ? 4 : 4);

      /* drums */
      if(on.drum && !final){
        const rows = bk.drums[tier], fill = lastBar && next && tier !== "light", fillFrom = fill ? (next.type === "chorus" ? 8 : 12) : 16;
        for(const h in rows) for(let s=0;s<16;s++){ const c = rows[h][s]; if(c === "." || (s >= fillFrom && h !== "kick" && h !== "hat" && h !== "ride")) continue;
          add("drum", bk.kit, h, b0+s/4, .25, DRUM_MIX[h]*(+c/9)*(.72+.28*e), DRUM_PAN[h], h === "kick"); }
        if(fill){
          const seq = song.genre_id === "AMBIENT" ? [] : fillFrom === 8 ? ["snare","snare","tom1","tom1","tom2","tom2","tom3","tom3"] : pick(rng,[["snare","tom1","tom2","tom3"],["snare","snare","tom2","tom3"],["snare",null,"snare","snare"]]);
          seq.forEach((h,i) => h && add("drum", bk.kit, h, b0+(fillFrom+i)/4, .25, DRUM_MIX[h]*(.55+.4*i/seq.length), DRUM_PAN[h]));
        }
        if(k === 0 && si > 0 && tier !== "light") add("fx", bk.kit, "crash", b0, 2, DRUM_MIX.crash*(.7+.3*e), DRUM_PAN.crash, true);
      }
      if(final){ if(act.drum > .5){ add("drum", bk.kit, "kick", b0, .5, .8, 0, true); add("fx", bk.kit, "crash", b0, 4, .3, -.3, true); } }

      /* bass */
      const lo = nearest([ch.root], 34, 28, 40), lo5 = nearest([ch.fifth], lo+5, 28, 47), nx = nearest([nextRoot], lo, 28, 43), appr = nx + (nx > lo ? -1 : nx < lo ? 1 : (rng()<.5?-1:2));
      if(on.bass){
        const busy = pr.bass > .62, inst = bk.bassSoft && !busy ? bk.bassSoft : bk.bass, v = .80*dyn, P = (b,n,d,x) => add("bass", inst, n, b0+b, d, v*(x||1), 0);
        if(final || pr.bass < .44) P(0, lo, 3.8);
        else if(bk.bassStyle === "pulse8") for(let i=0;i<8;i++) P(i/2, busy && i%4 === 3 ? lo+12 : lo, .42, i%2 ? .82 : 1);
        else if(bk.bassStyle === "octave"){ for(let i=0;i<8;i++) if(busy || i%4 !== 1) P(i/2, i%2 ? lo+12 : lo, .4, i%2 ? .75 : 1); }
        else if(bk.bassStyle === "drive8") for(let i=0;i<8;i++) P(i/2, i === 7 && nextCh ? appr : i === 6 && busy ? lo5 : lo, .46, i%2 ? .85 : 1);
        else if(bk.bassStyle === "walk"){
          const t3 = nearest([mod(ch.root+ch.third,12)], lo+4, 28, 48);
          if(busy) [[0,lo],[1,t3],[2,lo5],[3,appr]].forEach(([b,n],i)=>P(b,n,.95,i%2?.88:1)); else [[0,lo,1.9],[2,lo5,1.4],[3.5,appr,.45]].forEach(([b,n,d])=>P(b,n,d));
        }
        else if(bk.bassStyle === "groove16"){
          const G = busy ? [[0,0,.7],[.75,12,.2],[1.5,0,.4],[1.75,7,.2],[2.5,0,.45],[3,12,.3],[3.5,"a",.4]] : [[0,0,1.3],[1.5,7,.45],[2.5,0,.8],[3.5,"a",.4]];
          G.forEach(([b,o,d]) => P(b, o === "a" ? appr : o === 7 ? lo5 : lo+o, d, b%1 ? .84 : 1));
        }
        else { P(0, lo, busy ? 1.9 : 3.8); if(busy) P(2, lo5, 1.9, .8); }
      }

      /* chords */
      const vv = ch.sus ? voicing.map(n => mod(n,12) === mod(ch.root+4,12) ? n+1 : n) : voicing;
      const C = (list, x) => list.forEach(([b,d,v]) => (b < 2 ? vv : voicing).forEach((n,i) => add("chord", bk.comp, n, b0+b + (bk.comp === "piano" ? 0 : i*.006), d, (v||.8)*dyn*x*(i === 0 ? .9 : 1), -.18+.1*i)));
      const full = pr.chord > .55, soft = pr.chord < .34;
      if(final || soft) C([[0,3.9,.7]], .62);
      else switch(bk.compStyle){
        case "stabs": C(full ? [[0,.4,.9],[.75,.3,.7],[1.5,.4,.8],[2.5,.4,.8],[3.25,.3,.7]] : [[0,1.4,.8],[1.5,2.3,.7]], .50); break;
        case "push":  C(full ? [[0,1.4,.9],[1.5,.9,.75],[2.5,1.3,.85]] : [[0,2.4,.8],[2.5,1.4,.7]], .62); break;
        case "city":  C(full ? [[0,.7,.9],[1.5,.4,.7],[2.25,.25,.6],[2.75,.9,.85]] : [[0,1.4,.8],[1.75,2,.75]], .62); break;
        case "jazz":  C(pick(rng, full ? [[[0,.7,.8],[1.5,.5,.8],[3.5,.5,.7]],[[.5,.5,.8],[2,.8,.8],[3.5,.4,.7]],[[1,.4,.7],[2.5,1.3,.85]]] : [[[0,1.4,.8],[2.5,1.2,.7]],[[.5,2.8,.75]]]), .62); break;
        case "piano8": if(full) for(let i=0;i<8;i++) C([[i/2,.46,i%2?.6:.85]], .56); else C([[0,1.9,.85],[2,1.9,.75]], .62); break;
        default: { const seq = full ? [0,1,2,3,2,1,2,3] : [0,2,1,2]; const step = 4/seq.length; seq.forEach((x,i)=>add("chord", bk.comp, vv[x%vv.length] + (x >= vv.length ? 12 : 0), b0+i*step, step*1.9, .62*dyn*(i?.8:1), -.2+.12*(x%4))); }
      }

      /* pad */
      if(on.pad) voicing.slice(-3).forEach((n,i) => add("pad", bk.pad, n < 60 ? n+12 : n, b0, 4.02, .40*(.6+.4*e)*(.75+.35*pr.pad), [-.5,.05,.5][i], true));

      /* second harmony part: arpeggio / cutting guitar / power chords */
      if(on.arp && !final){
        const g = .8*dyn, up = [...voicing, voicing[0]+12];
        if(bk.arpStyle === "up16") for(let i=0;i<16;i++) add("arp", bk.arp, up[[0,1,2,3,4,3,2,1][i%8] % up.length]+12, b0+i/4, .2, g*.30*(i%4?.75:1), i%2?.45:-.45, true);
        else if(bk.arpStyle === "broken8") for(let i=0;i<8;i++) add("arp", bk.arp, up[[0,2,1,3,2,4,1,3][i] % up.length]+12, b0+i/2, .6, g*.30*(i%2?.75:1), i%2?.4:-.4);
        else if(bk.arpStyle === "cutting") "7.24..7.2.74..7.".split("").forEach((c,i)=>{ if(c !== ".") voicing.slice(-3).forEach((n,j)=>add("arp", bk.arp, n+12 > 81 ? n : n+12, b0+i/4+j*.012, c > 4 ? .22 : .08, g*.34*(+c/7), .5)); });
        else if(bk.arpStyle === "power8"){ const p = nearest([ch.root], 45, 40, 51); for(let i=0;i<8;i++){ const longer = sec.type === "chorus" && i%4 === 0; if(sec.type === "chorus" && i%4 === 1) continue;
          [[p,-.6],[p+7,.6],[p+12,0]].forEach(([n,pan])=>{ if(n <= 66) add("arp", bk.arp, n, b0+i/2, longer ? .95 : .36, g*.36*(i%2?.8:1), pan); }); } }
        else if(bk.arpStyle === "offbeat") [[1.5,.3],[3.5,.3]].forEach(([b,d])=>voicing.slice(-3).forEach(n=>add("arp", bk.arp, n, b0+b, d, g*.40, .45)));
        else for(let i=0;i<4;i++) add("arp", bk.arp, up[(i*2+k)%up.length]+12, b0+i+.5, 1.4, g*.42, i%2?.5:-.5);
      }
      /* section hits in the chorus */
      if(on.hits && k%2 === 1 && !lastBar) [[2.5,.4],[3,.35],[3.5,.45]].forEach(([b,d],i)=>voicing.slice(-3).forEach((n,j)=>add("arp", bk.hits, n, b0+b, d, .40*dyn*(i===2?1.1:.9), [-.35,.1,.35][j])));

      /* lead: phrase of 4 bars = a b a' end */
      if(on.lead && !(sec.type === "bridge" && k%2 === 1 && pr.lead < .35)){
        const ph = k%4, ending = ph === 3 || lastBar, sparse = pr.lead < .34;
        /* never hold a note one semitone above a sounding chord tone */
        const rub = p => ch.pcs.includes(mod(p-1,12)) || (ch.sus && p === mod(ch.root+4,12)), calm = scale.filter(p => !rub(p));
        const basic = ch.pcs.filter(p => !rub(p));
        let cell = ph%2 ? theme.b : theme.a;
        if(ph === 2) cell = cell.map(([b,d,s],i)=>[b,d,s+(i > 1 ? 1 : 0)]);
        if(final) cell = [[0,3.8,theme.lift]];
        else if(ending) cell = sec.type === "chorus" ? [...cell.filter(x=>x[0] < 1.5), [cell.find(x=>x[0] >= 1.5)?.[0] ?? 2, 1.8, theme.lift]] : [[cell[0][0], 2.2, theme.lift]];
        if(sparse && !final) cell = cell.filter((x,i)=>i%2 === 0);
        const home = leadLo + 6 + (theme === B ? 4 : 0);
        cell.forEach(([b,d,s],i)=>{
          const target = home + s*1.9, strong = b%1 === 0 && (b%2 === 0 || d >= 1) || d >= 1.4 || i === 0;
          let n = nearest(strong ? basic : d >= .5 ? calm : scale, prevLead === null ? target : target*.6 + clamp(target, prevLead-5, prevLead+5)*.4, leadLo, leadHi);
          if(n === prevLead && !strong){ const alt = nearest((d >= .5 ? calm : scale).filter(p=>p !== mod(n,12)), target+(s >= 0 ? 1 : -1), leadLo, leadHi); if(alt !== null && Math.abs(alt-prevLead) <= 4) n = alt; }
          prevLead = n; add("lead", lead, n, b0+b, d*.94, .74*dyn*(b%1 ? .88 : 1), 0);
          if(sec.type === "chorus" && pr.lead > .62 && d >= .5){ const h = nearest(basic, n-4, leadLo-9, n-3); if(h) add("lead", lead, h, b0+b, d*.9, .34*dyn, .35); }
        });
      }
    }
    /* fx: swell into bigger sections */
    if(next && ENERGY[next.type] > e && pr.fx > .12 + .08) add("fx", "revcym", 60, (next.startBar)*4 - 2.4*bps, 2.4*bps, clamp(.5+pr.fx, 0, 1), 0, true);
  });

  /* VOICE: recorded choir / breath, only where the plan put an event */
  const VT = { vowel:"ooh", call:"choir", radio:"choir", breath:"breath" };
  for(const v of tl.voiceEvents){
    if(v.position === "intro_head") continue;   // v0.6.2: no VOICE at the very start (it sounded like a breath)
    const sec = tl.sections.find(s => v.bar >= s.startBar && v.bar < s.startBar+s.bars), ch = chordInfo(sec.chords[v.bar-sec.startBar], tl.keyPc, S, false);
    const lead1 = v.position === "pre_chorus", b = v.bar*4 - (lead1 ? Math.min(2, 1.0*Math.ceil(bps)) : 0), len = clamp(2.2*bps, 1.5, 4);
    const chNow = lead1 ? chordInfo(tl.sections[tl.sections.indexOf(sec)-1].chords.slice(-1)[0], tl.keyPc, S, false) : ch;
    const notes = v.type === "breath" ? [60] : v.type === "call" ? [nearest([chNow.fifth],70,64,76)] : [nearest([chNow.root],62,55,67), nearest([chNow.fifth],69,63,75)];
    notes.forEach((n,i) => ev.push({ b, d:v.type === "call" ? 1.1 : len, tr:"voice", i:VT[v.type], n, v:.8*(.6+.4*(i?.8:1)), p:i ? .25 : -.2, vt:v.type, wet:v.wet, pos:v.position }));
  }
  ev.sort((x,y) => x.b - y.b || (x.tr < y.tr ? -1 : 1));
  return { events:ev, layout, bpm:tl.bpm, beats:tl.totalBars*4, instruments:[...new Set(ev.map(x=>x.i))], room:bk.room, gain:bk.gain||1, drumGain:bk.drumGain||1, lead, voiceWet:tl.voiceEvents.length ? S.voice.wet : 0 };
}
const API = { arrange, BOOK, ENERGY, DRUM_MIX, DRUM_PAN, RHYTHM, clamp, mod, pick, nearest, scaleFor, chordInfo, voiceChord };
if(typeof module !== "undefined" && module.exports) module.exports = API; else root.ALEA_BAND = API;
})(typeof window !== "undefined" ? window : globalThis);
