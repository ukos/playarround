"use strict";
/* ALEA core — deterministic, non-linguistic inference + timeline generation.
   Shared by browser (window.ALEA) and Node unit tests (module.exports).
   No audio here: this layer only decides *what* plays, never sounds itself. */

/* ---------- seeded RNG (mulberry32) ---------- */
function mulberry32(seed){
  let a = (seed >>> 0) || 1;
  return function(){
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hashStr(s){ let h = 2166136261; for(let i=0;i<s.length;i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h>>>0).toString(16); }

/* ---------- genres (guardrails) ----------
   bpm = the genre's own range; fast = range of the 速い setting (v0.7.0). A song above its genre's own range is played by the fast band (tl.fast) */
const GENRES = {
  SYNTHWAVE: { label:"SYNTHWAVE", bpm:[84,122], fast:[136,172],  keys:[9,2,4],  progBias:{prog_komuro:1.6,prog_andalusia:1.3,prog_oudou:1.1} },
  RETROWAVE: { label:"RETROWAVE", bpm:[76,112], fast:[136,172],  keys:[0,7,9],  progBias:{prog_50s:1.5,prog_canon:1.3,prog_poppunk:1.1} },
  CITY_POP:  { label:"CITY POP",  bpm:[92,124], fast:[136,172],  keys:[5,0,10], progBias:{prog_marusa:1.8,prog_cliche:1.4,prog_secdom:1.3} },
  ANIME:     { label:"ANIME",     bpm:[120,168], fast:[144,168], keys:[0,2,7],  progBias:{prog_oudou:1.7,prog_canon:1.4,prog_poppunk:1.3} },
  AMBIENT:   { label:"AMBIENT",   bpm:[56,88],   keys:[0,5,9],  progBias:{prog_cliche:1.5,prog_1625:1.3,prog_canon:1.2} },
  JAZZ_FUSION:{ label:"JAZZ FUSION", bpm:[88,132], fast:[136,172], keys:[5,10,3], progBias:{prog_251:1.7,prog_minor251:1.6,prog_1625:1.5,prog_marusa:1.3} },
  /* v0.6.0. since = first generation that knows the genre; minor = share of songs that live on the VIm (their ending is III7 -> VIm);
     waltz = share of slow songs in three: each beat of the bar is then one waltz bar, so the 4-beat grid stays */
  KAYOKYOKU: { label:"KAYOKYOKU", bpm:[72,116], fast:[136,172],  keys:[0,5,7],  progBias:{prog_andalusia:1.4,prog_minor251:1.4,prog_komuro:1.2}, since:5, minor:.70, waltz:0 },
  GOSPEL:    { label:"GOSPEL",    bpm:[76,128], fast:[136,172],  keys:[5,10,8], progBias:{prog_50s:1.4,prog_cliche:1.4,prog_secdom:1.3}, since:5, minor:0, waltz:0, end:[["IV","F"],["I","C"]] },
  CHANSON:   { label:"CHANSON",   bpm:[56,84],   keys:[0,5,7],  progBias:{prog_minor251:1.4,prog_1625:1.3,prog_andalusia:1.3}, since:5, minor:.50, waltz:.85 },
  /* v0.8.0. progs = the genre draws from this list only; form = own section plan; they are appended after the nine of before */
  PARAPARA:  { label:"PARAPARA",  bpm:[146,162], keys:[0,2,10,5], progBias:{prog_euro:1.8,prog_oudou:1.3,prog_komuro:1.3}, since:5, minor:1, waltz:0, progs:["prog_euro","prog_oudou","prog_komuro","prog_andalusia","prog_euro_long","prog_minor_plain"],
    form:[["intro",8],["verse",8],["pre_chorus",4],["chorus",8],["bridge",8],["verse",8],["pre_chorus",4],["chorus",16],["outro",8]] },
  REGGAE:    { label:"REGGAE",    bpm:[68,92],   fast:[136,168], keys:[7,9,0,2], progBias:{prog_onedrop:1.6,prog_reggae_three:1.5}, since:5, minor:.35, waltz:0, progs:["prog_onedrop","prog_reggae_three","prog_reggae_ii","prog_steppers","prog_poppunk","prog_50s"] },
  CHIPTUNE:  { label:"CHIPTUNE",  bpm:[120,170], keys:[0,2,7,9], progBias:{prog_euro:1.4,prog_canon:1.4}, since:5, minor:.45, waltz:0, progs:["prog_euro","prog_canon","prog_oudou","prog_poppunk","prog_andalusia","prog_quest","prog_komuro"] }
};
const MINOR_LOOPS = ["prog_komuro","prog_andalusia","prog_minor251","prog_marusa","prog_euro","prog_euro_long","prog_minor_plain","prog_steppers"];
const SCALES = [
  { id:"major",  label:"Major / Ionian",  intervals:[0,2,4,5,7,9,11] },
  { id:"dorian", label:"Minor / Dorian",  intervals:[0,2,3,5,7,9,10] },
  { id:"minor",  label:"Natural Minor",   intervals:[0,2,3,5,7,8,10] },
  { id:"mixolydian", label:"Mixolydian",  intervals:[0,2,4,5,7,9,10] },
  { id:"lydian", label:"Lydian",          intervals:[0,2,4,6,7,9,11] },
  { id:"sus_add9", label:"Sus + Add9",     intervals:[0,2,5,7,9,11] }
];
const MOTION_STYLES = ["tight","swing","drift"];
const VOICE_MODES = [
  { id:"mute",    label:"Mute (0%)", weight:0.20, trigger_prob:0.00, wet:0.00 },
  { id:"whisper", label:"Whisper",   weight:0.30, trigger_prob:0.35, wet:0.60 },
  { id:"chant",   label:"Chant",     weight:0.30, trigger_prob:0.55, wet:0.45 },
  { id:"call",    label:"Call",      weight:0.20, trigger_prob:0.45, wet:0.35 }
];

/* ---------- CHORD FLOW ironclad 12 progressions (canonical, Key C symbols) ---------- */
const PROGRESSIONS = [
  { id:"prog_oudou",     name:"王道進行",               tags:["stable"],            chords:[["IV","F"],["V","G"],["IIIm","Em"],["VIm","Am"]] },
  { id:"prog_canon",     name:"カノン進行",             tags:["stable"],            chords:[["I","C"],["V","G"],["VIm","Am"],["IIIm","Em"],["IV","F"],["I","C"],["IV","F"],["V","G"]] },
  { id:"prog_komuro",    name:"小室進行",               tags:["stable","modal"],    chords:[["VIm","Am"],["IV","F"],["I","C"],["V","G"]] },
  { id:"prog_marusa",    name:"丸サ進行",               tags:["modal","suspended"], chords:[["IVM7","FM7"],["III7","E7"],["VIm7","Am7"],["I7","C7"]] },
  { id:"prog_251",       name:"ツーファイブワン",       tags:["stable"],            chords:[["IIm7","Dm7"],["V7","G7"],["I","C"]] },
  { id:"prog_poppunk",   name:"ポップパンク進行",       tags:["stable"],            chords:[["I","C"],["V","G"],["VIm","Am"],["IV","F"]] },
  { id:"prog_50s",       name:"50s進行",                tags:["stable"],            chords:[["I","C"],["VIm","Am"],["IV","F"],["V","G"]] },
  { id:"prog_1625",      name:"1625進行",               tags:["stable","modal"],    chords:[["I","C"],["VIm","Am"],["IIm","Dm"],["V","G"]] },
  { id:"prog_andalusia", name:"アンダルシア進行",       tags:["modal"],             chords:[["VIm","Am"],["V","G"],["IV","F"],["III7","E7"]] },
  { id:"prog_secdom",    name:"セカンダリードミナント進行", tags:["modal","suspended"], chords:[["I","C"],["III7","E7"],["VIm","Am"],["IV","F"]] },
  { id:"prog_cliche",    name:"クリシェ進行",           tags:["suspended"],         chords:[["I","C"],["IM7","CM7"],["I7","C7"],["IV","F"]] },
  { id:"prog_minor251",  name:"マイナー251進行",        tags:["modal"],             chords:[["IIm7","Dm7"],["V7","G7"],["VIm","Am"]] },
  /* v0.8.0, only for the genres that list them in progs */
  { id:"prog_minor_plain",name:"短調の三和音進行",   tags:["modal"],  chords:[["VIm","Am"],["VIm","Am"],["IIm","Dm"],["III7","E7"]] },
  { id:"prog_euro",       name:"ユーロビート進行",   tags:["modal"],  chords:[["VIm","Am"],["IV","F"],["V","G"],["VIm","Am"]] },
  { id:"prog_euro_long",  name:"ユーロビート哀愁進行",tags:["modal"], chords:[["IV","F"],["V","G"],["III7","E7"],["VIm","Am"]] },
  { id:"prog_onedrop",    name:"ワンドロップ進行",   tags:["stable"], chords:[["I","C"],["IV","F"]] },
  { id:"prog_reggae_three",name:"レゲエ三和音進行",  tags:["stable"], chords:[["I","C"],["V","G"],["IV","F"],["IV","F"]] },
  { id:"prog_reggae_ii",  name:"レゲエ2番進行",      tags:["stable"], chords:[["I","C"],["IIm","Dm"]] },
  { id:"prog_steppers",   name:"ステッパー進行",     tags:["modal"],  chords:[["VIm","Am"],["IIm","Dm"]] },
  { id:"prog_quest",      name:"冒険進行",           tags:["modal"],  chords:[["I","C"],["bVII","A#"],["IV","F"],["I","C"]] }
];
const poolOf = g => g.progs ? PROGRESSIONS.filter(p => g.progs.includes(p.id)) : PROGRESSIONS.slice(0, 12);

/* ---------- weight cartridge (JSON, auditable) ---------- */
const CARTRIDGE = {
  cartridge_id:"default_balanced_v1",
  form_base:{ form_16_simple:0.25, form_24_standard:0.50, form_32_extended:0.25 },
  density_form_shift:0.25,
  harmony_from_color:{ tension_to_suspended:0.6, modal_scales:["dorian","minor","mixolydian","lydian"] },
  track_base:{ drum:0.80, bass:0.85, chord:0.70, lead:0.60, pad:0.75, fx:0.40 },
  dsp_from_grit:{ saturation:0.8, wavefolder:0.35, chorus:0.5, delay:0.55, phaser:0.3, distortion:0.25, bitcrusher:0.15, flanger:0.2 },
  voice:{ base_max:{ mute:0, whisper:2, chant:3, call:3 }, safety_clamp_max:1,
          safety_when:{ density_over:0.8, grit_over:0.8, trigger_prob_over:0.5 },
          type_probs:{ breath:0.45, vowel:0.30, call:0.10, radio:0.15 } }
};

/* ---------- slot generation ---------- */
function weightedPick(rng, items, weightOf){
  let total = 0; for(const it of items) total += weightOf(it);
  let r = rng() * total;
  for(const it of items){ r -= weightOf(it); if(r <= 0) return it; }
  return items[items.length-1];
}
/* tempo setting: auto = whole range, slow = its lower 40 %, fast = g.fast or, for genres that live on calm, the upper third */
const TEMPOS = ["auto","slow","fast"];
function tempoRange(genreId, tempo){
  const g = GENRES[genreId], [a,b] = g.bpm;
  return tempo === "fast" ? g.fast || [Math.round(b-(b-a)/3), b] : tempo === "slow" ? [a, Math.round(a+(b-a)*.4)] : [a,b];
}
function pulseFor(bpm, genreId, locked){ return { norm:pulseNorm(bpm, GENRES[genreId]), bpm_resolved:bpm, locked:!!locked }; }
/* the tempo a seed gives under a setting (first draw of rollSlots) */
function tempoOf(rng, genreId, tempo){ const [a,b] = tempoRange(genreId, tempo); return Math.round(a + rng() * (b-a)); }
function rollSlots(rng, genreId, tempo){
  const bpm = tempoOf(rng, genreId, tempo);
  const scale = SCALES[Math.floor(rng()*SCALES.length)];
  const voice = weightedPick(rng, VOICE_MODES, v => v.weight);
  return {
    pulse:  pulseFor(bpm, genreId),
    color:  { scale_id:scale.id, tension:round3(rng()), locked:false },
    density:{ value:round3(rng()), locked:false },
    motion: { style:MOTION_STYLES[Math.floor(rng()*MOTION_STYLES.length)], amount:round3(rng()), locked:false },
    grit:   { value:round3(rng()), locked:false },
    voice:  { mode:voice.id, trigger_prob:voice.trigger_prob, wet:voice.wet, locked:false }
  };
}
function rerollSlots(rng, genreId, current, tempo){
  const fresh = rollSlots(rng, genreId, tempo);
  const out = {};
  for(const k of Object.keys(current)) out[k] = current[k].locked ? current[k] : fresh[k];
  return out;
}
function pulseNorm(bpm, g){ return round3(clamp01((bpm-g.bpm[0])/(g.bpm[1]-g.bpm[0]))); }
function round3(x){ return Math.round(x*1000)/1000; }
function deltaFromPrev(slots, prev){
  if(!prev) return { pulse:0, tension:0, density:0, motion:0, grit:0, voice:0 };
  return {
    pulse:  round3(slots.pulse.norm - prev.pulse.norm),
    tension:round3(slots.color.tension - prev.color.tension),
    density:round3(slots.density.value - prev.density.value),
    motion: round3(slots.motion.amount - prev.motion.amount),
    grit:   round3(slots.grit.value - prev.grit.value),
    voice:  round3(slots.voice.trigger_prob - prev.voice.trigger_prob)
  };
}

/* ---------- inference (System 1: numbers in, weights out) ---------- */
function clamp01(x){ return Math.min(1, Math.max(0, x)); }
function normalize(obj){ const s = Object.values(obj).reduce((a,b)=>a+b,0) || 1; const o={}; for(const k in obj) o[k]=round3(obj[k]/s); return o; }
function infer(req){
  const c = CARTRIDGE, s = req.slots, d = req.delta_from_prev || {};
  const form = { ...c.form_base };
  form.form_16_simple   -= c.density_form_shift * (s.density.value - 0.5);
  form.form_32_extended += c.density_form_shift * (s.density.value - 0.5);
  const modal = c.harmony_from_color.modal_scales.includes(s.color.scale_id) ? 0.25 : 0;
  const harmony_weights = normalize({
    diatonic_stable:   1 - s.color.tension * 0.5,
    modal_interchange: 0.45 + modal + Math.abs(d.tension||0) * 0.4,
    suspended_tension: 0.25 + s.color.tension * c.harmony_from_color.tension_to_suspended
  });
  const motif_weights = normalize({
    cell_arpeggio:  0.35 + s.motion.amount * 0.2,
    cell_stepwise:  0.40 - s.density.value * 0.15,
    cell_syncopated:0.25 + s.density.value * 0.3 + (s.motion.style==="swing" ? 0.15 : 0)
  });
  const track_activity = {};
  for(const k in c.track_base){
    let v = c.track_base[k] * (0.45 + s.density.value * 0.85);
    if(k==="fx") v *= (0.4 + s.grit.value);
    if(k==="pad") v *= (1.15 - s.density.value * 0.3);
    track_activity[k] = round3(clamp01(v));
  }
  const dsp_blend = {};
  for(const k in c.dsp_from_grit) dsp_blend[k] = round3(clamp01(s.grit.value * c.dsp_from_grit[k]));
  /* VOICE policy + safety clamp (spec §3/§5) */
  let maxT = c.voice.base_max[s.voice.mode] ?? 0;
  const sw = c.voice.safety_when;
  if(s.density.value > sw.density_over && s.grit.value > sw.grit_over && s.voice.trigger_prob > sw.trigger_prob_over) maxT = Math.min(maxT, c.voice.safety_clamp_max);
  const enabled = s.voice.mode !== "mute" && s.voice.trigger_prob > 0;
  return {
    schema_version:"0.1",
    form_probs: normalize(form),
    harmony_weights, motif_weights, track_activity, dsp_blend,
    voice_policy:{
      enabled,
      max_triggers_per_song: enabled ? maxT : 0,
      allowed_positions:["intro_head","pre_chorus","bridge_break","outro_tail"],
      type_probs:{ ...c.voice.type_probs }
    }
  };
}

/* ---------- chord helpers ---------- */
const NOTE_PC = { C:0, D:2, E:4, F:5, G:7, A:9, B:11 };
function parseSymbol(sym){ const m=/^([A-G])([#b]?)(.*)$/.exec(sym); let pc=NOTE_PC[m[1]]; if(m[2]==="#")pc=(pc+1)%12; if(m[2]==="b")pc=(pc+11)%12; return { rootPc:pc, suffix:m[3]||"" }; }
function chordIntervals(suffix){
  if(/^m(?!aj)/.test(suffix)) return suffix.includes("7") ? [0,3,7,10] : [0,3,7];
  if(/^(M7|maj7)/.test(suffix)) return [0,4,7,11];
  if(/^7/.test(suffix)) return [0,4,7,10];
  return [0,4,7];
}
function transposeProg(prog, keyPc){
  return prog.chords.map(([degree, sym])=>{
    const p = parseSymbol(sym);
    const rootPc = (p.rootPc + keyPc) % 12; /* Key C pool -> target key */
    let midi = 60 + rootPc; if(rootPc > 7) midi -= 12;
    return { degree, symbol:["C","C#","D","D#","E","F","F#","G","G#","A","A#","B"][rootPc] + p.suffix, rootMidi:midi, intervals:chordIntervals(p.suffix) };
  });
}

/* ---------- timeline generation (deterministic) ---------- */
const FORMS = {
  form_16_simple:  [["intro",2],["verse",4],["chorus",4],["verse",2],["chorus",2],["outro",2]],
  form_24_standard:[["intro",4],["verse",6],["pre_chorus",2],["chorus",6],["bridge",3],["outro",3]],
  form_32_extended:[["intro",4],["verse",8],["pre_chorus",4],["chorus",8],["bridge",4],["outro",4]]
};
function buildTimeline(req, res, prevMeta, gen){
  if(gen >= 2) return buildTimeline2(req, res, prevMeta, gen);
  /* generation 1 is frozen: song codes "A1_" and saves up to v0.2.4 depend on every line below */
  const rng = mulberry32(req.seed);
  const g = GENRES[req.genre_id];
  const s = req.slots;
  /* delta face-change: slots close to prev -> force a different face */
  const d = req.delta_from_prev || {};
  const deltaMag = ["pulse","tension","density","motion","grit","voice"].reduce((a,k)=>a+Math.abs(d[k]||0),0)/6;
  const faceShift = (prevMeta && deltaMag < 0.08) ? 1 : 0;
  let keyPc = g.keys[Math.floor(rng()*g.keys.length)];
  if(faceShift) keyPc = (keyPc + 2) % 12;
  const scale = SCALES.find(x=>x.id===s.color.scale_id) || SCALES[0];
  const formId = weightedPick(rng, Object.keys(res.form_probs), k=>res.form_probs[k]);
  const sectionsDef = FORMS[formId];
  /* progression per section, weighted by harmony tags + genre bias */
  const tagWeight = t => t==="stable" ? res.harmony_weights.diatonic_stable : t==="modal" ? res.harmony_weights.modal_interchange : res.harmony_weights.suspended_tension;
  const sections = []; let bar = 0; const usedProgs = [];
  for(const [type, bars] of sectionsDef){
    const progWeight = p => (Math.max(...p.tags.map(tagWeight)) + 0.15) * (g.progBias[p.id] || 1);
    let prog = weightedPick(rng, poolOf(g), progWeight);
    if(faceShift && prevMeta && prevMeta.progBySection && prevMeta.progBySection[type] === prog.id){
      const alt = poolOf(g).filter(p=>p.id!==prog.id);
      prog = weightedPick(rng, alt, progWeight);
    }
    usedProgs.push(prog.id);
    const chords = transposeProg(prog, keyPc);
    const barChords = [];
    for(let b=0;b<bars;b++) barChords.push(chords[b % chords.length]);
    sections.push({ type, startBar:bar, bars, progId:prog.id, progName:prog.name, chords:barChords });
    bar += bars;
  }
  const totalBars = bar;
  /* motif cell per section */
  const motifBySection = sections.map(sec => weightedPick(rng, Object.keys(res.motif_weights), k=>res.motif_weights[k] + (faceShift && k==="cell_syncopated" ? 0.2 : 0)));
  /* VOICE events: boundary positions only, clamped */
  const voiceEvents = [];
  if(res.voice_policy.enabled){
    const candidates = [];
    sections.forEach((sec,i)=>{
      if(i===0) candidates.push({ position:"intro_head", bar:sec.startBar, section:sec.type });
      if(sec.type==="chorus" && sections[i-1] && sections[i-1].type==="pre_chorus") candidates.push({ position:"pre_chorus", bar:sec.startBar, section:sec.type });
      if(sec.type==="bridge") candidates.push({ position:"bridge_break", bar:sec.startBar, section:sec.type });
      if(sec.type==="outro") candidates.push({ position:"outro_tail", bar:sec.startBar+sec.bars-1, section:sec.type });
    });
    for(const cand of candidates){
      if(voiceEvents.length >= res.voice_policy.max_triggers_per_song) break;
      if(rng() < s.voice.trigger_prob + 0.25){
        const type = weightedPick(rng, Object.keys(res.voice_policy.type_probs), k=>res.voice_policy.type_probs[k]);
        voiceEvents.push({ ...cand, type, syllable:["ah","oh","mm","ha"][Math.floor(rng()*4)], wet:s.voice.wet });
      }
    }
  }
  const timeline = {
    seed:req.seed, genre_id:req.genre_id, bpm:s.pulse.bpm_resolved, keyPc, scale_id:scale.id,
    formId, totalBars, sections, motifBySection, voiceEvents, faceShift,
    progBySection:Object.fromEntries(sections.map(sec=>[sec.type, sec.progId]))
  };
  timeline.hash = hashStr(JSON.stringify([timeline.seed, timeline.genre_id, timeline.bpm, timeline.keyPc, timeline.formId, timeline.sections.map(x=>x.progId), timeline.motifBySection, timeline.voiceEvents]));
  return timeline;
}

/* ---------- generation 2 (v0.3.0): full-length songs ----------
   - sections of one kind share one progression and one motif, so verse 2 is recognisably verse 1
   - choruses lean towards 小室進行 / 王道進行; the pool itself is unchanged
   - the last chorus may go up 1-2 semitones, entered through the dominant of the new key
   - the last two bars are V7 -> I, so every song really ends
   The inference still picks simple / standard / extended; tempo decides how many bars that means (about 1 to 3 minutes). */
const V8 = ["verse",8], P4 = ["pre_chorus",4], C8 = ["chorus",8], I4 = ["intro",4], O4 = ["outro",4], B4 = ["bridge",4], B8 = ["bridge",8];
const FORMS2 = {
  slow:{ form_16_simple:[["intro",2],["verse",4],C8,B4,C8,["outro",2]], form_24_standard:[I4,V8,C8,B4,C8,O4], form_32_extended:[I4,V8,P4,C8,B4,C8,O4] },
  mid: { form_16_simple:[I4,V8,C8,B4,C8,O4], form_24_standard:[I4,V8,P4,C8,B8,C8,O4], form_32_extended:[I4,V8,P4,C8,V8,C8,B8,C8,O4] },
  fast:{ form_16_simple:[I4,V8,P4,C8,B8,C8,O4], form_24_standard:[I4,V8,P4,C8,V8,P4,C8,B8,C8,O4], form_32_extended:[I4,V8,P4,C8,V8,P4,C8,B8,["chorus",16],O4] }
};
const CHORUS_LEAN = { prog_komuro:3.2, prog_oudou:3.2 };
const LIFT_PROB = { SYNTHWAVE:.70, RETROWAVE:.60, CITY_POP:.75, ANIME:.90, AMBIENT:.20, JAZZ_FUSION:.40, KAYOKYOKU:.35, GOSPEL:.95, CHANSON:.50, PARAPARA:.60, REGGAE:.10, CHIPTUNE:.35 };
const SOLO_GENRES = ["JAZZ_FUSION"];
/* generation 3 (v0.3.1): progressions are spread evenly from the intro on. Genre and COLOR only nudge the draw,
   and no two sections of a song share a progression (the outro still looks back at the chorus). */
function spreadProgs(rng, def, g, tagWeight, avoid, home){
  const out = {}, used = new Set();
  for(const type of ["chorus","intro","verse","pre_chorus","bridge"]){
    const bars = (def.find(x=>x[0]===type) || [0,8])[1];
    const prog = weightedPick(rng, poolOf(g).filter(p => !used.has(p.id) && p.id !== avoid[type]),
      p => Math.pow((Math.max(...p.tags.map(tagWeight)) + 0.5) * (g.progBias[p.id] || 1), 0.5) * (p.chords.length > bars ? 0.7 : 1) * (home && MINOR_LOOPS.includes(p.id) ? 3 : 1));
    out[type] = prog; used.add(prog.id);
  }
  out.outro = out.chorus.id !== avoid.outro ? out.chorus : out.intro.id !== avoid.outro ? out.intro : out.verse;
  return out;
}
function buildTimeline2(req, res, prevMeta, gen){
  const rng = mulberry32((req.seed ^ 0x1f83d9ab) >>> 0), g = GENRES[req.genre_id], s = req.slots, d = req.delta_from_prev || {}, bpm = s.pulse.bpm_resolved;
  const faceShift = (prevMeta && DELTA_KEYS.reduce((a,k)=>a+Math.abs(d[k]||0),0)/6 < 0.08) ? 1 : 0;
  const keyPc = (g.keys[Math.floor(rng()*g.keys.length)] + (faceShift ? 2 : 0)) % 12;
  const scale = SCALES.find(x=>x.id===s.color.scale_id) || SCALES[0];
  const formId = weightedPick(rng, Object.keys(res.form_probs), k=>res.form_probs[k]);
  const solo = SOLO_GENRES.includes(req.genre_id);
  const def = (g.form || FORMS2[bpm < 92 ? "slow" : bpm < 130 ? "mid" : "fast"][formId]).map(([t,n]) => t === "bridge" && solo ? [t,8] : [t,n]);
  const tagWeight = t => t==="stable" ? res.harmony_weights.diatonic_stable : t==="modal" ? res.harmony_weights.modal_interchange : res.harmony_weights.suspended_tension;
  /* genres of v0.6.0: own draws from an own generator, so the first six genres are untouched */
  const frng = mulberry32((req.seed ^ 0x2b7e1516) >>> 0), home = g.since && frng() < g.minor ? 9 : 0, waltz = !!g.since && frng() < g.waltz && bpm <= 78;
  const dominant = home ? ["III7","E7"] : ["V7","G7"], ending = home ? [dominant,["VIm","Am"]] : g.end || [dominant,["I","C"]];
  const progOf = {}, motifOf = {};
  for(const type of SECTION_KEYS){
    const bars = (def.find(x=>x[0]===type) || [0,8])[1];
    const w = p => (Math.max(...p.tags.map(tagWeight)) + 0.15) * (g.progBias[p.id] || 1) * (type === "chorus" ? CHORUS_LEAN[p.id] || 1 : 1) * (p.chords.length > bars ? 0.25 : 1);
    const pool = faceShift && prevMeta.progBySection && prevMeta.progBySection[type] ? poolOf(g).filter(p => p.id !== prevMeta.progBySection[type]) : poolOf(g);
    let prog = weightedPick(rng, pool, w);
    /* verse and chorus on the same loop would hide the chorus: draw the verse again once */
    if(type === "chorus" && progOf.verse === prog){ const alt = pool.filter(p => p !== prog); if(faceShift || rng() < .5) prog = weightedPick(rng, alt, w); else { const vp = prevMeta && faceShift ? pool : poolOf(g); progOf.verse = weightedPick(rng, vp.filter(p => p !== prog), p => (Math.max(...p.tags.map(tagWeight)) + 0.15) * (g.progBias[p.id] || 1)); } }
    progOf[type] = prog;
    motifOf[type] = weightedPick(rng, Object.keys(res.motif_weights), k=>res.motif_weights[k] + (faceShift && k==="cell_syncopated" ? 0.2 : 0));
  }
  if(gen >= 3) Object.assign(progOf, spreadProgs(rng, def, g, tagWeight, (faceShift && prevMeta.progBySection) || {}, home));
  /* the outro looks back at the chorus */
  else   if(!(faceShift && prevMeta.progBySection && prevMeta.progBySection.outro === progOf.chorus.id)) progOf.outro = progOf.chorus;
  const lift = rng() < LIFT_PROB[req.genre_id] ? (rng() < .5 ? 1 : 2) : 0;
  const lastChorus = def.map(x=>x[0]).lastIndexOf("chorus"), sections = [], count = {}; let bar = 0;
  def.forEach(([type, bars], i) => {
    const key = (keyPc + (i >= lastChorus ? lift : 0)) % 12, prog = progOf[type], loop = transposeProg(prog, key), chords = [];
    if(loop.length === 3) loop.push(loop[2]);   /* 2-5-1: stay on the last chord, so the loop fills 4 bars */
    for(let b=0;b<bars;b++) chords.push(loop[b % loop.length]);
    const sec = { type, no:count[type] = (count[type]||0) + 1, startBar:bar, bars, keyPc:key, lift:i >= lastChorus ? lift : 0, final:i === lastChorus, solo:solo && type === "bridge", pivot:false, progId:prog.id, progName:prog.name, chords };
    if(type === "outro") transposeProg({ chords:ending }, key).forEach((c,j) => { chords[bars-2+j] = c; });
    if(lift && i === lastChorus-1){ sec.pivot = true; chords[bars-1] = transposeProg({ chords:[dominant] }, (keyPc+lift)%12)[0]; }
    sections.push(sec); bar += bars;
  });
  const motifBySection = sections.map(sec => motifOf[sec.type]), voiceEvents = [];
  if(res.voice_policy.enabled){
    /* one chance per position; the pre_chorus one belongs to the last pre-chorus -> chorus step */
    const at = [], pre = sections.filter((x,i) => x.type === "chorus" && sections[i-1].type === "pre_chorus").pop(), br = sections.find(x=>x.type==="bridge"), ou = sections[sections.length-1];
    at.push(["intro_head", sections[0], 0]); if(pre) at.push(["pre_chorus", pre, 0]); if(br) at.push(["bridge_break", br, 0]); at.push(["outro_tail", ou, ou.bars-1]);
    for(const [position, sec, off] of at){
      if(voiceEvents.length >= res.voice_policy.max_triggers_per_song) break;
      if(rng() < s.voice.trigger_prob + 0.15) voiceEvents.push({ position, bar:sec.startBar+off, section:sec.type, type:weightedPick(rng, Object.keys(res.voice_policy.type_probs), k=>res.voice_policy.type_probs[k]), syllable:["ah","oh","mm","ha"][Math.floor(rng()*4)], wet:s.voice.wet });
    }
  }
  const tl = { gen, seed:req.seed, genre_id:req.genre_id, bpm, keyPc, lift, scale_id:scale.id, formId, totalBars:bar, sections, motifBySection, voiceEvents, faceShift,
    progBySection:Object.fromEntries(sections.map(x=>[x.type, x.progId])) };
  if(g.since){ tl.home = home; tl.waltz = waltz; }
  if(gen >= 5 && bpm > g.bpm[1]) tl.fast = true;
  tl.hash = hashStr(JSON.stringify([gen, tl.seed, tl.genre_id, bpm, keyPc, lift, formId, sections.map(x=>x.progId), motifBySection, voiceEvents]));
  return tl;
}

/* ---------- song = everything needed to rebuild one exact piece ----------
   { gen, seed, genre_id, slots, delta, prevProgs }
   gen: which generator made it. Missing = 1 (songs up to v0.2.4).
   delta / prevProgs are frozen when the song is rolled. Restoring must reuse them;
   recomputing them against the current adopted song would change the result. */
function newSong(seed, genreId, slots, adopted){
  return {
    gen:5, seed, genre_id:genreId, slots,
    delta:deltaFromPrev(slots, adopted ? adopted.slots : null),
    prevProgs:adopted ? { ...adopted.meta } : null
  };
}
function makeSong(song){
  const request = { schema_version:"0.1", seed:song.seed, cartridge_id:CARTRIDGE.cartridge_id, genre_id:song.genre_id,
    slots:song.slots, delta_from_prev:song.delta || deltaFromPrev(song.slots, null) };
  const response = infer(request);
  const timeline = buildTimeline(request, response, song.prevProgs ? { progBySection:song.prevProgs } : null, song.gen || 1);
  return { request, response, timeline };
}

/* ---------- song code: a text form of `song` (locks excluded) ----------
   A<gen>_<genre.seed.bpm.scale.tension.density.motion.amount.grit.voice>[_<delta x6>_<prev progressions x6>]
   base36 numbers. Indexes point into the tables above: only append to those tables, never reorder. */
const DELTA_KEYS = ["pulse","tension","density","motion","grit","voice"];
const SECTION_KEYS = ["intro","verse","pre_chorus","chorus","bridge","outro"];
function encodeSong(song){
  const s = song.slots, m = x => Math.round(x*1000);
  const b36 = list => list.map(n=>n.toString(36)).join(".");
  let code = `A${song.gen || 1}_` + b36([ Object.keys(GENRES).indexOf(song.genre_id), song.seed, s.pulse.bpm_resolved,
    SCALES.findIndex(x=>x.id===s.color.scale_id), m(s.color.tension), m(s.density.value),
    MOTION_STYLES.indexOf(s.motion.style), m(s.motion.amount), m(s.grit.value), VOICE_MODES.findIndex(x=>x.id===s.voice.mode) ]);
  if(song.prevProgs){
    code += "_" + b36(DELTA_KEYS.map(k=>m(song.delta[k])));
    code += "_" + b36(SECTION_KEYS.map(k=>PROGRESSIONS.findIndex(p=>p.id===song.prevProgs[k]) + 1));
  }
  return code;
}
function decodeSong(text){
  const parts = String(text).trim().split("_");
  if(!["A1","A2","A3","A4","A5"].includes(parts[0]) || (parts.length !== 2 && parts.length !== 4)) return null;
  const nums = (str, count) => {
    const list = str.split(".");
    return list.length === count && list.every(x=>/^-?[0-9a-z]+$/.test(x)) ? list.map(x=>parseInt(x,36)) : null;
  };
  const a = nums(parts[1], 10); if(!a) return null;
  const genreId = Object.keys(GENRES)[a[0]], scale = SCALES[a[3]], style = MOTION_STYLES[a[6]], voice = VOICE_MODES[a[9]];
  if(!genreId || !scale || !style || !voice || a[1] < 0) return null;
  if(+parts[0][1] < (GENRES[genreId].since || 1)) return null;
  const g = GENRES[genreId];
  if((a[2] < g.bpm[0] || a[2] > g.bpm[1]) && !(+parts[0][1] >= 5 && g.fast && a[2] >= g.fast[0] && a[2] <= g.fast[1])) return null;
  if([a[4],a[5],a[7],a[8]].some(x=>x < 0 || x > 1000)) return null;
  const song = { gen:+parts[0][1], seed:a[1], genre_id:genreId, delta:null, prevProgs:null, slots:{
    pulse:{ norm:pulseNorm(a[2], g), bpm_resolved:a[2], locked:false },
    color:{ scale_id:scale.id, tension:a[4]/1000, locked:false },
    density:{ value:a[5]/1000, locked:false },
    motion:{ style, amount:a[7]/1000, locked:false },
    grit:{ value:a[8]/1000, locked:false },
    voice:{ mode:voice.id, trigger_prob:voice.trigger_prob, wet:voice.wet, locked:false } } };
  song.delta = deltaFromPrev(song.slots, null);
  if(parts.length === 4){
    const d = nums(parts[2], 6), p = nums(parts[3], 6);
    if(!d || !p || d.some(x=>Math.abs(x) > 1000) || p.some(x=>x < 0 || x > PROGRESSIONS.length)) return null;
    DELTA_KEYS.forEach((k,i)=>{ song.delta[k] = d[i]/1000; });
    song.prevProgs = {};
    SECTION_KEYS.forEach((k,i)=>{ if(p[i]) song.prevProgs[k] = PROGRESSIONS[p[i]-1].id; });
  }
  return song;
}

const ALEA = { newSong, makeSong, encodeSong, decodeSong, mulberry32, GENRES, SCALES, PROGRESSIONS, CARTRIDGE, VOICE_MODES, TEMPOS, tempoRange, tempoOf, pulseFor, rollSlots, rerollSlots, deltaFromPrev, infer, buildTimeline, hashStr };
if(typeof module !== "undefined" && module.exports) module.exports = ALEA;
if(typeof window !== "undefined") window.ALEA = ALEA;
