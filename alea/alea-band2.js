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
const AI = isNode ? require("./alea-ai.js") : root.ALEA_AI;
const { BOOK:BOOK1, DRUM_MIX, DRUM_PAN, RHYTHM, clamp, mod, pick, nearest, scaleFor, chordInfo, voiceChord } = V1;

/* the three genres of v0.6.0. acoustic = no reversed cymbal; waltz = replaces these entries when the song is in three
   (the grid is then 1/3 of a beat: steps 1 and 2 of every four are beats two and three of the waltz bar) */
const BOOK = { ...BOOK1,
  KAYOKYOKU:{ kit:"kit_brush", drumGain:.85, bass:"upright", comp:"nylongtr", pad:"strings", arp:"accordion", leads:["violin","clarinet"], answer:"shamisen", bassStyle:"twobeat", compStyle:"chop", arpStyle:"offbeat", room:"hall", acoustic:true, plainLead:true,
    drums:{
      light:{ hat:"4...4...4...4..." },
      basic:{ kick:"7.......7.......", rim:"....5.......5...", hat:"5...4...5...4..." },
      full: { kick:"8.......8.......", snare:"....6.......6...", hat:"5.3.5.3.5.3.5.3.", tamb:"....4.......4..." } } },
  GOSPEL:{ kit:"kit_standard", drumGain:.95, bass:"fingerbass", comp:"piano", pad:"organ", padGain:2.1, arp:"cleangtr", leads:["altosax","trumpet"], answer:"choir", choir:true, bassStyle:"gospel", compStyle:"church", arpStyle:"backbeat", room:"hall", swingBase:.55, acoustic:true,
    drums:{
      light:{ clap:"....7.......7...", tamb:"4...6...4...6..." },
      basic:{ kick:"8.......8.6.....", clap:"....9.......9...", hat:"5.4.5.4.5.4.5.4.", tamb:"..3.6.3...3.6.3." },
      full: { kick:"9.....5.8.6.....", snare:"....8.......8...", clap:"....9.......9..5", hat:"6.4.6.4.6.4.6.4.", tamb:"5.4.7.4.5.4.7.4." } } },
  CHANSON:{ kit:"kit_brush", drumGain:.75, bass:"upright", comp:"nylongtr", pad:"strings", arp:"accordion", arpAlt:"clarinet", leads:["accordion","violin"], bassStyle:"long", compStyle:"broken", arpStyle:"counter", room:"studio", acoustic:true, noFill:true,
    drums:{
      light:{ shaker:"3...3...3...3..." },
      basic:{ kick:"6.......5.......", rim:"....4.......4...", shaker:"4.3.4.3.4.3.4.3." },
      full: { kick:"7.......6.....4.", rim:"....5.......5...", shaker:"4.3.4.3.4.3.4.3.", ride:"4...3...4...3..." } },
    waltz:{ bassStyle:"waltz", compStyle:"musette", drums:{
      light:{ hat:".33..33..33..33." },
      basic:{ kick:"6...5...6...5...", hat:".43..43..43..43." },
      full: { kick:"7...6...7...6...", snare:".43..43..43..43.", ride:"4.3.4.3.4.3.4.3.", tamb:"3...3...3...3..." } } } },
  /* v0.8.0. orn = how the lead sings; by = what changes in one kind of section; mix = bus levels */
  PARAPARA:{ kit:"kit_electronic", drumGain:1, bass:"synbass1", comp:"synbrass", pad:"synstr", padGain:1.2, arp:"poly", leads:["saw","supersaw"], bassStyle:"gallop", compStyle:"stabs", arpStyle:"up16", room:"plate", riff:"supersaw", riffLow:"synbrass", roll:true, mix:{ chord:1.2, bass:1.0, arp:1.4, pad:1.2, lead:.95 },
    by:{ pre_chorus:{ bassStyle:"pulse8", compStyle:"push" } },
    drums:{
      light:{ kick:"9...9...9...9...", hat:"..6...6...6...6." },
      basic:{ kick:"9...9...9...9...", clap:"....8.......8...", hat:"4.4.4.4.4.4.4.4.", open:"..7...7...7...7." },
      full: { kick:"9...9...9...9...", snare:"....8.......8...", clap:"....9.......9..4", hat:"535.535.535.535.", open:"..8...8...8...8.", tamb:"..4...4...4...4." } } },
  REGGAE:{ kit:"kit_standard", drumGain:.95, bass:"fingerbass", comp:"cleangtr", pad:"organ", padGain:.35, arp:"organ", leads:["harmonica","trumpet"], answer:"brass", bassStyle:"riddim", compStyle:"skank", arpStyle:"bubble", room:"dub", swingBase:.34, acoustic:true, echo:.62, plainLead:true, orn:"soft", mix:{ bass:1.7, chord:1.2, arp:1.0, pad:.6 },
    drums:{
      light:{ rim:"........7.......", hat:"5.4.5.4.5.4.5.4." },
      basic:{ kick:"........9.......", rim:"........8.....3.", hat:"6.4.6.4.6.4.6.4." },
      full: { kick:"........9.......", snare:"........6.......", rim:"......3.8..4..4.", hat:"6.4.6.5.6.4.6.4.", open:"..............4." } } },
  CHIPTUNE:{ kit:"kit_chip", drumGain:.70, bass:"chiptri", comp:"pulse12", pad:"pulse12", arp:"pulse12", leads:["pulse25","pulse25"], bassStyle:"chip", compStyle:"chiparp", arpStyle:"none", room:"chip", acoustic:true, plainLead:true, orn:"chip", four:true, clean:true, mix:{ bass:1.25, chord:.62, lead:.72 },
    drums:{
      light:{ hat:"5...3...5...3..." },
      basic:{ kick:"9.......9.......", snare:"....8.......8...", hat:"..5...5...5...5." },
      full: { kick:"9.....7.9.......", snare:"....9.......9..5", hat:"5.35..355.35..35" } } }
};
/* v0.8.0 material */
const FIGURE = {   /* replies in chords: [beat, length, 1 = one inversion up] */
  REGGAE:[ [[2.5,.3,0],[3,.3,0],[3.5,.4,1]], [[2,.25,1],[2.5,.25,1],[3.5,.4,0]], [[2.5,.8,1],[3.5,.35,0]], [[2,.25,0],[2.25,.25,0],[3,.6,1]] ]

};
const RIDDIM = [ [[0,"r",.9],[1.5,"r",.4],[2,"t",.45],[2.5,"f",.9]], [[.5,"r",.45],[1,"r",.45],[1.5,"f",.9],[3,"t",.45],[3.5,"r",.4]], [[0,"r",.45],[.5,"r",.45],[1.5,"o",.45],[2,"f",.9],[3.5,"f",.4]], [[0,"r",1.4],[2,"f",.45],[2.5,"t",.45],[3,"r",.9]], [[1,"r",.45],[1.5,"r",.45],[2,"f",.45],[2.5,"o",.9]] ];
/* PARAPARA riff: two bars, the same every time so the arms can follow. [beat, length, step on the ladder of chord notes; .5 = the scale note above it] */
const EURO = [
  [ [[0,.4,2],[.75,.4,2],[1.5,.4,3],[2,.2,2],[2.5,.4,1],[3,.4,2],[3.5,.4,0]], [[0,.4,1],[.75,.4,1],[1.5,.4,2],[2,.2,3],[2.5,.4,2],[3,.7,1]] ],
  [ [[0,.2,0],[.25,.2,1],[.5,.4,2],[1,.2,2],[1.5,.4,1],[2,.2,2],[2.25,.2,2.5],[2.5,.4,3],[3.25,.2,2.5],[3.5,.4,2]], [[0,.2,3],[.25,.2,2.5],[.5,.4,2],[1.25,.2,1],[1.5,.4,2],[2.5,.2,1],[2.75,.2,1.5],[3,.7,2]] ],
  [ [[0,.7,4],[.75,.7,3],[1.5,.4,2],[2,.7,3],[2.75,.7,2],[3.5,.4,1]], [[0,.7,2],[.75,.7,1],[1.5,.4,2],[2,.2,1],[2.25,.2,1.5],[2.5,1.2,2]] ],
  [ [[.5,.2,2],[.75,.2,2],[1,.4,3],[1.5,.2,2],[1.75,.2,1],[2.5,.2,2],[2.75,.2,2],[3,.4,4],[3.5,.4,3]], [[.5,.2,3],[.75,.2,3],[1,.4,2],[1.5,.2,1],[1.75,.2,2],[2.5,.4,2.5],[3,.8,2]] ]
];
const PLAIN_COLOUR = ["KAYOKYOKU","REGGAE"];   /* their tunes stay in the plain key; COLOR moves the chords only */
/* fast songs (v0.7.0, tl.fast): eighths instead of sixteenths, a pulse the ear can follow */
const FAST = {
  SYNTHWAVE:{ bassStyle:"octave", compStyle:"push", arpStyle:"broken8", drums:{
      light:{ kick:"9...7...9...7...", hat:"..6...6...6...6." },
      basic:{ kick:"9...9...9...9...", snare:"....9.......9...", hat:"5...5...5...5...", open:"..5...5...5...5." },
      full: { kick:"9...9...9...9...", snare:"....9.......9...", clap:"....6.......6...", hat:"6.4.6.4.6.4.6.4.", open:"..6...6...6...6." } } },
  RETROWAVE:{ bassStyle:"octave", drums:{
      light:{ kick:"9.......8.......", hat:"5...5...5...5..." },
      basic:{ kick:"9...7...9.7.....", clap:"....9.......9...", hat:"6.4.6.4.6.4.6.4." },
      full: { kick:"9...8...9.7.8...", snare:"....7.......7...", clap:"....9.......9...", hat:"6.4.6.4.6.4.6.4.", tamb:"..5...5...5...5." } } },
  CITY_POP:{ bassStyle:"octave", arpStyle:"cut8", drums:{
      light:{ kick:"9...6...8...6...", rim:"....7.......7...", hat:"5.3.5.3.5.3.5.3." },
      basic:{ kick:"9...8...9...8...", snare:"....9.......9...", hat:"5...5...5...5...", open:"..5...5...5...5." },
      full: { kick:"9...8...9...8...", snare:"....9.......9..2", hat:"6.4.6.4.6.4.6.4.", open:"..6...6...6...6.", tamb:"....5.......5..." } } },
  JAZZ_FUSION:{ swingBase:.62, walkAll:true, drums:{
      light:{ ride:"7...6...7...6...", pedal:"....6.......6..." },
      basic:{ ride:"7...7.5.7...7.5.", pedal:"....7.......7...", kick:"3...3...3...3..." },
      full: { ride:"8...8.6.8...8.6.", pedal:"....7.......7...", kick:"4...3...4...3...", snare:"......3.......4." } } },
  KAYOKYOKU:{ kit:"kit_jazz", bassStyle:"boogie", compStyle:"boogie", swingBase:.66, drums:{   /* 昭和のブギ */
      light:{ ride:"6...5...6...5...", pedal:"....5.......5..." },
      basic:{ kick:"7...4...7...4...", snare:"....7.......7...", ride:"6...6.4.6...6.4." },
      full: { kick:"8...5...8...5...", snare:"....8.......8.3.", ride:"7...7.5.7...7.5.", clap:"....5.......5..." } } },
  GOSPEL:{ bassStyle:"walk", walkAll:true, compStyle:"shout", swingBase:.30, drums:{
      light:{ clap:"....8.......8...", tamb:"5.3.6.3.5.3.6.3." },
      basic:{ kick:"8...6...8...6...", clap:"....9.......9...", hat:"5.4.5.4.5.4.5.4.", tamb:"..5...5...5...5." },
      full: { kick:"9...7...9...7...", snare:"....9.......9...", clap:"..5.9.5...5.9.5.", hat:"6.4.6.4.6.4.6.4.", tamb:"5.6.7.6.5.6.7.6." } } },
  REGGAE:{ bassStyle:"walk", walkAll:true, arpStyle:"none", swingBase:.2, echo:0, drums:{   /* ska */
      light:{ rim:"....7.......7...", hat:"..6...6...6...6." },
      basic:{ kick:"8.......8.......", snare:"....8.......8...", hat:"4.6.4.6.4.6.4.6." },
      full: { kick:"9.......9.....5.", snare:"....9.......9...", hat:"4.7.4.7.4.7.4.7.", tamb:"..4...4...4...4." } } }
};
const ANSWERS = ["CITY_POP","KAYOKYOKU","GOSPEL","REGGAE"];                                      /* somebody replies when the melody comes to rest */
const DUCK = { SYNTHWAVE:.62, PARAPARA:.45 };                                                        /* how far the harmony dips at each kick */
const SLOWING = { SYNTHWAVE:0, RETROWAVE:.5, CITY_POP:.6, ANIME:.8, AMBIENT:1, JAZZ_FUSION:1, KAYOKYOKU:.8, GOSPEL:1, CHANSON:1, PARAPARA:0, REGGAE:.4, CHIPTUNE:0 };  /* ritardando of the last two bars */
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
const NOTES_PER_BAR = { SYNTHWAVE:4.5, RETROWAVE:4, CITY_POP:5, ANIME:5.5, AMBIENT:2.5, JAZZ_FUSION:5, KAYOKYOKU:4, GOSPEL:4.6, CHANSON:4.6, PARAPARA:5.4, REGGAE:3.8, CHIPTUNE:5.6 };   /* a light genre accent on the choice of rhythm */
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

