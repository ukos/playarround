"use strict";
/* ALEA melody AI (v0.5.0, generation 5).
   A small recurrent network (GRU) trained on public-domain songs. It reads numbers only — the last notes, what was sung
   1, 2 and 4 bars ago, the chord now and next, the place in the bar and in the phrase — and returns a probability for
   every possible next step (hold, rest, or one of 29 pitches). It never sees or writes text.
   The engine then draws from those probabilities inside its own rails (range, chord clashes, phrase plan, ending).
   Everything here uses only + - * / and floor, so one song code gives the same tune on every device. */
(function(root){
const isNode = typeof module !== "undefined" && module.exports;
const W = isNode ? require("./alea-ai-weights.js") : root.ALEA_AI_WEIGHTS;
const HOLD = 0, REST = 1, V = 31, LOW = 8;                       /* token 2+LOW = the key note */
function table(name){
  const t = W[name], bin = typeof atob === "function" ? atob(t.data) : Buffer.from(t.data, "base64").toString("binary"), n = bin.length/2, a = new Float64Array(n), s = Math.pow(2, -t.scale);
  for(let i=0;i<n;i++){ let x = bin.charCodeAt(2*i) | bin.charCodeAt(2*i+1) << 8; if(x > 32767) x -= 65536; a[i] = x*s; }
  return a;
}
/* own exp: Math.exp may differ in the last digit between browsers */
const EXP2 = []; for(let i=-60, p=1; i<=60; i++){ p = 1; for(let k=0;k<Math.abs(i);k++) p = i < 0 ? p/2 : p*2; EXP2.push(p); }
function exp(x){
  if(x < -40) return 0; if(x > 40) x = 40;
  const k = Math.floor(x*1.4426950408889634 + .5), r = x - k*.6931471805599453;
  return EXP2[k+60]*(1+r*(1+r/2*(1+r/3*(1+r/4*(1+r/5*(1+r/6*(1+r/7*(1+r/8*(1+r/9)))))))));
}
const sigmoid = x => 1/(1+exp(-x)), tanh = x => { const e = exp(-2*x); return (1-e)/(1+e); };
let net = null;
function load(){
  if(net) return net;
  net = { e:table("e.weight"), wi:table("g.weight_ih_l0"), wh:table("g.weight_hh_l0"), bi:table("g.bias_ih_l0"), bh:table("g.bias_hh_l0"), o:table("o.weight"), ob:table("o.bias") };
  net.E = W["e.weight"].shape[1]; net.H = W["o.weight"].shape[1]; net.X = W["g.weight_ih_l0"].shape[1];
  return net;
}
/* one step: ids = 5 tokens, on = indexes of the active 0/1 inputs. h is updated in place; returns the 31 scores */
function step(h, ids, on){
  const n = load(), { E, H, X } = n, g = new Float64Array(3*H), out = new Float64Array(V);
  for(let r=0;r<3*H;r++){
    let s = n.bi[r]; const o = r*X;
    for(let j=0;j<5;j++){ const t = ids[j]*E, c = o+j*E; for(let q=0;q<E;q++) s += n.wi[c+q]*n.e[t+q]; }
    for(let j=0;j<on.length;j++) s += n.wi[o+5*E+on[j]];
    g[r] = s;
  }
  const hh = new Float64Array(3*H);
  for(let r=0;r<3*H;r++){ let s = n.bh[r]; const o = r*H; for(let q=0;q<H;q++) s += n.wh[o+q]*h[q]; hh[r] = s; }
  for(let q=0;q<H;q++){ const re = sigmoid(g[q]+hh[q]), up = sigmoid(g[H+q]+hh[H+q]), nw = tanh(g[2*H+q] + re*hh[2*H+q]); h[q] = (1-up)*nw + up*h[q]; }
  for(let v=0;v<V;v++){ let s = n.ob[v]; for(let q=0;q<H;q++) s += n.o[v*H+q]*h[q]; out[v] = s; }
  return out;
}
/* chords: one per bar { root, pcs } relative to the key note. style: 0 popular song, 1 jazz, 2 chanson, 3 gospel, 4 opera */
class Singer {
  constructor(chords, style){ this.h = new Float64Array(load().H); this.seq = []; this.chords = chords; this.style = style; this.last = REST; }
  scores(){
    const i = this.seq.length, at = k => i >= k ? this.seq[i-k] : REST, bar = Math.floor(i/8), c = this.chords[bar], nx = this.chords[Math.min(bar+1, this.chords.length-1)];
    return step(this.h, [at(1), this.last, at(8), at(16), at(32)], [i%8, 8+bar%8, 16+c.root, ...c.pcs.map(p => 28+p), 40+nx.root, 52+this.style]);
  }
  push(t){ this.seq.push(t); if(t > 1) this.last = t; }
}
function draw(rng, scores, warmth){
  let top = -1e9; for(const s of scores) if(s > top) top = s;
  let sum = 0; const p = []; for(const s of scores){ const x = s < -1e8 ? 0 : exp((s-top)/warmth); p.push(x); sum += x; }
  let r = rng()*sum; for(let i=0;i<p.length;i++){ r -= p[i]; if(r < 0 && p[i] > 0) return i; }
  return p.indexOf(1);
}
const API = { HOLD, REST, V, LOW, Singer, draw, step, exp, load, size:() => Object.values(W).reduce((a,t) => a+t.shape.reduce((x,y)=>x*y,1), 0) };
if(isNode) module.exports = API; else root.ALEA_AI = API;
})(typeof window !== "undefined" ? window : globalThis);
