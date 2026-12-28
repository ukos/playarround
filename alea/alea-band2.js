"use strict";
/* ALEA band, generation 2 (v0.3.0) — full-length songs.
   Same event format as alea-band.js, which stays frozen for older songs; arrange() here picks the right one by song.gen.
   New against generation 1:
   - melody: 8-bar periods. Verse = question / answer; chorus = one hook, open ending, hook again, one peak, closed ending
   - the band grows over the song (verse 1 < verse 2, chorus 1 < last chorus), intro teases the hook, outro recalls it
   - ending: V7 -> I with a last held chord, slowing down where the genre does so
   - SYNTHWAVE: harmony ducks under the kick / CITY_POP: brass answers the singer / JAZZ_FUSION: improvised solo section */
(function(root){
const isNode = typeof module !== "undefined" && module.exports;
const core = isNode ? require("./alea-core.js") : root.ALEA, V1 = isNode ? require("./alea-band.js") : root.ALEA_BAND;
const { BOOK, DRUM_MIX, DRUM_PAN, RHYTHM, clamp, mod, pick, nearest, scaleFor, chordInfo, voiceChord } = V1;

const DUCK = { SYNTHWAVE:.62 };                                                        /* how far the harmony dips at each kick */
const SLOWING = { SYNTHWAVE:0, RETROWAVE:.5, CITY_POP:.6, ANIME:.8, AMBIENT:1, JAZZ_FUSION:1 };  /* ritardando of the last two bars */
const energyOf = sec => ({ intro:.32, verse:sec.no > 1 ? .62 : .50, pre_chorus:.74, chorus:sec.final ? 1 : .90, bridge:sec.solo ? .66 : .44, outro:.46 })[sec.type];

/* ---------- melody material ----------
   A cell is one bar: [beat, length, step]. Steps count scale notes from the section's home note, not semitones. */
const HOOK = {
  cell_stepwise:  [ [[0,1],[1,.5],[1.5,1],[2.5,1.5]], [[0,1.5],[1.5,.5],[2,1],[3,1]], [[0,.5],[.5,.5],[1,1],[2,1.5]] ],
  cell_syncopated:[ [[0,.75],[.75,.75],[1.5,.5],[2,.5],[2.5,1.5]], [[0,.5],[.5,1],[1.5,1],[2.5,.5],[3,.75]], [[.5,.5],[1,.5],[1.5,1],[2.5,1.5]] ],
  cell_arpeggio:  [ [[0,.5],[.5,.5],[1,.5],[1.5,1],[2.5,1.5]], [[0,1],[1,.5],[1.5,.5],[2,1.75]], [[0,.5],[.5,.5],[1,1],[2,.5],[2.5,1.25]] ]
};
/* contours with a face of their own; a random walk has none */
const CONTOUR = [ [0,1,2,1,0], [2,1,0,1,2], [0,0,2,1,-1], [0,3,2,1,2], [2,2,1,0,1], [0,2,1,3,2], [3,2,0,1,0], [0,-1,0,2,1] ];
const cellFrom = (rhythm, contour) => rhythm.map(([b,d],i) => [b, d, contour[Math.min(i, contour.length-1)]]);
const shift = (cell, by) => cell.map(([b,d,s]) => [b, d, s+by]);
/* second half of the bar answers in the other direction */
const answer = cell => { const h = Math.floor(cell.length/2), p = cell[Math.max(0,h-1)][2]; return cell.map(([b,d,s],i) => [b, d, i < h ? s : 2*p - s]); };
function makeMelody(rng, verseMotif, chorusMotif, genre){
  const hold = genre === "CITY_POP" ? 1 : 2.4;                                         /* CITY_POP leaves room for the brass */
  const a = cellFrom(pick(rng, RHYTHM[verseMotif]), pick(rng, CONTOUR)), hook = cellFrom(pick(rng, HOOK[chorusMotif]), pick(rng, CONTOUR));
  const b = answer(a), reply = shift(answer(hook), pick(rng,[-1,1])), pre = cellFrom(pick(rng, RHYTHM[verseMotif]), [0,1,0,1,2]);
  const open = [[0,.5,1],[.5,.5,2],[1,hold,1,"open"]], close = [[0,.5,2],[.5,.5,1],[1,hold,0,"close"]];
  const peak = pick(rng, [ [[0,.5,2],[.5,.5,3],[1,1,4],[2,1.5,6,"peak"],[3.5,.5,4]], [[0,1,3],[1,.5,4],[1.5,1.5,6,"peak"],[3,1,4]], [[0,.75,2],[.75,.75,4],[1.5,1.75,6,"peak"],[3.25,.75,3]] ]);
  return { hold, verse:[a, b, a, open, a, b, shift(a,1), close], a2:[answer(a), null, shift(answer(a),1), open, answer(a), null, shift(b,1), close],
    pre:[pre, shift(pre,1), shift(pre,2), [[0,1,3],[1,2.6,4,"open"]]], chorus:[hook, reply, hook, open, hook, reply, peak, close], hook, reply };
}
/* bar k of a section -> cell. 4-bar sections use question + closed ending */
function cellAt(mel, sec, k){
  const n = sec.bars, half = (list) => n >= 8 ? list[k%8] : k === n-1 ? list[7] : list[k%4];
  if(sec.type === "chorus"){ const c = half(mel.chorus); return n > 8 && k === 7 ? mel.chorus[3] : c; }
  if(sec.type === "verse") return half(mel.verse);
  if(sec.type === "pre_chorus") return mel.pre[k%4];
  if(sec.type === "bridge") return half(mel.a2);
  if(sec.type === "intro") return n >= 4 && k >= n-2 ? (k === n-2 ? mel.hook : mel.reply) : null;
  /* outro: the hook once more, then rest until the last chord */
  return k === n-1 ? [[0,3.9,0,"close"]] : k === n-2 ? [[0,.5,2],[.5,.5,1],[1,2,1,"open"]] : k === 0 ? mel.hook : mel.reply;
}

/* ---------- melody material, generation 4 (v0.4.0) ----------
   Generations 2 and 3 had one phrase plan, one cadence and one place for the peak, so every tune had the same outline.
   Here the plan, the cadences, the peak, the pick-ups and the reply are all drawn per song.
   Tables are append-only once released: a song code replays the same draws. */
const HOOK4 = {
  cell_stepwise:  [ [[0,1],[1,.5],[1.5,1],[2.5,1.5]], [[0,1.5],[1.5,.5],[2,1],[3,1]], [[0,.5],[.5,.5],[1,1],[2,1.5]], [[0,2],[2,1],[3,1]], [[0,1],[1,1],[2,2]], [[1,1],[2,1],[3,1]], [[0,3],[3,.5],[3.5,.5]], [[0,1],[1,.5],[1.5,.5],[2,1],[3,1]], [[.5,.5],[1,1],[2,.5],[2.5,1.5]] ],
  cell_syncopated:[ [[0,.75],[.75,.75],[1.5,.5],[2,.5],[2.5,1.5]], [[0,.5],[.5,1],[1.5,1],[2.5,.5],[3,.75]], [[.5,.5],[1,.5],[1.5,1],[2.5,1.5]], [[0,1.5],[1.5,1.5],[3,1]], [[0,1.5],[1.5,2.5]], [[1.5,.5],[2,.5],[2.5,.5],[3,1]], [[0,.5],[.5,.5],[1,.5],[1.5,1.5],[3,.5],[3.5,.5]], [[.5,1],[1.5,.5],[2,.5],[2.5,1.5]], [[0,.5],[1,.5],[1.5,.5],[2.5,.5],[3,1]] ],
  cell_arpeggio:  [ [[0,.5],[.5,.5],[1,.5],[1.5,1],[2.5,1.5]], [[0,1],[1,.5],[1.5,.5],[2,1.75]], [[0,.5],[.5,.5],[1,1],[2,.5],[2.5,1.25]], [[0,1],[1,3]], [[0,.5],[.5,.5],[1,.5],[1.5,.5],[2,2]], [[0,1.5],[1.5,.5],[2,.5],[2.5,.5],[3,1]], [[.5,.5],[1,.5],[1.5,.5],[2,1],[3,1]], [[0,.5],[.5,.5],[1,.5],[1.5,.5],[2,.5],[2.5,.5],[3,1]], [[0,2],[2,.5],[2.5,.5],[3,1]] ]
};
const CONTOUR4 = [ [0,1,2,1,0,-1,0], [2,1,0,1,2,3,2], [0,0,2,1,-1,0,1], [0,3,2,1,2,0,1], [2,2,1,0,1,2,0], [0,2,1,3,2,4,2], [3,2,0,1,0,-1,0], [0,-1,0,2,1,0,2],
  [0,0,0,1,0,0,2], [4,3,2,1,0,1,2], [0,4,3,2,1,2,0], [0,1,3,4,3,1,0], [2,-1,0,1,2,1,0], [3,3,2,3,1,1,0], [0,2,4,2,0,2,1], [1,0,2,0,3,2,1], [4,1,2,0,1,2,1], [2,3,2,0,0,1,2] ];
/* one letter = one bar. H hook, R reply, U/D hook a step up/down, N second idea, M its answer, V hook that ends held, L long note, O open cadence, P peak, C close */
const CHORUS_PLAN = ["HRHOHRPC","HUNOHUPC","HLHLHUPC","HHNOHPMC","HRPOHRNC","NMHOHRPC","HDNOPRHC","PRHOHRNC","HUNMHUPC","HNHONPRC","HHRVHHPC","NHNVMPHC","HRNOPDNC","HVHVNMPC","HUPOHUNC"];
const VERSE_PLAN  = ["HRHOHRUC","HUROHUNC","H_HOH_RC","HHROHHNC","HNHNHNRC","HRNOHRNC","HUDONRHC","NHNONHRC","HLHLHURC","HVHVNMRC","H_N_H_NC","HDHONMHC"];
const INTRO_PLAN  = ["__HR","H_HR","HRHO","__LL","H_H_","____"];
/* cadence: where the notes start; the last one is held. The first nine leave beats 3-4 free for the CITY_POP brass */
const CAD = [ [0], [0,1], [0,.5,1], [.5,1], [0,.75,1.5], [0,.5,1,1.5], [.5,1,1.5], [0,1,1.5], [0,1.5], [0,1,2], [0,1.5,2], [0,.5,1,1.5,2], [1,2], [.5,1,1.5,2], [0,.5,1.5,2] ];
const LANDING = [ [4,3,2,1,0], [-4,-3,-2,-1,0], [1,0,1,-1,0], [2,2,2,1,0], [0,4,3,1,0], [0,1,2,-1,0], [2,0,-2,-1,0], [1,1,1,1,0], [0,2,4,2,0] ];
const PEAK4 = [ [[0,.5,2],[.5,.5,3],[1,1,4],[2,1.5,6,"peak"],[3.5,.5,4]], [[0,1,3],[1,.5,4],[1.5,1.5,6,"peak"],[3,1,4]], [[0,.75,2],[.75,.75,4],[1.5,1.75,6,"peak"],[3.25,.75,3]],
  [[0,2,6,"peak"],[2,1,4],[3,1,3]], [[0,1.5,6,"peak"],[1.5,.5,5],[2,.5,4],[2.5,1.5,2]], [[0,.5,4],[.5,2,6,"peak"],[2.5,.5,4],[3,1,3]], [[.5,.5,2],[1,.5,4],[1.5,.5,5],[2,2,6,"peak"]],
  [[0,1,2],[1,1,4],[2,1,5],[3,1,6,"peak"]], [[0,.5,3],[.5,.5,3],[1,.5,4],[1.5,.5,4],[2,1,6,"peak"],[3,1,5]], [[0,3,6,"peak"],[3,1,4]] ];
const PRE_HOLD = [ [[0,1,3],[1,2.6,4,"open"]], [[0,3.4,4,"open"]], [[0,.5,2],[.5,.5,3],[1,2.4,4,"open"]], [[0,1.5,5],[1.5,2,4,"open"]], [[1,1,3],[2,1.5,4,"open"]] ];
const NOTES_PER_BAR = { SYNTHWAVE:4.5, RETROWAVE:4, CITY_POP:5, ANIME:5.5, AMBIENT:2.5, JAZZ_FUSION:5 };   /* a light genre accent on the choice of rhythm */
function makeMelody4(rng, verseMotif, chorusMotif, genre){
  const brass = genre === "CITY_POP", stop = brass ? 2 : 3.4, taken = [];
  const rhythm = list => { const free = list.filter(r => !taken.includes(JSON.stringify(r))), w = free.map(r => 1/(1.5+Math.abs(r.length-NOTES_PER_BAR[genre]))); let x = rng()*w.reduce((a,b)=>a+b,0), i = 0; while(i < w.length-1 && (x -= w[i]) > 0) i++; taken.push(JSON.stringify(free[i])); return free[i]; };
  const all = m => HOOK4[m].concat(RHYTHM[m]), line = () => pick(rng, CONTOUR4);
  const cadence = (role, goal) => { const at = pick(rng, brass ? CAD.slice(0,9) : CAD), way = pick(rng, LANDING).slice(-at.length); return at.map((b,i) => i === at.length-1 ? [b, stop-b, goal, role] : [b, at[i+1]-b, goal+way[i]]); };
  const held = cell => { const h = cell.filter(x => x[0] < 2), l = h[h.length-1]; return h.map(x => x === l ? [l[0], 3.6-l[0], l[2]] : x); };
  const long = by => pick(rng, [ [[0,3.4,by]], [[0,2,by],[2,1.6,by+1]], [[1,2.6,by]], [[0,1.5,by+1],[1.5,2,by]] ]);
  /* the letters of a plan turned into bars; pick = notes that lead into the next bar when it starts on the beat */
  const theme = (plan, motif, up) => {
    const H = cellFrom(rhythm(all(motif)), line()), N = cellFrom(rhythm(all(motif)), line()), turn = Math.floor(rng()*4), by = pick(rng, [-2,-1,1,2]);
    const R = turn === 0 ? answer(H) : turn === 1 ? shift(answer(H), by) : turn === 2 ? H.map((x,i) => [x[0], x[1], H[H.length-1-i][2]]) : cellFrom(H, line()), at = N.reduce((a,x)=>a+x[2],0)/N.length > 1.5 ? 0 : pick(rng, [0,1,2]), N2 = shift(N, at);
    const pickup = pick(rng, [0,0,1,2]), bars = [...plan].map((c,i) => ({ H, R, U:shift(H,1), D:shift(H,-1), N:N2, M:answer(N2), V:held(H), L:long(H[0][2]), O:cadence("open", pick(rng,[1,1,2,3,4,-1])), P:up, C:cadence("close", 0), _:null })[c]);
    if(pickup) bars.forEach((c,i) => { const to = bars[i+1]; if(!c || !to || to[0][0] > 0 || brass && i%4 === 3) return; const free = Math.max(...c.map(x=>x[0]+x[1])); if(!(i%2)) return;
      if(pickup === 2 && free <= 3) bars[i] = [...c, [3,.5,to[0][2]-2], [3.5,.5,to[0][2]-1]]; else if(free <= 3.6) bars[i] = [...c.map(x => x[0]+x[1] > 3.45 ? [x[0], 3.45-x[0], ...x.slice(2)] : x), [3.5,.5,to[0][2]-1]]; });
    return { bars, H, R };
  };
  const plans = list => pick(rng, brass ? list.filter(p => p[3] === "O") : list);
  const c = theme(plans(CHORUS_PLAN), chorusMotif, pick(rng, PEAK4)), v = theme(plans(VERSE_PLAN), verseMotif), b = theme(pick(rng, VERSE_PLAN), pick(rng, Object.keys(HOOK4)));
  const p = cellFrom(rhythm(all(verseMotif)), pick(rng, [[0,1,0,1,2],[0,0,0,0,1],[2,1,0,1,0],[0,1,2,3,2]])), rise = pick(rng, [ [0,1,2], [0,0,1], [3,1,2], [0,2,1], [0,1,3] ]), climb = rng() < .25;
  const pre = [...rise.map((x,i) => climb || (i === 1 && rise[1] === 2) ? [[0,2,x],[2,1.6,x+1]] : shift(p,x)), pick(rng, PRE_HOLD)];
  const intro = [...pick(rng, INTRO_PLAN)].map(x => ({ H:c.H, R:c.R, L:long(pick(rng,[0,2,4])), O:cadence("open",1), _:null })[x]);
  return { verse:v.bars, chorus:c.bars, a2:b.bars, pre, intro, open:cadence("open", pick(rng,[1,2,-1])), farewell:cadence("open", 1), hook:c.H, reply:c.R };
}
function cellAt4(mel, sec, k){
  const n = sec.bars, half = list => n >= 8 ? list[k%8] : k === n-1 ? list[7] : list[k%4];
  if(sec.type === "chorus") return n > 8 && k === 7 ? mel.open : half(mel.chorus);
  if(sec.type === "verse") return half(mel.verse);
  if(sec.type === "bridge") return half(mel.a2);
  if(sec.type === "pre_chorus") return mel.pre[k%4];
  if(sec.type === "intro") return mel.intro[k%4];
  return k === n-1 ? [[0,3.9,0,"close"]] : k === n-2 ? mel.farewell : k === 0 ? mel.hook : mel.reply;
}

/* ---------- jazz solo: phrases with breath, chord tones on the beat, chromatic approach notes ---------- */
function solo(rng, sec, infoAt, keyAt, scaleId, lo, hi, add){
  let n = lo+9, dir = 1, b = 0; const end = sec.bars*4;
  while(b < end-1){
    const prog = b/end, len = 3 + Math.floor(rng()*3) + Math.round(prog*3), stop = Math.min(end-.5, b+len);
    const top = clamp(lo+12+Math.round(prog*7), lo+10, hi);                            /* climbs towards the end */
    while(b < stop){
      const k = Math.floor(b/4), ch = infoAt(k), scale = scaleFor(ch.pcs, keyAt(k), scaleId), beat = mod(b,1), r = rng();
      const calm = scale.filter(p => !ch.pcs.includes(mod(p-1,12)));
      const d = beat ? .5 : r < .14 + prog*.16 ? .25 : r < .80 ? .5 : 1, lastNote = b+d >= stop, cross = Math.floor((b+d)/4) !== k && b+d < end;
      if(n >= top) dir = -1; else if(n <= lo+2) dir = 1; else if(rng() < .16) dir = -dir;
      if(d === .25){                                                                   /* a run of four sixteenths */
        for(let i=0;i<4;i++){ n = nearest(scale.filter(p => p !== mod(n,12)), n+dir*2, lo, hi); add(n, b+i*.25, .25, i ? .66 : .82); if(n >= hi-1) dir = -1; if(n <= lo+1) dir = 1; }
        b += 1; continue;
      }
      const jump = rng() < .16 ? 5 : beat ? 2 : 3, tones = ch.pcs.filter(p => !ch.pcs.includes(mod(p-1,12)));
      let next = nearest((beat || d < .5 ? scale : tones).filter(p => p !== mod(n,12)), n+dir*jump, lo, hi);
      if(cross && beat){ const goal = nearest(infoAt(k+1).basic, n+dir, lo, hi); next = goal + (rng() < .5 && goal > lo ? -1 : 1); }   /* leads into the next chord */
      if(lastNote) next = nearest(calm.filter(p => ch.basic.includes(p)).length ? calm.filter(p => ch.basic.includes(p)) : calm, n+dir*2, lo, hi);
      n = next; add(n, b, lastNote ? 1.4 : d*.95, beat ? .72 : .84); b += d;
    }
    b = Math.ceil(b*2)/2 + pick(rng, prog < .5 ? [1,1.5,2] : [.5,1,1.5]);
  }
}

/* CITY_POP brass: [beat, length, step up the voicing]; played only while the singer holds or rests */
const RIFF = [ [[2.5,.22,0],[2.75,.22,0],[3.5,.42,1]], [[2.25,.22,0],[2.5,.22,1],[3,.75,2]], [[2.5,.45,1],[3,.22,0],[3.5,.42,1]], [[2.25,.22,0],[2.5,.22,0],[3.25,.22,1],[3.5,.42,2]] ];

function arrange2(song, made){
  const { timeline:tl, response:res } = made, S = song.slots, genre = song.genre_id, bk = BOOK[genre];
  const rng = core.mulberry32((song.seed ^ 0x5bd1e995) >>> 0), human = core.mulberry32((song.seed ^ 0x2545f491) >>> 0), mrng = core.mulberry32((song.seed ^ 0x3c6ef372) >>> 0);
  const ev = [], act = res.track_activity, jazzy = genre === "JAZZ_FUSION" || genre === "CITY_POP", total = tl.totalBars*4;
  const M = S.motion, swing = clamp((bk.swingBase||0) + (M.style === "swing" ? .15 + M.amount*.45 : 0), 0, .66), unit = genre === "CITY_POP" ? .5 : 1;
  const loose = M.style === "tight" ? .003 : M.style === "swing" ? .008 : .010 + M.amount*.022, velVar = M.style === "tight" ? .04 : .08 + M.amount*.14, bps = tl.bpm/60;
  const warp = b => { const f = mod(b,unit)/unit, k = .5 + swing/6; return Math.floor(b/unit+1e-9)*unit + unit*(f < .5 ? f/.5*k : k + (f-.5)/.5*(1-k)); };
  const add = (tr, i, n, b, d, v, p, tight, x) => {
    if(b >= total - 1e-6 || n === null || n === undefined) return;
    const jit = tight ? 0 : (human()*2-1)*loose*bps, w = warp(b), end = warp(b+d);
    ev.push({ b:Math.max(0, w+jit), d:Math.max(.05, end-w), tr, i, n, v:clamp(v*(1+(human()*2-1)*velVar), .03, 1), p:p||0, ...x });
  };
  const lead = pick(rng, bk.leads), second = bk.leads.find(x => x !== lead), lowOf = i => i === "tenorsax" ? 55 : i === "altosax" ? 60 : i === "vibes" ? 62 : 64;
  const motifOf = t => tl.motifBySection[tl.sections.findIndex(s=>s.type===t)], mel = (tl.gen >= 4 ? makeMelody4 : makeMelody)(mrng, motifOf("verse"), motifOf("chorus"), genre);
  const riffQ = pick(mrng, RIFF), riffA = pick(mrng, RIFF.filter(r => r !== riffQ));
  const layout = []; let voicing = null, prevLead = null;

  tl.sections.forEach((sec, si) => {
    const e = energyOf(sec), next = tl.sections[si+1], last = !next, chorus = sec.type === "chorus";
    const pr = {}; for(const k in act) pr[k] = act[k]*(.40 + .72*e);
    const tier = pr.drum < .30 ? null : pr.drum < .50 ? "light" : pr.drum < .80 ? "basic" : "full";
    const on = { drum:!!tier, bass:pr.bass > .32, chord:true, pad:pr.pad > .34 || sec.final, arp:pr.chord > .56, hits:chorus && pr.chord > .66 && genre !== "CITY_POP",
      brass:genre === "CITY_POP" && (chorus || sec.type === "verse" && sec.no > 1), lead:sec.type === "intro" ? sec.bars >= 4 : chorus || last || sec.solo || pr.lead > .20 };
    const keyAt = k => sec.pivot && k === sec.bars-1 ? next.keyPc : sec.keyPc, infoAt = k => { const c = chordInfo(sec.chords[k], keyAt(k), S, jazzy); return last && k === sec.bars-1 && !jazzy ? { ...c, pcs:c.basic } : c; };   /* plain last chord, so the tune can land on the key note */
    layout.push({ type:sec.type, theme:sec.solo ? "solo" : { intro:"hook", verse:"A", pre_chorus:"up", chorus:"B", bridge:"A'", outro:"hook" }[sec.type], tier:tier||"none", lift:sec.lift, layers:Object.keys(on).filter(k=>on[k]) });

    let topSoFar = 0, peakAt = 0;
    for(let k=0; k<sec.bars; k++){
      if(k%8 === 0) topSoFar = peakAt = 0;
      const bar = sec.startBar + k, b0 = bar*4, ch = infoAt(k), key = keyAt(k), lastBar = k === sec.bars-1, final = last && lastBar;
      const nextCh = !lastBar ? sec.chords[k+1] : next ? next.chords[0] : null, nextRoot = nextCh ? mod(nextCh.rootMidi,12) : ch.root;
      const build = sec.type === "pre_chorus" ? .92 + .16*(k+1)/sec.bars : .95 + .07*Math.sin(Math.PI*(k+.5)/sec.bars), dyn = (.52 + .48*e)*build;
      voicing = voiceChord(ch, voicing, 4);

      /* drums: the intro lets them in halfway */
      const drumsIn = on.drum && !final && !(sec.type === "intro" && k < sec.bars/2 && tier === "light");
      if(drumsIn){
        const rows = bk.drums[tier], half = k%8 === 3 && sec.bars > 4, fill = tier !== "light" && (lastBar && next || half), fillFrom = !fill ? 16 : lastBar && next.type === "chorus" ? 8 : 12;
        for(const h in rows) for(let s=0;s<16;s++){ const c = rows[h][s]; if(c === "." || (s >= fillFrom && !["kick","hat","ride"].includes(h))) continue;
          add("drum", bk.kit, h, b0+s/4, .25, DRUM_MIX[h]*(+c/9)*(.72+.28*e), DRUM_PAN[h], h === "kick"); }
        if(fill && genre !== "AMBIENT"){
          const seq = fillFrom === 8 ? ["snare","snare","tom1","tom1","tom2","tom2","tom3","tom3"] : pick(rng,[["snare","tom1","tom2","tom3"],["snare","snare","tom2","tom3"],["snare",null,"snare","snare"]]);
          seq.forEach((h,i) => h && add("drum", bk.kit, h, b0+(fillFrom+i)/4, .25, DRUM_MIX[h]*(.55+.4*i/seq.length)*(half ? .8 : 1), DRUM_PAN[h]));
        }
        if(tier !== "light" && (k === 0 && si > 0 || chorus && k === 8)) add("fx", bk.kit, "crash", b0, 2, DRUM_MIX.crash*(.7+.3*e), DRUM_PAN.crash, true);
      }
      if(final && act.drum > .5){ add("drum", bk.kit, "kick", b0, .5, .8, 0, true); add("fx", bk.kit, "crash", b0, 4, .3, -.3, true); }

      /* bass */
      const lo = nearest([ch.root], 34, 28, 40), lo5 = nearest([ch.fifth], lo+5, 28, 47), nx = nearest([nextRoot], lo, 28, 43), appr = nx + (nx > lo ? -1 : nx < lo ? 1 : (rng()<.5?-1:2));
      if(on.bass || final){
        const busy = pr.bass > .62 || sec.solo, inst = bk.bassSoft && !busy ? bk.bassSoft : bk.bass, v = .80*dyn, P = (b,n,d,x) => add("bass", inst, n, b0+b, d, v*(x||1), 0);
        if(final || pr.bass < .44) P(0, lo, 3.8);
        else if(bk.bassStyle === "pulse8") for(let i=0;i<8;i++) P(i/2, busy && i%4 === 3 ? lo+12 : lo, .42, i%2 ? .82 : 1);
        else if(bk.bassStyle === "octave"){ for(let i=0;i<8;i++) if(busy || i%4 !== 1) P(i/2, i%2 ? lo+12 : lo, .4, i%2 ? .75 : 1); }
        else if(bk.bassStyle === "drive8") for(let i=0;i<8;i++) P(i/2, i === 7 && nextCh ? appr : i === 6 && busy ? lo5 : lo, .46, i%2 ? .85 : 1);
        else if(bk.bassStyle === "walk"){
          const t3 = nearest([mod(ch.root+ch.third,12)], lo+4, 28, 48);
          if(busy) (k%2 ? [[0,lo],[1,lo5],[2,t3],[3,appr]] : [[0,lo],[1,t3],[2,lo5],[3,appr]]).forEach(([b,n],i)=>P(b,n,.95,i%2?.88:1)); else [[0,lo,1.9],[2,lo5,1.4],[3.5,appr,.45]].forEach(([b,n,d])=>P(b,n,d));
        }
        else if(bk.bassStyle === "groove16"){
          const G = busy ? [[0,0,.7],[.75,12,.2],[1.5,0,.4],[1.75,7,.2],[2.5,0,.45],[3,12,.3],[3.5,"a",.4]] : [[0,0,1.3],[1.5,7,.45],[2.5,0,.8],[3.5,"a",.4]];
          G.forEach(([b,o,d]) => P(b, o === "a" ? appr : o === 7 ? lo5 : lo+o, d, b%1 ? .84 : 1));
        }
        else { P(0, lo, busy ? 1.9 : 3.8); if(busy) P(2, lo5, 1.9, .8); }
      }

      /* chords */
      const vv = ch.sus && !final ? voicing.map(n => mod(n,12) === mod(ch.root+4,12) ? n+1 : n) : voicing;
      const C = (list, x) => list.forEach(([b,d,v]) => (b < 2 ? vv : voicing).forEach((n,i) => add("chord", bk.comp, n, b0+b + (bk.comp === "piano" ? 0 : i*.006), d, (v||.8)*dyn*x*(i === 0 ? .9 : 1), -.18+.1*i)));
      const full = pr.chord > .55, soft = pr.chord < .34;
      if(final) C([[0,3.95,.85]], .70);
      else if(soft) C([[0,3.9,.7]], .62);
      else switch(bk.compStyle){
        case "stabs": C(full ? [[0,.4,.9],[.75,.3,.7],[1.5,.4,.8],[2.5,.4,.8],[3.25,.3,.7]] : [[0,1.4,.8],[1.5,2.3,.7]], .50); break;
        case "push":  C(full ? [[0,1.4,.9],[1.5,.9,.75],[2.5,1.3,.85]] : [[0,2.4,.8],[2.5,1.4,.7]], .62); break;
        case "city":  C(full ? [[0,.7,.9],[1.5,.4,.7],[2.25,.25,.6],[2.75,.9,.85]] : [[0,1.4,.8],[1.75,2,.75]], .62); break;
        case "jazz":  C(pick(rng, full && !sec.solo ? [[[0,.7,.8],[1.5,.5,.8],[3.5,.5,.7]],[[.5,.5,.8],[2,.8,.8],[3.5,.4,.7]],[[1,.4,.7],[2.5,1.3,.85]]] : [[[0,1.4,.8],[2.5,1.2,.7]],[[.5,2.8,.75]]]), sec.solo ? .50 : .62); break;
        case "piano8": if(full) for(let i=0;i<8;i++) C([[i/2,.46,i%2?.6:.85]], .56); else C([[0,1.9,.85],[2,1.9,.75]], .62); break;
        default: { const seq = full ? [0,1,2,3,2,1,2,3] : [0,2,1,2]; const step = 4/seq.length; seq.forEach((x,i)=>add("chord", bk.comp, vv[x%vv.length] + (x >= vv.length ? 12 : 0), b0+i*step, step*1.9, .62*dyn*(i?.8:1), -.2+.12*(x%4))); }
      }

      /* pad; the last chorus adds its top note an octave up */
      if(on.pad || final){ const pv = .40*(.6+.4*e)*(.75+.35*pr.pad); voicing.slice(-3).forEach((n,i) => add("pad", bk.pad, n < 60 ? n+12 : n, b0, 4.02, pv, [-.5,.05,.5][i], true));
        if(sec.final){ const t = voicing[voicing.length-1]+12; add("pad", bk.pad, t > 84 ? t-12 : t, b0, 4.02, pv*.8, .3, true); } }

      /* second harmony part */
      if(on.arp && !final){
        const g = .8*dyn*(sec.solo ? .8 : 1), up = [...voicing, voicing[0]+12];
        if(bk.arpStyle === "up16") for(let i=0;i<16;i++) add("arp", bk.arp, up[[0,1,2,3,4,3,2,1][i%8] % up.length]+12, b0+i/4, .2, g*.30*(i%4?.75:1), i%2?.45:-.45, true);
        else if(bk.arpStyle === "broken8") for(let i=0;i<8;i++) add("arp", bk.arp, up[[0,2,1,3,2,4,1,3][i] % up.length]+12, b0+i/2, .6, g*.30*(i%2?.75:1), i%2?.4:-.4);
        else if(bk.arpStyle === "cutting") "7.24..7.2.74..7.".split("").forEach((c,i)=>{ if(c !== ".") voicing.slice(-3).forEach((n,j)=>add("arp", bk.arp, n+12 > 81 ? n : n+12, b0+i/4+j*.012, c > 4 ? .22 : .08, g*.34*(+c/7), .5)); });
        else if(bk.arpStyle === "power8"){ const p = nearest([ch.root], 45, 40, 51); for(let i=0;i<8;i++){ const longer = chorus && i%4 === 0; if(chorus && i%4 === 1) continue;
          [[p,-.6],[p+7,.6],[p+12,0]].forEach(([n,pan])=>{ if(n <= 66) add("arp", bk.arp, n, b0+i/2, longer ? .95 : .36, g*.36*(i%2?.8:1), pan); }); } }
        else if(bk.arpStyle === "offbeat") [[1.5,.3],[3.5,.3]].forEach(([b,d])=>voicing.slice(-3).forEach(n=>add("arp", bk.arp, n, b0+b, d, g*.40, .45)));
        else for(let i=0;i<4;i++) add("arp", bk.arp, up[(i*2+k)%up.length]+12, b0+i+.5, 1.4, g*.42, i%2?.5:-.5);
      }
      if(on.hits && k%2 === 1 && !lastBar) [[2.5,.4],[3,.35],[3.5,.45]].forEach(([b,d],i)=>voicing.slice(-3).forEach((n,j)=>add("arp", bk.hits, n, b0+b, d, .40*dyn*(i===2?1.1:.9), [-.35,.1,.35][j])));
      /* CITY_POP brass answers in the bars where the melody comes to rest */
      if(on.brass && (k%4 === 3)) (k%8 === 3 ? riffQ : riffA).forEach(([b,d,s]) => { const v3 = voicing.slice(-3), step = i => i < 3 ? v3[i] : v3[i-3]+12;
        [0,1,2].forEach(j => add("arp", bk.hits, step(j+s), b0+b, d, .56*dyn, [-.35,.1,.35][j], false, { answer:1 })); });
      if(final && genre === "CITY_POP") voicing.slice(-3).forEach((n,j) => add("arp", bk.hits, n, b0, .5, .5, [-.35,.1,.35][j]));

      /* melody */
      if(on.lead && !sec.solo){
        const cell0 = (tl.gen >= 4 ? cellAt4 : cellAt)(mel, sec, k), inst = sec.type === "intro" ? second : lead, L = lowOf(inst), H = L+20; if(!cell0){ prevLead = null; continue; }
        const scale = scaleFor(ch.pcs, key, S.color.scale_id), rub = p => ch.pcs.includes(mod(p-1,12)) || (ch.sus && !final && p === mod(ch.root+4,12)), calm = scale.filter(p => !rub(p)), basic = ch.pcs.filter(p => !rub(p));
        const ladder = []; for(let n=L-4;n<=H+3;n++) if([0,2,4,5,7,9,11].includes(mod(n-key,12))) ladder.push(n);
        /* the chorus sits about a fourth above the verse */
        const home = L + ({ verse:4, pre_chorus:5, chorus:9, bridge:6, intro:7, outro:7 })[sec.type], h0 = ladder.reduce((best,n,i) => Math.abs(n-home) < Math.abs(ladder[best]-home) ? i : best, 0);
        const sparse = pr.lead < .34 && !["chorus","outro","intro"].includes(sec.type), cell = sparse ? cell0.filter((x,i)=>i%2 === 0 || x[3]) : cell0;
        const level = .74*dyn*(sec.type === "intro" ? .8 : 1);
        cell.forEach(([b,d,s,role],i) => {
          const target = ladder[clamp(h0+s, 0, ladder.length-1)], strong = role || (b%1 === 0 && (b%2 === 0 || d >= 1)) || d >= 1.4 || i === 0;
          let pool = strong ? basic : d >= .5 ? calm : scale;
          if(role === "open"){ const p = basic.filter(x => x !== mod(key,12)); if(p.length) pool = p; }
          if(role === "close" && basic.includes(mod(key,12)) && (final || sec.type !== "verse")) pool = [mod(key,12)];
          else if(final) pool = [mod(key+4,12)];
          const ceil = role === "peak" ? H : chorus ? L+16 : L+15;   /* nothing reaches the peak but the peak */
          let n = nearest(pool, role === "peak" ? target+1 : target, L-2, ceil); if(n === null) n = nearest(basic, target, L-2, ceil);
          /* generation 3: the peak really is above everything around it */
          if(tl.gen >= 3 && chorus){
            if(role === "peak"){ for(let q=topSoFar+1; n <= topSoFar && q<=H+1; q++) if(basic.includes(mod(q,12))) n = q; peakAt = n; }
            else if(peakAt && n >= peakAt) n = nearest(pool, target, L-2, peakAt-1) ?? n;
          }
          if(n === prevLead && !strong && i && cell[i-1][2] !== s){ const alt = nearest((d >= .5 ? calm : scale).filter(p=>p !== mod(n,12)), target+(s > cell[i-1][2] ? 1 : -1), L-2, ceil); if(alt !== null && Math.abs(alt-prevLead) <= 4) n = alt; }
          topSoFar = Math.max(topSoFar, n); prevLead = n; add("lead", inst, n, b0+b, d*.94, level*(b%1 ? .88 : 1)*(role === "peak" ? 1.12 : 1), 0, false, role ? { role } : undefined);
          if(chorus && (sec.final || pr.lead > .62) && d >= .5){ const h = nearest(basic, n-4, L-9, n-3); if(h) add("lead", inst, h, b0+b, d*.9, .34*dyn, .35); }
        });
        /* pick-up into the chorus */
        if(lastBar && next && next.type === "chorus" && !sparse && !on.brass){ const nk = next.keyPc, to = L+9, up = []; for(let n=to-6;n<to;n++) if([0,2,4,5,7,9,11].includes(mod(n-nk,12))) up.push(n); const busyTill = Math.max(...cell.map(x=>x[0]+x[1]));
          if(busyTill <= 3.61) up.slice(-1).forEach(n => add("lead", inst, n, b0+3.5, .45, .6*dyn, 0)); }
      }
    }
    if(sec.solo){ const L = lowOf(second), srng = core.mulberry32((song.seed ^ 0x510e527f) + si >>> 0);
      solo(srng, sec, infoAt, keyAt, S.color.scale_id, L, L+19, (n,b,d,v) => add("lead", second, n, sec.startBar*4+b, d, v*(second === "tenorsax" ? .66 : .80), -.12, false, { solo:1 })); prevLead = null; }
    if(next && energyOf(next) > e+.05 && pr.fx > .20) add("fx", "revcym", 60, next.startBar*4 - 2.4*bps, 2.4*bps, clamp(.5+pr.fx, 0, 1), 0, true);
  });

  /* VOICE: only where the plan put an event */
  const VT = { vowel:"ooh", call:"choir", radio:"choir", breath:"breath" };
  for(const v of tl.voiceEvents){
    const si = tl.sections.findIndex(s => v.bar >= s.startBar && v.bar < s.startBar+s.bars), sec = tl.sections[si], before = v.position === "pre_chorus", src = before ? tl.sections[si-1] : sec;
    const ch = chordInfo(before ? src.chords[src.bars-1] : sec.chords[v.bar-sec.startBar], src.keyPc, S, false);
    const b = v.bar*4 - (before ? Math.min(2, Math.ceil(bps)) : 0), len = clamp(2.2*bps, 1.5, 4);
    const notes = v.type === "breath" ? [60] : v.type === "call" ? [nearest([ch.fifth],70,64,76)] : [nearest([ch.root],62,55,67), nearest([ch.fifth],69,63,75)];
    notes.forEach((n,i) => ev.push({ b, d:v.type === "call" ? 1.1 : len, tr:"voice", i:VT[v.type], n, v:.8*(.6+.4*(i?.8:1)), p:i ? .25 : -.2, vt:v.type, wet:v.wet, pos:v.position }));
  }

  /* slow down over the bar before the last chord, then hold it */
  const r0 = total-8, amt = .16*SLOWING[genre], T = b => { if(b <= r0) return b; const x = b-r0; return r0 + (x <= 4 ? x + amt*x*x/4 : 4+4*amt + (x-4)*(1+2*amt)); };
  if(amt) for(const x of ev){ const end = T(x.b+x.d); x.b = T(x.b); x.d = end-x.b; }
  ev.sort((x,y) => x.b - y.b || (x.tr < y.tr ? -1 : 1));
  return { events:ev, layout, bpm:tl.bpm, beats:T(total), slowFrom:r0, slow:amt, instruments:[...new Set(ev.map(x=>x.i))], room:bk.room, gain:(bk.gain||1)*(genre === "ANIME" ? .78 : 1), drumGain:bk.drumGain||1, lead, duck:DUCK[genre]||0, voiceWet:tl.voiceEvents.length ? S.voice.wet : 0 };
}
const arrange = (song, made) => made.timeline.gen >= 2 ? arrange2(song, made) : V1.arrange(song, made);
const API = { ...V1, arrange };
if(isNode) module.exports = API; else root.ALEA_BAND = API;
})(typeof window !== "undefined" ? window : globalThis);