/* ---------- generation 5 (v0.5.0): the trained network writes the tune ----------
   The plan (which bar repeats what) and the rails (range, chord clashes, landing notes, one peak) stay with the engine.
   Rhythm and pitch of every note are drawn from the network's probabilities. alea-ai.js holds the network. */
const STYLE_OF = { SYNTHWAVE:[0,0,1,2], RETROWAVE:[0,0,3,1], CITY_POP:[1,1,0,2], ANIME:[0,2,4,0], AMBIENT:[2,2,3,0], JAZZ_FUSION:[1,1,1,3], KAYOKYOKU:[0,0,2], GOSPEL:[3], CHANSON:[2,2,2,4], PARAPARA:[0], REGGAE:[0,3], CHIPTUNE:[0,0,4] };   /* popular song, jazz, chanson, gospel, opera */
const PRE_PLAN = ["HUUO","HRUO","LLUO","HHRO","HNUO","LRLO","NHUO","LULO"];
const DEG = [0,0,1,1,2,3,3,4,4,5,5,6], stepNo = (n, key) => Math.floor((n-key)/12)*7 + DEG[mod(n-key,12)];
function sing(rng, o){
  const { plan, infos, key, lo, hi, center, peakHi, style, motif, scaleId, brass, busy, minNotes, five } = o, tonic = mod(key+(o.home||0),12), NO = -1e9;
  const base = [...Array(12)].map((_,i) => center-13+i).find(n => mod(n-key,12) === 0), pitch = v => base+v-2-AI.LOW;
  const S = new AI.Singer(infos.map(c => ({ root:mod(c.root-key,12), pcs:c.pcs.map(p => mod(p-key,12)) })), style), tmpl = {}, roles = {};
  let top = 0, peak = 0;
  [...plan].forEach((letter, bar) => {
    if(bar%8 === 0) top = peak = 0;
    const ch = infos[bar], next = infos[bar+1], scale = scaleFor(ch.pcs, key, scaleId), rub = pc => ch.pcs.includes(mod(pc-1,12)), basic = ch.pcs.filter(p => !rub(p));
    const like = letter === "H" || letter === "U" || letter === "D" || letter === "R" || letter === "V" ? tmpl.H : letter === "N" || letter === "M" ? tmpl.N : null, by = letter === "U" ? 1 : letter === "D" ? -1 : 0;
    const land = letter === "O" || letter === "C" ? pick(rng, brass ? [0,1,2,2,3,3] : [0,1,2,3,3,4,4,5,6]) : -1, summit = letter === "P" ? pick(rng, [0,2,3,4]) : -1, longAt = letter === "L" ? pick(rng, [[0],[0,4],[2],[0,3]]) : null;
    const goal = letter === "O" ? basic.filter(p => p !== tonic) : basic.includes(tonic) ? [tonic] : basic;
    const save = { h:S.h.slice(), n:S.seq.length, last:S.last, same:S.same, top, peak }; let bars;
    for(let attempt=0; attempt<8; attempt++){
      S.h = save.h.slice(); S.seq.length = save.n; S.last = save.last; S.same = save.same; top = save.top; peak = save.peak;
      for(let k=0;k<8;k++){
        const sc = S.scores(), was = S.seq.length ? S.seq[S.seq.length-1] : AI.REST, last = S.last > 1 ? pitch(S.last) : null, ceil = peak ? peak-1 : hi;
        const same = S.same || 0; let note = true, rest = true, only = null;                                     /* may a note start here / may it be held or silent */
        if(letter === "_") note = false;
        else if(land >= 0){ if(k === land){ rest = false; only = goal; } else if(k > land) note = false; }
        else if(summit >= 0){ if(k === summit) rest = false; else if(k === summit+1) note = false; }
        else if(longAt){ note = longAt.includes(k); rest = !note; }
        else if(like && letter === "V" && k >= 4) note = false;
        else if(like && letter !== "R"){ note = like[k] > 1; rest = !note; }
        for(let v=2;v<AI.V;v++){
          const n = pitch(v), pc = mod(n,12);
          if(!note || n < lo || !scale.includes(pc) && !ch.pcs.includes(pc) || k%4 === 0 && rub(pc)){ sc[v] = NO; continue; }
          if(k === summit ? n > peakHi || n <= top || n < center+3 || !basic.includes(pc) : n > ceil || only && only.length && !only.includes(pc)){ sc[v] = NO; continue; }
          const jump = last === null ? 0 : Math.abs(n-last), off = Math.abs(n-center); if(jump > 12){ sc[v] = NO; continue; }
          sc[v] += busy - Math.max(0, off-3)*.32 - (jump > 9 ? 2 : 0) - (last === null || jump ? 0 : S.seq.length > 1 && same >= 2 ? 2.5 : .6) - (k < land ? -.5 : 0) - (rub(pc) ? 2 : 0) - (k%4 === 0 && !basic.includes(pc) ? 1 : 0);
          if(five && !five[0].includes(mod(n-key,12))) sc[v] -= five[1];
          if(motif === "cell_syncopated" && k%2) sc[v] += .6; if(motif === "cell_arpeggio" && jump >= 3 && jump <= 5) sc[v] += .4; if(motif === "cell_stepwise" && jump && jump <= 2) sc[v] += .3;
          if(like && like[k] > 1 && letter !== "R" && letter !== "M") sc[v] += 3 - 1.5*Math.abs(stepNo(n,key) - stepNo(pitch(like[k]),key) - by);
          if(like && letter === "R") sc[v] += like[k] > 1 ? 3 : -3;
        }
        const quiet = land >= 0 && k > land && k >= (brass ? 4 : 7) || letter === "_" || like && letter === "V" && k === 7;
        if(!rest || was === AI.REST || quiet || k === 0 && last !== null && (rub(mod(last,12)) || !scale.includes(mod(last,12)))) sc[AI.HOLD] = NO;
        if(!rest || (land >= 0 && k > land || k === summit+1 && summit >= 0 || like && letter === "V" && k >= 4 || longAt) && !quiet && was !== AI.REST && sc[AI.HOLD] > NO) sc[AI.REST] = NO;
        if(like && letter !== "R" && letter !== "V" && !note && like[k] === AI.HOLD && sc[AI.HOLD] > NO) sc[AI.REST] = NO;
        if(sc.every(x => x <= NO)){ if(rest) sc[AI.REST] = 0; else { let b = -1; for(let v=2;v<AI.V;v++) if(pitch(v) >= lo && pitch(v) <= peakHi && basic.includes(mod(pitch(v),12)) && (k !== summit || pitch(v) > top) && (b < 0 || Math.abs(pitch(v)-center) < Math.abs(pitch(b)-center))) b = v; sc[b < 0 ? AI.REST : b] = 0; } }
        const t = AI.draw(rng, sc, .95); if(t > 1) S.same = t === S.last ? same+1 : 1; S.push(t);
        if(t > 1){ top = Math.max(top, pitch(t)); if(k === summit){ peak = pitch(t); roles[bar*8+k] = "peak"; } if(k === land) roles[bar*8+k] = letter === "O" ? "open" : "close"; }
      }
      bars = S.seq.slice(save.n); const on = bars.map(t => t > 1), count = on.filter(Boolean).length, shape = on.join();
      if(like || !"HNRM".includes(letter) || count >= minNotes && count < 8 && !(tmpl.H && tmpl.H.map(t => t > 1).join() === shape)) break;
    }
    if("HUDRV".includes(letter) && !tmpl.H) tmpl.H = bars; if("NM".includes(letter) && !tmpl.N) tmpl.N = bars;
  });
  const cells = [...plan].map(() => []); let cur = null;
  S.seq.forEach((t, i) => { if(t > 1){ cur = [i%8/2, .5, stepNo(pitch(t),key) - stepNo(center,key), roles[i], pitch(t), key]; cells[Math.floor(i/8)].push(cur); } else if(t === AI.HOLD && cur) cur[1] += .5; else cur = null; });
  return cells;
}
/* five-note scales, counted from the major key: [notes, how strongly the tune keeps to them]. KAYOKYOKU = ヨナ抜き */
const PENTA = { PARAPARA:.5, REGGAE:1.4 };
const fiveNotes = (genre, home) => PENTA[genre] ? [[0,2,4,7,9], PENTA[genre]] : genre === "KAYOKYOKU" ? [home ? [9,11,0,4,5] : [0,2,4,7,9], 4] : genre === "GOSPEL" ? [[0,2,4,7,9], 1.2] : null;
/* one theme per section kind, written on the chords of its first appearance */
function makeMelody5(rng, tl, S, genre, jazzy, L){
  const brass = ANSWERS.includes(genre), five = fiveNotes(genre, tl.home), style = pick(rng, STYLE_OF[genre]), lively = rng()*1.2-.6, out = {};
  const plans = list => pick(rng, brass ? list.filter(p => p[3] === "O") : list);
  const write = (type, plan, center, lo, hi) => {
    const i = tl.sections.findIndex(s => s.type === type); if(i < 0 || tl.sections[i].solo) return null;
    const sec = tl.sections[i], n = Math.min(8, sec.bars), p = plan.length > n ? plan.slice(0, n-1)+"C" : plan;
    return sing(rng, { plan:p, infos:sec.chords.slice(0, n).map((c,k) => chordInfo(c, sec.keyPc, S, jazzy)), key:sec.keyPc, lo, hi, center, peakHi:L+20, style, motif:tl.motifBySection[i], scaleId:PLAIN_COLOUR.includes(genre) ? "major" : S.color.scale_id, five, home:tl.home, brass:brass && type !== "bridge", busy:(NOTES_PER_BAR[genre]+lively-2.6)*.35, minNotes:genre === "AMBIENT" ? 2 : 3 });
  };
  out.chorus = write("chorus", plans(CHORUS_PLAN), L+11, L+4, L+16); out.verse = write("verse", plans(VERSE_PLAN), L+4, L-2, L+11);
  out.pre = write("pre_chorus", pick(rng, PRE_PLAN), L+7, L, L+14); out.a2 = write("bridge", pick(rng, VERSE_PLAN), L+6, L-2, L+14);
  /* intro and outro quote the hook on other chords and instruments: keep the steps, let the engine fit the notes */
  const steps = c => c.map(x => x.slice(0,3)), H = steps(out.chorus[0].length ? out.chorus[0] : out.chorus[1]), R = steps(out.chorus[1].length ? out.chorus[1] : out.chorus[0]), F = [[0,.5,2],[.5,.5,1],[1,2,1,"open"]];
  const long = pick(rng, [ [[0,3.4,2]], [[0,2,0],[2,1.6,1]], [[1,2.6,4]] ]);
  out.intro = [...pick(rng, INTRO_PLAN)].map(x => ({ H, R, L:long, O:F, _:null })[x]);
  return { ...out, open:F, farewell:F, hook:H, reply:R };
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

/* ---------- how a note is sung (v0.8.0): pitch curves in seconds and cents. chip = the bare tone with a late, fast vibrato; soft = a small scoop (REGGAE) ---------- */
function ornament(kind, sec, c1){
  if(kind === "chip") return { raw:1, ...(sec > .3 ? { vib:[26,6.2,.16] } : {}) };
  if(kind === "soft" && sec > .5) return { bend:c1 < .4 ? [[0,-110],[.10,0]] : [[0,0]], vib:[16,5,.25] };
  return null;
}

function arrange2(song, made){
  const { timeline:tl, response:res } = made, S = song.slots, genre = song.genre_id, bk = tl.waltz ? { ...BOOK[genre], ...BOOK[genre].waltz } : tl.fast ? { ...BOOK[genre], ...FAST[genre] } : BOOK[genre], bk0 = bk, homeAt = tl.home||0, five = fiveNotes(genre, homeAt), colour = PLAIN_COLOUR.includes(genre) ? "major" : S.color.scale_id;
  const rng = core.mulberry32((song.seed ^ 0x5bd1e995) >>> 0), human = core.mulberry32((song.seed ^ 0x2545f491) >>> 0), mrng = core.mulberry32((song.seed ^ 0x3c6ef372) >>> 0);
  const ev = [], act = res.track_activity, jazzy = genre === "JAZZ_FUSION" || genre === "CITY_POP", total = tl.totalBars*4;
  const M = S.motion, swing = clamp((bk.swingBase||0) + (M.style === "swing" ? .15 + M.amount*.45 : 0), 0, .66), unit = genre === "CITY_POP" ? .5 : 1;
  const loose = M.style === "tight" ? .003 : M.style === "swing" ? .008 : .010 + M.amount*.022, velVar = M.style === "tight" ? .04 : .08 + M.amount*.14, bps = tl.bpm/60;
  const warp = b => { const f = mod(b,unit)/unit, k = tl.waltz ? 2/3 : .5 + swing/6; return Math.floor(b/unit+1e-9)*unit + unit*(f < .5 ? f/.5*k : k + (f-.5)/.5*(1-k)); };
  const add = (tr, i, n, b, d, v, p, tight, x) => {
    if(b >= total - 1e-6 || n === null || n === undefined) return;
    const jit = tight || bk0.four ? 0 : (human()*2-1)*loose*bps, w = warp(b), end = warp(b+d);
    ev.push({ b:Math.max(0, w+jit), d:Math.max(.05, end-w), tr, i, n, v:clamp(v*(1+(human()*2-1)*velVar), .03, 1), p:p||0, ...x });
  };
  const lead = pick(rng, bk.leads), second = bk.leads.find(x => x !== lead) || lead, lowOf = i => i === "tenorsax" ? 55 : i === "altosax" ? 60 : i === "vibes" ? 62 : { accordion:62, violin:64, clarinet:60, harmonica:60 }[i] || 64;
  const motifOf = t => tl.motifBySection[tl.sections.findIndex(s=>s.type===t)], mel = tl.gen >= 5 ? makeMelody5(mrng, tl, S, genre, jazzy, lowOf(lead)) : (tl.gen >= 4 ? makeMelody4 : makeMelody)(mrng, motifOf("verse"), motifOf("chorus"), genre);
  const riffQ = pick(mrng, RIFF), riffA = pick(mrng, RIFF.filter(r => r !== riffQ));
  const layout = []; let voicing = null, prevLead = null;
  /* replies of v0.6.0: GOSPEL = the choir calls back in chords, KAYOKYOKU = 合いの手, a short five-note line on the shamisen */
  const shout = [ [[2,.9,0],[3,.9,1]], [[2.5,.45,0],[3,.9,1]], [[2,.45,0],[2.5,.45,0],[3,.9,1]], [[2,.45,1],[2.5,.45,1],[3,.9,0]] ], twang = [ [[2,4],[2.5,3],[3,2],[3.5,0]], [[2.5,2],[2.75,3],[3,4],[3.5,2]], [[2,0],[2.5,2],[3,3],[3.25,2],[3.5,0]], [[2,4],[2.25,4],[2.5,3],[3,2]] ];
  const mine = bk.answer ? (list => { const q = pick(mrng, list); return [q, pick(mrng, list.filter(x => x !== q))]; })(FIGURE[genre] || (genre === "GOSPEL" ? shout : twang)) : null;
  const riddim = bk.bassStyle === "riddim" ? [pick(mrng, RIDDIM), pick(mrng, RIDDIM)] : null, euro = bk.riff ? pick(mrng, EURO) : null;
  const reply = (i, b0, ch, key, dyn, voicing) => {
    if(genre === "GOSPEL") return mine[i].forEach(([b,d,s]) => { const v3 = voicing.slice(-3), up = s ? [v3[1],v3[2],v3[0]+12] : v3; up.forEach((n,j) => add("arp", bk.answer, n, b0+b, d, .52*dyn, [-.4,.1,.4][j], false, { answer:1 })); });
    if(FIGURE[genre]) return mine[i].forEach(([b,d,s],q) => { const v3 = voicing.slice(-3), up = s ? [v3[1],v3[2],v3[0]+12] : v3; up.forEach((n,j) => add("arp", bk.answer, n, b0+b, d, (genre === "REGGAE" ? .42 : .62)*dyn, [-.4,.1,.4][j], false, { answer:1, echo:genre === "REGGAE" && q === mine[i].length-1 ? 1 : undefined })); });
    const line = []; for(let n=66;n<=86;n++) if(five[0].includes(mod(n-key,12)) && !ch.pcs.includes(mod(n-1,12))) line.push(n);

    mine[i].forEach(([b,s]) => add("arp", bk.answer, line[s], b0+b, .24, .85*dyn, .3, false, { answer:1 }));
  };
  const chance = (type, k, i) => core.mulberry32((song.seed ^ (0x6a09e667 + type.length*7919 + (k%8)*131 + i*17)) >>> 0)();   /* same ornament each time the section returns */

  tl.sections.forEach((sec, si) => {
    const bk = bk0.by && bk0.by[sec.type] ? { ...bk0, ...bk0.by[sec.type] } : bk0, riffs = !!bk.riff && ["intro","bridge","outro"].includes(sec.type), dub = bk.echo && (sec.type === "bridge" || sec.type === "verse" && sec.no > 1);
    const e = riffs && sec.type !== "outro" ? .95 : energyOf(sec), next = tl.sections[si+1], last = !next, chorus = sec.type === "chorus";
    const pr = {}; for(const k in act) pr[k] = act[k]*(.40 + .72*e);
    const tier = pr.drum < .30 ? null : pr.drum < .50 ? "light" : pr.drum < .80 ? "basic" : "full";
    const on = { drum:!!tier, bass:pr.bass > .32, chord:true, pad:pr.pad > .34 || sec.final, arp:pr.chord > .56, hits:chorus && pr.chord > .66 && !!bk.hits && genre !== "CITY_POP",
      brass:!!bk.answer && (chorus || sec.type === "verse") || genre === "CITY_POP" && (chorus || sec.type === "verse" && sec.no > 1), lead:riffs ? false : sec.type === "intro" ? sec.bars >= 4 : chorus || last || sec.solo || pr.lead > .20 };
    const keyAt = k => sec.pivot && k === sec.bars-1 ? next.keyPc : sec.keyPc, infoAt = k => { const c = chordInfo(sec.chords[k], keyAt(k), S, jazzy); return last && k === sec.bars-1 && !jazzy ? { ...c, pcs:c.basic } : c; };   /* plain last chord, so the tune can land on the key note */
    if(bk.four) on.pad = on.arp = false;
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
        const rows = bk.drums[tier], half = k%8 === 3 && sec.bars > 4, fill = !bk.noFill && tier !== "light" && (lastBar && next || half), fillFrom = !fill ? 16 : lastBar && next.type === "chorus" ? 8 : 12;
        for(const h in rows) for(let s=0;s<16;s++){ const c = rows[h][s]; if(c === "." || bk.four && ["snare","kick","hat"].some(q => q !== h && rows[q] && rows[q][s] !== "." && ["snare","kick","hat"].indexOf(q) < ["snare","kick","hat"].indexOf(h)) || (s >= fillFrom && !["kick","hat","ride"].includes(h))) continue;
          add("drum", bk.kit, h, b0+s/4, .25, DRUM_MIX[h]*(+c/9)*(.72+.28*e), DRUM_PAN[h], h === "kick", bk.echo && h === "rim" && k%4 === 3 && s > 8 || dub && h === "rim" && k%2 ? { echo:1 } : undefined); }
        if(bk.roll && lastBar && next && next.type === "chorus") for(let s=0;s<16;s++) add("drum", bk.kit, "snare", b0+s/4, .2, .20+.45*s/16, 0, true);
        if(fill && genre !== "AMBIENT" && !bk.noFill){
          const seq = fillFrom === 8 ? ["snare","snare","tom1","tom1","tom2","tom2","tom3","tom3"] : pick(rng,[["snare","tom1","tom2","tom3"],["snare","snare","tom2","tom3"],["snare",null,"snare","snare"]]);
          seq.forEach((h,i) => h && add("drum", bk.kit, h, b0+(fillFrom+i)/4, .25, DRUM_MIX[h]*(.55+.4*i/seq.length)*(half ? .8 : 1), DRUM_PAN[h]));
        }
        if(!bk.noFill && !bk.four && tier !== "light" && (k === 0 && si > 0 || chorus && k === 8)) add("fx", bk.kit, "crash", b0, 2, DRUM_MIX.crash*(.7+.3*e), DRUM_PAN.crash, true);
      }
      if(final && act.drum > .5){ add("drum", bk.kit, "kick", b0, .5, .8, 0, true); if(!bk.noFill && !bk.four) add("fx", bk.kit, "crash", b0, 4, .3, -.3, true); }

      /* bass */
      const lo = nearest([ch.root], 34, 28, 40), lo5 = nearest([ch.fifth], lo+5, 28, 47), nx = nearest([nextRoot], lo, 28, 43), appr = nx + (nx > lo ? -1 : nx < lo ? 1 : (rng()<.5?-1:2));
      if(on.bass || final){
        const busy = pr.bass > .62 || sec.solo || bk.walkAll, inst = bk.bassSoft && !busy ? bk.bassSoft : bk.bass, v = .80*dyn, P = (b,n,d,x) => add("bass", inst, n, b0+b, d, v*(x||1), 0);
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
        else if(bk.bassStyle === "boogie"){ const m3 = ch.third === 3, W = k%2 ? [12,m3 ? 10 : 9,7,ch.third] : [0,ch.third,7,m3 ? 10 : 9];
          W.forEach((o,i) => { P(i, lo+o, .55, i%2 ? .92 : 1); if(pr.bass > .62) P(i+.5, lo+o, .35, .68); }); }
        else if(bk.bassStyle === "twobeat"){ P(0, lo, .9); P(2, lo5, .9, .92); if(busy){ P(3, lo, .45, .7); P(3.5, appr, .45, .75); } }
        else if(bk.bassStyle === "gallop") for(let i=0;i<4;i++){ P(i+.25, lo, .2, .8); P(i+.5, lo+12, .2, 1); P(i+.75, lo, .2, .85); }
        else if(bk.bassStyle === "riddim"){ const t3 = nearest([mod(ch.root+ch.third,12)], lo+4, 28, 48), hi8 = lo+12 > 48 ? lo : lo+12; (busy ? riddim[k%2] : riddim[0]).forEach(([b,w,d]) => P(b, { r:lo, t:t3, f:lo5, o:hi8 }[w], d, b === 0 ? 1.05 : 1)); }
        else if(bk.bassStyle === "chip"){ const l = lo+12, f5 = l+(ch.fifth === mod(ch.root+7,12) ? 7 : 6); (busy ? [[0,l],[.5,l],[1,l+12],[1.5,l],[2,f5],[2.5,l],[3,l+12],[3.5,f5]] : [[0,l],[1,f5],[2,l],[3,f5]]).forEach(([b,n]) => add("bass", bk.bass, n > 62 ? n-12 : n, b0+b, busy ? .42 : .8, .8, 0, true, { raw:1 })); }
        else if(bk.bassStyle === "waltz") for(let i=0;i<4;i++) P(i, i === 3 && busy && nextCh && nextRoot !== ch.root ? appr : i%2 ? lo5 : lo, .30, i ? .9 : 1);
        else if(bk.bassStyle === "gospel"){ const t3 = nearest([mod(ch.root+ch.third,12)], lo+4, 28, 48);
          (busy ? [[0,lo,.9],[1,lo,.45],[1.5,t3,.4],[2,lo5,.9],[3,nextRoot === ch.root ? t3 : appr-1,.45],[3.5,appr,.42]] : [[0,lo,1.4],[1.5,lo,.4],[2,lo5,1.3],[3.5,appr,.42]]).forEach(([b,n,d]) => P(b, n, d, b%1 ? .82 : 1)); }
        else { P(0, lo, busy ? 1.9 : 3.8); if(busy) P(2, lo5, 1.9, .8); }
      }

      /* chords */
      const vv = ch.sus && !final ? voicing.map(n => mod(n,12) === mod(ch.root+4,12) ? n+1 : n) : voicing;
      const C = (list, x) => list.forEach(([b,d,v]) => (b < 2 ? vv : voicing).forEach((n,i) => add("chord", bk.comp, n, b0+b + (bk.comp === "piano" ? 0 : i*.006), d, (v||.8)*dyn*x*(i === 0 ? .9 : 1), -.18+.1*i)));
      const full = pr.chord > .55, soft = pr.chord < .34;
      if(bk.compStyle === "chiparp"){ const up = [...voicing.slice(-3), voicing[voicing.length-3]+12], n = final ? 16 : 32; if(!full && !final){ const n8 = soft ? 8 : 16, o = [0,1,2,3,2,1,2,1]; for(let i=0;i<n8;i++) add("chord", bk.comp, [...voicing.slice(-3), voicing[voicing.length-3]+12][o[i%8]]+(chorus ? 12 : 0), b0+i*4/n8, 3.68/n8, soft ? .42 : .48, i%2 ? .25 : -.25, true, { raw:1 }); } else for(let i=0;i<n;i++) add("chord", bk.comp, up[i%(full ? 4 : 3)]+(chorus ? 12 : 0), b0+i/8, .115, .55*(final ? 1-i/18 : 1), i%2 ? .25 : -.25, true, { raw:1 }); if(final) add("chord", bk.comp, voicing[1], b0+2, 1.5, .5, 0, true, { raw:1 }); }
      else if(final) C([[0,3.95,.85]], .70);
      else if(dub && k%4 === 2 && full){ add("chord", bk.comp, voicing[1], b0+.5, .12, .7, .2, false, { echo:1 }); voicing.slice(-2).forEach(n => add("chord", bk.comp, n, b0+.5, .12, .7, .2, false, { echo:1 })); }
      else if(soft) C([[0,3.9,.7]], .62);
      else switch(bk.compStyle){
        case "stabs": C(full ? [[0,.4,.9],[.75,.3,.7],[1.5,.4,.8],[2.5,.4,.8],[3.25,.3,.7]] : [[0,1.4,.8],[1.5,2.3,.7]], .50); break;
        case "push":  C(full ? [[0,1.4,.9],[1.5,.9,.75],[2.5,1.3,.85]] : [[0,2.4,.8],[2.5,1.4,.7]], .62); break;
        case "city":  C(full ? [[0,.7,.9],[1.5,.4,.7],[2.25,.25,.6],[2.75,.9,.85]] : [[0,1.4,.8],[1.75,2,.75]], .62); break;
        case "jazz":  C(pick(rng, full && !sec.solo ? [[[0,.7,.8],[1.5,.5,.8],[3.5,.5,.7]],[[.5,.5,.8],[2,.8,.8],[3.5,.4,.7]],[[1,.4,.7],[2.5,1.3,.85]]] : [[[0,1.4,.8],[2.5,1.2,.7]],[[.5,2.8,.75]]]), sec.solo ? .50 : .62); break;
        case "piano8": if(full) for(let i=0;i<8;i++) C([[i/2,.46,i%2?.6:.85]], .56); else C([[0,1.9,.85],[2,1.9,.75]], .62); break;
        case "skank": [.5,1.5,2.5,3.5].forEach((b,i) => voicing.slice(-3).forEach((n,j) => add("chord", bk.comp, n < 57 ? n+12 : n, b0+b+j*.008, .11, (i%2 ? .85 : .75)*dyn, .3, false, k%4 === 3 && i === 3 ? { echo:1 } : undefined))); if(full && !tl.fast) [.75,2.75].forEach(b => voicing.slice(-2).forEach(n => add("chord", bk.comp, n, b0+b, .08, .38*dyn, .3))); break;
        case "chop":  C(full ? [[1,.32,.9],[1.5,.2,.5],[3,.32,.9],[3.5,.2,.5]] : [[1,.36,.85],[3,.36,.8]], .74); break;
        case "boogie":C(full ? [[.5,.25,.6],[1.5,.25,.85],[2.5,.25,.6],[3.5,.25,.85]] : [[1,.3,.85],[3,.3,.8]], .74); break;
        case "shout": C(full ? [[0,.4,.8],[.5,.35,.9],[1.5,.35,.9],[2.5,.35,.9],[3.5,.35,.9]] : [[0,.9,.85],[1.5,.4,.7],[2.5,.9,.8]], .60); break;
        case "church":C(full ? [[0,.9,.9],[1,.45,.7],[1.5,.4,.75],[2,.9,.85],[3,.45,.75],[3.5,.42,.8]] : [[0,1.4,.85],[1.5,.45,.6],[2,1.9,.75]], .60); break;
        case "musette":for(let i=0;i<4;i++) C([...(full ? [[i,.2,.45]] : []),[i+.25,.2,.85],[i+.5,.2,full ? .75 : .6]], .66); break;
        default: { const seq = full ? [0,1,2,3,2,1,2,3] : [0,2,1,2]; const step = 4/seq.length; seq.forEach((x,i)=>add("chord", bk.comp, vv[x%vv.length] + (x >= vv.length ? 12 : 0), b0+i*step, step*1.9, .62*dyn*(i?.8:1), -.2+.12*(x%4))); }
      }

      /* pad; the last chorus adds its top note an octave up */
      if((on.pad || final) && !bk.four){ const pv = (bk.padGain||1)*.40*(.6+.4*e)*(.75+.35*pr.pad); voicing.slice(-3).forEach((n,i) => add("pad", bk.pad, n < 60 ? n+12 : n, b0, 4.02, pv, [-.5,.05,.5][i], true));
        if(sec.final){ const t = voicing[voicing.length-1]+12; add("pad", bk.pad, t > 84 ? t-12 : t, b0, 4.02, pv*.8, .3, true); } }

      /* second harmony part */
      if(on.arp && !final){
        const g = .8*dyn*(sec.solo ? .8 : 1), up = [...voicing, voicing[0]+12];
        if(bk.arpStyle === "up16") for(let i=0;i<16;i++) add("arp", bk.arp, up[[0,1,2,3,4,3,2,1][i%8] % up.length]+12, b0+i/4, .2, g*.30*(i%4?.75:1), i%2?.45:-.45, true);
        else if(bk.arpStyle === "broken8") for(let i=0;i<8;i++) add("arp", bk.arp, up[[0,2,1,3,2,4,1,3][i] % up.length]+12, b0+i/2, .6, g*.30*(i%2?.75:1), i%2?.4:-.4);
        else if(bk.arpStyle === "cutting") "7.24..7.2.74..7.".split("").forEach((c,i)=>{ if(c !== ".") voicing.slice(-3).forEach((n,j)=>add("arp", bk.arp, n+12 > 81 ? n : n+12, b0+i/4+j*.012, c > 4 ? .22 : .08, g*.34*(+c/7), .5)); });
        else if(bk.arpStyle === "cut8") "..7...7.3.7...7.".split("").forEach((c,i)=>{ if(c !== ".") voicing.slice(-3).forEach((n,j)=>add("arp", bk.arp, n+12 > 81 ? n : n+12, b0+i/4+j*.012, c > 4 ? .3 : .1, g*.34*(+c/7), .5)); });
        else if(bk.arpStyle === "power8"){ const p = nearest([ch.root], 45, 40, 51); for(let i=0;i<8;i++){ const longer = chorus && i%4 === 0; if(chorus && i%4 === 1) continue;
          [[p,-.6],[p+7,.6],[p+12,0]].forEach(([n,pan])=>{ if(n <= 66) add("arp", bk.arp, n, b0+i/2, longer ? .95 : .36, g*.36*(i%2?.8:1), pan); }); } }
        else if(bk.arpStyle === "backbeat") [1,3].forEach(b => voicing.slice(-3).forEach(n => add("arp", bk.arp, n < 58 ? n+12 : n, b0+b, .16, g*.42, .45)));
        else if(bk.arpStyle === "counter"){ const inst = bk.arp === lead ? bk.arpAlt : bk.arp, v3 = voicing.slice(-3); (k%2 ? [[0,1.9,1],[2,1.9,0]] : [[0,1.9,2],[2,1.9,1]]).forEach(([b,d,j]) => add("arp", inst, v3[j], b0+b, d, g*.74, .4)); }
        else if(bk.arpStyle === "offbeat") [[1.5,.3],[3.5,.3]].forEach(([b,d])=>voicing.slice(-3).forEach(n=>add("arp", bk.arp, n, b0+b, d, g*(bk.answer ? .58 : .40), .45)));
        else if(bk.arpStyle === "bubble") [.25,.5,.75].forEach((o,j) => { for(let i=0;i<4;i++) voicing.slice(j === 1 ? -3 : -2).forEach(n => add("arp", bk.arp, j === 1 ? n : n-12 < 48 ? n : n-12, b0+i+o, .14, g*(j === 1 ? .40 : .24), -.35)); });
        else if(bk.arpStyle === "none"){}
        else for(let i=0;i<4;i++) add("arp", bk.arp, up[(i*2+k)%up.length]+12, b0+i+.5, 1.4, g*.42, i%2?.5:-.5);
      }
      /* PARAPARA: the riff between the sung parts */
      if(riffs){ const Q = nearest(ch.basic, 69, 64, 74), lad = []; for(let n=Q-1;n<=92;n++) if(ch.basic.includes(mod(n,12))) lad.push(n);
        const sc = scaleFor(ch.pcs, key, colour), note = s => { const n = lad[Math.floor(s)]; if(s%1 === 0) return n; for(let q=n+1;q<n+5;q++) if(sc.includes(mod(q,12))) return q; return n; };
        if(final){ const T = nearest([mod(key+homeAt,12)], 81, 76, 87), u = nearest(ch.basic, T-4, T-7, T-3), l = nearest(ch.basic, u-4, u-7, u-3); [l,u,T].forEach(n => add("lead", bk.riff, n, b0, 1.2, .8, 0, true, { riff:1, role:n === T ? "close" : undefined })); }
        else euro[k%2].forEach(([b,d,s]) => { const n = note(s); add("lead", bk.riff, n, b0+b, d, .80, 0, true, { riff:1 }); add("lead", bk.riff, n+(n > 80 ? -12 : 12), b0+b, d, .34, .35, true, { riff:1, double:1 }); add("arp", bk.riffLow, n-12, b0+b, d, .50, -.3, true); }); }
      if(on.hits && k%2 === 1 && !lastBar) [[2.5,.4],[3,.35],[3.5,.45]].forEach(([b,d],i)=>voicing.slice(-3).forEach((n,j)=>add("arp", bk.hits, n, b0+b, d, .40*dyn*(i===2?1.1:.9), [-.35,.1,.35][j])));
      /* CITY_POP brass answers in the bars where the melody comes to rest */
      if(bk.answer){ if(on.brass && k%4 === 3 && !final) reply(k%8 === 3 ? 0 : 1, b0, ch, key, dyn, voicing); }
      else if(on.brass && (k%4 === 3)) (k%8 === 3 ? riffQ : riffA).forEach(([b,d,s]) => { const v3 = voicing.slice(-3), step = i => i < 3 ? v3[i] : v3[i-3]+12;
        [0,1,2].forEach(j => add("arp", bk.hits, step(j+s), b0+b, d, .56*dyn, [-.35,.1,.35][j], false, { answer:1 })); });
      if(final && genre === "CITY_POP") voicing.slice(-3).forEach((n,j) => add("arp", bk.hits, n, b0, .5, .5, [-.35,.1,.35][j]));

      /* melody */
      if(on.lead && !sec.solo){
        const cell0 = (tl.gen >= 4 ? cellAt4 : cellAt)(mel, sec, k), inst = sec.type === "intro" ? second : lead, L = lowOf(inst), H = L+20; if(!cell0){ prevLead = null; continue; }
        const scale = scaleFor(ch.pcs, key, colour), tonic = mod(key+homeAt,12), rub = p => ch.pcs.includes(mod(p-1,12)) || (ch.sus && !final && p === mod(ch.root+4,12)), calm = scale.filter(p => !rub(p)), basic = ch.pcs.filter(p => !rub(p));
        const ladder = []; for(let n=L-4;n<=H+3;n++) if([0,2,4,5,7,9,11].includes(mod(n-key,12))) ladder.push(n);
        /* the chorus sits about a fourth above the verse */
        const home = L + ({ verse:4, pre_chorus:5, chorus:9, bridge:6, intro:7, outro:7 })[sec.type], h0 = ladder.reduce((best,n,i) => Math.abs(n-home) < Math.abs(ladder[best]-home) ? i : best, 0);
        const sparse = pr.lead < .34 && !["chorus","outro","intro"].includes(sec.type), cell = sparse ? cell0.filter((x,i)=>i%2 === 0 || x[3]) : cell0;
        const level = .74*dyn*(sec.type === "intro" ? .8 : 1);
        cell.forEach(([b,d,s,role,abs,absKey],i) => {
          const target = abs === undefined ? ladder[clamp(h0+s, 0, ladder.length-1)] : abs + mod(key-absKey+5,12)-5, strong = role || (b%1 === 0 && (b%2 === 0 || d >= 1)) || d >= 1.4 || i === 0;
          let pool = strong ? basic : d >= .5 ? calm : scale;
          if(role === "open"){ const p = basic.filter(x => x !== tonic); if(p.length) pool = p; }
          if(role === "close" && basic.includes(tonic) && (final || sec.type !== "verse")) pool = [tonic];
          else if(final) pool = [mod(tonic+(homeAt ? 3 : 4),12)];
          const ceil = role === "peak" ? H : chorus ? L+16 : L+15;   /* nothing reaches the peak but the peak */
          const lifted = abs === undefined ? 0 : abs + mod(key-absKey+5,12)-5, sung = lifted && lifted <= H+1 && (scale.includes(mod(lifted,12)) || ch.pcs.includes(mod(lifted,12))) && !(d >= 1 && rub(mod(lifted,12))) && !(final && role);   /* generation 5: the network's own note, unless the chord here is another one */
          let n = sung ? lifted : nearest(pool, role === "peak" ? target+1 : target, L-2, ceil); if(n === null) n = nearest(basic, target, L-2, ceil);
          /* generation 3: the peak really is above everything around it */
          if(tl.gen >= 3 && chorus){
            if(role === "peak"){ for(let q=topSoFar+1; n <= topSoFar && q<=H+1; q++) if(basic.includes(mod(q,12))) n = q; peakAt = n; }
            else if(peakAt && n >= peakAt) n = nearest(pool, target, L-2, peakAt-1) ?? n;
          }
          if(!sung && n === prevLead && !strong && i && cell[i-1][2] !== s){ const alt = nearest((d >= .5 ? calm : scale).filter(p=>p !== mod(n,12)), target+(s > cell[i-1][2] ? 1 : -1), L-2, ceil); if(alt !== null && Math.abs(alt-prevLead) <= 4) n = alt; }
          topSoFar = Math.max(topSoFar, n); prevLead = n;
          /* CHANSON in three: a turn of three quick notes; KAYOKYOKU: a short grace note from above */
          const near = up => { for(let q=1;q<=4;q++){ const x = n+(up ? q : -q); if((five ? five[0].includes(mod(x-key,12)) : scale.includes(mod(x,12))) && !rub(mod(x,12))) return x; } return null; };
          const turn = tl.waltz && d >= 1 && b%1 === 0 && !role && chance(sec.type, k, i) < .40 ? near(!chorus) : null, grace = bk.plainLead && !bk.orn && d >= 1.5 && !role && chance(sec.type, k, i) < .40 ? near(!chorus) : null;
          if(turn !== null){ add("lead", inst, n, b0+b, .24, level); add("lead", inst, turn, b0+b+.25, .24, level*.86); add("lead", inst, n, b0+b+.5, (d-.5)*.94, level*.94); return; }
          if(grace !== null){ add("lead", inst, grace, b0+b, .11, level*.8); add("lead", inst, n, b0+b+.12, (d-.12)*.94, level); return; }
          const sung2 = ornament(bk.orn, d/bps, chance(sec.type, k, i));
          if(bk.choir && chorus) add("lead", "choir", n, b0+b, d*.94, level*.55, -.32, false, { double:1 });
          add("lead", inst, n, b0+b, d*.94, level*(b%1 ? .88 : 1)*(role === "peak" ? 1.12 : 1), 0, false, role || sung2 ? { ...(role ? { role } : {}), ...sung2 } : undefined);
          if(chorus && !bk.plainLead && (sec.final || pr.lead > .62) && d >= .5){ const h = nearest(basic, n-4, L-9, n-3); if(h) add("lead", bk.choir ? "choir" : inst, h, b0+b, d*.9, .34*dyn, .35); }
        });
        /* pick-up into the chorus */
        if(lastBar && next && next.type === "chorus" && !sparse && !on.brass){ const nk = next.keyPc, to = L+9, up = []; for(let n=to-6;n<to;n++) if([0,2,4,5,7,9,11].includes(mod(n-nk,12))) up.push(n); const busyTill = Math.max(...cell.map(x=>x[0]+x[1]));
          if(busyTill <= 3.61) up.slice(-1).forEach(n => add("lead", inst, n, b0+3.5, .45, .6*dyn, 0)); }
      }
    }
    if(sec.solo){ const L = lowOf(second), srng = core.mulberry32((song.seed ^ 0x510e527f) + si >>> 0);
      solo(srng, sec, infoAt, keyAt, S.color.scale_id, L, L+19, (n,b,d,v) => add("lead", second, n, sec.startBar*4+b, d, v*(second === "tenorsax" ? .66 : .80), -.12, false, { solo:1 })); prevLead = null; }
    if(next && !bk.acoustic && energyOf(next) > e+.05 && pr.fx > .20) add("fx", "revcym", 60, next.startBar*4 - 2.4*bps, 2.4*bps, clamp(.5+pr.fx, 0, 1), 0, true);
  });

  /* generation 5: a note held over the end of a section stops where the next section starts singing */
  if(tl.gen >= 5) for(const side of [x => !(x.p > .3) && !x.double, x => x.p > .3, x => x.double]){ const L = ev.filter(x => x.tr === "lead" && side(x)).sort((x,y) => x.b-y.b); L.forEach((x,i) => { const nx = L[i+1]; if(nx && !x.solo && x.b+x.d > nx.b+.02) x.d = Math.max(.05, nx.b-x.b); }); }

  /* VOICE: only where the plan put an event */
  const VT = { vowel:"ooh", call:"choir", radio:"choir", breath:"breath" };
  for(const v of tl.voiceEvents){
    if(v.position === "intro_head") continue;   // v0.6.2: no VOICE at the very start (it sounded like a breath)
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
  return { events:ev, layout, bpm:tl.bpm, beats:T(total), slowFrom:r0, slow:amt, instruments:[...new Set(ev.map(x=>x.i))], room:bk.room, gain:(bk.gain||1)*(genre === "ANIME" ? .78 : 1), drumGain:bk.drumGain||1, lead, duck:DUCK[genre]||0, ...(bk.mix ? { mix:bk.mix } : {}), ...(bk.echo ? { echo:bk.echo } : {}), ...(bk.clean ? { clean:true } : {}), voiceWet:tl.voiceEvents.length ? S.voice.wet : 0 };
}
const arrange = (song, made) => made.timeline.gen >= 2 ? arrange2(song, made) : V1.arrange(song, made);
const API = { ...V1, BOOK, arrange };
if(isNode) module.exports = API; else root.ALEA_BAND = API;
})(typeof window !== "undefined" ? window : globalThis);
